/**
 * Categories (PLAN §5.1): two levels, listings go in level 2. «Үнэгүй» is not a category but a listing state
 * (is_free); the web shows it as the first tile. Extra fields are adapted from Barter's public/shared/catalog.js into
 * the PLAN §5.1 shape: { key, label, type: text|number|select, options?, min?, max?, suffix?, required, filter }.
 *
 * Real estate, pets, livestock and health equipment start switched off (PLAN §5.1, §15): legal check first.
 * The seed sets names, order, icons and fields; it never touches is_active of a row that exists (admin's switch).
 */
const YEAR = { type: 'number', min: 1950, max: 2030 };
const sel = (key, label, options, extra = {}) => ({ key, label, type: 'select', options, required: false, filter: true, ...extra });
const txt = (key, label, extra = {}) => ({ key, label, type: 'text', required: false, filter: false, ...extra });
const num = (key, label, extra = {}) => ({ key, label, type: 'number', required: false, filter: true, ...extra });

const F = {
  brand: txt('brand', 'Брэнд', { filter: true }),
  model: txt('model', 'Загвар'),
  storage: sel('storage', 'Санах ой', ['32GB', '64GB', '128GB', '256GB', '512GB', '1TB+']),
  size: txt('size', 'Хэмжээ', { filter: true }),
  quantity: num('quantity', 'Тоо ширхэг', { min: 1, filter: false }),
  age: txt('age', 'Нас'),
  madeYear: num('made_year', 'Үйлдвэрлэсэн он', { ...YEAR, required: true }),
  importYear: num('import_year', 'Орж ирсэн он', YEAR),
  engine: sel('engine', 'Мотор', ['1.0-аас бага', '1.0–1.5', '1.6–2.0', '2.1–2.5', '2.6–3.0', '3.1–3.5', '3.6–4.5', '4.6-аас дээш', 'Цахилгаан'], { required: true }),
  gearbox: sel('gearbox', 'Хурдны хайрцаг', ['Автомат', 'Механик', 'Вариатор', 'Робот'], { required: true }),
  fuel: sel('fuel', 'Шатахуун', ['Бензин', 'Дизель', 'Хайбрид', 'Цахилгаан', 'Газ']),
  steering: sel('steering', 'Хүрд', ['Зөв', 'Буруу']),
  mileage: num('mileage', 'Гүйлт', { suffix: 'км', min: 0, required: true }),
  color: sel('color', 'Өнгө', ['Цагаан', 'Хар', 'Саарал', 'Мөнгөлөг', 'Улаан', 'Цэнхэр', 'Ногоон', 'Шар', 'Бор', 'Бусад']),
  rooms: sel('rooms', 'Өрөө', ['1', '2', '3', '4', '5+']),
  area: num('area', 'Талбай', { suffix: 'м²', min: 1, required: true }),
  floor: num('floor', 'Давхар', { min: -5, max: 100, filter: false }),
  builtYear: num('built_year', 'Ашиглалтад орсон он', YEAR),
};

const CAR = [F.brand, F.model, F.madeYear, F.importYear, F.engine, F.gearbox, F.fuel, F.steering, F.mileage, F.color];

