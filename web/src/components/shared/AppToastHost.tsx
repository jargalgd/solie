'use client';
/** Draws lib/appToast's notices. Copied from Webmix components/shared/AppToastHost.tsx. */
import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { dismissAppToast, subscribeAppToasts, type AppToastItem } from '@/lib/appToast';
import s from './AppToast.module.css';

const ICON: Record<AppToastItem['tone'], string> = { success: '', error: '!', info: 'i' };

export default function AppToastHost() {
  const [items, setItems] = useState<AppToastItem[]>([]);
  useEffect(() => subscribeAppToasts(setItems), []);
  if (!items.length) return null;
  return (
    <div className={s.stack} aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`${s.toast} ${s[item.tone]}`} role={item.tone === 'error' ? 'alert' : 'status'}>
          <span className={s.icon} aria-hidden="true">
            {item.tone === 'success' ? <Check size={18} strokeWidth={3} /> : <b>{ICON[item.tone]}</b>}
          </span>
          <span className={s.text}>{item.text}</span>
          {item.action && (
            <button type="button" className={s.action} onClick={() => { item.action?.onClick(); dismissAppToast(item.id); }}>
              {item.action.label}
            </button>
          )}
          <button type="button" className={s.close} onClick={() => dismissAppToast(item.id)} aria-label="Хаах">
            <X size={16} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
