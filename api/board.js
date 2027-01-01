/**
 * "SENİ EN İYİ KİM TANIYOR" SIRALAMASI  (Vercel sunucu fonksiyonu)
 *
 * GET /api/board?q=TESTKODU&p=YÜZDE → { total, rank, top: [{ name, percent }] }
 *
 * NEDEN SUNUCUDA: Firestore kuralları sonuçları yalnızca test sahibine açar ve
 * öyle kalmalı (sonuçta verilen cevaplar da duruyor). Bu uç yalnızca ad ve
 * yüzdeyi döndürür.
 *
 * GİZLİLİK: ad yalnızca kişi "adın sıralamada görünür" notunu gördüğü sürümden
 * yazdıysa döner (board: true). Eski kayıtlar adsız sayılır. Anonim ve eski
 * sevgili testlerinde sıralama hiç yoktur.
 */
const { DOCS, API, QUIZ_ID, accessToken, read } = require('./_firestore');

const NO_BOARD = ['anonim', 'eski'];
const TOP = 10;
const MAX_ROWS = 300;

module.exports = async (req, res) => {
  const reply = (code, body) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') return reply(405, { status: 'method' });
  const { q, p } = req.query || {};
  if (typeof q !== 'string' || !QUIZ_ID.test(q)) return reply(400, { status: 'bad_request' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return reply(503, { status: 'not_configured' });

  try {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    const auth = { Authorization: 'Bearer ' + (await accessToken(sa)) };
    const quiz = await read('quizzes/' + q, auth);
    const cat = quiz && quiz.fields && quiz.fields.cat && quiz.fields.cat.stringValue;
    if (!quiz || NO_BOARD.includes(cat)) return reply(404, { status: 'not_found' });

    const r = await fetch(API + DOCS + '/quizzes/' + q + ':runQuery', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'results' }],
          select: {
            fields: [{ fieldPath: 'guesserName' }, { fieldPath: 'percent' }, { fieldPath: 'board' }],
          },
          orderBy: [{ field: { fieldPath: 'percent' }, direction: 'DESCENDING' }],
          limit: MAX_ROWS,
        },
      }),
    });
    if (!r.ok) throw new Error('sorgu: ' + r.status);
    const rows = (await r.json())
      .filter((x) => x.document)
      .map((x) => {
        const f = x.document.fields || {};
        const named = f.board && f.board.booleanValue === true;
        const raw = (named && f.guesserName && f.guesserName.stringValue) || '';
        return {
          name: raw.replace(/\s+/g, ' ').trim().slice(0, 20) || null,
          percent: Number(f.percent && (f.percent.integerValue || f.percent.doubleValue)) || 0,
        };
      });
    const mine = Number(p);
    const rank = Number.isFinite(mine) ? rows.filter((x) => x.percent > mine).length + 1 : null;
    return reply(200, { total: rows.length, rank, top: rows.slice(0, TOP) });
  } catch (e) {
    console.error('Sıralama hatası:', e.message);
    return reply(500, { status: 'error' });
  }
};
