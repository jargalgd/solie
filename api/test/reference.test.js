/**
 * Phase 2 reference data: seeds (twice, unchanged), the category tree with switched-off ones hidden, regions by
 * parent / name / point, search-text folding, and the attrs check.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi } = require('./helpers/server');
const { runSeeds } = require('../seeds');
const { fold, searchText } = require('../modules/search/normalize');
const { cleanAttrs } = require('../modules/categories/service');

let t;
test.before(async () => {
  t = await startTestApi();
  await runSeeds(t.pool);
});
test.after(async () => { await t.stop(); });

test('seeds are safe to run twice and keep the admin switch', async () => {
  await t.pool.query("UPDATE categories SET is_active = false WHERE slug = 'phones-watch'");
  const counts = await runSeeds(t.pool);
  assert.deepEqual(counts, { regions: 361, categories: 80, synonyms: counts.synonyms });
  const row = (await t.pool.query("SELECT is_active FROM categories WHERE slug = 'phones-watch'")).rows[0];
  assert.equal(row.is_active, false);
  await t.pool.query("UPDATE categories SET is_active = true WHERE slug = 'phones-watch'");
  require('../modules/categories/service').clearCache();
});

test('category tree: two levels, fields inherited, switched-off ones hidden', async () => {
  const res = await t.get('/categories');
  assert.equal(res.status, 200);
  const tree = res.body.data;
  assert.equal(tree[0].name, 'Утас, таблет');
  const phone = tree[0].children.find((c) => c.slug === 'phones-phone');
  assert.deepEqual(phone.fields.map((f) => f.key), ['brand', 'model', 'storage']);
  assert.equal(tree.some((c) => c.slug === 'realestate'), false);
  const animals = tree.find((c) => c.slug === 'animals');
  assert.deepEqual(animals.children.map((c) => c.slug), ['animals-plants', 'animals-feed']);
  assert.equal(animals.children[0].hasCondition, false);
  const beauty = tree.find((c) => c.slug === 'beauty');
  assert.equal(beauty.children.some((c) => c.slug === 'beauty-health'), false);
});

test('regions: the capital first, its 9 districts, name search, no coordinates', async () => {
  const top = (await t.get('/regions')).body.data;
  assert.equal(top.length, 22);
  assert.deepEqual([top[0].name, top[0].kind], ['Улаанбаатар', 'capital']);
  const districts = (await t.get(`/regions?parent=${top[0].id}`)).body.data;
  assert.equal(districts.length, 9);
  assert.ok(districts.every((d) => d.kind === 'district' && d.level === 2));
  const found = (await t.get(`/regions/search?q=${encodeURIComponent('хан-уул')}`)).body.data;
  assert.equal(found[0].name, 'Хан-Уул');
  assert.equal(found[0].parentName, 'Улаанбаатар');
  assert.equal(JSON.stringify(found).match(/lat|lng|center|boundary/), null);
});

test('a point finds its district by the boundary', async () => {
  const res = await t.post('/regions/locate', { lat: 47.918, lng: 106.917 });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.data.name, res.body.data.parentName], ['Сүхбаатар', 'Улаанбаатар']);
  assert.equal((await t.post('/regions/locate', { lat: 10, lng: 10 })).status, 400);
});

test('search text: one spelling for Cyrillic and Latin, synonyms added', () => {
  assert.equal(fold('Хүүхдийн дугуй'), fold('khuukhdiin duguy'));
  assert.equal(fold('Өвлийн гутал'), fold('uvliin gutal'));
  const syn = new Map([[fold('гар утас'), fold('утас')], [fold('iphone'), fold('айфон')]]);
  // «утас» is already in the text, so only «айфон» is added
  assert.equal(searchText('Гар утас iPhone 13', syn), `${fold('гар утас iphone 13')} ${fold('айфон')}`);
  assert.equal(searchText('Шинэ гар утас', new Map([[fold('шинэ гар утас'), fold('утас')]])), fold('шинэ гар утас'));
});

test('attrs follow the category definition', () => {
  const fields = [
    { key: 'storage', label: 'Санах ой', type: 'select', options: ['64GB', '128GB'], required: false },
    { key: 'mileage', label: 'Гүйлт', type: 'number', min: 0, required: true },
    { key: 'brand', label: 'Брэнд', type: 'text', required: false },
  ];
  assert.deepEqual(cleanAttrs(fields, { storage: '64GB', mileage: '120000', brand: ' Toyota ', extra: 'x' }), { storage: '64GB', mileage: 120000, brand: 'Toyota' });
  assert.throws(() => cleanAttrs(fields, { storage: '2GB', mileage: 1 }), (e) => Boolean(e.fields['attrs.storage']));
  assert.throws(() => cleanAttrs(fields, {}), (e) => Boolean(e.fields['attrs.mileage']));
});
