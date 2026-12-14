# Matriz de trazabilidad

_Une cada requerimiento de la pre-entrega (FR/NFR) con las historias de usuario, los issues del
tablero y los casos de prueba. Es el índice que permite argumentar cobertura: un requerimiento sin
historia, una historia sin issue o un issue sin casos es un hueco visible._

## Cómo se lee

- **Fuente de cada columna.** FR y NFR: `pre-entrega.md` §3 y §4. Historias: `02-behavior-spec.md`
  (1 a 51 y 64 a 68) y `06-suscripciones.md` (52 a 63), más US-75 en `entrega-2/historias/suscripciones.md`. Invariantes I*: `04-data-model.md`.
  Constraints C*: `03-architecture-spec.md`. Issues: [tablero Biyu](https://github.com/users/Joaconz/projects/3).
- **Precedencia.** La pre-entrega es la foto entregada el 2026-09-02 y no se reescribe. Donde
  difiere de la spec, manda la spec (`02-behavior-spec.md`, `06-suscripciones.md`,
  `roadmap.md`, revisados el 2026-09-16). La columna "Estado" deja escrita cada diferencia.
- **Casos.** La columna "Casos" se completa con los IDs `CP-<módulo>-<nnn>` a medida que se
  diseñan (`/new-test-case`, [#74](https://github.com/Joaconz/Biyu/issues/74)). Una historia no pasa a "Hecho" sin casos ejecutados.
- **Alcance de los issues.** Solo V1 tiene una historia por issue. V2 y V3 tienen su épica; las
  historias se abren como sub-issues al planificar cada sprint, para no escribir pasos contra una
  UI que todavía no existe.

## Requerimientos funcionales

| FR | Versión | Historias | Issue | Estado |
|---|---|---|---|---|
| FR-01 | V1 | US-50, US-51, US-66, US-67 | [#9](https://github.com/Joaconz/Biyu/issues/9) | **Ampliado**: "contraseña que cumpla con ciertos criterios de seguridad" quedaba implícito sin historia propia para la confirmación de contraseña ni para el detalle de qué criterios exactos exige. Detectado al contrastar contra el criterio de aceptación de referencia de la cátedra (`spec-critic`, `10-catalogo-casos-v1.md` CP-ACC-004) |
| FR-02 | V1 | US-48 | [#9](https://github.com/Joaconz/Biyu/issues/9), [#71](https://github.com/Joaconz/Biyu/issues/71) | Se mantiene. Se prueba con el par pgTAP por tabla (C7) |
| FR-03 | V1 | US-49, US-64 | [#9](https://github.com/Joaconz/Biyu/issues/9) | Se mantiene. US-64 se agregó porque cerrar sesión no tenía historia. Plazo de inactividad a confirmar al implementar (sugerido: 30 días) |
| FR-04 | V1 | US-43, US-68 | [#10](https://github.com/Joaconz/Biyu/issues/10) | Se mantiene (ADR-014). **Ampliado** con US-68: la siembra evita la pantalla vacía, pero no deja ajustar el catálogo ni guía el primer registro |
| FR-05 | V1 | US-42, US-44, US-45, US-68 | [#10](https://github.com/Joaconz/Biyu/issues/10) | Se mantiene. US-68 reúne el alta y el archivado (US-42, US-44, US-45) en la configuración inicial; la cuenta que elige ahí es la precarga de US-07 |
| FR-06 | V1 | US-01 a US-11 | [#11](https://github.com/Joaconz/Biyu/issues/11) | Se mantiene |
| FR-07 | V3 | US-84 | [#23](https://github.com/Joaconz/Biyu/issues/23), [#324](https://github.com/Joaconz/Biyu/issues/324) | **Ajustado tres veces**: `roadmap.md` lo había movido a V3 como la mejora que genera más regresión (ADR-009); se volvió a V2 con US-84 (ADR-043), como en la pre-entrega; no llegó a V2 y pasa a V3 dentro del CRUD completo (2026-10-30) |
| FR-08 | V1 · V2 | US-18, US-65, US-60 | [#15](https://github.com/Joaconz/Biyu/issues/15), [#12](https://github.com/Joaconz/Biyu/issues/12), [#17](https://github.com/Joaconz/Biyu/issues/17) | Se mantiene. US-65 se agregó porque la baja de una transacción suelta no tenía historia; US-60 (V2) la extiende a un mes generado por una suscripción |
| FR-09 | V1 | US-12, US-13, US-14 | [#12](https://github.com/Joaconz/Biyu/issues/12) | **Ajustado**: de 1 a 12 cuotas, no de 2 a 24 (`roadmap.md` §V1; valores límite 0, 1, 2, 12, 13 en `07-plan-de-testing.md` §3). El tope vive en `transactions_installments_max` y en `create_transaction` ([#70](https://github.com/Joaconz/Biyu/issues/70), ADR-020) |
| FR-10 | V1 | US-15 | [#12](https://github.com/Joaconz/Biyu/issues/12) | Confirmado: la última cuota absorbe el resto (C3, ADR-013) |
| FR-11 | V1 | US-15 | [#12](https://github.com/Joaconz/Biyu/issues/12) | Se mantiene. Se garantiza en `create_transaction` y se verifica con la vista de integridad (I1, I1'): no se puede expresar como check de tabla |
| FR-12 | V1 | US-19 a US-22, US-46 | [#13](https://github.com/Joaconz/Biyu/issues/13), [#10](https://github.com/Joaconz/Biyu/issues/10) | **Ajustado**: tipo de cambio de referencia cargado a mano por período, con override por transacción; sin API externa (`02-behavior-spec.md` §Out of Scope) |
| FR-12.1 | V1 | US-20, US-21 | [#13](https://github.com/Joaconz/Biyu/issues/13) | Absorbido por FR-12: la carga manual es el camino normal, no el de respaldo |
| FR-13 | — | — | — | **Fuera de alcance**: el ciclo de cierre de la tarjeta se ignora (`02-behavior-spec.md` supuesto 2; `roadmap.md` §V3+) |
| FR-14 | — | — | — | **Fuera de alcance**, por la misma razón que FR-13 |
| FR-15 | V2 | US-52, US-62 | [#17](https://github.com/Joaconz/Biyu/issues/17) | Se mantiene, solo mensual. US-62 avisa cuando falta el tipo de cambio |
| FR-16 | V2 | US-53, US-54, US-55, US-61, US-63, US-75 | [#17](https://github.com/Joaconz/Biyu/issues/17) | **Ajustado**: los períodos futuros **no** anticipan suscripciones (`02-behavior-spec.md` supuesto 9; `06-suscripciones.md` R1 y R5). US-75 no tiene FR propio: sale del roadmap §V2 y se traza a FR-16 por proyectar qué meses se cargan |
| FR-17 | V2 | US-56, US-57, US-58, US-59 | [#17](https://github.com/Joaconz/Biyu/issues/17) | Se mantiene |
| FR-18 | V2, V3 | US-34 a US-36, US-41, US-106 a US-109 | [#18](https://github.com/Joaconz/Biyu/issues/18) | **Ampliado en V3** por ADR-057: las deudas tienen cuotas con mes de vencimiento ([#440](https://github.com/Joaconz/Biyu/issues/440) a [#443](https://github.com/Joaconz/Biyu/issues/443)) |
| FR-19 | V2 | US-30 | [#18](https://github.com/Joaconz/Biyu/issues/18) | **Ajustado**: el número principal del dashboard es el gasto (bruto por defecto, gasto neto del Resumen con opciones, ADR-053) y el neto de reembolsos es un KPI secundario (`02-behavior-spec.md` supuesto 4) |
| FR-20 | V1, V2 | US-16, US-23 a US-25, US-27 a US-29, US-31 a US-33, US-72, US-73 | [#14](https://github.com/Joaconz/Biyu/issues/14), [#242](https://github.com/Joaconz/Biyu/issues/242), [#243](https://github.com/Joaconz/Biyu/issues/243) | **Ajustado por [#78](https://github.com/Joaconz/Biyu/issues/78)** en V1 (barras, sin torta ni evolución) y **reabierto por ADR-038** en V2: torta junto a las barras en el Resumen (US-72) y evolución de los últimos 6 meses en el detalle de la categoría (US-73). **V3:** las deudas sueltas mueven el gasto neto del Resumen (US-83, ADR-041, con el signo invertido por ADR-053) y el usuario elige qué más entra en ese número único (el gasto neto, que puede incluir los ingresos), en Ajustes o desde el héroe con su desglose (US-101, ADR-047, ADR-051, ADR-053). |
| FR-21 | V1 | US-26 | [#14](https://github.com/Joaconz/Biyu/issues/14) | Se mantiene, sin anticipar suscripciones (ver FR-16) |
| FR-22 | V2 | US-47 | [#19](https://github.com/Joaconz/Biyu/issues/19), [#201](https://github.com/Joaconz/Biyu/issues/201) | **Ajustado** (ADR-029): el rango es un mes o un año calendario, actual o pasado; solo transacciones activas, sin columna de estado |

## Requerimientos no funcionales

La versión sale de `pre-entrega.md` §5. Todos pasaron por el checklist de calidad de redacción
([#73](https://github.com/Joaconz/Biyu/issues/73), `specs/nfr/checklists/version-placement.md`,
`/speckit-checklist` sobre `specs/nfr/`), que decidió si cada uno tiene umbral medible y en qué
versión se prueba.

| NFR | Atributo | Versión | Issue | Estado |
|---|---|---|---|---|
| NFR-01 a NFR-03 | Rendimiento | V2 | [#20](https://github.com/Joaconz/Biyu/issues/20) | Confirmado tras revisión de calidad (CHK001, CHK002): umbrales medibles con Lighthouse; el dispositivo "de gama media" y la carga concurrente se fijan recién al diseñar el caso de V2, no bloquean el NFR. `roadmap.md` §V2 fija además "< 1 s con 500 transacciones sintéticas" |
| NFR-04, NFR-05 | Compatibilidad | V2 | [#20](https://github.com/Joaconz/Biyu/issues/20) | Confirmado (CHK003): NFR-05 ya enumera las funciones centrales, no es ambiguo |
| NFR-06 a NFR-08 | Usabilidad y accesibilidad | V2 | [#20](https://github.com/Joaconz/Biyu/issues/20) | Confirmado (CHK004, CHK013): verificable por criterio objetivo; la muestra de la prueba de usabilidad manual (NFR-07) se define al diseñar el caso |
| NFR-09, NFR-10 | Confiabilidad | V2 | [#20](https://github.com/Joaconz/Biyu/issues/20) | Confirmado (CHK005). Cubiertos por US-70 ([#234](https://github.com/Joaconz/Biyu/issues/234), ADR-034): el borrador se guarda en el dispositivo al fallar el guardado por la red y sobrevive hasta guardarse, descartarse o cerrar sesión (cierra la duda de CHK005); el reintento usa una clave de idempotencia (I18) y no duplica |
| NFR-11 | Confiabilidad | — | — | **No aplica, confirmado (CHK009)**: NFR-11 referencia una API externa de cotización que la spec vigente eliminó (ver ajuste de FR-12); no hay falla que tolerar |
| NFR-12 | Seguridad | V1 | [#72](https://github.com/Joaconz/Biyu/issues/72) | HTTPS lo da Vercel; se verifica en la prueba de humo |
| NFR-13 | Seguridad | V1 | [#71](https://github.com/Joaconz/Biyu/issues/71), [#61](https://github.com/Joaconz/Biyu/issues/61) | Par pgTAP por tabla (C7). Ya implementado y verde (`rls_isolation.test.sql`) |
| NFR-14 | Seguridad | V1 | [#63](https://github.com/Joaconz/Biyu/issues/63) | Delegado en Supabase Auth. Ya implementado (US-64, cierre de sesión manual) |
| NFR-15 a NFR-18 | PWA | **V3+** | [#77](https://github.com/Joaconz/Biyu/issues/77) (cerrado) | **Decidido, [ADR-022](adr/022-pwa-diferida-a-v3.md)**: manda `02-behavior-spec.md` sobre la pre-entrega; no entra en V2 |
| NFR-19, NFR-20 | Mantenibilidad | V3 | [#22](https://github.com/Joaconz/Biyu/issues/22) | Se mantiene |

## V1: historias y tareas por épica

Milestone **V1**. Las prioridades son las del tablero: P0 bloquea el cierre de V1, P1 entra en V1,
P2 entra si alcanza el sprint.

### Fundación técnica · [#8](https://github.com/Joaconz/Biyu/issues/8)

| Tarea | Issue | Prioridad |
|---|---|---|
| Rutas y período en la URL | [#67](https://github.com/Joaconz/Biyu/issues/67) | P0 |
| Base de UI: Tailwind, shadcn/ui y data-testid | [#68](https://github.com/Joaconz/Biyu/issues/68) | P0 |
| Dominio puro con decimal.js | [#69](https://github.com/Joaconz/Biyu/issues/69) | P0 |
| RPC create_transaction atómica | [#70](https://github.com/Joaconz/Biyu/issues/70) | P0 |
| Arnés pgTAP y par de autorización por tabla | [#71](https://github.com/Joaconz/Biyu/issues/71) | P0 |
| Deploy en Vercel con prueba de humo | [#72](https://github.com/Joaconz/Biyu/issues/72) | P1 |

### Acceso · [#9](https://github.com/Joaconz/Biyu/issues/9)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-48 · La app pide login | [#61](https://github.com/Joaconz/Biyu/issues/61) | FR-02 · C7 · NFR-13 | P0 | CP-ACC-001, CP-ACC-002, CP-ACC-011 |
| US-49 · Sesión persistente en el celular | [#62](https://github.com/Joaconz/Biyu/issues/62) | FR-03 | P1 | CP-ACC-010 |
| US-50 · Crear cuenta con email y contraseña | [#63](https://github.com/Joaconz/Biyu/issues/63) | FR-01 · ADR-011 | P0 | CP-ACC-003, CP-ACC-004, CP-ACC-005 |
| US-51 · Entrar directo tras registrarse | [#64](https://github.com/Joaconz/Biyu/issues/64) | FR-01 · ADR-011 | P1 | CP-ACC-006, CP-ACC-007, CP-ACC-008 |
| US-64 · Cerrar sesión | [#65](https://github.com/Joaconz/Biyu/issues/65) | FR-03 | P1 | CP-ACC-009 |
| US-66 · Confirmar contraseña al registrarse | [#131](https://github.com/Joaconz/Biyu/issues/131) | FR-01 | P1 | — |
| US-67 · Mensaje claro de qué criterio de contraseña falta | [#132](https://github.com/Joaconz/Biyu/issues/132) | FR-01 | P1 | — |

### Configuración mínima · [#10](https://github.com/Joaconz/Biyu/issues/10)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-42 · Crear, renombrar y elegir color de categorías | [#56](https://github.com/Joaconz/Biyu/issues/56) | FR-05 | P1 | CP-CFG-001, CP-CFG-002, CP-CFG-003, CP-CFG-005 |
| US-43 · Set inicial de categorías y cuentas | [#57](https://github.com/Joaconz/Biyu/issues/57) | FR-04 · ADR-014 | P0 | CP-ACC-008, CP-CFG-008 |
| US-44 · Archivar una categoría sin perder historia | [#58](https://github.com/Joaconz/Biyu/issues/58) | FR-05 | P1 | CP-CFG-004, CP-CFG-005 |
| US-45 · Crear cuentas indicando su tipo | [#59](https://github.com/Joaconz/Biyu/issues/59) | FR-05 · I6 | P0 | CP-CFG-006, CP-CFG-007 |
| US-46 · Cargar el TC de referencia de cada mes | [#60](https://github.com/Joaconz/Biyu/issues/60) | FR-12 | P1 | CP-CFG-009, CP-CFG-010 |
| US-68 · Configuración inicial al crear la cuenta | [#159](https://github.com/Joaconz/Biyu/issues/159) | FR-04 · FR-05 · US-43 · US-07 · C4 | P2 | — |

### Registro de transacciones · [#11](https://github.com/Joaconz/Biyu/issues/11)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-01 · El registro es la pantalla de inicio | [#24](https://github.com/Joaconz/Biyu/issues/24) | FR-06 | P0 | CP-REG-001 |
| US-02 · El monto recibe el foco y abre el teclado numérico | [#25](https://github.com/Joaconz/Biyu/issues/25) | FR-06 · NFR-07 | P1 | CP-REG-016 |
| US-03 · La fecha viene precargada con hoy | [#26](https://github.com/Joaconz/Biyu/issues/26) | FR-06 · C1 | P1 | CP-REG-002 |
| US-04 · El tipo viene precargado en gasto | [#27](https://github.com/Joaconz/Biyu/issues/27) | FR-06 | P2 | CP-REG-003 |
| US-05 · La moneda viene precargada en ARS | [#28](https://github.com/Joaconz/Biyu/issues/28) | FR-06 | P2 | CP-REG-003 |
| US-06 · Categoría por chips en una grilla visible | [#29](https://github.com/Joaconz/Biyu/issues/29) | FR-06 · I8 | P1 | CP-REG-004, CP-REG-005 |
| US-07 · La cuenta viene precargada con la última usada | [#30](https://github.com/Joaconz/Biyu/issues/30) | FR-06 | P2 | CP-REG-006 |
| US-08 · Guardar sin descripción | [#31](https://github.com/Joaconz/Biyu/issues/31) | FR-06 | P2 | CP-REG-007 |
| US-09 · Registrar un gasto con fecha pasada | [#32](https://github.com/Joaconz/Biyu/issues/32) | FR-06 | P1 | CP-REG-008 |
| US-10 · Confirmación breve y formulario vacío tras guardar | [#33](https://github.com/Joaconz/Biyu/issues/33) | FR-06 | P1 | CP-REG-009 |
| US-11 · No se puede guardar monto cero o negativo | [#34](https://github.com/Joaconz/Biyu/issues/34) | FR-06 · I4 · C6 | P0 | CP-REG-010, CP-REG-011 |

### Cuotas · [#12](https://github.com/Joaconz/Biyu/issues/12)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-12 · Indicar cantidad de cuotas con tarjeta de crédito | [#35](https://github.com/Joaconz/Biyu/issues/35) | FR-09 · I2 · I3 | P0 | CP-CUO-001, CP-CUO-012 |
| US-13 · Previsualizar impacto mensual antes de guardar | [#36](https://github.com/Joaconz/Biyu/issues/36) | FR-09 | P0 | CP-CUO-002 |
| US-14 · El selector de cuotas solo aparece con tarjeta de crédito | [#37](https://github.com/Joaconz/Biyu/issues/37) | I6 | P0 | CP-CUO-003 |
| US-15 · El reparto de cuotas no pierde ni inventa centavos | [#38](https://github.com/Joaconz/Biyu/issues/38) | FR-10 · FR-11 · I1 · I1' · C3 · ADR-013 | P0 | CP-CUO-004, CP-CUO-005, CP-CUO-006, CP-CUO-010, CP-CUO-013 |
| US-16 · Ver cuotas de meses anteriores en el dashboard | [#39](https://github.com/Joaconz/Biyu/issues/39) | FR-20 | P1 | CP-CUO-007 |
| US-17 · Ver número de cuota en el listado (3/12) | [#40](https://github.com/Joaconz/Biyu/issues/40) | FR-20 | P2 | CP-CUO-008 |
| US-18 · Borrar una compra en cuotas saca todas sus cuotas | [#41](https://github.com/Joaconz/Biyu/issues/41) | FR-08 · I10 | P0 | CP-CUO-009 |

### Monedas · [#13](https://github.com/Joaconz/Biyu/issues/13)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-19 · Registrar un gasto en USD sin convertir a mano | [#42](https://github.com/Joaconz/Biyu/issues/42) | FR-12 · I5 | P0 | CP-MON-001, CP-MON-002 |
| US-20 · Sugerir el tipo de cambio de referencia del mes | [#43](https://github.com/Joaconz/Biyu/issues/43) | FR-12 | P1 | CP-MON-003 |
| US-21 · Pisar el tipo de cambio sugerido en una transacción | [#44](https://github.com/Joaconz/Biyu/issues/44) | FR-12 | P1 | CP-MON-003 |
| US-22 · Cambiar el TC de referencia no altera meses cargados | [#45](https://github.com/Joaconz/Biyu/issues/45) | C5 · ADR-002 | P0 | CP-MON-004 |
| US-23 · Total del mes en ARS incluye USD convertido | [#46](https://github.com/Joaconz/Biyu/issues/46) | FR-20 · I1' | P1 | CP-MON-005 |
| US-24 · Ver por separado el gasto en USD nativo | [#47](https://github.com/Joaconz/Biyu/issues/47) | FR-20 | P2 | CP-MON-006 |

### Dashboard mensual · [#14](https://github.com/Joaconz/Biyu/issues/14)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-25 · Total gastado del mes actual al entrar | [#48](https://github.com/Joaconz/Biyu/issues/48) | FR-20 · I10 | P0 | CP-DAS-001 |
| US-26 · Cambiar de mes con un selector | [#49](https://github.com/Joaconz/Biyu/issues/49) | FR-21 · C11 | P0 | CP-DAS-002, CP-DAS-003 |
| US-27 · Gasto por categoría en barras | [#50](https://github.com/Joaconz/Biyu/issues/50) | FR-20 | P1 | CP-DAS-004 |
| US-28 · Gasto por cuenta | [#51](https://github.com/Joaconz/Biyu/issues/51) | FR-20 | P1 | CP-DAS-005 |
| US-29 · Ingresos y balance del mes | [#52](https://github.com/Joaconz/Biyu/issues/52) | FR-20 | P1 | CP-DAS-006, CP-DAS-007 *(pendientes de reescritura por ADR-053: ya no hay tarjeta de balance)* |
| US-31 · Últimas transacciones con acceso a la lista completa | [#53](https://github.com/Joaconz/Biyu/issues/53) | FR-20 | P1 | CP-DAS-008 |
| US-32 · Días del mes con al menos un registro | [#54](https://github.com/Joaconz/Biyu/issues/54) | FR-20 | P2 | CP-DAS-009 |
| US-33 · Estado vacío con acceso al registro | [#55](https://github.com/Joaconz/Biyu/issues/55) | FR-20 | P1 | CP-DAS-010 |

| Tarea | Issue | Prioridad |
|---|---|---|
| Decisión: gráficos del dashboard (FR-20); reabierta en V2 por ADR-038 | [#78](https://github.com/Joaconz/Biyu/issues/78) | P2 |

### Baja lógica · [#15](https://github.com/Joaconz/Biyu/issues/15)

| Historia | Issue | Trazabilidad | Prioridad | Casos |
|---|---|---|---|---|
| US-65 · Eliminar una transacción con aviso si toca meses cerrados | [#66](https://github.com/Joaconz/Biyu/issues/66) | FR-08 · C10 · I10 | P0 | CP-REG-012, CP-REG-013 |

### Calidad V1: catálogo, ejecución y reporte · [#16](https://github.com/Joaconz/Biyu/issues/16)

| Tarea | Issue | Prioridad |
|---|---|---|
| Checklist de calidad de los NFR | [#73](https://github.com/Joaconz/Biyu/issues/73) | P0 |
| Diseñar el catálogo de casos de V1 | [#74](https://github.com/Joaconz/Biyu/issues/74) | P0 |
| Ejecutar el catálogo de V1 y reportar | [#75](https://github.com/Joaconz/Biyu/issues/75) | P0 |
| Reportar defectos de V1 | [#76](https://github.com/Joaconz/Biyu/issues/76) | P0 |

## V2 y V3: épicas

| Épica | Issue | Milestone | Contenido |
|---|---|---|---|
| Suscripciones | [#17](https://github.com/Joaconz/Biyu/issues/17) | V2 | US-52 a US-63 ([#210](https://github.com/Joaconz/Biyu/issues/210) a [#221](https://github.com/Joaconz/Biyu/issues/221)), US-75 ([#222](https://github.com/Joaconz/Biyu/issues/222)) · FR-08, FR-15 a FR-17 · I11 a I17 · R1 a R8 · ADR-017, ADR-030 a ADR-033 |
| Deudas y gastos compartidos | [#18](https://github.com/Joaconz/Biyu/issues/18) | V2 | US-30, US-34 a US-41, US-79 · FR-18, FR-19 · I7, I9 |
| Export CSV | [#19](https://github.com/Joaconz/Biyu/issues/19) | V2 | US-47 ([#201](https://github.com/Joaconz/Biyu/issues/201)) · FR-22 · C9 · ADR-029 |
| Importar desde Excel | [#203](https://github.com/Joaconz/Biyu/issues/203) | V2 | US-74 ([#204](https://github.com/Joaconz/Biyu/issues/204)), US-76 ([#205](https://github.com/Joaconz/Biyu/issues/205)), US-77 ([#206](https://github.com/Joaconz/Biyu/issues/206)), US-78 ([#207](https://github.com/Joaconz/Biyu/issues/207)) · FR-06 · C4 · C6 · NFR-10 · ADR-035 · ADR-042. Reemplaza a la idea #169 |
| Dashboard por categoría | [#14](https://github.com/Joaconz/Biyu/issues/14) (épica de V1) | V2 | US-72 ([#242](https://github.com/Joaconz/Biyu/issues/242)), US-73 ([#243](https://github.com/Joaconz/Biyu/issues/243)) · FR-20 · C11 · ADR-038. Reemplaza a las ideas #170 y #171 |
| Interfaz y no funcionales de V2 | [#20](https://github.com/Joaconz/Biyu/issues/20) | V2 | US-69 ([#233](https://github.com/Joaconz/Biyu/issues/233), barra Registrar · Resumen · Deudas · Suscripciones; Movimientos cuelga del Resumen), US-70 ([#234](https://github.com/Joaconz/Biyu/issues/234), aviso de guardado y reintento sin duplicar, movimientos pendientes) · `roadmap.md` §V2 · NFR-01 a NFR-10 · NFR-08 · NFR-18 · FR-06 · FR-08 · C4 · C11 · I18 · ADR-023, ADR-024, ADR-034. Historias en `entrega-2/historias/navegacion.md` |
| Calidad V2 | [#21](https://github.com/Joaconz/Biyu/issues/21) | V2 | Regresión de V1, confirmación de defectos, catálogo de V2 |
| Automatización | [#22](https://github.com/Joaconz/Biyu/issues/22) | V3 | `roadmap.md` §V3 · NFR-19, NFR-20 · Playwright local y en CI ([#334](https://github.com/Joaconz/Biyu/issues/334)), selección de casos ([#335](https://github.com/Joaconz/Biyu/issues/335)), automatización ([#336](https://github.com/Joaconz/Biyu/issues/336)), reporte ([#337](https://github.com/Joaconz/Biyu/issues/337)) |
| Edición de transacciones | [#23](https://github.com/Joaconz/Biyu/issues/23) | V2 → V3 | US-84 ([#284](https://github.com/Joaconz/Biyu/issues/284), editar un movimiento ya cargado, `entrega-2/historias/editar-movimiento.md`) · FR-07 · ADR-009, ADR-043. No llegó a V2: pasa a la épica #324 |
| CRUD completo | [#324](https://github.com/Joaconz/Biyu/issues/324) | V3 | US-84 ([#284](https://github.com/Joaconz/Biyu/issues/284)), US-85 ([#328](https://github.com/Joaconz/Biyu/issues/328)), US-86 ([#285](https://github.com/Joaconz/Biyu/issues/285), editar una deuda), US-87 a US-90 ([#329](https://github.com/Joaconz/Biyu/issues/329) a [#332](https://github.com/Joaconz/Biyu/issues/332)), decisión ADR-044 ([#327](https://github.com/Joaconz/Biyu/issues/327)) · FR-07 · C4 · C10 · ADR-037 |
| Deudas agrupadas por persona | [#18](https://github.com/Joaconz/Biyu/issues/18) (épica de V2) | V3 | US-91 ([#333](https://github.com/Joaconz/Biyu/issues/333)) · FR-18 · C1 · C11. US-82 y US-83 ([#270](https://github.com/Joaconz/Biyu/issues/270), [#271](https://github.com/Joaconz/Biyu/issues/271)) también pasan a V3, como US-80 y US-81 ([#268](https://github.com/Joaconz/Biyu/issues/268), [#269](https://github.com/Joaconz/Biyu/issues/269)) de Importar |
| Cuotas y vencimiento de deudas | [#18](https://github.com/Joaconz/Biyu/issues/18) (épica de V2) | V3 | US-106 ([#440](https://github.com/Joaconz/Biyu/issues/440), mes de vencimiento), US-107 ([#441](https://github.com/Joaconz/Biyu/issues/441), deuda suelta en cuotas), US-108 ([#442](https://github.com/Joaconz/Biyu/issues/442), la deuda de un gasto sigue las cuotas de la tarjeta), US-109 ([#443](https://github.com/Joaconz/Biyu/issues/443), lo que vence este mes en el Resumen) · FR-18 · C1 · C3 · C6 · C7 · I19 · I20 · ADR-057 |
| Mejoras de UX | [#325](https://github.com/Joaconz/Biyu/issues/325) | V3 | Auditoría [#352](https://github.com/Joaconz/Biyu/issues/352) · adaptadas a lo implementado: US-92 ([#353](https://github.com/Joaconz/Biyu/issues/353), barra flotante), US-93 ([#354](https://github.com/Joaconz/Biyu/issues/354), Ajustes en tarjetas), US-94 ([#355](https://github.com/Joaconz/Biyu/issues/355), confirmación de borrado), US-95 ([#356](https://github.com/Joaconz/Biyu/issues/356), mismos textos y controles en Suscripciones), US-96 ([#357](https://github.com/Joaconz/Biyu/issues/357), controles de 44 px), US-97 ([#358](https://github.com/Joaconz/Biyu/issues/358), esqueletos y transiciones), US-98 ([#359](https://github.com/Joaconz/Biyu/issues/359), baldosas legibles), US-99 ([#360](https://github.com/Joaconz/Biyu/issues/360), separador de miles al escribir el monto) y US-100 ([#361](https://github.com/Joaconz/Biyu/issues/361), sugerir personas ya cargadas) · historias nuevas de lo implementado: US-102 ([#410](https://github.com/Joaconz/Biyu/issues/410), rebranding y tema), US-103 ([#411](https://github.com/Joaconz/Biyu/issues/411), dona y tendencias), US-104 ([#412](https://github.com/Joaconz/Biyu/issues/412), gráficos de Suscripciones) y US-105 ([#413](https://github.com/Joaconz/Biyu/issues/413), categorías con ícono), más US-101 ([#371](https://github.com/Joaconz/Biyu/issues/371), qué entra en el balance) |
| Calidad V3 | [#326](https://github.com/Joaconz/Biyu/issues/326) | V3 | Casos de V3 ([#338](https://github.com/Joaconz/Biyu/issues/338)), selección de regresión ([#339](https://github.com/Joaconz/Biyu/issues/339)), ejecución y confirmación ([#340](https://github.com/Joaconz/Biyu/issues/340)), reporte final ([#341](https://github.com/Joaconz/Biyu/issues/341), [`entrega-3/07-reporte-final.md`](../entrega-3/07-reporte-final.md)), post-mortem ([#342](https://github.com/Joaconz/Biyu/issues/342), [`entrega-3/06-analisis-y-post-mortem.md`](../entrega-3/06-analisis-y-post-mortem.md)), presentación ([#343](https://github.com/Joaconz/Biyu/issues/343), [`entrega-3/09-presentacion-keynote.html`](../entrega-3/09-presentacion-keynote.html)) · DEF-030 a DEF-037 ([#344](https://github.com/Joaconz/Biyu/issues/344) a [#351](https://github.com/Joaconz/Biyu/issues/351)) |

## Casos de V3: historia → casos

Todo (casos de V1 a V3, historias, defectos y resultados) está también en un solo Excel con IDs enlazados: [`entrega-3/Biyu-Planilla-Unica.xlsx`](../entrega-3/Biyu-Planilla-Unica.xlsx).

Catálogo en [`entrega-3/01-especificacion-casos-v3.md`](../entrega-3/01-especificacion-casos-v3.md) (184 casos, planilla `.xlsx` generada desde `entrega-3/casos/`). Todas las historias de UX implementadas tienen casos.

| Historia | Casos |
|---|---|
| US-80 · Importar una compra empezada | CP-IMP-042 a CP-IMP-052 |
| US-81 · Guía de importación | CP-IMP-053 a CP-IMP-058 |
| US-82 · Compartir con varias personas | CP-DEU-085 a CP-DEU-095 |
| US-83 · Deudas sueltas en el gasto neto (casos reescritos por ADR-053) | CP-DAS-012 a CP-DAS-020 |
| US-84 · Editar un movimiento | CP-REG-017 a CP-REG-040 |
| US-85 · Eliminar definitivamente un movimiento | CP-REG-041 a CP-REG-046 |
| US-86 · Editar una deuda | CP-DEU-078 a CP-DEU-084 |
| US-87 · Eliminar una deuda | CP-DEU-062 a CP-DEU-068 |
| US-88 · Eliminar una suscripción | CP-SUS-049 a CP-SUS-055 |
| US-89 · Borrar una categoría | CP-CFG-016 a CP-CFG-022 |
| US-90 · Reactivar una cuenta | CP-CFG-023 a CP-CFG-026 |
| US-91 · Deudas agrupadas por persona | CP-DEU-073 a CP-DEU-077 |
| US-92 · Barra inferior flotante | CP-NAV-026 a CP-NAV-032 |
| US-93 · Ajustes en tarjetas | CP-CFG-027 a CP-CFG-030 |
| US-94 · Confirmación de borrado | CP-REG-047 a CP-REG-049 |
| US-97 · Esqueletos y transiciones | CP-NAV-033 a CP-NAV-037 |
| US-98 · Categorías y cuentas legibles | CP-REG-050 a CP-REG-052 |
| US-102 · Rebranding y tema | CP-CFG-031 a CP-CFG-034 y CP-DAS-021 |
| US-103 · Dona y tendencias | CP-DAS-022 a CP-DAS-026 |
| US-104 · Gráficos de Suscripciones | CP-SUS-057 a CP-SUS-061 |
| US-105 · Categorías con ícono | CP-CFG-035 a CP-CFG-039 |
| US-101 · Qué entra en el número del Resumen | CP-DAS-027 a CP-DAS-032 y CP-CFG-040 a CP-CFG-041 |
| ADR-045 · Suscripciones por cobrar en el Resumen | CP-SUS-062 a CP-SUS-066 |
| US-53 · Franja de la puesta al día (CA-4) | CP-SUS-067 a CP-SUS-068 |
| US-68 · Configuración inicial | CP-ACC-013 a CP-ACC-016 |

## Huecos conocidos

- Catálogo de V1 diseñado en `10-catalogo-casos-v1.md` (68 casos, revisado por `spec-critic`,
  [#74](https://github.com/Joaconz/Biyu/issues/74)). La primera pasada ejecutó los 37 casos `Alta`
  ([#75](https://github.com/Joaconz/Biyu/issues/75), reporte en `11-reporte-ejecucion-v1.md`) y
  cargó 16 defectos ([#76](https://github.com/Joaconz/Biyu/issues/76)); el más grave, DEF-004
  (Crítica, [#145](https://github.com/Joaconz/Biyu/issues/145)), está corregido en
  [#162](https://github.com/Joaconz/Biyu/pull/162) y confirmado. La Entrega 1 ejecutó el catálogo
  completo, más 6 casos nuevos (74 en total), incluido CP-REG-013 con reloj simulado:
  **V1 cumple sus criterios de salida** (`entrega-1/05-reporte-de-ejecucion.md` §6).
- US-68 ([#159](https://github.com/Joaconz/Biyu/issues/159)) está implementada (ADR-025) y sus casos son
  CP-ACC-013 a CP-ACC-016 (`entrega-3/casos/us-68-configuracion-inicial.md`), automatizados en `e2e/setup.spec.ts`.
- Los casos de V1 CP-DAS-006 y CP-DAS-007 (ingresos y balance) miden la tarjeta de Balance que ADR-053 quitó: quedan
  desactualizados (llevan el aviso en `10-catalogo-casos-v1.md`) y no están en la regresión. Los de US-83 se reescribieron.
- Historias 34 a 41 (deudas) sin issue propio hasta el sprint de V2. Las de suscripciones (52 a 63 y 75)
  ya tienen issue (#210 a #222) y están implementadas; sus casos `CP-SUS-nnn` se diseñan aparte.
