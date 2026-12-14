import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MAX_DUE_MONTHS_AHEAD } from '@/domain/debtDraft'
import { addMonths, formatPeriod, tryPeriodOf } from '@/domain/period'

/**
 * «Vence en (opcional)» de una deuda (US-106, ADR-057 §5): un mes, con «Sin vencimiento» para sacarlo. Los
 * límites del control son los de la base (desde el mes de la deuda hasta 60 meses después); el error lo
 * calcula `dueMonthError` y lo revalida Postgres (C6). Lo usan «Nueva deuda» y «Editar deuda».
 */
export function DueMonthField({
  prefix,
  value,
  incurredOn,
  error,
  onChange,
  onBlur,
}: {
  /** `debt-form` en «Nueva deuda», `edit-debt` en «Editar deuda»: ids y `data-testid` de cada pantalla. */
  prefix: 'debt-form' | 'edit-debt'
  value: string
  incurredOn: string
  error?: string
  onChange: (dueMonth: string) => void
  onBlur?: () => void
}) {
  const first = tryPeriodOf(incurredOn)
  return (
    <div className="grid gap-2">
      <Label htmlFor={`${prefix}-due`}>Vence en (opcional)</Label>
      <div className="flex gap-2">
        <Input
          id={`${prefix}-due`}
          data-testid={`${prefix}-due`}
          type="month"
          className="tabular"
          min={first ? formatPeriod(first) : undefined}
          max={first ? formatPeriod(addMonths(first, MAX_DUE_MONTHS_AHEAD)) : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${prefix}-due-error` : `${prefix}-due-help`}
        />
        <Button
          type="button"
          variant="outline"
          data-testid={`${prefix}-due-clear`}
          onClick={() => onChange('')}
          disabled={!value}
        >
          Sin vencimiento
        </Button>
      </div>
      {error ? (
        <p id={`${prefix}-due-error`} data-testid={`${prefix}-due-error`} role="alert" className="text-footnote text-destructive">
          {error}
        </p>
      ) : (
        <p id={`${prefix}-due-help`} className="text-footnote text-muted-foreground">
          El mes en que hay que pagarla o cobrarla.
        </p>
      )}
    </div>
  )
}
