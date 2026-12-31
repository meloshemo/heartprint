/**
 * "TESTİNİ ÇÖZDÜLER" BİLDİRİMİ  (Vercel sunucu fonksiyonu)
 *
 * NEDEN VAR: aynı işi functions/index.js (Cloud Function) yapıyordu, ama o
 * yalnızca ücretli Firebase planında çalışır. Bu uç ücretsiz planda çalışır.
 * İKİSİ AYNI ANDA AÇIK OLMAMALI: bildirim iki kez gider, sayaç iki artar.
 *
 * GÜVENLİK: istemciden yalnızca kimlikler alınır; ad ve yüzde Firestore'dan
 * okunur. Sonuç yeni olmalı ve her sonuç için tek bildirim gider, bu yüzden
 * uca doğrudan istek atmak spam üretmez.
 *
 * KURULUM: Vercel → Settings → Environment Variables →
 *   FIREBASE_SERVICE_ACCOUNT = servis hesabı JSON'unun tamamı
 */
const crypto = require('crypto');

const PROJECT = 'heartprint-c15f2';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1/';
const QUIZ_ID = /^[A-HJ-NP-Z2-9]{5,10}$/;
const RESULT_ID = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_AGE_MS = 60 * 60 * 1000;

const b64 = (v) => Buffer.from(v).toString('base64url');

async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const body =
    b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) +
    '.' +
    b64(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 600,
      })
    );
  const sig = crypto.sign('RSA-SHA256', Buffer.from(body), sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: body + '.' + sig,
    }).toString(),
  });
  if (!r.ok) throw new Error('kimlik alınamadı: ' + r.status);
  return (await r.json()).access_token;
}

async function read(path, auth) {
  const r = await fetch(API + DOCS + '/' + path, { headers: auth });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('okunamadı: ' + r.status);
  return r.json();
}

module.exports = async (req, res) => {
  const reply = (code, status) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ status }));
  };
  if (req.method !== 'POST') return reply(405, 'method');

  let quizId, resultId;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    ({ quizId, resultId } = body || {});
  } catch (_) {
    return reply(400, 'bad_request');
  }
  if (
    typeof quizId !== 'string' || !QUIZ_ID.test(quizId) ||
    typeof resultId !== 'string' || !RESULT_ID.test(resultId)
  ) {
    return reply(400, 'bad_request');
  }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return reply(503, 'not_configured');

  try {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    const auth = { Authorization: 'Bearer ' + (await accessToken(sa)) };
    const quizPath = 'quizzes/' + quizId;
    const resultPath = quizPath + '/results/' + resultId;
    const [quiz, result, meta] = await Promise.all([
      read(quizPath, auth),
      read(resultPath, auth),
      read(quizPath + '/private/meta', auth),
    ]);
    if (!quiz || !result) return reply(404, 'not_found');
    const rf = result.fields || {};
    if (rf.notifiedAt || Date.now() - Date.parse(result.createTime) > MAX_AGE_MS) {
      return reply(200, 'already_handled');
    }

    // İşaretleme ve sayaç tek işlemde. updateTime koşulu, aynı anda gelen iki
    // istekten yalnızca birinin geçmesini sağlar.
    const commit = await fetch(API + DOCS + ':commit', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: DOCS + '/' + resultPath,
              fields: { notifiedAt: { timestampValue: new Date().toISOString() } },
            },
            updateMask: { fieldPaths: ['notifiedAt'] },
            currentDocument: { updateTime: result.updateTime },
          },
          {
            transform: {
              document: DOCS + '/' + quizPath,
              fieldTransforms: [{ fieldPath: 'playCount', increment: { integerValue: '1' } }],
            },
            currentDocument: { exists: true },
          },
        ],
      }),
    });
    if (!commit.ok) {
      const err = await commit.json().catch(() => ({}));
      if (err.error && ['FAILED_PRECONDITION', 'ABORTED'].includes(err.error.status)) {
        return reply(200, 'already_handled');
      }
      throw new Error('işaretlenemedi: ' + commit.status);
    }

    const token = meta && meta.fields && meta.fields.pushToken && meta.fields.pushToken.stringValue;
    if (!token || !/^Expo(nent)?PushToken\[[^\]]+\]$/.test(token)) return reply(200, 'no_token');

    const en = quiz.fields.lang && quiz.fields.lang.stringValue === 'en';
    const raw = (rf.guesserName && rf.guesserName.stringValue) || '';
    const who = raw.replace(/\s+/g, ' ').trim().slice(0, 40) || (en ? 'Someone' : 'Biri');
    const pct = Number(rf.percent && (rf.percent.integerValue || rf.percent.doubleValue)) || 0;
    const push = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        to: token,
        sound: 'default',
        title: en ? `${who} took your quiz! 👀` : `${who} testini çözdü! 👀`,
        body: en ? `They know you ${pct}%. See the result →` : `Seni %${pct} tanıdı. Sonucu gör →`,
        data: { quizId },
        channelId: 'default',
      }),
    });
    const ticket = await push.json().catch(() => ({}));
    if (!push.ok || (ticket.data && ticket.data.status === 'error')) {
      console.error('Push reddedildi:', push.status, JSON.stringify(ticket.data && ticket.data.details));
      return reply(502, 'push_failed');
    }
    return reply(200, 'sent');
  } catch (e) {
    console.error('Bildirim hatası:', e.message);
    return reply(500, 'error');
  }
};
