const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const handler = require('../api/notify.js');

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({
  client_email: 'a@b.c',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
});

async function run({ body = { quizId: 'ABCDEFG', resultId: 'uid1' }, method = 'POST', env = SA, result = {}, token = 'ExponentPushToken[x]', lang = 'tr', commit = 200, ageMs = 0 } = {}) {
  const calls = [];
  process.env.FIREBASE_SERVICE_ACCOUNT = env;
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  global.fetch = async (url, opts = {}) => {
    calls.push({ url, body: opts.body });
    if (url.includes('oauth2')) return json({ access_token: 't' });
    if (url.endsWith(':commit')) return commit === 200 ? json({}) : json({ error: { status: 'FAILED_PRECONDITION' } }, commit);
    if (url.includes('/results/')) {
      if (result === null) return json({}, 404);
      return json({ createTime: new Date(Date.now() - ageMs).toISOString(), updateTime: 'u1', fields: { guesserName: { stringValue: 'Ayşe' }, percent: { integerValue: '75' }, ...result } });
    }
    if (url.endsWith('/private/meta')) return token ? json({ fields: { pushToken: { stringValue: token } } }) : json({}, 404);
    if (url.includes('exp.host')) return json({ data: { status: 'ok' } });
    return json({ fields: { lang: { stringValue: lang } } });
  };
  let out;
  const res = { setHeader() {}, end: (s) => (out = JSON.parse(s)) };
  await handler({ method, body }, res);
  const push = calls.find((c) => c.url.includes('exp.host'));
  return { code: res.statusCode, status: out.status, push: push && JSON.parse(push.body), calls };
}

test('yeni sonuç için bildirim gider', async () => {
  const r = await run();
  assert.equal(r.status, 'sent');
  assert.equal(r.push.title, 'Ayşe testini çözdü! 👀');
  assert.equal(r.push.body, 'Seni %75 tanıdı. Sonucu gör →');
});
test('İngilizce testte metin İngilizce, adsızda Someone', async () => {
  const r = await run({ lang: 'en', result: { guesserName: { nullValue: null } } });
  assert.equal(r.push.title, 'Someone took your quiz! 👀');
});
test('aynı sonuç ikinci kez bildirilmez', async () => {
  for (const o of [{ result: { notifiedAt: { timestampValue: 'x' } } }, { commit: 400 }, { ageMs: 2 * 3600e3 }]) {
    const r = await run(o);
    assert.equal(r.status, 'already_handled');
    assert.equal(r.push, undefined);
  }
});
test('olmayan sonuç, token yokluğu ve eksik ayar', async () => {
  assert.equal((await run({ result: null })).code, 404);
  assert.equal((await run({ token: null })).status, 'no_token');
  assert.equal((await run({ env: '' })).code, 503);
});
test('geçersiz istek ağa çıkmaz', async () => {
  for (const o of [{ method: 'GET' }, { body: {} }, { body: { quizId: '../x', resultId: 'a' } }, { body: { quizId: 'ABCDEFG', resultId: 'a/b' } }]) {
    const r = await run(o);
    assert.ok(r.code >= 400);
    assert.equal(r.calls.length, 0);
  }
});
