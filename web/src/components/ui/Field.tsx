import { useId, type InputHTMLAttributes } from 'react';
import s from './Field.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string; prefix?: string };

/** A labelled input with its error under it (read by screen readers through aria-describedby). */
export function Field({ label, error, hint, prefix, id, ...rest }: Props) {
  const auto = useId();
  const inputId = id || auto;
  const noteId = `${inputId}-note`;
  return (
    <div className={s.field}>
      <label htmlFor={inputId} className={s.label}>{label}</label>
      <div className={`${s.box} ${error ? s.invalid : ''}`}>
        {prefix && <span className={s.prefix}>{prefix}</span>}
        <input id={inputId} className={s.input} aria-invalid={Boolean(error) || undefined} aria-describedby={error || hint ? noteId : undefined} {...rest} />
      </div>
      {(error || hint) && <p id={noteId} className={error ? s.error : s.hint}>{error || hint}</p>}
    </div>
  );
}
