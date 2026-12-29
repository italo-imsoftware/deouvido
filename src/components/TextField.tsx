import { useId, type InputHTMLAttributes } from 'react'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'type'> {
  label: string
  /** Explicação abaixo do campo. */
  hint?: string
  /** Campo de endereço: teclado de link no celular, sem maiúscula nem correção automática. */
  link?: boolean
}

/** Campo de texto com rótulo. Usado só fora dos exercícios: neles não se digita (SPEC, seção 1). */
export function TextField({ label, hint, link = false, id, ...input }: TextFieldProps) {
  const generated = useId()
  const fieldId = id ?? generated
  const hintId = `${fieldId}-hint`
  return (
    <div className="field">
      <label className="field__label" htmlFor={fieldId}>
        {label}
      </label>
      <input
        className="input"
        type="text"
        id={fieldId}
        aria-describedby={hint ? hintId : undefined}
        {...(link ? { inputMode: 'url', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } : {})}
        {...input}
      />
      {hint && (
        <span className="muted small" id={hintId}>
          {hint}
        </span>
      )}
    </div>
  )
}
