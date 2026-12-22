'use client';
/** Numbers, categories (admin edits names, order, on/off) and the audit log. */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { appToast } from '@/lib/appToast';
import { adminCategories, adminMetrics, adminStats, auditLog, patchCategory, type AuditRow, type Metrics, type StaffCategory } from '@/lib/admin';
import { formatAgo } from '@/lib/format';
import s from './Admin.module.css';

type ErrorProp = { onError: (e: unknown) => void };

const STAT: [string, string][] = [
  ['reportsOpen', 'Шийдээгүй гомдол'], ['listingsActive', 'Идэвхтэй зар'], ['listingsNewWeek', 'Шинэ зар (7 хоног)'],
  ['usersActive', 'Хэрэглэгч'], ['usersNewWeek', 'Шинэ хэрэглэгч (7 хоног)'], ['dealsWeek', 'Солилцоо (7 хоног)'], ['jobsFailed', 'Алдаатай ажил'],
];

export function StatsTab({ onError }: ErrorProp) {
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    adminStats().then((v) => { if (live) setStats(v); }).catch(onError);
    return () => { live = false; };
  }, [onError]);
  if (!stats) return <p className={s.muted}>Ачаалж байна…</p>;
  return (
    <div className={s.stack}>
      <div className={s.stats}>
        {STAT.map(([key, label]) => (
          <div key={key} className={`${s.stat} ${key === 'reportsOpen' && stats[key] > 0 ? s.statHot : ''}`}>
            <strong>{(stats[key] ?? 0).toLocaleString('mn-MN')}</strong><span>{label}</span>
          </div>
        ))}
      </div>
      <PilotMetrics onError={onError} />
    </div>
  );
}

const pctText = (v: number | null) => (v === null ? '—' : `${v}%`);
const KIND_LABEL = { swap: 'Солих', price: 'Үнийн санал', free: 'Үнэгүй' } as const;

