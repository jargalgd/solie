'use client';
/**
 * The report queue (PLAN F-61): open ones oldest first. Opening one shows what it points at; a reported chat's
 * messages are shown only here, and the server logs that they were read (PLAN §10).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { appConfirm } from '@/lib/appDialog';
import { appToast } from '@/lib/appToast';
import { adminReport, adminReports, handleReport, type Report } from '@/lib/admin';
import { formatAgo } from '@/lib/format';
import { REPORT_REASON_LABEL } from '@/lib/types';
import s from './Admin.module.css';

const TARGET: Record<Report['targetType'], string> = { listing: 'Зар', user: 'Хэрэглэгч', conversation: 'Чат', review: 'Үнэлгээ' };
const STATUSES = [['open', 'Шийдээгүй'], ['resolved', 'Шийдсэн'], ['rejected', 'Татгалзсан']] as const;

type Props = { onError: (e: unknown) => void };

export default function ReportsTab({ onError }: Props) {
  const [status, setStatus] = useState<string>('open');
  const [rows, setRows] = useState<Report[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let live = true;
    adminReports(status)
      .then((p) => { if (live) { setRows(p.data); setNext(p.next); } })
      .catch((e: unknown) => { if (live) { setRows([]); onError(e); } });
    return () => { live = false; };
  }, [status, round, onError]);

  const more = () => adminReports(status, next).then((p) => { setRows((old) => [...(old || []), ...p.data]); setNext(p.next); }).catch(onError);

  return (
    <div className={s.split}>
      <div className={s.list}>
        <div className={s.filters} role="radiogroup" aria-label="Төлөв">
          {STATUSES.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={status === k} className={s.pill} onClick={() => { setStatus(k); setOpenId(null); setRows(null); }}>{label}</button>
          ))}
        </div>
        {rows === null ? <p className={s.muted}>Ачаалж байна…</p> : rows.length === 0 ? <p className={s.muted}>Гомдол алга.</p> : (
          <ul className={s.rows}>
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" className={`${s.row} ${openId === r.id ? s.rowOn : ''}`} onClick={() => setOpenId(r.id)}>
                  <span className={s.badge}>{TARGET[r.targetType]}</span>
                  <span className={s.rowMain}>
                    <strong>{REPORT_REASON_LABEL[r.reason]}</strong>
                    <small>{r.reporter.displayName || 'Нэргүй'} · {formatAgo(r.createdAt)}{r.openOnTarget > 1 ? ` · ${r.openOnTarget} гомдол` : ''}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {next && <Button variant="ghost" onClick={() => void more()}>Цааш</Button>}
      </div>
      <div className={s.detail}>
        {openId ? <ReportDetail key={openId} id={openId} onError={onError} onHandled={() => { setOpenId(null); setRound((n) => n + 1); }} />
          : <p className={s.muted}>Жагсаалтаас гомдол сонгоно уу.</p>}
      </div>
    </div>
  );
}

function ReportDetail({ id, onError, onHandled }: { id: string; onError: (e: unknown) => void; onHandled: () => void }) {
  const [report, setReport] = useState<Report | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let live = true;
    adminReport(id).then((r) => { if (live) setReport(r); }).catch(onError);
    return () => { live = false; };
  }, [id, onError]);

  if (!report) return <p className={s.muted}>Ачаалж байна…</p>;
  const t = (report.target || {}) as Record<string, unknown>;
  const open = report.status === 'open';

  const act = async (decision: 'resolve' | 'reject', action = 'none', ask?: string) => {
    if (ask && !(await appConfirm(ask, { tone: 'danger', confirmLabel: 'Тийм' }))) return;
    setBusy(`${decision}:${action}`);
    handleReport(report.id, { decision, action, note: note.trim() || undefined })
      .then((r) => { appToast(r.closed > 1 ? `${r.closed} гомдол хаагдлаа` : 'Хаагдлаа'); onHandled(); })
      .catch(onError)
      .finally(() => setBusy(''));
  };

  return (
    <article className={s.card}>
      <h2 className={s.sub}>{TARGET[report.targetType]} · {REPORT_REASON_LABEL[report.reason]}</h2>
      <p className={s.muted}>{report.reporter.displayName || 'Нэргүй'} · {formatAgo(report.createdAt)}</p>
      {report.body && <blockquote className={s.quote}>{report.body}</blockquote>}

      {report.target === null && <p className={s.warn}>Агуулга олдсонгүй (устсан байж магадгүй).</p>}
      {report.targetType === 'listing' && report.target && (
        <div className={s.box}>
          <Link href={`/item/${String(t.id)}`} target="_blank" className={s.link}>{String(t.title)}</Link>
          <p className={s.muted}>Төлөв: {String(t.status)} · Эзэн: {String((t.owner as { displayName?: string })?.displayName || '')}</p>
          {Boolean(t.description) && <p className={s.pre}>{String(t.description)}</p>}
        </div>
      )}
      {report.targetType === 'user' && report.target && (
        <div className={s.box}>
          <Link href={`/u/${String(t.id)}`} target="_blank" className={s.link}>{String(t.displayName || 'Нэргүй')}</Link>
          <p className={s.muted}>Төлөв: {String(t.status)} · {String(t.reportsAgainst)} гомдол · {String(t.listingsActive)} идэвхтэй зар</p>
        </div>
      )}
      {report.targetType === 'review' && report.target && (
        <div className={s.box}><p>{'★'.repeat(Number(t.rating))} {String(t.body || '')}</p></div>
      )}
      {report.targetType === 'conversation' && report.target && (
        <div className={s.box}>
          <p className={s.warn}>Хувийн чат. Үзсэн тань түүхэнд бичигдсэн.</p>
          <ol className={s.chat}>
            {((t.messages as { id: string; senderId: string | null; text: string }[]) || []).map((m) => (
              <li key={m.id} className={m.senderId === null ? s.sys : m.senderId === report.reporter.id ? s.fromReporter : ''}>
                <small>{m.senderId === null ? 'Систем' : m.senderId === report.reporter.id ? 'Гомдол гаргагч' : 'Нөгөө тал'}</small> {m.text}
              </li>
            ))}
          </ol>
        </div>
      )}

      {open ? (
        <>
          <label className={s.field}>
            <span>Тэмдэглэл (заавал биш)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </label>
          <div className={s.actions}>
            {report.targetType === 'listing' && <Button variant="danger" loading={busy === 'resolve:remove_listing'} onClick={() => void act('resolve', 'remove_listing', 'Зарыг хасах уу?')}>Зарыг хасах</Button>}
            {report.targetType === 'review' && <Button variant="danger" loading={busy === 'resolve:remove_review'} onClick={() => void act('resolve', 'remove_review', 'Үнэлгээг хасах уу?')}>Үнэлгээг хасах</Button>}
            <Button variant="danger" loading={busy === 'resolve:block_user'} onClick={() => void act('resolve', 'block_user', 'Хэрэглэгчийн бүртгэлийг хаах уу? Бүх зар нь нуугдаж, нэвтрэлт нь гарна.')}>Бүртгэл хаах</Button>
            <Button variant="secondary" loading={busy === 'resolve:none'} onClick={() => void act('resolve')}>Шийдсэн (арга хэмжээгүй)</Button>
            <Button variant="ghost" loading={busy === 'reject:none'} onClick={() => void act('reject')}>Татгалзах</Button>
          </div>
        </>
      ) : <p className={s.muted}>{report.status === 'resolved' ? 'Шийдсэн' : 'Татгалзсан'}: {report.resolution || '—'}</p>}
    </article>
  );
}
