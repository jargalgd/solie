/**
 * Search text (PLAN §4.5). Listings' titles and wants' texts go through the same steps, so «dugui», «Дугуй» and
 * «duguy» meet:
 *   1. lower case, punctuation out, spaces folded;
 *   2. everything folded to one Latin spelling (Cyrillic → Latin, х→h, о/ө/у/ү → u; Latin kh→h, ph→f, ü→u …);
 *   3. synonyms: a known word or phrase («гар утас», «iphone») adds its canonical form («utas», «aifon»).
 * The result is what pg_trgm compares (word_similarity). It is never shown to anyone.
 */
const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sh', ъ: '', ы: 'i', ь: 'i', э: 'e', ю: 'yu', я: 'ya',
};

const LATIN_RULES = [
  [/[öø]/g, 'o'], [/[üű]/g, 'u'], [/kh/g, 'h'], [/x/g, 'h'], [/ph/g, 'f'], [/w/g, 'v'], [/q/g, 'k'], [/zh/g, 'j'],
  [/c(?!h)/g, 'ts'],
  [/y(?=$|[^aeiou])/g, 'i'],     // «duguy» = «dugui», «ayfon» = «aifon»
  [/o/g, 'u'],                   // ө / ү / о / у are typed as o or u in Latin: one letter for the key
  [/(.)\1+/g, '$1'],             // «aaa» = «a»
];

/** Steps 1–2: one Latin spelling, words separated by single spaces. */
const fold = (text) => {
  let out = String(text ?? '').toLowerCase().normalize('NFC');
  out = out.replace(/[а-яёөү]/g, (ch) => CYR[ch] ?? ch);
  out = out.normalize('NFD').replace(/[\u0300-\u036f]/g, '');   // é → e, ö → o
  for (const [re, to] of LATIN_RULES) out = out.replace(re, to);
  return out.replace(/[^a-z0-9]+/g, ' ').trim();
};

/**
 * Step 3. `synonyms`: Map folded word or phrase → folded canonical form. Longer phrases first, each adds its
 * canonical once; the words themselves stay.
 */
const withSynonyms = (folded, synonyms) => {
  if (!synonyms || !synonyms.size || !folded) return folded;
  const padded = ` ${folded} `;
  const extra = new Set();
  const keys = [...synonyms.keys()].sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (padded.includes(` ${key} `)) {
      const canonical = synonyms.get(key);
      if (!padded.includes(` ${canonical} `)) extra.add(canonical);
    }
  }
  return extra.size ? `${folded} ${[...extra].join(' ')}` : folded;
};

const searchText = (text, synonyms) => withSynonyms(fold(text), synonyms);

module.exports = { fold, withSynonyms, searchText };
