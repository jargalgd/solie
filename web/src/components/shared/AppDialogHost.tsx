'use client';
/**
 * Draws lib/appDialog's popups, one at a time. Esc cancels, Enter confirms, focus returns where it was.
 * Adapted from Webmix components/shared/AppDialogHost.tsx.
 */
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { registerAppDialogHost, settleAppDialog, subscribeAppDialogs, type AppDialogRequest } from '@/lib/appDialog';
import s from './AppDialog.module.css';

export default function AppDialogHost() {
  const [queue, setQueue] = useState<AppDialogRequest[]>([]);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    const unregister = registerAppDialogHost();
    const unsubscribe = subscribeAppDialogs((next) => setQueue([...next]));
    return () => { unsubscribe(); unregister(); };
  }, []);

  useEffect(() => {
    if (!current) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    confirmRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        settleAppDialog(current.id, false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => { window.removeEventListener('keydown', onKeyDown, true); previous?.focus?.(); };
  }, [current]);

  if (!current) return null;
  const isConfirm = current.kind === 'confirm';
  return (
    <div className={s.backdrop} onClick={() => settleAppDialog(current.id, false)}>
      <form
        className={s.dialog}
        role={isConfirm ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={`dialog-title-${current.id}`}
        aria-describedby={`dialog-message-${current.id}`}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => { event.preventDefault(); settleAppDialog(current.id, true); }}
      >
        <div className={s.header}>
          <h2 id={`dialog-title-${current.id}`} className={s.title}>{current.title}</h2>
          <button type="button" className={s.close} onClick={() => settleAppDialog(current.id, false)} aria-label="Хаах">
            <X size={18} aria-hidden />
          </button>
        </div>
        <p id={`dialog-message-${current.id}`} className={s.message}>{current.message}</p>
        <div className={s.footer}>
          {isConfirm && (
            <button type="button" className={s.cancel} onClick={() => settleAppDialog(current.id, false)}>{current.cancelLabel}</button>
          )}
          <button ref={confirmRef} type="submit" className={current.tone === 'danger' ? s.danger : s.primary}>{current.confirmLabel}</button>
        </div>
      </form>
    </div>
  );
}
