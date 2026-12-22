'use client';
/** Listings and people for staff: search, take down / restore, close / reopen an account, roles (admin only). */
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { appToast } from '@/lib/appToast';
import {
  adminListings, adminUsers, blockAccount, removeListing, restoreListing, setRole, unblockAccount, type StaffListing, type StaffUser,
} from '@/lib/admin';
import { formatAgo, formatPrice } from '@/lib/format';
import s from './Admin.module.css';

type ErrorProp = { onError: (e: unknown) => void };

/** Asks for a reason in the browser's prompt (short, and logged with the action). */
const reasonFor = (what: string) => {
  const text = window.prompt(`${what}: шалтгаан (хэрэглэгчид харагдахгүй)`)?.trim() || '';
  return text.length >= 3 ? text : null;
};

export function ListingsTab({ onError }: ErrorProp) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState({ q: '', status: '' });
  const [rows, setRows] = useState<StaffListing[] | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    adminListings(query).then((p) => { if (live) setRows(p.data); }).catch((e: unknown) => { if (live) { setRows([]); onError(e); } });
    return () => { live = false; };
  }, [query, round, onError]);

  const search = (e: FormEvent) => { e.preventDefault(); setQuery({ q: q.trim(), status }); };
  const take = (l: StaffListing) => {
    const reason = reasonFor('Зарыг хасах');
    if (!reason) return;
    removeListing(l.id, reason).then(() => { appToast('Хаслаа'); setRound((n) => n + 1); }).catch(onError);
  };
  const restore = (l: StaffListing) => restoreListing(l.id).then(() => { appToast('Сэргээлээ (нуусан төлөвтэй)'); setRound((n) => n + 1); }).catch(onError);

  return (
    <div className={s.stack}>
      <form className={s.searchRow} onSubmit={search}>
        <input placeholder="Гарчиг эсвэл дугаар" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Төлөв">
          <option value="">Бүх төлөв</option>
          {['active', 'reserved', 'hidden', 'draft', 'removed', 'closed', 'sold', 'swapped', 'given'].map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <Button type="submit">Хайх</Button>
      </form>
      {rows === null ? <p className={s.muted}>Ачаалж байна…</p> : (
        <table className={s.table}>
          <thead><tr><th>Зар</th><th>Эзэн</th><th>Төлөв</th><th>Гомдол</th><th /></tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id}>
                <td><Link href={`/item/${l.id}`} target="_blank" className={s.link}>{l.title}</Link><br /><small className={s.muted}>#{l.id} · {l.isFree ? 'Үнэгүй' : l.price ? formatPrice(l.price) : ''} · {formatAgo(l.createdAt)}</small></td>
                <td>{l.owner.displayName}</td>
                <td>{l.status}</td>
                <td>{l.reports || ''}</td>
                <td className={s.right}>
                  {l.status === 'removed'
                    ? <Button variant="ghost" onClick={() => void restore(l)}>Сэргээх</Button>
                    : ['active', 'reserved', 'hidden', 'draft'].includes(l.status) && <Button variant="danger" onClick={() => take(l)}>Хасах</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const ROLE: Record<StaffUser['role'], string> = { user: 'Хэрэглэгч', moderator: 'Модератор', admin: 'Админ' };

export function UsersTab({ onError, isAdmin, meId }: ErrorProp & { isAdmin: boolean; meId: string }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState({ q: '', status: '' });
  const [rows, setRows] = useState<StaffUser[] | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    adminUsers(query).then((p) => { if (live) setRows(p.data); }).catch((e: unknown) => { if (live) { setRows([]); onError(e); } });
    return () => { live = false; };
  }, [query, round, onError]);

  const refresh = (text: string) => () => { appToast(text); setRound((n) => n + 1); };
  const close = (u: StaffUser) => {
    const reason = reasonFor('Бүртгэл хаах');
    if (reason) blockAccount(u.id, reason).then(refresh('Хаалаа')).catch(onError);
  };

  return (
    <div className={s.stack}>
      <form className={s.searchRow} onSubmit={(e) => { e.preventDefault(); setQuery({ q: q.trim(), status }); }}>
        <input placeholder="Нэр, дугаар, яг таг имэйл эсвэл утас" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Төлөв">
          <option value="">Бүгд</option><option value="active">Идэвхтэй</option><option value="blocked">Хаагдсан</option>
        </select>
        <Button type="submit">Хайх</Button>
      </form>
      {rows === null ? <p className={s.muted}>Ачаалж байна…</p> : (
        <table className={s.table}>
          <thead><tr><th>Хүн</th><th>Эрх</th><th>Зар</th><th>Гомдол</th><th>Төлөв</th><th /></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td><Link href={`/u/${u.id}`} target="_blank" className={s.link}>{u.displayName || 'Нэргүй'}</Link><br /><small className={s.muted}>#{u.id} · {u.deals} солилцоо{u.rating.avg ? ` · ★ ${u.rating.avg}` : ''}</small></td>
                <td>
                  {isAdmin && u.id !== meId ? (
                    <select value={u.role} aria-label="Эрх" onChange={(e) => setRole(u.id, e.target.value).then(refresh('Эрх өөрчиллөө')).catch(onError)}>
                      {Object.entries(ROLE).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  ) : ROLE[u.role]}
                </td>
                <td>{u.listingsActive}</td>
                <td>{u.reportsAgainst || ''}</td>
                <td>{u.status === 'blocked' ? <span title={u.blockedReason || ''}>Хаагдсан</span> : 'Идэвхтэй'}</td>
                <td className={s.right}>
                  {u.id !== meId && (u.status === 'blocked'
                    ? <Button variant="ghost" onClick={() => void unblockAccount(u.id).then(refresh('Нээлээ')).catch(onError)}>Нээх</Button>
                    : <Button variant="danger" onClick={() => close(u)}>Хаах</Button>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
