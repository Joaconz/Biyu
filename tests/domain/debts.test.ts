import { describe, expect, it } from 'vitest'
import {
  argentinaDateOf,
  debtDeletionEffect,
  debtDeletionSummary,
  debtNetText,
  debtOriginText,
  debtRowText,
  debtTotals,
  debtUpdateErrorReason,
  debtDue,
  nextDuePeriod,
  pendingAmount,
  pendingAmountArs,
  isStaleDebtError,
  reopenedNoticeText,
  settledNoticeText,
  debtsForFilter,
  emptyDebtsMessage,
  groupCountText,
  groupDebtsByPerson,
  groupNetText,
  parseDebtDirectionFilter,
  parseDebtStatusFilter,
  personKey,
  type DebtRecord,
} from '@/domain/debts'
import { Decimal } from '@/domain/money'

// Sin `installments`, la deuda tiene una sola cuota por el total, paga si la deuda está saldada (ADR-057), con el
// vencimiento de `due` si se da.
const debt = ({ due, ...over }: Partial<DebtRecord> & { due?: string }): DebtRecord => {
  const base = baseDebt(over)
  return {
    ...base,
    installments: over.installments ?? [
      {
        number: 1,
        amount: base.amount,
        amountArs: base.amountArs,
        duePeriod: due ?? null,
        paidAt: base.status === 'settled' ? (base.settledAt ?? '2026-10-01T12:00:00+00:00') : null,
      },
    ],
  }
}

const baseDebt = (over: Partial<DebtRecord>): DebtRecord => ({
  id: 'd',
  person: 'Sofía',
  direction: 'owed_to_me',
  amount: '60000.00',
  amountArs: '60000.00',
  currency: 'ARS',
  incurredOn: '2026-08-15',
  notes: null,
  status: 'pending',
  settledAt: null,
  createdAt: '2026-08-15T12:00:00.000000+00:00',
  transactionId: null,
  linkedTransactionDeleted: false,
  origin: null,
  installments: [],
  ...over,
})

describe('filtro de Deudas en la URL (US-38, C11)', () => {
  it.each([
    [null, 'pending'],
    ['pending', 'pending'],
    ['settled', 'settled'],
    ['all', 'all'],
    ['xyz', 'pending'],
    ['', 'pending'],
    ['SETTLED', 'pending'],
  ] as const)('?status=%j se lee como %s (CA-1, CA-4)', (param, filter) =>
    expect(parseDebtStatusFilter(param)).toBe(filter))
})

describe('qué se lista y en qué orden (US-38)', () => {
  const pending = debt({ id: 'p', status: 'pending' })
  const settled = debt({ id: 's', status: 'settled', settledAt: '2026-08-20T15:00:00+00:00' })

  it('cada filtro muestra solo su estado; "Todas", los dos (CA-1, CA-2)', () => {
    expect(debtsForFilter([pending, settled], 'pending').map((d) => d.id)).toEqual(['p'])
    expect(debtsForFilter([pending, settled], 'settled').map((d) => d.id)).toEqual(['s'])
    expect(debtsForFilter([pending, settled], 'all').map((d) => d.id).sort()).toEqual(['p', 's'])
  })

  it('una deuda de un gasto con baja lógica no aparece; una suelta o de un gasto activo, sí (ADR-037 §4)', () => {
    const list = [
      debt({ id: 'suelta' }),
      debt({ id: 'activo', transactionId: 't1' }),
      debt({ id: 'borrado', transactionId: 't2', linkedTransactionDeleted: true }),
    ]
    for (const filter of ['pending', 'all'] as const) {
      expect(debtsForFilter(list, filter).map((d) => d.id).sort()).toEqual(['activo', 'suelta'])
    }
  })

  it('pendientes: fecha más reciente primero; a igual fecha, la cargada después (CA-5)', () => {
    const list = [
      debt({ id: 'oct-antes', incurredOn: '2026-10-01', createdAt: '2026-10-01T10:00:00.123456+00:00' }),
      debt({ id: 'ago', incurredOn: '2026-08-15', createdAt: '2026-10-02T10:00:00+00:00' }),
      debt({ id: 'oct-despues', incurredOn: '2026-10-01', createdAt: '2026-10-01T10:00:00.124+00:00' }),
    ]
    expect(debtsForFilter(list, 'pending').map((d) => d.id)).toEqual(['oct-despues', 'oct-antes', 'ago'])
    expect(debtsForFilter(list, 'all').map((d) => d.id)).toEqual(['oct-despues', 'oct-antes', 'ago'])
  })

  it('saldadas: la saldada más recientemente primero, sin importar la fecha de la deuda (CA-5)', () => {
    const list = [
      debt({ id: 'vieja-saldada-hoy', status: 'settled', incurredOn: '2026-01-10', settledAt: '2026-10-06T12:00:00+00:00' }),
      debt({ id: 'nueva-saldada-antes', status: 'settled', incurredOn: '2026-09-02', settledAt: '2026-09-10T12:00:00+00:00' }),
    ]
    expect(debtsForFilter(list, 'settled').map((d) => d.id)).toEqual(['vieja-saldada-hoy', 'nueva-saldada-antes'])
  })

  it('no modifica la lista que recibe', () => {
    const list = [debt({ id: 'a', incurredOn: '2026-01-01' }), debt({ id: 'b', incurredOn: '2026-02-01' })]
    debtsForFilter(list, 'pending')
    expect(list.map((d) => d.id)).toEqual(['a', 'b'])
  })
})

