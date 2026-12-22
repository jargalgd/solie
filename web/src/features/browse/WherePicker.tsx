'use client';
/**
 * «Where» in the home search: a button and a small menu in the site's own colours (a native select's list is
 * drawn by the system and ignores the dark theme). Keyboard: arrows move, Enter picks, Escape closes.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, MapPin } from 'lucide-react';
import s from './WherePicker.module.css';

/** `short`: what the closed button shows instead of the label, when that reads better there */
export type WhereOption = { value: string; label: string; short?: string };

type Props = { value: string; options: WhereOption[]; onChange: (value: string) => void; busy: boolean };

export default function WherePicker({ value, options, onChange, busy }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const show = () => { setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (i: number) => { setOpen(false); button.current?.focus(); if (options[i] && options[i].value !== value) onChange(options[i].value); };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className={s.root} ref={root}>
      <button
        ref={button}
        type="button"
        className={s.button}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={`Хаана: ${current?.label ?? ''}`}
        disabled={busy}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <MapPin size={18} aria-hidden className={s.pin} />
        <span className={s.label}>{busy ? 'Хайж байна…' : (current?.short ?? current?.label)}</span>
        {open ? <ChevronUp size={16} aria-hidden className={s.chevron} /> : <ChevronDown size={16} aria-hidden className={s.chevron} />}
      </button>
      {open && (
        <ul id={listId} role="listbox" className={s.menu} aria-label="Хаана">
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`${s.option} ${i === active ? s.active : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(i)}
            >
              <span>{o.label}</span>
              {o.value === value && <Check size={16} aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
