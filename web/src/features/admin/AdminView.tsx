'use client';
/**
 * /admin (PLAN F-61): staff only, behind the second step. The secret is shown once at setup; the authenticator
 * app (Google Authenticator, Aegis …) then gives a six-digit code, asked again every 12 hours.
 */
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Empty, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { toastError } from '@/lib/appToast';
import { enableTotp, setupTotp, stepUpStatus, verifyTotp, type StepUp } from '@/lib/admin';
import { useSession } from '@/lib/session';
import { AuditTab, CategoriesTab, StatsTab } from './OtherTabs';
import ReportsTab from './ReportsTab';
import { ListingsTab, UsersTab } from './PeopleTabs';
import WordsTab from './WordsTab';
import s from './Admin.module.css';

const TABS = [
  ['stats', 'Тойм'], ['reports', 'Гомдол'], ['listings', 'Зар'], ['users', 'Хэрэглэгч'],
  ['words', 'Үг'], ['categories', 'Ангилал'], ['audit', 'Түүх'],
] as const;
type Tab = (typeof TABS)[number][0];

/** Any admin call that fails because the step ran out sends the screen back to the code form. */
export const isStepLost = (e: unknown) => e instanceof ApiError && (e.code === 'ADMIN_2FA_REQUIRED' || e.code === 'ADMIN_2FA_SETUP_REQUIRED');

export default function AdminView() {
  const { status, user } = useSession();
  const [step, setStep] = useState<StepUp | null>(null);
  const [tab, setTab] = useState<Tab>('reports');
  const staff = user && (user.role === 'moderator' || user.role === 'admin');

  const check = useCallback(() => stepUpStatus().then(setStep).catch(toastError), []);
  useEffect(() => {
    if (!staff) return;
    let live = true;
    stepUpStatus().then((v) => { if (live) setStep(v); }).catch(toastError);
    return () => { live = false; };
  }, [staff]);

  const lost = useCallback((e: unknown) => {
    if (isStepLost(e)) void check();
    else toastError(e);
  }, [check]);

  if (status === 'unknown') return <Loading />;
  if (status === 'guest') return <Empty title="Нэвтэрнэ үү" action={<ButtonLink href="/login?next=/admin">Нэвтрэх</ButtonLink>} />;
  if (!staff) return <Empty title="Энэ хуудас ажилтанд зориулагдсан" />;
  if (!step) return <Loading />;
  if (!step.verified) return <Gate step={step} onDone={setStep} />;

  return (
    <div className={s.page}>
      <header className={s.top}>
        <h1 className={s.title}>Удирдлага</h1>
        <span className={s.muted}>{user.role === 'admin' ? 'Админ' : 'Модератор'} · {step.until ? `${new Date(step.until).toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ulaanbaatar' })} хүртэл` : ''}</span>
      </header>
      <nav className={s.tabs} role="tablist" aria-label="Хэсэг">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={s.tab} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>
      <div role="tabpanel">
        {tab === 'stats' && <StatsTab onError={lost} />}
        {tab === 'reports' && <ReportsTab onError={lost} />}
        {tab === 'listings' && <ListingsTab onError={lost} />}
        {tab === 'users' && <UsersTab onError={lost} isAdmin={user.role === 'admin'} meId={user.id} />}
        {tab === 'words' && <WordsTab onError={lost} />}
        {tab === 'categories' && <CategoriesTab onError={lost} isAdmin={user.role === 'admin'} />}
        {tab === 'audit' && <AuditTab onError={lost} />}
      </div>
    </div>
  );
}

function Gate({ step, onDone }: { step: StepUp; onDone: (s: StepUp) => void }) {
  const [secret, setSecret] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const start = () => { setupTotp().then(setSecret).catch(toastError); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    (step.enabled ? verifyTotp(code) : enableTotp(code))
      .then(onDone)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Алдаа'))
      .finally(() => setBusy(false));
  };

  return (
    <div className={s.gate}>
      <h1 className={s.title}>Хоёр шатлалт нэвтрэлт</h1>
      {!step.enabled && !secret && (
        <>
          <p className={s.muted}>Удирдлагын хэсэгт орохын тулд утсандаа баталгаажуулах апп (Google Authenticator, Aegis гэх мэт) тохируулна.</p>
          <Button onClick={start}>Тохируулж эхлэх</Button>
        </>
      )}
      {!step.enabled && secret && (
        <div className={s.secret}>
          <p className={s.muted}>Апп дотроо «Түлхүүр оруулах»-ыг сонгоод доорх кодыг бичнэ үү. Утсан дээрээ бол холбоосыг дарна уу.</p>
          <code className={s.code}>{secret.secret.match(/.{1,4}/g)?.join(' ')}</code>
          <a className={s.link} href={secret.uri}>Апп-д нээх</a>
          <p className={s.warn}>Энэ кодыг дахин харуулахгүй. Хэнд ч бүү өг.</p>
        </div>
      )}
      {(step.enabled || secret) && (
        <form onSubmit={submit} className={s.codeForm}>
          <Field label="Апп дахь 6 оронтой код" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={error || undefined} />
          <Button type="submit" disabled={code.length !== 6} loading={busy}>Баталгаажуулах</Button>
        </form>
      )}
    </div>
  );
}
