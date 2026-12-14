# ADR-057 — Las deudas tienen cuotas con mes de vencimiento

**Estado:** propuesta · **Fecha:** 2026-12
**Relacionada:** ADR-001, ADR-013, ADR-021, ADR-036, ADR-040, ADR-056 · Modifica [ADR-037](037-deudas-se-escriben-por-rpc.md)
(§3 transiciones, §5 totales) y [ADR-041](041-deudas-sueltas-en-el-balance.md) (§2 y §3, el evento «saldada» y reabrir) · Saca «pagos
parciales de deudas» del fuera de alcance de `02-behavior-spec.md` en su forma programada · US-106 a US-109

## Contexto

Una deuda tiene una sola fecha, `incurred_on` (cuándo nació), y está entera `pending` o entera `settled`. En el uso
real las deudas tienen calendario:

- **Un gasto compartido con tarjeta en cuotas** se devuelve cuota a cuota: "puse la tarjeta para $600.000 en 3
  cuotas y Juan me devuelve $200.000 por mes". El Resumen ya reparte ese reembolso entre las cuotas (ADR-056), pero
  la pantalla Deudas sigue mostrando una sola fila que se salda de una vez: no se puede ver que la cuota de enero
  está pendiente ni marcar que la de diciembre ya llegó.
- **Una deuda suelta se paga en partes acordadas**: "le debo $300.000 a mamá y le devuelvo $100.000 por mes desde
  enero".
- **Una deuda tiene un mes en que hay que pagarla o cobrarla**: "Ana me devuelve en marzo". Hoy no hay dónde anotarlo
  ni forma de ver qué está vencido.

Hasta este ADR, el supuesto 5 de la spec y el glosario decían "no hay pagos parciales". Lo que se pide no es un pago de monto libre
("me dio $15.000 a cuenta") sino un **plan**: cuotas de monto conocido, cada una con su mes.

## Decisión

