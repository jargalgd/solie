'use client';
/**
 * Sign in (PLAN §6.1, §9 /login): phone (or e-mail while there is no SMS provider) → 6-digit code → back to where
 * the person was (?next=/path). There is no separate sign-up: the first code makes the account.
 */
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { ApiError } from '@/lib/api';
import { appToast } from '@/lib/appToast';
import { safeNext } from '@/lib/nav';
import { requestCode, useSession, verifyCode, type Contact } from '@/lib/session';
import s from './LoginForm.module.css';

type Mode = 'phone' | 'email';
const RESEND_SECONDS = 60;

const contactOf = (mode: Mode, value: string): Contact => (mode === 'phone' ? { phone: value } : { email: value });

export default function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const { status } = useSession();

  const [mode, setMode] = useState<Mode>('phone');
  const [value, setValue] = useState('');
  const [step, setStep] = useState<'contact' | 'code'>('contact');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => { if (status === 'signed-in' && !busy) router.replace(next); }, [status, busy, next, router]);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const sendCode = async () => {
    setError('');
    setBusy(true);
    try {
      await requestCode(contactOf(mode, value));
      setStep('code');
      setCode('');
      setWait(RESEND_SECONDS);
    } catch (e) {
      const err = e as ApiError;
      setError(err.fields?.[mode] || err.message);
    } finally {
      setBusy(false);
    }
  };

  const onContact = (event: FormEvent) => { event.preventDefault(); void sendCode(); };

  const onCode = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const answer = await verifyCode(contactOf(mode, value), code);
      appToast(answer.isNew ? 'Тавтай морил! Бүртгэл үүслээ' : 'Нэвтэрлээ');
      router.replace(next);
    } catch (e) {
      const err = e as ApiError;
      setError(err.fields?.code || err.message);
      setBusy(false);
    }
  };

  if (step === 'code') {
    return (
      <form className={s.form} onSubmit={onCode} noValidate>
        <h1 className={s.title}>Код оруулах</h1>
        <p className={s.lead}><strong>{value}</strong> руу 6 оронтой код илгээлээ.</p>
        <Field
          label="Код"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          error={error}
        />
        <Button type="submit" block loading={busy} disabled={code.length !== 6}>Нэвтрэх</Button>
        <div className={s.row}>
          <button type="button" className={s.link} onClick={() => { setStep('contact'); setError(''); }}>
            {mode === 'phone' ? 'Дугаар солих' : 'Имэйл солих'}
          </button>
          <button type="button" className={s.link} disabled={wait > 0 || busy} onClick={() => void sendCode()}>
            {wait > 0 ? `Дахин код авах (${wait})` : 'Дахин код авах'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className={s.form} onSubmit={onContact} noValidate>
      <h1 className={s.title}>Нэвтрэх</h1>
      <p className={s.lead}>Шинэ хүн ч, бүртгэлтэй хүн ч ингэж нэвтэрнэ.</p>
      <div className={s.tabs} role="tablist" aria-label="Юугаар нэвтрэх">
        {(['phone', 'email'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={`${s.tab} ${mode === m ? s.tabOn : ''}`}
            onClick={() => { setMode(m); setValue(''); setError(''); }}
          >
            {m === 'phone' ? 'Утас' : 'Имэйл'}
          </button>
        ))}
      </div>
      {mode === 'phone' ? (
        <Field
          key="phone"
          label="Утасны дугаар"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          prefix="+976"
          placeholder="9911 2233"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d ]/g, '').slice(0, 9))}
          error={error}
        />
      ) : (
        <Field
          key="email"
          label="Имэйл"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@example.mn"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value.trim())}
          error={error}
        />
      )}
      <Button type="submit" block loading={busy} disabled={!value}>Код авах</Button>
      <p className={s.consent}>
        Үргэлжлүүлснээр та <Link href="/terms">Үйлчилгээний нөхцөл</Link>, <Link href="/privacy">Нууцлалын бодлого</Link>-г зөвшөөрнө.
      </p>
    </form>
  );
}
