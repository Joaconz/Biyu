import { fromDbDate, formatPeriod, type Period } from './period'
import { type BalanceOptions, type BalanceParts, computeNetSpent, DEFAULT_BALANCE_OPTIONS } from './balance'
import { argentinaDateOf } from './debts'
import { Decimal, parseMoney, prorate } from './money'

// Filas como las entrega src/lib/dashboard.ts: los montos son string porque se piden con ::text (C2).
export interface SummaryEntry {
  period: string // YYYY-MM-01
  installment_number: number
  amount?: string // en la moneda de la transacción (numeric(14,2))
  amount_ars: string
  transaction: {
    id: string
    type: 'expense' | 'income'
    currency?: 'ARS' | 'USD'
    category_id: string | null
    account_id: string
    first_period: string
    deleted_at: string | null
    category?: {
      id: string
      name: string
      color: string | null
      archived_at: string | null
    } | null
    account?: {
      id: string
      name: string
      type: string
      archived_at: string | null
    } | null
  }
}

/** Una deuda para el neto de reembolsos (US-30), con lo que hace falta de su gasto de origen. */
export interface SummaryDebt {
  transaction_id: string | null
  direction: 'owed_to_me' | 'i_owe'
  amount_ars: string
  transaction_first_period: string | null
  /** Cuotas del gasto de origen: la deuda se reparte entre ellas (ADR-056). null si la deuda es suelta. */
  transaction_installments_count: number | null
  /** Baja lógica del gasto de origen; null si está vigente o si la deuda es suelta. */
  transaction_deleted_at: string | null
}

/** Una deuda suelta (sin gasto de origen) para el movimiento de las deudas sueltas (US-83, ADR-041). */
export interface LooseDebt {
  direction: 'owed_to_me' | 'i_owe'
  /** Pesos congelados al crear la deuda (C5); texto porque PostgREST manda numeric como número (C2). */
  amount_ars: string
  incurred_on: string // YYYY-MM-DD
  status: 'pending' | 'settled'
  settled_at: string | null // timestamptz
}

export interface CategoryExpenseSummary {
  id: string
  name: string
  color: string | null
  isArchived: boolean
  amount: Decimal
  percentage: number // 0..100
}

export interface AccountExpenseSummary {
  id: string
  name: string
  type: string
  isArchived: boolean
  amount: Decimal
  percentage: number // 0..100
}

export interface MonthlySummary {
  expenses: Decimal
  expensesUsd: Decimal // subtotal en USD de las imputaciones en dólares (US-24)
  income: Decimal
  /**
   * Lo gastado más o menos lo que el usuario eligió incluir (US-83, US-101, ADR-053), sin las suscripciones
   * por cobrar: esas se suman en la pantalla con `computeNetSpent(balanceParts, …)`, porque viven en otra carga.
   */
  netSpent: Decimal
  /** Las partes del gasto neto, para recalcularlo con las suscripciones por cobrar. */
  balanceParts: BalanceParts
  /** El movimiento de las deudas sueltas: con signo, negativo si salió más plata de la que entró. */
  looseDebtMovement: Decimal
  /** Si el período tiene al menos un evento de una deuda suelta y el usuario las incluye: si no, la línea no se muestra. */
  hasLooseDebtEvents: boolean
  /** Si el período tiene algún evento de una deuda suelta, se incluyan o no (ADR-053: la línea «fuera del número»). */
  looseDebtActivity: boolean
  inheritedInstallments: Decimal // cuotas con installment_number > 1
  /** Total gastado menos las deudas que cuentan para el neto (US-30); puede ser negativo. */
  netOfReimbursements: Decimal
  /** Si alguna deuda cuenta para el neto del período: sin ninguna, la fila no se muestra (US-30 CA-7). */
  hasReimbursements: boolean
  byCategory: Map<string | null, Decimal>
  byAccount: Map<string, Decimal>
  categoryExpenses: CategoryExpenseSummary[]
  accountExpenses: AccountExpenseSummary[]
  hasData: boolean
}

const add = <K,>(map: Map<K, Decimal>, key: K, value: Decimal) =>
  map.set(key, (map.get(key) ?? new Decimal(0)).plus(value))