describe('textos de la fila (US-38 CA-6)', () => {
  it('deuda en pesos que te deben, pendiente, sin nota', () => {
    expect(debtRowText(debt({}))).toEqual({
      person: 'Sofía',
      direction: 'Te debe',
      amount: '$60.000,00',
      amountArs: null,
      date: '15/08/2026',
      origin: 'Deuda suelta',
      notes: null,
      status: 'Pendiente',
    })
  })
  it('deuda en US$ que debés, con nota: monto en dólares y su equivalente en pesos', () => {
    const text = debtRowText(
      debt({ direction: 'i_owe', currency: 'USD', amount: '40.00', amountArs: '50000.00', notes: 'Préstamo en efectivo' }),
    )
    expect(text).toMatchObject({ direction: 'Le debés', amount: 'US$40,00', amountArs: '≈ $50.000,00', notes: 'Préstamo en efectivo' })
  })
  it('saldada: la fecha de saldada es la de Argentina, no la de UTC', () => {
    // 01:30 UTC del 21/08 son las 22:30 del 20/08 en Argentina (UTC−3).
    expect(debtRowText(debt({ status: 'settled', settledAt: '2026-08-21T01:30:00+00:00' })).status).toBe('Saldada el 20/08/2026')
    expect(argentinaDateOf('2026-08-21T03:00:00.000001+00:00')).toBe('2026-08-21')
  })
})

describe('origen de la deuda (US-35)', () => {
  it('vinculada: categoría, total de la compra en su moneda y fecha del gasto (CA-2)', () => {
    expect(debtOriginText({ categoryName: 'Tecnología', amount: '120000.00', currency: 'ARS', occurredOn: '2026-08-15' })).toBe(
      'Gasto compartido: Tecnología, $120.000,00 del 15/08/2026',
    )
    expect(debtOriginText({ categoryName: 'Viajes', amount: '100.00', currency: 'USD', occurredOn: '2026-09-01' })).toBe(
      'Gasto compartido: Viajes, US$100,00 del 01/09/2026',
    )
  })
  it('suelta (CA-2)', () => expect(debtOriginText(null)).toBe('Deuda suelta'))
  it('sin nombre de categoría (no debería pasar, I8): solo monto y fecha', () =>
    expect(debtOriginText({ categoryName: null, amount: '500.00', currency: 'ARS', occurredOn: '2026-08-15' })).toBe(
      'Gasto compartido: $500,00 del 15/08/2026',
    ))
  it('la fila la incluye', () => {
    const origin = { categoryName: 'Tecnología', amount: '120000.00', currency: 'ARS' as const, occurredOn: '2026-08-15' }
    expect(debtRowText(debt({ transactionId: 't', origin })).origin).toBe('Gasto compartido: Tecnología, $120.000,00 del 15/08/2026')
  })
})

describe('estado vacío de cada filtro (US-38 CA-7)', () => {
  it.each([
    ['pending', 'No tenés deudas pendientes.', true],
    ['settled', 'Todavía no saldaste ninguna deuda.', false],
    ['all', 'No cargaste ninguna deuda todavía.', true],
  ] as const)('%s', (filter, message, offerNew) => expect(emptyDebtsMessage(filter)).toEqual({ message, offerNew }))
})

