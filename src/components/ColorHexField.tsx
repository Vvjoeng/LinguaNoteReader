import { useEffect, useState } from 'react'

type ColorHexFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  colorPickerLabel?: string
  hexValueLabel?: string
  invalidMessage?: string
}

export function normalizeHexColor(value: string) {
  const trimmed = value.trim()
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  return /^#[0-9a-fA-F]{6}$/.test(withHash) ? withHash.toUpperCase() : undefined
}

export function ColorHexField({
  label,
  value,
  onChange,
  colorPickerLabel = 'color picker',
  hexValueLabel = 'hex value',
  invalidMessage = '请输入 6 位色号，例如 #F0D2D3。',
}: ColorHexFieldProps) {
  const [textValue, setTextValue] = useState(value.toUpperCase())

  useEffect(() => {
    setTextValue(value.toUpperCase())
  }, [value])

  const normalized = normalizeHexColor(textValue)
  const isInvalid = textValue.trim().length > 0 && !normalized

  return (
    <label className="color-hex-field">
      <span>{label}</span>
      <div>
        <input aria-label={`${label} ${colorPickerLabel}`} type="color" value={normalizeHexColor(value) || '#000000'} onChange={(event) => onChange(event.target.value.toUpperCase())} />
        <input
          aria-label={`${label} ${hexValueLabel}`}
          className={isInvalid ? 'invalid' : undefined}
          value={textValue}
          onBlur={() => normalized ? setTextValue(normalized) : setTextValue(value.toUpperCase())}
          onChange={(event) => {
            const nextText = event.target.value
            setTextValue(nextText)
            const nextColor = normalizeHexColor(nextText)
            if (nextColor) onChange(nextColor)
          }}
          placeholder="#F0D2D3"
        />
      </div>
      {isInvalid && <small>{invalidMessage}</small>}
    </label>
  )
}
