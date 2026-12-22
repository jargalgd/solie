'use client';
/**
 * 1–10 pictures (PLAN §6.2 step 1): each file goes to POST /images on its own as soon as it is chosen, so a slow
 * phone network fails one picture, not the whole listing. Order: the first is the cover; ← → move one.
 */
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { uploadImage } from '@/lib/listings';
import type { Image } from '@/lib/types';
import s from './ListingForm.module.css';

const MAX = 10;
type Slot = { key: string; image?: Image; preview?: string; error?: string };

export default function PhotoPicker({ value, onChange, error }: { value: Image[]; onChange: (images: Image[]) => void; error?: string }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<Slot[]>([]);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX - value.length - pending.filter((p) => !p.error).length;
    const chosen = [...files].slice(0, Math.max(0, room));
    const slots = chosen.map((file, i) => ({ key: `${Date.now()}-${i}`, preview: URL.createObjectURL(file), file }));
    setPending((old) => [...old, ...slots.map(({ key, preview }) => ({ key, preview }))]);
    let current = value;
    for (const slot of slots) {
      try {
        const image = await uploadImage(slot.file);
        current = [...current, image];
        onChange(current);
        setPending((old) => old.filter((p) => p.key !== slot.key));
      } catch (e) {
        const message = e instanceof ApiError ? e.fields.file || e.message : 'Илгээж чадсангүй';
        setPending((old) => old.map((p) => (p.key === slot.key ? { ...p, error: message } : p)));
      } finally {
        URL.revokeObjectURL(slot.preview);
      }
    }
    if (input.current) input.current.value = '';
  };

  const move = (i: number, by: number) => {
    const next = [...value];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item);
    onChange(next);
  };

  return (
    <fieldset className={s.photos}>
      <legend className={s.legend}>Зураг ({value.length}/{MAX}) · эхнийх нь нүүр зураг</legend>
      <div className={s.photoRow}>
        {value.map((img, i) => (
          <div key={img.id} className={s.photo}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.thumb} alt={`${i + 1}-р зураг`} />
            <div className={s.photoTools}>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Зүүн тийш"><ArrowLeft size={16} /></button>
              <button type="button" onClick={() => onChange(value.filter((v) => v.id !== img.id))} aria-label="Хасах"><X size={16} /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Баруун тийш"><ArrowRight size={16} /></button>
            </div>
          </div>
        ))}
        {pending.map((p) => (
          <div key={p.key} className={`${s.photo} ${p.error ? s.photoFailed : s.photoLoading}`} role={p.error ? 'alert' : 'status'}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.preview && !p.error && <img src={p.preview} alt="" />}
            <span className={s.photoNote}>{p.error || 'Илгээж байна…'}</span>
            {p.error && <button type="button" className={s.photoDismiss} onClick={() => setPending((old) => old.filter((x) => x.key !== p.key))} aria-label="Хаах"><X size={16} /></button>}
          </div>
        ))}
        {value.length + pending.filter((p) => !p.error).length < MAX && (
          <label className={s.addPhoto}>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => void add(e.target.files)} className="visually-hidden" />
            <span aria-hidden>＋</span>
            <span>Зураг нэмэх</span>
          </label>
        )}
      </div>
      <p className={error ? s.error : s.hint}>{error || 'JPEG, PNG, WebP, 10 MB хүртэл. Зургийн байршлын мэдээллийг устгаж хадгална.'}</p>
    </fieldset>
  );
}
