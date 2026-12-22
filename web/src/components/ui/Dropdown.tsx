'use client';
/**
 * A labelled pick-one list in the site's own look, in place of a native <select>: the browser's list cannot be
 * styled (its scroll bar keeps arrows, its colours ignore the theme). Keyboard: arrows, Home/End move, Enter or
 * Space picks, Escape closes. Same look as the place menu (WherePicker).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import f from './Form.module.css';
import s from './Dropdown.module.css';

/** `group`: rows of one group follow each other; its name is shown above the first */
export type DropdownOption = { value: string; label: string; group?: string };

type Props = {
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  hint?: string;
  hideLabel?: boolean;
  /** `inline`: no box, the size and colour of the text around it (as inside a chip); the label is always hidden */
  inline?: boolean;
};

export default function Dropdown({ label, value, options, onChange, disabled, error, hint, hideLabel, inline }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  // keep the highlighted row in view while moving with the keys
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => { setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (i: number) => { setOpen(false); button.current?.focus(); if (options[i] && options[i].value !== value) onChange(options[i].value); };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    const last = options.length - 1;
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(last, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className={inline ? s.inlineField : f.field}>
      <span id={`${id}-label`} className={hideLabel || inline ? 'visually-hidden' : f.label}>{label}</span>
      <div className={s.root} ref={root}>
        <button
          ref={button}
          type="button"
          className={`${s.button} ${inline ? s.inline : ''} ${error ? s.invalid : ''}`}
          data-dropdown
          data-chosen={current && current !== options[0] ? '' : undefined}
          role="combobox"
          aria-labelledby={`${id}-label`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={open ? `${id}-${active}` : undefined}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={onKey}
        >
          <span className={s.text}>{current?.label}</span>
          <ChevronDown size={16} aria-hidden className={`${s.chevron} ${open ? s.up : ''}`} />
        </button>
        {open && (
          <ul ref={list} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className={s.menu}>
            {options.map((o, i) => [
              o.group && o.group !== options[i - 1]?.group
                ? <li key={`g-${o.group}`} role="presentation" className={s.group}>{o.group}</li>
                : null,
              <li
                key={o.value}
                id={`${id}-${i}`}
                data-i={i}
                role="option"
                aria-selected={o.value === value}
                className={`${s.option} ${i === active ? s.active : ''}`}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(i)}
              >
                <span>{o.label}</span>
                {o.value === value && <Check size={16} aria-hidden />}
              </li>,
            ])}
          </ul>
        )}
      </div>
      {(error || hint) && <p id={`${id}-note`} className={error ? f.error : f.hint}>{error || hint}</p>}
    </div>
  );
}
