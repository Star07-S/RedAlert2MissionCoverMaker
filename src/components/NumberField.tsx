import { useEffect, useRef, useState } from 'react'

interface NumberFieldProps {
  label: string
  value: number
  onCommit: (value: number) => void
  min?: number
  max?: number
  step?: number
  precision?: number
  suffix?: string
  disabled?: boolean
  testId?: string
  title?: string
}

function formatNumber(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '0'
  const text = value.toFixed(precision)
  return precision > 0 ? text.replace(/\.?0+$/, '') : text
}

export function NumberField({
  label,
  value,
  onCommit,
  min,
  max,
  step = 1,
  precision = 2,
  suffix,
  disabled,
  testId,
  title
}: NumberFieldProps): React.JSX.Element {
  const [text, setText] = useState(() => formatNumber(value, precision))
  const [invalid, setInvalid] = useState(false)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(formatNumber(value, precision))
  }, [value, precision])

  const commit = (): void => {
    const parsed = Number(text)
    if (text.trim() === '' || !Number.isFinite(parsed)) {
      setInvalid(true)
      setText(formatNumber(value, precision))
      return
    }
    let next = parsed
    if (min !== undefined && next < min) next = min
    if (max !== undefined && next > max) next = max
    setInvalid(false)
    setText(formatNumber(next, precision))
    if (next !== value) onCommit(next)
  }

  return (
    <label className={`field${invalid ? ' field-invalid' : ''}`} title={title}>
      <span className="field-label">{label}</span>
      <span className="field-control">
        <input
          className="field-input"
          type="number"
          inputMode="decimal"
          value={text}
          step={step}
          disabled={disabled}
          data-testid={testId}
          aria-label={label}
          onFocus={() => {
            focused.current = true
          }}
          onChange={(event) => {
            setText(event.target.value)
            setInvalid(false)
          }}
          onBlur={() => {
            focused.current = false
            commit()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            } else if (event.key === 'Escape') {
              setText(formatNumber(value, precision))
              setInvalid(false)
              focused.current = false
              event.currentTarget.blur()
            }
          }}
        />
        {suffix ? <span className="field-suffix">{suffix}</span> : null}
      </span>
    </label>
  )
}
