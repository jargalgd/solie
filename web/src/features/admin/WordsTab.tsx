'use client';
/** Synonyms (search finds «дугуй» for «унадаг дугуй») and banned words (reject: refused; review: let through). */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { appToast } from '@/lib/appToast';
import { bannedWords, deleteBanned, deleteSynonym, putBanned, putSynonym, synonyms, type Word } from '@/lib/admin';
import s from './Admin.module.css';

export default function WordsTab({ onError }: { onError: (e: unknown) => void }) {
  const [syn, setSyn] = useState<Word[]>([]);
  const [ban, setBan] = useState<Word[]>([]);
  const [word, setWord] = useState('');
  const [canonical, setCanonical] = useState('');
  const [bad, setBad] = useState('');
  const [action, setAction] = useState('reject');

  const load = useCallback(() => Promise.all([synonyms(), bannedWords()]).then(([a, b]) => { setSyn(a); setBan(b); }).catch(onError), [onError]);
  useEffect(() => {
    let live = true;
    Promise.all([synonyms(), bannedWords()]).then(([a, b]) => { if (live) { setSyn(a); setBan(b); } }).catch(onError);
    return () => { live = false; };
  }, [onError]);

  const addSyn = (e: FormEvent) => {
    e.preventDefault();
    putSynonym(word, canonical).then(() => { appToast('Нэмлээ'); setWord(''); setCanonical(''); void load(); }).catch(onError);
  };
  const addBan = (e: FormEvent) => {
    e.preventDefault();
    putBanned(bad, action).then(() => { appToast('Нэмлээ'); setBad(''); void load(); }).catch(onError);
  };

  return (
    <div className={s.twoCol}>
      <section className={s.stack}>
        <h2 className={s.sub}>Ижил утгатай үг</h2>
        <form className={s.searchRow} onSubmit={addSyn}>
          <input placeholder="Үг (ж: iphone)" value={word} onChange={(e) => setWord(e.target.value)} maxLength={60} required />
          <input placeholder="Үндсэн үг (ж: айфон)" value={canonical} onChange={(e) => setCanonical(e.target.value)} maxLength={60} required />
          <Button type="submit">Нэмэх</Button>
        </form>
        <ul className={s.words}>
          {syn.map((w) => (
            <li key={w.word}><span>{w.word} → <strong>{w.canonical}</strong></span>
              <button type="button" className={s.x} aria-label={`${w.word} устгах`} onClick={() => void deleteSynonym(w.word).then(load).catch(onError)}>×</button></li>
          ))}
        </ul>
      </section>
      <section className={s.stack}>
        <h2 className={s.sub}>Хориотой үг</h2>
        <form className={s.searchRow} onSubmit={addBan}>
          <input placeholder="Үг" value={bad} onChange={(e) => setBad(e.target.value)} maxLength={60} required />
          <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Үйлдэл">
            <option value="reject">Татгалзах</option><option value="review">Шалгах</option>
          </select>
          <Button type="submit">Нэмэх</Button>
        </form>
        <ul className={s.words}>
          {ban.map((w) => (
            <li key={w.word}><span>{w.word} <small className={s.muted}>{w.action === 'reject' ? 'татгалзана' : 'шалгана'}</small></span>
              <button type="button" className={s.x} aria-label={`${w.word} устгах`} onClick={() => void deleteBanned(w.word).then(load).catch(onError)}>×</button></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