export function computeMonthlySummary(
  entries: SummaryEntry[],
  debts: SummaryDebt[],
  period: Period,
  looseDebts: readonly LooseDebt[] = [],
  options: BalanceOptions = DEFAULT_BALANCE_OPTIONS,
): MonthlySummary {
  const key = `${formatPeriod(period)}-01`
  let expenses = new Decimal(0)
  let expensesUsd = new Decimal(0)
  let income = new Decimal(0)
  let inherited = new Decimal(0)
  const byCategory = new Map<string | null, Decimal>()
  const byAccount = new Map<string, Decimal>()
  let hasData = false

  const categoryMap = new Map<
    string,
    {
      name: string
      color: string | null
      isArchived: boolean
      amount: Decimal
    }
  >()

  const accountMap = new Map<
    string,
    {
      name: string
      type: string
      isArchived: boolean
      amount: Decimal
    }
  >()

  for (const e of entries) {
    if (e.period !== key || e.transaction.deleted_at) continue // I10
    hasData = true
    const amount = parseMoney(e.amount_ars)
    if (e.transaction.type === 'income') {
      income = income.plus(amount)
      continue
    }
    expenses = expenses.plus(amount)
    // Sin el monto en su moneda no se suma: amount_ars son pesos y no dólares.
    if (e.transaction.currency === 'USD' && e.amount !== undefined) {
      expensesUsd = expensesUsd.plus(parseMoney(e.amount))
    }
    if (e.installment_number > 1) inherited = inherited.plus(amount)
    add(byCategory, e.transaction.category_id, amount)
    add(byAccount, e.transaction.account_id, amount)

    if (e.transaction.category_id) {
      const catId = e.transaction.category_id
      const existing = categoryMap.get(catId)
      if (existing) {
        existing.amount = existing.amount.plus(amount)
      } else {
        categoryMap.set(catId, {
          name: e.transaction.category?.name ?? 'Sin categoría',
          color: e.transaction.category?.color ?? null,
          isArchived: Boolean(e.transaction.category?.archived_at),
          amount,
        })
      }
    }

    if (e.transaction.account_id) {
      const accId = e.transaction.account_id
      const existing = accountMap.get(accId)
      if (existing) {
        existing.amount = existing.amount.plus(amount)
      } else {
        accountMap.set(accId, {
          name: e.transaction.account?.name ?? 'Cuenta',
          type: e.transaction.account?.type ?? 'other',
          isArchived: Boolean(e.transaction.account?.archived_at),
          amount,
        })
      }
    }
  }

  // Ordenadas de mayor a menor para identificar dónde se concentra el gasto (US-27), con el
  // desempate de US-72 para que la torta y la lista tengan siempre el mismo orden.
  const categoryExpenses: CategoryExpenseSummary[] = Array.from(categoryMap.entries())
    .map(([id, info]) => ({
      id,
      name: info.name,
      color: info.color,
      isArchived: info.isArchived,
      amount: info.amount,
      percentage: percentageOf(info.amount, expenses).toNumber(),
    }))
    .sort(compareCategoryExpenses)

  // Ordenadas de mayor a menor para identificar el gasto por cuenta (US-28)
  const accountExpenses: AccountExpenseSummary[] = Array.from(accountMap.entries())
    .map(([id, info]) => {
      const percentage = percentageOf(info.amount, expenses).toNumber()
      return {
        id,
        name: info.name,
        type: info.type,
        isArchived: info.isArchived,
        amount: info.amount,
        percentage,
      }
    })
    .sort((a, b) => b.amount.comparedTo(a.amount))

  // La deuda se reparte entre las cuotas del gasto, igual que sus imputaciones (04-data-model, consulta 6, ADR-056).
  const shares = debts.map((d) => reimbursementShare(d, period)).filter((s): s is Decimal => s !== null)
  const reimbursed = shares.reduce((acc, s) => acc.plus(s), new Decimal(0))

  const loose = looseDebtMovement(looseDebts, period)
  const balanceParts: BalanceParts = {
    income,
    expenses,
    looseDebtMovement: loose.movement,
    reimbursed,
    pendingSubscriptions: new Decimal(0),
  }
  const includesLoose = options.looseDebts && loose.hasEvents

  return {
    expenses,
    expensesUsd,
    income,
    netSpent: computeNetSpent(balanceParts, options),
    balanceParts,
    looseDebtMovement: loose.movement,
    hasLooseDebtEvents: includesLoose,
    looseDebtActivity: loose.hasEvents,
    inheritedInstallments: inherited,
    netOfReimbursements: expenses.minus(reimbursed),
    hasReimbursements: shares.length > 0,
    byCategory,
    byAccount,
    categoryExpenses,
    accountExpenses,
    // Un mes solo con eventos de deudas sueltas no es un mes vacío (US-83, ADR-041 §6).
    hasData: hasData || includesLoose,
  }
}

/**
 * Movimiento de las deudas sueltas en un período (US-83, ADR-041 §2): cada evento suma su `amount_ars`
 * en el período del día en que pasó, en hora de Argentina (ADR-021).
 *
 * - Alta, el día `incurred_on`: "me deben" resta (presté, salió plata) y "debo" suma (entró plata).
 * - Saldada, el día de `settled_at`: "me deben" suma (me devolvieron) y "debo" resta (devolví).
 *
 * Reabrir deja `settled_at` en nulo, así que el evento "saldada" desaparece solo. Las deudas vinculadas
 * a un gasto no entran: ya cuentan en gastos y en el neto de reembolsos (ADR-041 §4).
 */