/** PLAN §13 «Хэмжих»: real people only (demo and load-test accounts left out). */
function PilotMetrics({ onError }: ErrorProp) {
  const [days, setDays] = useState(30);
  const [m, setM] = useState<Metrics | null>(null);
  useEffect(() => {
    let live = true;
    adminMetrics(days).then((v) => { if (live) setM(v); }).catch(onError);
    return () => { live = false; };
  }, [days, onError]);
  return (
    <section className={s.stack} aria-labelledby="metrics">
      <div className={s.top}>
        <h2 id="metrics" className={s.sub}>Туршилтын үзүүлэлт</h2>
        <div className={s.filters} role="radiogroup" aria-label="Хугацаа">
          {[7, 30, 90].map((d) => <button key={d} type="button" role="radio" aria-checked={days === d} className={s.pill} onClick={() => setDays(d)}>{d} хоног</button>)}
        </div>
      </div>
      {!m ? <p className={s.muted}>Ачаалж байна…</p> : (
        <>
          <div className={s.stats}>
            <div className={s.stat}><strong>{m.listingsNew}</strong><span>Шинэ зар</span></div>
            <div className={s.stat}><strong>{m.peopleNew}</strong><span>Шинэ хэрэглэгч</span></div>
            <div className={s.stat}><strong>{m.matches}</strong><span>Таарал</span></div>
            <div className={s.stat}><strong>{pctText(m.dealRate)}</strong><span>Санал → солилцоо ({m.deals}/{m.offers})</span></div>
            <div className={s.stat}><strong>{pctText(m.alertOpenRate)}</strong><span>Alert нээсэн ({m.alerts})</span></div>
            <div className={s.stat}><strong>{pctText(m.reportRate)}</strong><span>Гомдол / шинэ зар ({m.reports})</span></div>
          </div>
          <table className={s.table}>
            <thead><tr><th>Арга</th><th>Санал</th><th>Солилцоо</th><th>Хувь</th></tr></thead>
            <tbody>
              {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (
                <tr key={k}><td>{KIND_LABEL[k]}</td><td>{m.byKind[k]?.offers ?? 0}</td><td>{m.byKind[k]?.deals ?? 0}</td><td>{pctText(m.byKind[k]?.rate ?? null)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className={s.muted}>Туршилтын (demo, load) бүртгэлийг тооцоогүй.</p>
        </>
      )}
    </section>
  );
}

export function CategoriesTab({ onError, isAdmin }: ErrorProp & { isAdmin: boolean }) {
  const [rows, setRows] = useState<StaffCategory[] | null>(null);
  useEffect(() => {
    let live = true;
    adminCategories().then((v) => { if (live) setRows(v); }).catch(onError);
    return () => { live = false; };
  }, [onError]);

  const change = (c: StaffCategory, patch: Partial<StaffCategory>) => patchCategory(c.id, patch)
    .then((next) => { setRows((old) => (old || []).map((r) => (r.id === c.id ? { ...r, ...next } : r))); appToast('Хадгаллаа'); })
    .catch(onError);
  const rename = (c: StaffCategory) => {
    const name = window.prompt('Шинэ нэр', c.name)?.trim();
    if (name && name !== c.name) void change(c, { name });
  };

  if (!rows) return <p className={s.muted}>Ачаалж байна…</p>;
  return (
    <table className={s.table}>
      <thead><tr><th>Ангилал</th><th>Дараалал</th><th>Зар</th><th>Идэвхтэй</th><th /></tr></thead>
      <tbody>
        {rows.map((c) => (
          <tr key={c.id} className={c.parentId ? '' : s.rootRow}>
            <td>{c.parentId ? '— ' : ''}{c.name} <small className={s.muted}>{c.slug}</small></td>
            <td>{c.sortOrder}</td>
            <td>{c.listings}</td>
            <td><input type="checkbox" checked={c.isActive} disabled={!isAdmin} aria-label={`${c.name} идэвхтэй`} onChange={(e) => void change(c, { isActive: e.target.checked })} /></td>
            <td className={s.right}>{isAdmin && <Button variant="ghost" onClick={() => rename(c)}>Нэр</Button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ACTION: Record<string, string> = {
  'listing.remove': 'Зар хассан', 'listing.restore': 'Зар сэргээсэн', 'user.block': 'Бүртгэл хаасан', 'user.unblock': 'Бүртгэл нээсэн',
  'user.role': 'Эрх өөрчилсөн', 'review.remove': 'Үнэлгээ хассан', 'report.resolve': 'Гомдол шийдсэн', 'report.reject': 'Гомдол татгалзсан',
  'conversation.view': 'Чат үзсэн', '2fa.enable': '2FA тохируулсан', '2fa.reset': '2FA цэвэрлэсэн', 'category.update': 'Ангилал зассан',
  'region.update': 'Байршил зассан', 'synonym.put': 'Ижил үг нэмсэн', 'synonym.delete': 'Ижил үг устгасан',
  'banned_word.put': 'Хориотой үг нэмсэн', 'banned_word.delete': 'Хориотой үг устгасан', 'job.retry': 'Ажил дахин эхлүүлсэн',
};

export function AuditTab({ onError }: ErrorProp) {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    auditLog({}).then((p) => { if (live) { setRows(p.data); setNext(p.next); } }).catch(onError);
    return () => { live = false; };
  }, [onError]);
  const more = () => auditLog({}, next).then((p) => { setRows((old) => [...(old || []), ...p.data]); setNext(p.next); }).catch(onError);
  if (!rows) return <p className={s.muted}>Ачаалж байна…</p>;
  return (
    <div className={s.stack}>
      <table className={s.table}>
        <thead><tr><th>Хэзээ</th><th>Хэн</th><th>Юу</th><th>Юуг</th></tr></thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td><small>{formatAgo(a.createdAt)}</small></td>
              <td>{a.actor?.displayName || 'Систем'}</td>
              <td>{ACTION[a.action] || a.action}</td>
              <td><small className={s.muted}>{a.targetType}{a.targetId ? ` #${a.targetId}` : ''}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      {next && <Button variant="ghost" onClick={() => void more()}>Цааш</Button>}
    </div>
  );
}