describe('totales de Deudas (US-37, ADR-037 §5)', () => {
  const sofia = debt({ id: 'sofia', amount: '60000.00', amountArs: '60000.00' })
  const juan = debt({ id: 'juan', person: 'Juan', currency: 'USD', amount: '40.00', amountArs: '50000.00' })
  const ana = debt({ id: 'ana', person: 'Ana', direction: 'i_owe', amount: '15000.00', amountArs: '15000.00' })
  const pedro = debt({
    id: 'pedro', person: 'Pedro', amount: '8000.00', amountArs: '8000.00',
    status: 'settled', settledAt: '2026-09-10T12:00:00+00:00',
  })
  const text = (debts: DebtRecord[]) => {
    const t = debtTotals(debts)
    return [t.owedToMe.toFixed(2), t.iOwe.toFixed(2), debtNetText(t.net)]
  }

  it('CA-1: suma las pendientes en pesos con el amount_ars de cada una; la saldada no suma', () =>
    expect(text([sofia, juan, ana, pedro])).toEqual(['110000.00', '15000.00', 'A tu favor $95.000,00']))

  it('CA-2: neto negativo, sin signo', () =>
    expect(text([ana, debt({ amount: '10000.00', amountArs: '10000.00' })])).toEqual(['10000.00', '15000.00', 'En contra $5.000,00']))

  it('CA-3: iguales o sin pendientes, "En cero"; sin pendientes, los dos en cero', () => {
    expect(text([ana, debt({ amount: '15000.00', amountArs: '15000.00' })])[2]).toBe('En cero')
    expect(text([])).toEqual(['0.00', '0.00', 'En cero'])
    expect(text([pedro])).toEqual(['0.00', '0.00', 'En cero'])
  })

  it('CA-6: usa el amount_ars congelado de la deuda, no un TC de referencia (C5)', () =>
    expect(debtTotals([juan]).owedToMe.toFixed(2)).toBe('50000.00'))

  it('CA-7: la deuda de un gasto eliminado no suma; la de un gasto activo, sí', () =>
    expect(text([
      debt({ id: 'activo', transactionId: 't1' }),
      debt({ id: 'borrado', transactionId: 't2', direction: 'i_owe', linkedTransactionDeleted: true }),
    ])).toEqual(['60000.00', '0.00', 'A tu favor $60.000,00']))

  it('suma sin pasar por number: centavos que en float darían 0,30000000000000004', () =>
    expect(debtTotals([debt({ amountArs: '0.10' }), debt({ amountArs: '0.20' })]).owedToMe.toFixed()).toBe('0.3'))

  it.each([
    ['0', 'En cero'],
    ['0.01', 'A tu favor $0,01'],
    ['-0.01', 'En contra $0,01'],
    ['-1234567.89', 'En contra $1.234.567,89'],
  ])('neto %s → %s', (net, expected) => expect(debtNetText(new Decimal(net))).toBe(expected))
})

describe('saldar una deuda (US-39)', () => {
  it('aviso de éxito con la persona', () => expect(settledNoticeText('Sofía')).toBe('Deuda con Sofía saldada'))

  it('el motivo es el mensaje de Postgres; un error de red o sin mensaje, uno genérico (CA-5)', () => {
    expect(debtUpdateErrorReason({ code: '23514', message: 'La deuda ya está saldada' })).toBe('La deuda ya está saldada')
    expect(debtUpdateErrorReason({ code: '', message: 'TypeError: Failed to fetch' })).toBe('Probá de nuevo en un momento')
    expect(debtUpdateErrorReason({ code: '23514', message: '' })).toBe('Probá de nuevo en un momento')
    expect(debtUpdateErrorReason(null)).toBe('Probá de nuevo en un momento')
  })

  it.each([
    ['La deuda ya está saldada', true],
    ['La deuda no existe', true],
    ['Probá de nuevo en un momento', false],
    ['La deuda ya está pendiente', false],
  ])('al saldar, "%s" vuelve a pedir la lista: %s', (reason, stale) =>
    expect(isStaleDebtError(reason, 'settle')).toBe(stale))
})

