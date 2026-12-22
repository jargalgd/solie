import type { ButtonHTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import s from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Common = { variant?: Variant; block?: boolean; loading?: boolean; children: ReactNode };

const classOf = (variant: Variant, block?: boolean) => [s.button, s[variant], block ? s.block : ''].filter(Boolean).join(' ');

/** A button. `loading` disables it and shows a spinner; the label stays for screen readers. */
export function Button({ variant = 'primary', block, loading, children, disabled, type = 'button', ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={classOf(variant, block)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className={s.spinner} aria-hidden />}
      <span>{children}</span>
    </button>
  );
}

/** A link that looks like a button. */
export function ButtonLink({ variant = 'primary', block, children, href }: Common & { href: string }) {
  return <Link href={href} className={classOf(variant, block)}>{children}</Link>;
}
