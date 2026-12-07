# ADR-056 — El reembolso de un gasto compartido en cuotas se reparte entre sus cuotas

**Estado:** propuesta · **Fecha:** 2026-12
**Relacionada:** ADR-001, ADR-006, ADR-013 · Modifica [ADR-037](037-deudas-se-escriben-por-rpc.md) §6 y la consulta 6 de
`docs/04-data-model.md` · US-30

## Contexto

ADR-037 §6 decidió que la deuda vinculada a un gasto se descuenta **entera** en el mes de la compra, aunque el
gasto sea en cuotas, y que ese mes el neto de reembolsos puede quedar negativo. En el uso real eso no cuadra con
cómo se arregla un gasto compartido con tarjeta: "puse la tarjeta para una compra de $600.000 en 3 cuotas que es
toda de la otra persona, y me la devuelve cuota a cuota". Con la regla de ADR-037, el primer mes el Resumen muestra
$200.000 gastados y $600.000 de reembolso (neto −$400.000), y los dos meses siguientes $200.000 gastados sin ningún
reembolso, como si el gasto fuera del usuario.

Es el mismo problema que resolvió ADR-001 para el gasto: contar el total en el mes de la compra hace que ese mes
parezca distinto de lo que es y que los siguientes también.

## Decisión

1. **La deuda vinculada a un gasto resta en cada mes en que ese gasto tiene una cuota**, no solo en el mes de la
   compra. En el mes de la cuota *k* (de 1 a `installments_count`) resta la parte *k* de su `amount_ars`.
2. **El reparto es el de las imputaciones** (C3, ADR-013): parte base truncada a 2 decimales y la última absorbe el
   resto. Entre todas las cuotas las partes suman exactamente el `amount_ars` de la deuda.
3. **Un gasto de una sola cuota no cambia:** la deuda resta entera en su mes, como hasta ahora.
4. **Siguen igual** el resto de las reglas de ADR-037 §6 y §4: cuentan las deudas `owed_to_me` pendientes o
   saldadas, vinculadas a un gasto sin baja lógica; las sueltas y las `i_owe` no. El estado de la deuda no entra:
   una deuda saldada de una vez se sigue descontando cuota a cuota, porque el neto compara con lo que se imputa en
   el mes, no con cuándo entró la plata.
5. **El cálculo es del cliente**, como el resto del Resumen: `reimbursementShare` en `src/domain/summary.ts`, con
   `prorate` de `src/domain/money.ts`. El loader trae las deudas cuyo gasto nació en el período o antes, con
   `installments_count`, y el dominio se queda con las que tienen una cuota en el período. No hace falta migración.
6. **Una compra empezada (ADR-039) no se puede compartir**, así que las cuotas de un gasto con deuda siempre van de
   1 a `installments_count` desde `first_period`: el índice de la cuota sale de la distancia en meses.
7. **Se quita la aclaración de neto negativo** (`dashboard-net-reimbursements-note`): su explicación ya no vale. El
   neto todavía puede quedar negativo por otros motivos y se muestra con signo.

## Alternativas descartadas

- **Mantener ADR-037 §6.** Es lo que generó el reporte: el Resumen muestra un reembolso que no existe ese mes y
  meses sin reembolso que sí lo tienen.
- **Materializar la parte de cada cuota en una tabla** (como `ledger_entries` para el gasto). Daría la consulta en
  SQL, pero suma una tabla, sus políticas y su par pgTAP (C7) para un número que se deriva sin ambigüedad de
  `amount_ars` e `installments_count`, que no cambian (C5).
- **Repartir con la proporción de cada imputación** (`amount_ars` de la cuota / `amount_ars` del gasto). Da el mismo
  resultado salvo centavos y obliga a traer las imputaciones; el reparto propio de la deuda garantiza que las
  partes sumen la deuda exacta.

## Consecuencias

- El neto de reembolsos de los meses de un gasto en cuotas cambia, también en meses ya cerrados. No reescribe datos
  (C5): es un cambio de cómo se lee lo guardado.
- La fila «Neto de reembolsos» aparece en todos los meses con una cuota de un gasto compartido, no solo en el
  primero.
- Lo mismo pasa con la línea «Reembolsos» del gasto neto (ADR-047, ADR-053), que usa el mismo monto.
- Cambian US-30 CA-3 y la aclaración de neto negativo de la entrega 2 (`entrega-2/historias/deudas.md`), y el caso
  que la prueba. Esos documentos son de una entrega ya presentada y no se reescriben acá: el cambio queda registrado
  en este ADR.