describe('volver a pendiente (US-40)', () => {
  it('aviso de éxito con la persona (CA-1)', () =>
    expect(reopenedNoticeText('Sofía')).toBe('La deuda con Sofía volvió a pendiente'))

  it.each([
    ['La deuda ya está pendiente', true],
    ['La deuda no existe', true],
    ['Probá de nuevo en un momento', false],
    ['La deuda ya está saldada', false],
  ])('al reabrir, "%s" vuelve a pedir la lista: %s', (reason, stale) =>
    expect(isStaleDebtError(reason, 'reopen')).toBe(stale))
})

describe('filtro por dirección (US-79)', () => {
  it.each([
    [null, 'all'],
    ['all', 'all'],
    ['owed_to_me', 'owed_to_me'],
    ['i_owe', 'i_owe'],
    ['xyz', 'all'],
    ['', 'all'],
    ['I_OWE', 'all'],
  ] as const)('?direction=%j se lee como %s (CA-1, CA-4)', (param, direction) =>
    expect(parseDebtDirectionFilter(param)).toBe(direction))

  const list = [
    debt({ id: 'sofia', direction: 'owed_to_me', incurredOn: '2026-08-15' }),
    debt({ id: 'ana', direction: 'i_owe', incurredOn: '2026-09-20' }),
    debt({ id: 'pedro', direction: 'owed_to_me', status: 'settled', settledAt: '2026-09-10T12:00:00+00:00' }),
    debt({ id: 'luis', direction: 'i_owe', status: 'settled', settledAt: '2026-09-12T12:00:00+00:00' }),
    debt({ id: 'borrada', direction: 'i_owe', transactionId: 't', linkedTransactionDeleted: true }),
  ]
  const ids = (filter: 'pending' | 'settled' | 'all', direction: 'all' | 'owed_to_me' | 'i_owe') =>
    debtsForFilter(list, filter, direction).map((d) => d.id)

  it('"Todas" muestra las dos direcciones (CA-1)', () => expect(ids('pending', 'all')).toEqual(['ana', 'sofia']))

  it('"Te deben" y "Debés" solo sacan filas; se combinan con el estado (CA-2, CA-3)', () => {
    expect(ids('pending', 'owed_to_me')).toEqual(['sofia'])
    expect(ids('pending', 'i_owe')).toEqual(['ana'])
    expect(ids('settled', 'i_owe')).toEqual(['luis'])
    expect(ids('settled', 'owed_to_me')).toEqual(['pedro'])
  })

  it('el orden es el del filtro de estado; la de un gasto eliminado tampoco aparece', () => {
    expect(ids('all', 'i_owe')).toEqual(['ana', 'luis'])
    expect(ids('settled', 'all')).toEqual(['luis', 'pedro'])
  })

  it.each([
    ['pending', 'owed_to_me', 'Nadie te debe nada por ahora.', true],
    ['pending', 'i_owe', 'No debés nada por ahora.', true],
    ['settled', 'owed_to_me', 'Todavía no te saldaron ninguna deuda.', false],
    ['settled', 'i_owe', 'Todavía no saldaste ninguna deuda tuya.', false],
    ['all', 'owed_to_me', 'No cargaste deudas a tu favor.', true],
    ['all', 'i_owe', 'No cargaste deudas que debas.', true],
    ['pending', 'all', 'No tenés deudas pendientes.', true],
    ['settled', 'all', 'Todavía no saldaste ninguna deuda.', false],
    ['all', 'all', 'No cargaste ninguna deuda todavía.', true],
  ] as const)('vacío con %s y %s: "%s", "Cargar una deuda": %s (CA-6)', (filter, direction, message, offerNew) =>
    expect(emptyDebtsMessage(filter, direction)).toEqual({ message, offerNew }))

  it('los totales no dependen del filtro de dirección (CA-7)', () => {
    const totals = debtTotals(list)
    expect([totals.owedToMe.toFixed(2), totals.iOwe.toFixed(2)]).toEqual(['60000.00', '60000.00'])
  })
})

describe('personKey (US-91 CA-1)', () => {
  it('ignora mayúsculas, tildes y espacios de más', () => {
    expect(personKey('Juan')).toBe('juan')
    expect(personKey(' juan ')).toBe('juan')
    expect(personKey('Juán')).toBe('juan')
    expect(personKey(' Juán  Pérez')).toBe(personKey('juan perez'))
  })

  it('tilde escrita como carácter aparte (NFD) = compuesta', () => {
    expect(personKey('Sofía')).toBe(personKey('Sofía'))
  })

  it('dos personas distintas no se juntan', () => {
    expect(personKey('Juan Pérez')).not.toBe(personKey('Juan'))
    expect(personKey('Ana')).not.toBe(personKey('Anna'))
  })
})

