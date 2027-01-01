const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const handler = require('../api/board.js');

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({
  client_email: 'a@b.c',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
const row = (name, percent, board) => ({
  document: {
    fields: {
      guesserName: name ? { stringValue: name } : { nullValue: null },
      percent: { integerValue: String(percent) },
      guesses: { arrayValue: {} },
      ...(board ? { board: { booleanValue: true } } : {}),
    },
  },
});

async function run({ query = { q: 'ABCDEFG', p: '75' }, cat = 'bff', rows = [], env = SA, method = 'GET' } = {}) {
  process.env.FIREBASE_SERVICE_ACCOUNT = env;
  let calls = 0;
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  global.fetch = async (url) => {
    calls++;
    if (url.includes('oauth2')) return json({ access_token: 't' });
    if (url.endsWith(':runQuery')) return json(rows.length ? rows : [{ readTime: 'x' }]);
    return cat ? json({ fields: { cat: { stringValue: cat } } }) : json({}, 404);
  };
  let out;
  const res = { setHeader() {}, end: (s) => (out = JSON.parse(s)) };
  await handler({ method, query }, res);
  return { code: res.statusCode, out, calls };
}

test('sıra ve adlar doğru; eski kaydın adı sızmaz', async () => {
  const r = await run({ rows: [row('Ece', 92, true), row('Can', 83, false), row('Ali', 75, true), row(null, 75, true)] });
  assert.deepEqual(r.out, {
    total: 4,
    rank: 3,
    top: [
      { name: 'Ece', percent: 92 },
      { name: null, percent: 83 },
      { name: 'Ali', percent: 75 },
      { name: null, percent: 75 },
    ],
  });
});
test('anonim, eski sevgili ve silinmiş testte sıralama yok', async () => {
  for (const cat of ['anonim', 'eski', null]) assert.equal((await run({ cat })).code, 404);
});
test('hiç sonuç yokken boş döner, yüzde yoksa sıra null', async () => {
  assert.deepEqual((await run({ query: { q: 'ABCDEFG' } })).out, { total: 0, rank: null, top: [] });
});
test('geçersiz istek ağa çıkmaz', async () => {
  for (const o of [{ query: {} }, { query: { q: '../x' } }, { method: 'POST' }]) {
    const r = await run(o);
    assert.ok(r.code >= 400);
    assert.equal(r.calls, 0);
  }
});
