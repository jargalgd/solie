'use client';
/** «Гомдол гаргах» for a listing, a person, a chat or a review (PLAN F-60). The moderators see it in /admin. */
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextArea, formStyles as f } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { ApiError } from '@/lib/api';
import { appToast, toastError } from '@/lib/appToast';
import { sendReport } from '@/lib/safety';
import { REPORT_REASON_LABEL, type ReportReason, type ReportTarget } from '@/lib/types';
import s from './Safety.module.css';

const REASONS: Record<ReportTarget, ReportReason[]> = {
  listing: ['prohibited', 'fraud', 'fake', 'spam', 'other'],
  user: ['fraud', 'abuse', 'fake', 'spam', 'other'],
  conversation: ['abuse', 'fraud', 'spam', 'other'],
  review: ['abuse', 'fake', 'other'],
};

const TITLE: Record<ReportTarget, string> = {
  listing: 'Зарын тухай гомдол',
  user: 'Хэрэглэгчийн тухай гомдол',
  conversation: 'Чатын тухай гомдол',
  review: 'Үнэлгээний тухай гомдол',
};

type Props = { targetType: ReportTarget; targetId: string; onClose: () => void };

export default function ReportSheet({ targetType, targetId, onClose }: Props) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = () => {
    if (!reason) { setError('Шалтгаанаа сонгоно уу'); return; }
    setBusy(true);
    setError('');
    sendReport({ targetType, targetId, reason, body: body.trim() || undefined })
      .then((r) => {
        appToast(r.created ? 'Гомдлыг хүлээн авлаа. Баярлалаа!' : 'Таны гомдол шалгагдаж байна');
        onClose();
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.fields?.body) setError(e.fields.body);
        else toastError(e);
      })
      .finally(() => setBusy(false));
  };

  return (
    <Sheet
      title={TITLE[targetType]}
      onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Болих</Button><Button variant="danger" loading={busy} onClick={submit}>Илгээх</Button></>}
    >
      <p className={s.lead}>Юу болсныг сонгоно уу. Хэн гомдол гаргасныг нөгөө хүнд хэлэхгүй.</p>
      <div className={f.chips} role="radiogroup" aria-label="Шалтгаан">
        {REASONS[targetType].map((r) => (
          <button key={r} type="button" role="radio" aria-checked={reason === r} className={f.chip} onClick={() => { setReason(r); setError(''); }}>
            {REPORT_REASON_LABEL[r]}
          </button>
        ))}
      </div>
      <TextArea
        label={reason === 'other' ? 'Юу болсон бэ?' : 'Нэмэлт тайлбар (заавал биш)'}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={1000}
        rows={3}
        error={error || undefined}
      />
      <p className={s.hint}>Яаралтай аюул тулгарвал 102-т залгана уу.</p>
    </Sheet>
  );
}
