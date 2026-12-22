'use client';
/**
 * «Гомдол» and «Блоклох / Блок цуцлах» for a person (profile, chat). A block ends the open offers between the two
 * and hides each from the other; the other person is not told.
 */
import { useState } from 'react';
import { Ban, Flag } from 'lucide-react';
import { appConfirm } from '@/lib/appDialog';
import { appToast, toastError } from '@/lib/appToast';
import { blockUser, unblockUser } from '@/lib/safety';
import type { ReportTarget } from '@/lib/types';
import ReportSheet from './ReportSheet';
import s from './Safety.module.css';

type Props = {
  userId: string;
  name: string;
  isBlocked: boolean;
  report: { type: ReportTarget; id: string };
  onBlockedChange: (blocked: boolean) => void;
};

export default function SafetyActions({ userId, name, isBlocked, report, onBlockedChange }: Props) {
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!isBlocked) {
      const ok = await appConfirm(
        `${name || 'Энэ хүн'} таны зарыг харахгүй, танд бичиж, санал тавьж чадахгүй. Хоорондын нээлттэй санал цуцлагдана. Тэр хүнд мэдэгдэхгүй.`,
        { title: 'Блоклох уу?', tone: 'danger', confirmLabel: 'Блоклох' },
      );
      if (!ok) return;
    }
    setBusy(true);
    (isBlocked ? unblockUser(userId) : blockUser(userId))
      .then(() => {
        appToast(isBlocked ? 'Блокыг цуцаллаа' : 'Блоклолоо');
        onBlockedChange(!isBlocked);
      })
      .catch(toastError)
      .finally(() => setBusy(false));
  };

  return (
    <div className={s.menu}>
      <button type="button" className={s.textButton} onClick={() => setReporting(true)}>
        <Flag size={16} aria-hidden /> Гомдол
      </button>
      <button type="button" className={`${s.textButton} ${s.danger}`} onClick={() => void toggle()} disabled={busy}>
        <Ban size={16} aria-hidden /> {isBlocked ? 'Блок цуцлах' : 'Блоклох'}
      </button>
      {reporting && <ReportSheet targetType={report.type} targetId={report.id} onClose={() => setReporting(false)} />}
    </div>
  );
}