/** [slug, name, icon, { fields?, noCondition?, off?, children: [slug, name, { fields?, off? }] }] */
const TREE = [
  ['phones', 'Утас, таблет', 'smartphone', { fields: [F.brand, F.model], children: [
    ['phone', 'Гар утас', { fields: [F.storage] }], ['tablet', 'Таблет', { fields: [F.storage] }],
    ['watch', 'Ухаалаг цаг'], ['accessory', 'Дагалдах хэрэгсэл'],
  ] }],
  ['computers', 'Компьютер, консол', 'laptop', { fields: [F.brand, F.model], children: [
    ['laptop', 'Зөөврийн компьютер'], ['desktop', 'Суурин компьютер'], ['console', 'Тоглоомын консол'],
    ['parts', 'Сэлбэг, дагалдах'], ['printer', 'Принтер, сканнер'],
  ] }],
  ['electronics', 'Цахилгаан бараа', 'tv', { fields: [F.brand, F.model], children: [
    ['camera', 'Фото, видео камер'], ['tv-audio', 'ТВ, аудио'], ['kitchen', 'Гал тогооны'], ['washer', 'Угаалгын машин'],
    ['fridge', 'Хөргөгч, хөлдөөгч'], ['cleaner', 'Тоос сорогч, индүү'], ['climate', 'Агааржуулагч, халаагуур'], ['other', 'Бусад'],
  ] }],
  ['home', 'Гэр ахуй, тавилга', 'sofa', { children: [
    ['furniture', 'Тавилга'], ['kitchenware', 'Гал тогооны хэрэгсэл'], ['decor', 'Гэрэлтүүлэг, чимэглэл'],
    ['bedding', 'Ор дэрний хэрэглэл'], ['ger', 'Монгол гэр'],
  ] }],
  ['kids', 'Хүүхдийн бараа', 'baby', { children: [
    ['clothes', 'Хувцас', { fields: [F.size] }], ['stroller', 'Тэрэг, суудал'], ['toys', 'Тоглоом'], ['furniture', 'Хүүхдийн тавилга'],
  ] }],
  ['fashion', 'Хувцас, гоёл', 'shirt', { fields: [F.brand, F.size], children: [
    ['men', 'Эрэгтэй'], ['women', 'Эмэгтэй'], ['shoes', 'Гутал'], ['bags', 'Цүнх, аксессуар'], ['jewelry', 'Цаг, үнэт эдлэл'],
  ] }],
  ['hobby', 'Спорт, хобби', 'dumbbell', { fields: [F.brand], children: [
    ['fitness', 'Фитнес'], ['outdoor', 'Аялал, кемп'], ['winter', 'Өвлийн спорт'], ['music', 'Хөгжмийн зэмсэг'],
    ['books', 'Ном'], ['crafts', 'Урлаг, гар урлал'],
  ] }],
  ['collectibles', 'Цуглуулга', 'gem', { children: [
    ['cards', 'Цуглуулгын карт'], ['coins', 'Зоос, марк'], ['antique', 'Эртний эдлэл'], ['vinyl', 'Пянз, CD, кассет'], ['other', 'Бусад'],
  ] }],
  ['tools', 'Багаж, материал', 'wrench', { children: [
    ['power', 'Цахилгаан багаж', { fields: [F.brand] }], ['hand', 'Гар багаж', { fields: [F.brand] }],
    ['equipment', 'Тоног төхөөрөмж', { fields: [F.brand] }], ['materials', 'Барилгын материал', { fields: [F.quantity] }],
    ['fuel', 'Түлш', { fields: [F.quantity] }],
  ] }],
  ['beauty', 'Гоо сайхан', 'sparkles', { fields: [F.brand], children: [
    ['cosmetics', 'Гоо сайхны бүтээгдэхүүн'], ['perfume', 'Үнэртэн'], ['health', 'Эрүүл мэндийн хэрэгсэл', { off: true }],
  ] }],
  ['vehicles', 'Тээврийн хэрэгсэл', 'car', { children: [
    ['car', 'Автомашин', { fields: CAR }],
    ['truck', 'Ачааны машин, механизм', { fields: [F.brand, F.model, F.madeYear, F.mileage] }],
    ['moto', 'Мотоцикл', { fields: [F.brand, F.model, F.madeYear, F.mileage] }],
    ['bicycle', 'Унадаг дугуй', { fields: [F.brand, F.size] }],
    ['boat', 'Завь', { fields: [F.brand] }],
    ['parts', 'Сэлбэг, дугуй обуд', { fields: [F.brand] }],
  ] }],
  ['realestate', 'Үл хөдлөх', 'house', { noCondition: true, off: true, children: [
    ['apartment', 'Орон сууц', { fields: [F.rooms, F.area, F.floor, F.builtYear] }],
    ['house', 'Хашаа байшин', { fields: [F.rooms, F.area] }],
    ['land', 'Газар', { fields: [F.area] }],
    ['commercial', 'Оффис, худалдааны талбай', { fields: [F.area, F.floor] }],
    ['garage', 'Гараж, агуулах', { fields: [F.area] }],
  ] }],
  ['animals', 'Мал амьтан, ургамал', 'paw-print', { noCondition: true, children: [
    ['pets', 'Тэжээвэр амьтан', { fields: [F.age], off: true }],
    ['livestock', 'Мал', { fields: [F.quantity, F.age], off: true }],
    ['plants', 'Ургамал, цэцэг'], ['feed', 'Тэжээл, хэрэгсэл'],
  ] }],
  ['other', 'Бусад', 'package', { children: [['misc', 'Бусад зүйлс']] }],
];

/** Flat rows in insert order: parents first. A child's fields = its parent's + its own (by key, own wins). */
const rows = () => {
  const out = [];
  TREE.forEach(([slug, name, icon, opts], i) => {
    out.push({ slug, parentSlug: null, name, icon, fields: [], hasCondition: !opts.noCondition, sortOrder: (i + 1) * 10, active: !opts.off });
    (opts.children || []).forEach(([childSlug, childName, childOpts = {}], j) => {
      const merged = new Map([...(opts.fields || []), ...(childOpts.fields || [])].map((f) => [f.key, f]));
      out.push({
        slug: `${slug}-${childSlug}`,
        parentSlug: slug,
        name: childName,
        icon: null,
        fields: [...merged.values()],
        hasCondition: !opts.noCondition,
        sortOrder: (j + 1) * 10,
        active: !opts.off && !childOpts.off,
      });
    });
  });
  return out;
};

const seed = async (client) => {
  let count = 0;
  for (const row of rows()) {
    await client.query(
      `INSERT INTO categories (parent_id, slug, name, icon, fields, has_condition, sort_order, is_active)
       VALUES ((SELECT id FROM categories WHERE slug = $1), $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (slug) DO UPDATE SET
         parent_id = EXCLUDED.parent_id, name = EXCLUDED.name, icon = EXCLUDED.icon, fields = EXCLUDED.fields,
         has_condition = EXCLUDED.has_condition, sort_order = EXCLUDED.sort_order`,
      [row.parentSlug, row.slug, row.name, row.icon, JSON.stringify(row.fields), row.hasCondition, row.sortOrder, row.active],
    );
    count += 1;
  }
  return { categories: count };
};

module.exports = { seed, rows, TREE };
