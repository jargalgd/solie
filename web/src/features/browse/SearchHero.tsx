'use client';
/**
 * The home page's search, large (PLAN §9: search first): a heading, one wide box with «where» and «what» side by
 * side, and popular searches under it. Browser owns the state; this only draws it.
 */
import type { ReactNode } from 'react';
import { MapPin, Search } from 'lucide-react';
import WherePicker, { type WhereOption } from './WherePicker';
import s from './SearchHero.module.css';

export type { WhereOption };

type Props = {
  title: string;
  lead: string;
  suggestions: string[];
  q: string;
  onQ: (q: string) => void;
  onSearch: (q: string) => void;
  where: string;
  whereOptions: WhereOption[];
  onWhere: (value: string) => void;
  locating: boolean;
  children?: ReactNode;
};

export default function SearchHero({ title, lead, suggestions, q, onQ, onSearch, where, whereOptions, onWhere, locating, children }: Props) {
  return (
    <section className={s.hero}>
      <h1 className={s.title}>{title}</h1>
      <p className={s.lead}>{lead}</p>
      <form className={s.box} role="search" onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()); }}>
        <WherePicker value={where} options={whereOptions} onChange={onWhere} busy={locating} />
        <span className={s.divider} aria-hidden />
        <label htmlFor="hero-q" className="visually-hidden">Юу хайх вэ?</label>
        <input
          id="hero-q"
          className={s.input}
          type="search"
          placeholder="Юу хайх вэ?"
          value={q}
          maxLength={60}
          onChange={(e) => onQ(e.target.value)}
        />
        <button type="submit" className={s.go} aria-label="Хайх"><Search size={20} aria-hidden /></button>
      </form>
      <ul className={s.suggest} aria-label="Түгээмэл хайлт">
        {suggestions.map((word) => (
          <li key={word}><button type="button" onClick={() => { onQ(word); onSearch(word); }}>{word}</button></li>
        ))}
      </ul>
      {children}
    </section>
  );
}

/** The same look before the page's search state is ready (the Suspense fallback): nothing works yet. */
export function SearchHeroShell({ title, lead, suggestions }: { title: string; lead: string; suggestions: string[] }) {
  return (
    <section className={s.hero} aria-busy>
      <h1 className={s.title}>{title}</h1>
      <p className={s.lead}>{lead}</p>
      <div className={s.box}>
        <span className={s.where}><MapPin size={18} aria-hidden className={s.pin} /> Байршил</span>
        <span className={s.divider} aria-hidden />
        <span className={`${s.input} ${s.placeholder}`}>Юу хайх вэ?</span>
        <span className={s.go} aria-hidden><Search size={20} /></span>
      </div>
      <ul className={s.suggest} aria-hidden>
        {suggestions.map((word) => <li key={word}><span className={s.chip}>{word}</span></li>)}
      </ul>
    </section>
  );
}
