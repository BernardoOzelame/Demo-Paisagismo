import { forwardRef, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

function normalizeNumericInput(value, allowNegative = false) {
  const text = String(value ?? '').trim()
  if (!text) return ''

  const hasNegative = allowNegative && text.startsWith('-')
  const cleaned = text.replace(/[^\d.,-]/g, '')
  const withoutSign = cleaned.replace(/-/g, '')

  let integerPart = withoutSign
  let decimalPart = ''

  if (withoutSign.includes(',')) {
    const parts = withoutSign.split(',')
    integerPart = parts.shift() ?? ''
    decimalPart = parts.join('')
  } else {
    integerPart = withoutSign.replace(/\./g, '')
  }

  integerPart = integerPart.replace(/\D/g, '')
  decimalPart = decimalPart.replace(/\D/g, '')

  if (!integerPart && decimalPart) {
    integerPart = '0'
  }

  let normalized = integerPart
  if (decimalPart) normalized += `.${decimalPart}`
  if (hasNegative && normalized) normalized = `-${normalized}`

  return normalized
}

function formatNumericValue(value, decimals, fixedDecimals) {
  const text = String(value ?? '').trim()
  if (!text) return ''

  const normalized = text.replace(/,/g, '.')
  const numeric = Number(normalized)
  if (!Number.isFinite(numeric)) return ''

  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: fixedDecimals ? decimals : 0,
    maximumFractionDigits: decimals,
  }).format(numeric)
}

export const NumberInput = forwardRef(({
  value,
  onValueChange,
  decimals = 2,
  fixedDecimals = false,
  allowNegative = false,
  prefix,
  className,
  wrapperClassName,
  onFocus,
  onBlur,
  ...props
}, ref) => {
  const [focused, setFocused] = useState(false)
  const [displayValue, setDisplayValue] = useState(() => formatNumericValue(value, decimals, fixedDecimals))

  useEffect(() => {
    if (!focused) {
      setDisplayValue(formatNumericValue(value, decimals, fixedDecimals))
    }
  }, [value, decimals, fixedDecimals, focused])

  function handleFocus(event) {
    setFocused(true)
    setDisplayValue(String(value ?? ''))
    onFocus?.(event)
  }

  function handleChange(event) {
    const raw = event.target.value
    setDisplayValue(raw)
    onValueChange?.(normalizeNumericInput(raw, allowNegative))
  }

  function handleBlur(event) {
    setFocused(false)
    setDisplayValue(formatNumericValue(value, decimals, fixedDecimals))
    onBlur?.(event)
  }

  return (
    <div className={cn('relative', wrapperClassName)}>
      {prefix && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {prefix}
        </span>
      )}
      <Input
        ref={ref}
        type="text"
        inputMode={decimals === 0 ? 'numeric' : 'decimal'}
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(prefix && 'pl-8', className)}
        {...props}
      />
    </div>
  )
})

NumberInput.displayName = 'NumberInput'