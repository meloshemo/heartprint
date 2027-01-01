/**
 * api/*.js uçlarının ortak Firestore erişimi (servis hesabıyla, SDK'sız).
 * Adı alt çizgiyle başladığı için Vercel bunu ayrı bir uç olarak yayınlamaz.
 */
const crypto = require('crypto');

const PROJECT = 'heartprint-c15f2';
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1/';
const QUIZ_ID = /^[A-HJ-NP-Z2-9]{5,10}$/;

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

module.exports = { DOCS, API, QUIZ_ID, accessToken, read };
