'use strict';
// Simulazione: il motore di gioco della pagina + la strategia perfetta della pagina devono dare un risultato medio
// coerente con il vantaggio del banco calcolato dal motore di calcolo. Controlla che gioco e strategia siano coerenti.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, mulberry32 } = require('./helper.js');
const A = load();

const HANDS = Number(process.env.BJ_SIM_HANDS || 200000);

function simulate(P, n, seed) {
  const rng = mulberry32(seed);
  const deck = A.buildDeck(P.decks);
  let sum = 0, sum2 = 0, extraStake = 0;
  for (let i = 0; i < n; i++) {
    const sh = deck.slice();
    const draw = () => { const k = Math.floor(rng() * sh.length); const c = sh[k]; sh[k] = sh[sh.length - 1]; sh.pop(); return c; };
    const r = A.newRound(P, 10, 1e9, draw);
    A.playPerfect(r);
    assert.equal(r.phase, 'done');
    const x = r.net / 10;
    sum += x; sum2 += x * x;
  }
  const mean = sum / n, sd = Math.sqrt(sum2 / n - mean * mean);
  return { mean, se: sd / Math.sqrt(n) };
}

for (const id of ['venezia', 'online']) {
  test('simulazione di ' + HANDS + ' mani con strategia perfetta (' + id + ')', () => {
    const P = A.PROFILES[id];
    const { mean, se } = simulate(P, HANDS, id === 'venezia' ? 12345 : 6789);
    const theory = -A.TABLES[id].edge;
    const z = (mean - theory) / se;
    console.log('  ' + id + ': risultato medio ' + (mean * 100).toFixed(3) + '% ± ' + (se * 100).toFixed(3) + ' (teorico ' + (theory * 100).toFixed(3) + '%), scarto ' + z.toFixed(2) + ' errori standard');
    assert.ok(Math.abs(z) < 4, 'risultato incoerente con la teoria: ' + z.toFixed(2) + ' errori standard');
  });
}

test('la strategia perfetta non finisce mai in uno stato bloccato (nessuna mano resta aperta)', () => {
  const rng = mulberry32(42);
  for (const id of ['venezia', 'online']) {
    const P = A.PROFILES[id];
    for (let i = 0; i < 3000; i++) {
      const sh = A.shuffle(A.buildDeck(P.decks), rng);
      const r = A.newRound(P, 10, 1e9, () => sh.pop());
      A.playPerfect(r);
      assert.equal(r.phase, 'done');
      assert.ok(r.hands.length >= 1 && r.hands.length <= 4);
      assert.ok(Number.isFinite(r.net));
    }
  }
});
