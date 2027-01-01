const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', 'data', f), 'utf8');

// Soru satırlarını metinden okur: id, şık sayısı, {name} kullanımı.
function questions(file) {
  const out = [];
  for (const line of read(file).split('\n')) {
    const m = line.match(/^\s+(\{ id: \d+,.*\}),\s*$/);
    if (m) out.push(Function('return (' + m[1] + ')')());
  }
  return out;
}

const tr = questions('questions.ts');
const en = questions('questions.en.ts');

test('soru id kümeleri iki dilde aynı ve tekil', () => {
  const ids = (l) => l.map((q) => q.id);
  assert.ok(tr.length > 500);
  assert.strictEqual(new Set(ids(tr)).size, tr.length);
  assert.deepStrictEqual(ids(tr).sort((a, b) => a - b), ids(en).sort((a, b) => a - b));
});

test('her soruda 4 farklı şık var, uzun tire yok', () => {
  for (const q of [...tr, ...en]) {
    assert.strictEqual(new Set(q.options).size, 4, 'id ' + q.id);
    assert.ok(!/[—–]/.test(q.text + q.textGuess + q.options.join('')), 'id ' + q.id);
  }
});

test('sonuç başlıkları aynı dilde tekrar etmiyor', () => {
  for (const f of ['results.ts', 'results.en.ts']) {
    const titles = [...read(f).matchAll(/ title: (['"])(.*?)\1, subtitle/g)].map((m) => m[2]);
    const dup = titles.filter((t, i) => titles.indexOf(t) !== i);
    assert.deepStrictEqual(dup, [], f);
  }
});
