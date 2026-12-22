/**
 * Synonyms (PLAN §4.5): a few common ones to start; the admin adds more (phase 5). Written here as people type them,
 * stored folded (modules/search/normalize.js). [canonical, ...words that mean it]
 */
const { fold } = require('../modules/search/normalize');

const GROUPS = [
  ['утас', 'гар утас', 'телефон', 'phone', 'smartphone', 'ухаалаг утас'],
  ['айфон', 'iphone', 'apple утас'],
  ['самсунг', 'samsung', 'galaxy'],
  ['зөөврийн компьютер', 'ноутбук', 'notebook', 'laptop', 'нөүтбүк'],
  ['компьютер', 'pc', 'суурин компьютер', 'computer'],
  ['таблет', 'tablet', 'ipad', 'айпад', 'планшет'],
  ['зурагт', 'телевизор', 'тв', 'tv'],
  ['хөргөгч', 'холодильник', 'fridge'],
  ['угаалгын машин', 'стиральная машина', 'washer'],
  ['буйдан', 'диван', 'sofa'],
  ['унадаг дугуй', 'велосипед', 'bike', 'bicycle', 'дугуй'],
  ['хүүхдийн тэрэг', 'коляска', 'тэрэг', 'stroller'],
  ['пүүз', 'кроссовка', 'sneaker', 'кед'],
  ['куртка', 'хүрэм', 'jacket'],
  ['тоглоомын консол', 'playstation', 'ps5', 'ps4', 'xbox', 'nintendo'],
  ['ном', 'book'],
];

const pairs = () => {
  const out = new Map();
  for (const [canonical, ...words] of GROUPS) {
    const c = fold(canonical);
    for (const w of [canonical, ...words]) {
      const key = fold(w);
      if (key && key !== c && !out.has(key)) out.set(key, c);
    }
  }
  return out;
};

const seed = async (client) => {
  const all = pairs();
  for (const [word, canonical] of all) {
    await client.query(
      'INSERT INTO synonyms (word, canonical) VALUES ($1, $2) ON CONFLICT (word) DO NOTHING',
      [word, canonical],
    );
  }
  return { synonyms: all.size };
};

module.exports = { seed, pairs, GROUPS };