describe('groupDebtsByPerson (US-91)', () => {
  const at = (n: number) => `2026-08-0${n}T12:00:00.000000+00:00`

  it('«Juan», «juan» y «Juán» quedan en un solo grupo (CA-1); el nombre es el de la deuda más reciente', () => {
    const list = debtsForFilter(
      [
        debt({ id: 'a', person: 'Juan', incurredOn: '2026-08-01', createdAt: at(1) }),
        debt({ id: 'b', person: 'juan', incurredOn: '2026-08-02', createdAt: at(2) }),
        debt({ id: 'c', person: 'Juán', incurredOn: '2026-08-03', createdAt: at(3) }),
      ],
      'all',
    )
    const entries = groupDebtsByPerson(list)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ kind: 'group', group: { key: 'juan', name: 'Juán' } })
    expect(entries[0].kind === 'group' && entries[0].group.debts.map((d) => d.id)).toEqual(['c', 'b', 'a'])
  })

  it('una persona con una sola deuda queda como fila común; las demás, en el orden de su deuda más reciente', () => {
    const list = debtsForFilter(
      [
        debt({ id: 'a', person: 'Sofía', incurredOn: '2026-08-01', createdAt: at(1) }),
        debt({ id: 'b', person: 'Juan', incurredOn: '2026-08-05', createdAt: at(5) }),
        debt({ id: 'c', person: 'Marcos', incurredOn: '2026-08-04', createdAt: at(4) }),
        debt({ id: 'd', person: 'sofia', incurredOn: '2026-08-06', createdAt: at(6) }),
      ],
      'all',
    )
    const entries = groupDebtsByPerson(list)
    expect(entries.map((e) => (e.kind === 'debt' ? `debt:${e.debt.person}` : `group:${e.group.key}`))).toEqual([
      'group:sofia', // su deuda más reciente es la del 06/08
      'debt:Juan',
      'debt:Marcos',
    ])
  })

  it('el neto es por moneda: ARS y USD por separado, sin convertir (CA-2)', () => {
    const entries = groupDebtsByPerson([
      debt({ id: 'a', person: 'Juan', amount: '10000.00', amountArs: '10000.00' }),
      debt({ id: 'b', person: 'juan', direction: 'i_owe', amount: '4000.00', amountArs: '4000.00' }),
      debt({ id: 'c', person: 'Juán', currency: 'USD', amount: '20.00', amountArs: '29000.00', direction: 'i_owe' }),
    ])
    const group = entries[0].kind === 'group' ? entries[0].group : null
    expect(group?.nets.map((n) => [n.currency, n.net.toFixed(2)])).toEqual([
      ['ARS', '6000.00'],
      ['USD', '-20.00'],
    ])
    expect(group?.nets.map(groupNetText)).toEqual(['Te debe $6.000,00', 'Le debés US$20,00'])
  })

  it('del neto cuentan solo las pendientes; un grupo sin pendientes no tiene neto (CA-3)', () => {
    const settled = { status: 'settled' as const, settledAt: at(9) }
    const entries = groupDebtsByPerson([
      debt({ id: 'a', person: 'Juan', amount: '10000.00' }),
      debt({ id: 'b', person: 'Juan', amount: '3000.00', ...settled }),
    ])
    const mixed = entries[0].kind === 'group' ? entries[0].group : null
    expect(mixed?.nets.map((n) => n.net.toFixed(2))).toEqual(['10000.00'])
    expect(mixed && groupCountText(mixed)).toBe('2 deudas, 1 pendiente')

    const onlySettled = groupDebtsByPerson([
      debt({ id: 'c', person: 'Ana', ...settled }),
      debt({ id: 'd', person: 'ana', ...settled }),
    ])
    const group = onlySettled[0].kind === 'group' ? onlySettled[0].group : null
    expect(group?.nets).toEqual([])
    expect(group && groupCountText(group)).toBe('2 deudas, ninguna pendiente')
  })

  it('con el filtro «Saldadas» solo se agrupan las saldadas: una persona con una sola saldada es fila común (CA-3)', () => {
    const settled = { status: 'settled' as const, settledAt: at(9) }
    const all = [
      debt({ id: 'a', person: 'Juan' }),
      debt({ id: 'b', person: 'juan', ...settled }),
      debt({ id: 'c', person: 'Ana', ...settled }),
      debt({ id: 'd', person: 'ana', ...settled }),
    ]
    const entries = groupDebtsByPerson(debtsForFilter(all, 'settled'))
    expect(entries.map((e) => (e.kind === 'debt' ? `debt:${e.debt.person}` : `group:${e.group.key}`))).toEqual([
      'group:ana',
      'debt:juan',
    ])
  })

  it('un neto en cero se lee «En cero»', () => {
    const entries = groupDebtsByPerson([
      debt({ id: 'a', person: 'Juan', amount: '5000.00' }),
      debt({ id: 'b', person: 'Juan', direction: 'i_owe', amount: '5000.00' }),
    ])
    const group = entries[0].kind === 'group' ? entries[0].group : null
    expect(group && groupNetText(group.nets[0])).toBe('En cero')
  })
})

