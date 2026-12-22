'use client';
/**
 * «Би» (PLAN §9 /me, F-02, F-03): who I am, my name, sign out here / everywhere, delete the account.
 * My listings and saved ones here; offers in /offers; places and notifications in /profile/settings.
 */
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Pencil } from 'lucide-react';
import { Empty, Loading } from '@/components/ui/StateView';
import { ApiError } from '@/lib/api';
import { appAlert, appConfirm } from '@/lib/appDialog';
import { appToast, toastError, toastSaved } from '@/lib/appToast';
import { ubDate } from '@/lib/serverClock';
import { deleteAccount, logout, logoutAll, updateMe, useSession } from '@/lib/session';
import MyListings from './MyListings';
import s from './MeView.module.css';

export default function MeView() {
  const router = useRouter();
  const { status, user } = useSession();
  const [name, setName] = useState<string | null>(null);
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState<'' | 'name' | 'out' | 'all' | 'delete'>('');

  if (status === 'unknown') return <Loading />;
  if (!user) {
    return (
      <Empty title="Нэвтрээгүй байна" action={<ButtonLink href="/login?next=/profile">Нэвтрэх</ButtonLink>}>
        Зар нэмэх, санал тавих, чатлахын тулд нэвтэрнэ үү.
      </Empty>
    );
  }

  const shownName = name ?? user.displayName;

  // the name is changed right beside the picture (the user, 2026-12-23): ✎ opens it, Enter or leaving saves, Esc goes back
  const saveName = async (event?: FormEvent) => {
    event?.preventDefault();
    if (name === null || busy === 'name') return;
    if (shownName.trim() === user.displayName) { setName(null); setNameError(''); return; }
    setNameError('');
    setBusy('name');
    try {
      await updateMe({ displayName: shownName.trim() });
      setName(null);
      toastSaved();
    } catch (e) {
      const err = e as ApiError;
      if (err.fields?.displayName) setNameError(err.fields.displayName);
      else toastError(err);
    } finally {
      setBusy('');
    }
  };

  const signOut = async () => {
    setBusy('out');
    await logout();
    router.replace('/');
  };

  const signOutAll = async () => {
    if (!(await appConfirm('Энэ болон бусад бүх төхөөрөмжөөс гарна.', { tone: 'warning', title: 'Бүх төхөөрөмжөөс гарах уу?' }))) return;
    setBusy('all');
    try {
      await logoutAll();
      router.replace('/');
    } catch (e) {
      toastError(e);
      setBusy('');
    }
  };

  const removeAccount = async () => {
    const ok = await appConfirm(
      'Нэр, утас, имэйл тань устгагдаж, бүх зар тань хаагдана. Буцаах боломжгүй.',
      { title: 'Бүртгэлээ устгах уу?' },
    );
    if (!ok) return;
    setBusy('delete');
    try {
      await deleteAccount();
      appToast('Бүртгэл устгагдлаа', { tone: 'info' });
      router.replace('/');
    } catch (e) {
      setBusy('');
      if (e instanceof ApiError && e.code === 'REAUTH_REQUIRED') {
        await appAlert('Аюулгүй байдлын үүднээс дахин нэвтэрсний дараа устгана уу.', { tone: 'warning', title: 'Дахин нэвтэрнэ үү' });
        await logout();
        router.replace('/login?next=/profile');
        return;
      }
      toastError(e);
    }
  };

  const contact = user.phone ? user.phone.replace(/^\+976(\d{4})(\d{4})$/, '$1 $2') : user.email;

  return (
    <div className={s.page}>
      <section className={s.card} aria-labelledby="me-title">
        <div className={s.avatar} aria-hidden>{(user.displayName || contact || '?').slice(0, 1).toUpperCase()}</div>
        <div className={s.who}>
          {name === null ? (
            <h1 id="me-title" className={s.name}>
              {user.displayName || 'Нэргүй'}
              <button type="button" className={s.editName} onClick={() => setName(user.displayName)} aria-label="Нэр засах" title="Нэр засах">
                <Pencil size={18} aria-hidden />
              </button>
            </h1>
          ) : (
            <form onSubmit={saveName} noValidate>
              <h1 id="me-title" className="visually-hidden">Нэр засах</h1>
              <input
                className={s.nameInput}
                aria-label="Бусдад харагдах нэр"
                autoComplete="nickname"
                maxLength={40}
                placeholder="Нэрээ бичнэ үү"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => saveName()}
                onKeyDown={(e) => { if (e.key === 'Escape') { setName(null); setNameError(''); } }}
                aria-invalid={Boolean(nameError) || undefined}
              />
              {nameError && <small className={s.nameError} role="alert">{nameError}</small>}
            </form>
          )}
          <p className={s.muted}>{contact}{!user.displayName && name === null ? ' · Нэрээ оруулбал бусад хүн таныг таньна' : ''}</p>
        </div>
        <dl className={s.stats}>
          <div><dt>Үнэлгээ</dt><dd>{user.rating.average === null ? '–' : user.rating.average.toFixed(1)}</dd></div>
          <div><dt>Солилцоо</dt><dd>{user.dealsCount}</dd></div>
          <div><dt>Бүртгүүлсэн</dt><dd>{ubDate(user.createdAt).replace(/-/g, '.')}</dd></div>
        </dl>
      </section>

      <div className={s.links}>
        <ButtonLink href="/new">Зар +</ButtonLink>
        <ButtonLink href="/notifications" variant="secondary">Мэдэгдэл</ButtonLink>
        <ButtonLink href="/profile/settings" variant="ghost">Тохиргоо</ButtonLink>
        <ButtonLink href={`/u/${user.id}`} variant="ghost">Бусдад харагдах</ButtonLink>
        {user.role !== 'user' && <ButtonLink href="/admin" variant="secondary">Удирдлага</ButtonLink>}
      </div>

      <MyListings />


      <section className={s.section}>
        <h2 className={s.heading}>Нэвтрэлт</h2>
        <div className={s.buttons}>
          <Button variant="ghost" loading={busy === 'out'} onClick={signOut}>Гарах</Button>
          <Button variant="ghost" loading={busy === 'all'} onClick={signOutAll}>Бүх төхөөрөмжөөс гарах</Button>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.heading}>Бүртгэл устгах</h2>
        <p className={s.muted}>Нэр, утас, имэйл устаж, зарууд хаагдана. Үнэлгээ, солилцооны түүх нэргүй үлдэнэ.</p>
        <div>
          <Button variant="danger" loading={busy === 'delete'} onClick={removeAccount}>Бүртгэлээ устгах</Button>
        </div>
      </section>
    </div>
  );
}
