import type { ReactNode } from 'react';
import { CircleAlert, Inbox, LogIn, SearchX } from 'lucide-react';
import s from './StateView.module.css';

/** Every screen's loading, empty and error states look the same (PLAN §9). */
export function Loading({ label = 'Ачаалж байна…' }: { label?: string }) {
  return (
    <div className={s.wrap} role="status" aria-live="polite">
      <span className={s.spinner} aria-hidden />
      <span className={s.muted}>{label}</span>
    </div>
  );
}

/** The picture above an empty state, guessed from its title unless given. */
const iconFor = (title: string): ReactNode => {
  const props = { size: 30, strokeWidth: 1.75 };
  if (/нэвтр/i.test(title)) return <LogIn {...props} />;
  if (/олдсонгүй/i.test(title)) return <SearchX {...props} />;
  if (/боломжгүй|зориулагдсан/i.test(title)) return <CircleAlert {...props} />;
  return <Inbox {...props} />;
};

export function Empty({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className={`${s.wrap} ${s.empty}`}>
      <span className={s.badge} aria-hidden>{icon ?? iconFor(title)}</span>
      <p className={s.title}>{title}</p>
      {children && <div className={s.muted}>{children}</div>}
      {action && <div className={s.action}>{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className={s.wrap} role="alert">
      <p className={s.title}>{message}</p>
      {onRetry && <button type="button" className={s.retry} onClick={onRetry}>Дахин оролдох</button>}
    </div>
  );
}