describe('eliminar una deuda (US-87)', () => {
  const lent = debt({ id: 'a', person: 'Lucas', amountArs: '20000.00', amount: '20000.00', incurredOn: '2026-10-05' })
  const owed = debt({ id: 'b', person: 'Marta', direction: 'i_owe', amountArs: '700.00', amount: '700.00', incurredOn: '2026-10-06' })
  const shared = debt({ id: 'c', transactionId: 'tx', origin: { categoryName: 'Comida', amount: '1000.00', currency: 'ARS', occurredOn: '2026-10-07' }, amountArs: '400.00', amount: '400.00' })

  it('el resumen dice persona, dirección, monto, fecha y origen', () => {
    expect(debtDeletionSummary(lent)).toEqual([
      { label: 'Persona', value: 'Lucas' },
      { label: 'Dirección', value: 'Te debe' },
      { label: 'Monto', value: '$20.000,00' },
      { label: 'Fecha', value: '05/10/2026' },
      { label: 'Origen', value: 'Deuda suelta' },
    ])
    expect(debtDeletionSummary(shared)[4].value).toBe('Gasto compartido')
  })

  it('una suelta «Me deben» baja ese total y sube el balance del mes', () => {
    const e = debtDeletionEffect(lent, [lent, owed, shared])
    expect(e.totalLabel).toBe('Me deben')
    expect(e.before.toFixed(2)).toBe('20400.00')
    expect(e.after.toFixed(2)).toBe('400.00')
    expect(e.balanceNote).toBe('El balance de octubre 2026 sube $20.000,00.')
    expect(e.keepsExpense).toBe(false)
  })

  it('una suelta «Debo» baja el balance del mes', () => {
    const e = debtDeletionEffect(owed, [lent, owed])
    expect(e.totalLabel).toBe('Debo')
    expect(e.after.toFixed(2)).toBe('0.00')
    expect(e.balanceNote).toBe('El balance de octubre 2026 baja $700,00.')
  })

  it('la de un gasto compartido no mueve el balance y deja el gasto como normal', () => {
    const e = debtDeletionEffect(shared, [lent, shared])
    expect(e.balanceNote).toBeNull()
    expect(e.keepsExpense).toBe(true)
  })
})