export function looseDebtMovement(
  debts: readonly LooseDebt[],
  period: Period,
): { movement: Decimal; hasEvents: boolean } {
  const month = formatPeriod(period) // "YYYY-MM"
  let movement = new Decimal(0)
  let hasEvents = false
  for (const debt of debts) {
    const amount = parseMoney(debt.amount_ars)
    const sign = debt.direction === 'owed_to_me' ? -1 : 1
    if (debt.incurred_on.startsWith(month)) {
      movement = movement.plus(amount.times(sign))
      hasEvents = true
    }
    if (debt.status === 'settled' && debt.settled_at && argentinaDateOf(debt.settled_at).startsWith(month)) {
      movement = movement.plus(amount.times(-sign))
      hasEvents = true
    }
  }
  return { movement, hasEvents }
}

/**
 * Porcentaje de un monto sobre el total gastado del período: 1 decimal con ROUND_HALF_UP (31,25 →
 * 31,3). Con total en cero da 0. No se ajusta para que la suma dé 100 (reglas comunes de US-72/73).
 */
export function percentageOf(amount: Decimal, total: Decimal): Decimal {
  if (total.isZero()) return new Decimal(0)
  return amount.dividedBy(total).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
}

// Orden alfabético español sin distinguir mayúsculas (sí los acentos).
const CATEGORY_NAME_COLLATOR = new Intl.Collator('es', { sensitivity: 'accent' })

/**
 * Orden de las categorías del Resumen (US-27, US-72): monto de mayor a menor; a igual monto, nombre
 * alfabético; a igual nombre, la activa primero y entre archivadas la de id menor.
 */
export function compareCategoryExpenses(
  a: Pick<CategoryExpenseSummary, 'id' | 'name' | 'isArchived' | 'amount'>,
  b: Pick<CategoryExpenseSummary, 'id' | 'name' | 'isArchived' | 'amount'>,
): number {
  return (
    b.amount.comparedTo(a.amount) ||
    CATEGORY_NAME_COLLATOR.compare(a.name, b.name) ||
    Number(a.isArchived) - Number(b.isArchived) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

/**
 * Cuánto resta una deuda en el neto de reembolsos del período (US-30, ADR-037 §4, ADR-056), o null si no
 * cuenta. Cuenta la deuda a favor, pendiente o saldada, vinculada a un gasto sin baja lógica, en cada mes
 * en que ese gasto tiene una cuota: resta la parte de esa cuota, con el reparto de las imputaciones
 * (base truncada y la última absorbe el resto, C3), así que entre todas las cuotas suman la deuda
 * entera. Las sueltas y las `i_owe` no cuentan (ADR-006).
 */
export function reimbursementShare(d: SummaryDebt, period: Period): Decimal | null {
  if (d.direction !== 'owed_to_me' || d.transaction_id === null || d.transaction_deleted_at !== null) return null
  if (d.transaction_first_period === null) return null
  const count = d.transaction_installments_count ?? 1
  const first = fromDbDate(d.transaction_first_period)
  const index = period.year * 12 + period.month - (first.year * 12 + first.month)
  if (index < 0 || index >= count) return null
  return prorate(parseMoney(d.amount_ars), count)[index]
}

/**
 * Determina si el resumen mensual tiene datos registrados (US-33).
 */
export function hasMonthlyData(summary: MonthlySummary): boolean {
  return summary.hasData
}

export interface ConsistencyTransaction {
  occurred_on: string // YYYY-MM-DD
  deleted_at: string | null
}

/**
 * Cuenta cuántos días distintos del período tienen al menos una transacción no borrada (US-32, FR-20).
 * Parte de transactions (occurred_on), no de ledger_entries (04-data-model, consulta 7).
 */
export function countDaysWithTransactions(
  transactions: ConsistencyTransaction[],
  period: Period,
): number {
  const prefix = formatPeriod(period) // "YYYY-MM"
  const distinctDays = new Set<string>()

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue // I10: filtra borradas
    const day = tx.occurred_on.slice(0, 10)
    if (!day.startsWith(prefix)) continue // Solo transacciones del período consultado

    distinctDays.add(day)
  }

  return distinctDays.size
}

/** Porcentaje del desglose con coma decimal y siempre un decimal (es-AR): "54,4 %", "10,0 %". */
export function formatPercentage(value: number | Decimal): string {
  return `${value.toFixed(1).replace('.', ',')} %`
}
