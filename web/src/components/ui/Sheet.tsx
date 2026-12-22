'use client';
/**
 * A panel over the page: from the bottom on phones, in the middle on wider screens. A native <dialog>, so focus
 * stays inside, Escape closes it and the page behind cannot be clicked.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import s from './Sheet.module.css';

type Props = { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode };

export function Sheet({ title, onClose, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.sheet}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className={s.inner}>
        <header className={s.header}>
          <h2 className={s.title}>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label="Хаах"><X size={20} aria-hidden /></button>
        </header>
        <div className={s.body}>{children}</div>
        {footer && <footer className={s.footer}>{footer}</footer>}
      </div>
    </dialog>
  );
}