describe('vencimiento de una deuda (US-106, ADR-057)', () => {
  const HOY = { year: 2026, month: 12 }

  it('CA-1: «Vence en…» con un mes posterior al de hoy; sin vencimiento no muestra nada', () => {
    expect(debtDue(debt({ due: '2027-03-01' }), HOY)).toEqual({
      kind: 'upcoming', period: { year: 2027, month: 3 }, text: 'Vence en marzo 2027',
    })
    expect(debtDue(debt({}), HOY)).toBeNull()
  })

  it('«Vence este mes» con el mes de hoy', () => {
    expect(debtDue(debt({ due: '2026-12-01' }), HOY)).toMatchObject({ kind: 'this_month', text: 'Vence este mes' })
  })

  it('CA-2: una pendiente de un mes anterior está vencida; una saldada nunca', () => {
    expect(debtDue(debt({ due: '2026-11-01' }), HOY)).toMatchObject({ kind: 'overdue', text: 'Vencida: noviembre 2026' })
    expect(debtDue(debt({ due: '2026-11-01', status: 'settled', settledAt: '2026-12-01T12:00:00+00:00' }), HOY)).toBeNull()
  })

  it('cruce de año: diciembre de 2026 está vencido en enero de 2027', () => {
    expect(debtDue(debt({ due: '2026-12-01' }), { year: 2027, month: 1 })?.kind).toBe('overdue')
  })

  it('la deuda de un gasto eliminado no muestra vencimiento (ADR-037 §4)', () => {
    expect(debtDue(debt({ due: '2026-11-01', transactionId: 't', linkedTransactionDeleted: true }), HOY)).toBeNull()
  })

  it('el vencimiento es el de la primera cuota sin pagar', () => {
    const plan = debt({
      amount: '300.00', amountArs: '300.00',
      installments: [
        { number: 1, amount: '100.00', amountArs: '100.00', duePeriod: '2026-11-01', paidAt: '2026-11-05T12:00:00+00:00' },
        { number: 2, amount: '100.00', amountArs: '100.00', duePeriod: '2026-12-01', paidAt: null },
        { number: 3, amount: '100.00', amountArs: '100.00', duePeriod: '2027-01-01', paidAt: null },
      ],
    })
    expect(nextDuePeriod(plan)).toBe('2026-12-01')
    expect(debtDue(plan, HOY)?.kind).toBe('this_month')
    expect(pendingAmountArs(plan).toFixed(2)).toBe('200.00')
    expect(debtTotals([plan]).owedToMe.toFixed(2)).toBe('200.00')
  })

  it('CA-6: «Pendientes» muestra primero las que vencen, la más vieja arriba; después las demás como siempre', () => {
    const list = [
      debt({ id: 'sin-vieja', incurredOn: '2026-08-01' }),
      debt({ id: 'marzo', incurredOn: '2026-09-01', due: '2027-03-01' }),
      debt({ id: 'sin-nueva', incurredOn: '2026-10-01' }),
      debt({ id: 'vencida', incurredOn: '2026-07-01', due: '2026-10-01' }),
    ]
    expect(debtsForFilter(list, 'pending').map((d) => d.id)).toEqual(['vencida', 'marzo', 'sin-nueva', 'sin-vieja'])
  })

  it('a igual vencimiento, por fecha de la deuda como siempre', () => {
    const list = [
      debt({ id: 'ago', incurredOn: '2026-08-01', due: '2027-01-01' }),
      debt({ id: 'oct', incurredOn: '2026-10-01', due: '2027-01-01' }),
    ]
    expect(debtsForFilter(list, 'pending').map((d) => d.id)).toEqual(['oct', 'ago'])
  })

  it('«Todas» no cambia su orden por el vencimiento', () => {
    const list = [debt({ id: 'con', incurredOn: '2026-08-01', due: '2026-09-01' }), debt({ id: 'sin', incurredOn: '2026-10-01' })]
    expect(debtsForFilter(list, 'all').map((d) => d.id)).toEqual(['sin', 'con'])
  })
})

describe('lo que falta pagar con cuotas pagas (ADR-057 §9)', () => {
  it('el neto de una persona (US-91) cuenta solo las cuotas sin pagar, en la moneda de la deuda', () => {
    const plan = debt({
      id: 'plan', person: 'Juan', currency: 'USD', amount: '30.00', amountArs: '36000.00',
      installments: [
        { number: 1, amount: '10.00', amountArs: '12000.00', duePeriod: '2026-11-01', paidAt: '2026-11-03T12:00:00+00:00' },
        { number: 2, amount: '10.00', amountArs: '12000.00', duePeriod: '2026-12-01', paidAt: null },
        { number: 3, amount: '10.00', amountArs: '12000.00', duePeriod: '2027-01-01', paidAt: null },
      ],
    })
    expect(pendingAmount(plan).toFixed(2)).toBe('20.00')
    const [entry] = groupDebtsByPerson([plan, debt({ id: 'otra', person: 'juan', amount: '5000.00', amountArs: '5000.00' })])
    expect(entry.kind === 'group' && entry.group.nets.map((n) => `${n.currency} ${n.net.toFixed(2)}`)).toEqual(['ARS 5000.00', 'USD 20.00'])
  })
})
