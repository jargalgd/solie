import { Children, isValidElement, useId, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import Dropdown, { type DropdownOption } from './Dropdown';
import s from './Form.module.css';

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  label: string;
  error?: string;
  hint?: string;
  hideLabel?: boolean;
  onChange?: (e: { target: { value: string } }) => void;
};

const textOf = (node: ReactNode): string => Children.toArray(node).map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : '')).join('');

/** <option> and <optgroup> children → the drop-down's rows, a group's name kept on each of its rows */
function optionsOf(children: ReactNode, group?: string): DropdownOption[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    const props = child.props as { value?: string | number; label?: string; children?: ReactNode };
    if (child.type === 'optgroup') return optionsOf(props.children, props.label);
    if (child.type === 'option') return [{ value: String(props.value ?? textOf(props.children)), label: textOf(props.children), group }];
    return [];
  });
}

/**
 * A labelled pick-one list, its error under it. Takes <option>/<optgroup> children like a native select but draws
 * the site's own list (Dropdown): the browser's cannot be styled. onChange gets `{ target: { value } }`.
 */
export function Select({ label, error, hint, hideLabel, value, disabled, onChange, children }: SelectProps) {
  return (
    <Dropdown
      label={label}
      hideLabel={hideLabel}
      value={String(value ?? '')}
      options={optionsOf(children)}
      onChange={(v) => onChange?.({ target: { value: v } })}
      disabled={disabled}
      error={error}
      hint={hint}
    />
  );
}

type AreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string };

export function TextArea({ label, error, hint, id, ...rest }: AreaProps) {
  const auto = useId();
  const areaId = id || auto;
  const noteId = `${areaId}-note`;
  return (
    <div className={s.field}>
      <label htmlFor={areaId} className={s.label}>{label}</label>
      <textarea id={areaId} className={`${s.textarea} ${error ? s.invalid : ''}`} aria-invalid={Boolean(error) || undefined} aria-describedby={error || hint ? noteId : undefined} {...rest} />
      {(error || hint) && <p id={noteId} className={error ? s.error : s.hint}>{error || hint}</p>}
    </div>
  );
}

export { s as formStyles };