1. **Toda deuda tiene una o más cuotas**, en una tabla nueva `debt_installments`:

   | Columna | Tipo | Notas |
   |---|---|---|
   | id | uuid PK | |
   | user_id | uuid FK → users | denormalizado, filtro de RLS como en `ledger_entries` |
   | debt_id | uuid | FK compuesta `(debt_id, user_id)` → `debts (id, user_id)`, `on delete cascade` |
   | installment_number | int | 1 .. `debts.installments_count`; único con `debt_id` |
   | amount | numeric(14,2) | > 0, en la moneda de la deuda |
   | amount_ars | numeric(14,2) | > 0, lo calcula la base al repartir `debts.amount_ars` (como I1') |
   | due_period | date | día 1 del mes de vencimiento, o null si la deuda de una cuota no tiene vencimiento |
   | paid_at | timestamptz | null mientras está pendiente; lo pone el reloj del servidor |

   `debts` suma `installments_count int not null default 1` (de 1 a 24). Una deuda común es una deuda de **una
   cuota**: la migración completa las deudas existentes con una fila cada una (`paid_at = settled_at`, sin
   vencimiento).

2. **Reparto (I19).** Las cuotas de una deuda son exactamente `installments_count`, numeradas de 1 a N sin huecos;
   `Σ amount = debts.amount` y `Σ amount_ars = debts.amount_ars`. Se reparte con la regla de las imputaciones (C3,
   ADR-013): base truncada a 2 decimales y la última absorbe el resto, en la moneda original y en pesos por separado.
   Si hay vencimientos, son meses consecutivos desde el de la primera cuota; en una deuda de más de una cuota todas
   tienen vencimiento.

3. **Estado (I20).** `debts.status = 'settled'` si y solo si todas sus cuotas tienen `paid_at`, y entonces
   `settled_at` es el `paid_at` más reciente. `status` y `settled_at` se siguen guardando en `debts` (las leen la
   lista, los filtros, los totales y ADR-041) y los mantienen las mismas RPC que escriben las cuotas.

4. **Quién escribe.** `debt_installments` es de solo lectura para el cliente (política de `select` con
   `user_id = auth.uid()`, sin `insert`, `update` ni `delete`, C7). La escriben:
   - un trigger `after insert` en `debts`, que da a toda deuda nueva su cuota 1 por el monto entero. Es la garantía de
     I19 para cualquier camino de alta, incluido `create_transaction` (ADR-036, ADR-040), que no cambia en US-106;
   - una función interna `regenerate_debt_installments` (sin `execute` para `authenticated`), que reparte de nuevo
     cuando cambian el monto o el plan;
   - las RPC de deudas: `create_debt`, `update_debt`, `settle_debt`, `reopen_debt` y, desde US-107,
     `pay_debt_installment` y `unpay_debt_installment`.

5. **Vencimiento (US-106).** `create_debt` y `update_debt` aceptan `p_due_period`: cualquier día del mes se guarda
   como el día 1. Reglas (C6, `check_violation`):
   - no puede ser anterior al mes de `incurred_on` → `'El vencimiento no puede ser anterior al mes de la deuda'`;
   - no puede pasar 60 meses después del mes de `incurred_on` → `'El vencimiento puede ser hasta 5 años después de
     la deuda'`.

   En `update_debt`, `p_due_period` en null conserva el vencimiento y `p_clear_due_period = true` lo saca; mandar
   las dos cosas se rechaza (`'Elegí un vencimiento o sacalo, no las dos cosas'`). El vencimiento se puede poner
   también a una deuda de un gasto (no es un dato del gasto). Una deuda saldada no se edita (como hoy).

   **Vencida**: una cuota pendiente cuyo `due_period` es anterior al mes de hoy en Argentina (ADR-021). **Vence este
   mes**: pendiente con `due_period` igual al mes de hoy. El cálculo es del dominio, con `today` como parámetro (C1).

6. **Orden de «Pendientes».** Primero las deudas con vencimiento, por el de su próxima cuota pendiente (la más vieja
   primero, así las vencidas quedan arriba); después las que no tienen, con el orden de hoy (US-38: `incurred_on` y
   `created_at`, la más reciente primero). Sin ningún vencimiento la lista queda igual que antes. «Saldadas» y
   «Todas» no cambian.

7. **Deuda suelta en cuotas (US-107).** `create_debt` acepta `p_installments_count` (1 a 24) y, si es mayor que 1, el
   vencimiento de la primera cuota es obligatorio (`'Elegí el mes de la primera cuota'`). Cada cuota se paga con
   `pay_debt_installment(p_installment_id)` y se deshace con `unpay_debt_installment`, en cualquier orden. Al pagar
   la última pendiente la deuda pasa a `settled`; al deshacer una paga de una deuda saldada vuelve a `pending`.
   - `settle_debt` («Saldar todo») paga todas las pendientes con el mismo `now()`.
   - `reopen_debt` deshace **el último pago**: las cuotas cuyo `paid_at` es igual al `settled_at` de la deuda. En una
     deuda de una cuota es lo mismo que hoy; después de «Saldar todo» deshace todas las que ese acto pagó, sin
     borrar las que se habían pagado antes.
   - `update_debt` no cambia el monto ni el plan si hay alguna cuota paga
     (`'Deshacé los pagos de la deuda antes de cambiar el monto o las cuotas'`); sin pagos, reparte de nuevo.

8. **Gasto compartido en cuotas (US-108).** La deuda vinculada a un gasto de N cuotas nace con N cuotas cuyos
   vencimientos son los períodos de las imputaciones del gasto (desde `first_period`), con el mismo reparto que usa el
   Resumen (ADR-056): Deudas y Resumen muestran la misma cuota el mismo mes. El formulario ofrece «Me lo devuelve
   todo junto», que la deja en una cuota. El plan de una deuda vinculada no se edita por separado: sigue al gasto, y
   un movimiento compartido no se edita (`update_transaction` lo rechaza, ADR-043), así que el plan no cambia.

9. **Números.**
   - Totales de Deudas (modifica ADR-037 §5): «Te deben» y «Debés» suman el `amount_ars` de las **cuotas
     pendientes** de las deudas visibles. Con una sola cuota es el mismo número que hoy.
   - Movimiento de deudas sueltas (modifica ADR-041 §2): el alta sigue siendo un evento por el monto entero en
     `incurred_on`; el evento «saldada» pasa a ser **uno por cuota**, por su `amount_ars`, el día de su `paid_at`.
     Con una sola cuota coincide con el evento de hoy.
   - El neto de reembolsos (ADR-056) no cambia: compara con lo que se imputa en el mes, no con cuándo se pagó.
   - **Resumen (US-109):** una tarjeta de solo lectura «Este mes en deudas» con lo que vence en el período (cuotas
     pendientes con `due_period` igual al período, por dirección) y cuántas cuotas vencidas quedan. No entra en el
     gasto neto (ADR-053): es un recordatorio, no plata que se movió.

10. **Sigue fuera de alcance**: el pago de un monto libre que no es una cuota, el interés o recargo, y cambiar el
    plan de una deuda con cuotas pagas.

## Alternativas descartadas

- **Columnas derivadas en `debts`** (`installments_count`, `first_due_period`, `installments_paid`) y las cuotas
  calculadas al leer, como ADR-056. Es más liviano, pero no guarda **cuándo** se pagó cada cuota, y el movimiento de
  deudas sueltas (ADR-041) lo necesita para poner cada pago en su mes. Tampoco deja pagar en otro orden.
- **Una fecha de vencimiento suelta en `debts` y nada más.** Resuelve "Ana me devuelve en marzo", pero no las
  cuotas, que es el caso más común (tarjeta compartida). Hacerlo así y después agregar las cuotas obligaría a migrar
  dos veces.
- **Pagos de monto libre** (tabla de pagos con un monto cualquiera). Es lo que el roadmap llama "historial de pagos";
  abre preguntas que el plan no tiene (qué cuota cubre un pago, qué pasa con el sobrante) y no es lo que se pidió.
- **Vencimiento por día.** Los acuerdos entre personas son por mes ("en marzo") y todo el resto de la app agrupa por
  período (ADR-001). Un día exacto obligaría a decidir "vencida" a mitad de mes sin un dato que lo justifique.
- **Mantener `status` solo derivado de las cuotas** (una vista). Obliga a cambiar todas las lecturas de `debts` a la
  vez; guardarlo y mantenerlo en las RPC deja intactas las consultas que ya están probadas.

## Consecuencias

- Migración con la tabla, su RLS y su par de tests pgTAP (C7: otra sesión → 0 filas, `anon` → `42501`), y que
  `authenticated` recibe `42501` en `insert`, `update` y `delete` directos. Se agrega `unique (id, user_id)` en
  `debts` para la FK compuesta.
- Invariantes nuevas **I19** (reparto) e **I20** (estado), con una vista de integridad
  `debt_installment_violations` (`security_invoker`) que no debería devolver filas nunca, como
  `ledger_integrity_violations`.
- Cambian las firmas de `create_debt` y `update_debt` (diff de contrato en el PR, C15) y el comportamiento de
  `settle_debt` y `reopen_debt`. US-36, US-38, US-39, US-40 y US-86 siguen valiendo con deudas de una cuota.
- `delete_debt`, `delete_account` y `purge_transaction` no cambian: las cuotas se van con su deuda por la cascada.
- Material de prueba: reparto con resto en las dos monedas, 1 y 24 cuotas, cruce de año, vencimiento en el borde de
  5 años, pagar en desorden, «Saldar todo» y deshacer el último pago, editar con y sin pagos, borrar y restaurar el
  gasto de origen.
- Docs a actualizar: glosario (Deuda, Cuota de deuda, Vencimiento), `02-behavior-spec.md` (supuesto 5 y fuera de
  alcance; las historias US-106 a US-109 viven en sus issues y en la trazabilidad, como las demás de V3), C7 de
  `03-architecture-spec.md`, `04-data-model.md` (tabla, I19, I20, RLS, consultas 8 y 10), roadmap y trazabilidad.
