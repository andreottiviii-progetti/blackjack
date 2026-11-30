'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, card } = require('./helper.js');
const { computeAll } = require('../tools/engine.js');
const A = load();
const V = A.PROFILES.venezia, O = A.PROFILES.online;
const cards = r => r.map(card);
const ALL = { canDouble: true, canSplit: true, canSurrender: true };

test('le tabelle nella pagina coincidono con il motore di calcolo', () => {
  const eng = computeAll();
  const page = JSON.parse(JSON.stringify(A.TABLES));
  assert.deepEqual(Object.keys(page).sort(), Object.keys(eng).sort());
  assert.deepEqual(Object.keys(page).sort(), Array.from(A.TABLE_KEYS).sort());
  for (const id of A.TABLE_KEYS) {
    assert.deepEqual(page[id].cells, eng[id].cells, 'celle ' + id);
    assert.deepEqual(page[id].ev, eng[id].ev, 'valori attesi ' + id);
    assert.equal(page[id].edge, eng[id].edge, 'vantaggio ' + id);
  }
});

test('vantaggio del banco giocando perfetto: nel range atteso', () => {
  const v = A.TABLES.venezia.edge * 100, o = A.TABLES.online.edge * 100;
  assert.ok(v > 0.3 && v < 0.9, 'Venezia ' + v);
  assert.ok(o > 0.2 && o < 0.7, 'online ' + o);
  assert.ok(v > o, 'a Venezia (senza carta coperta, niente resa) il banco ha più vantaggio');
  const vr = A.TABLES.venezia_resa.edge * 100, on = A.TABLES.online_noresa.edge * 100;
  assert.ok(vr < v, 'la resa a Venezia toglie vantaggio al banco: ' + vr);
  assert.ok(on > o, 'senza resa online il banco guadagna di più: ' + on);
  for (const k of A.TABLE_KEYS) assert.ok(A.TABLES[k].edge > 0, 'il vantaggio del banco deve essere positivo: ' + k + ' ' + A.TABLES[k].edge);
  assert.ok(vr > 0.2 && vr < 0.52 && on > 0.33 && on < 0.8);
});
test('caselle di resa trovate dal motore per Venezia (resa accesa)', () => {
  const T = A.TABLES.venezia_resa.cells;
  const found = [];
  ['hard', 'soft', 'pair'].forEach(kind => Object.keys(T[kind]).forEach(key => T[kind][key].forEach((c, i) => { if (c.charAt(0) === 'A') found.push(kind + ' ' + key + ' contro ' + (i + 2)); })));
  assert.ok(found.length >= 5, found.join('; '));
  assert.ok(found.includes('hard 16 contro 10') && found.includes('hard 16 contro 11') && found.includes('hard 15 contro 10') && found.includes('pair 8 contro 10'));
  // senza resa nessuna casella ha la lettera A
  ['venezia', 'online_noresa'].forEach(id => ['hard', 'soft', 'pair'].forEach(kind => Object.values(A.TABLES[id].cells[kind]).forEach(r => r.forEach(c => assert.ok(c.charAt(0) !== 'A', id)))));
});
test('Venezia con resa: spiegazione a parole (mezza puntata, in media costa di più)', () => {
  const P = A.makeProfile('venezia', true);
  assert.equal(P.tableKey, 'venezia_resa');
  const cs = cards(['6', '10']);
  const L = A.examLegal(P, cs);
  assert.equal(L.surrender, true);
  const rec = A.bestMove(P, cs, 10, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
  assert.equal(rec.action, 'surrender');
  const t = A.explainMove(P, cs, '10', rec, L, '');
  assert.match(t, /mezza puntata/); assert.match(t, /in media/); assert.match(t, /blackjack/);
  assert.equal((t.match(/ogni 100 €/g) || []).length, 1);
});

function move(P, ranks, up, ctx) { return A.bestMove(P, cards(ranks), up, ctx || ALL).action; }
const U = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, 'A': 11 };
// tabella pubblicata (europea, senza carta coperta, S17, raddoppio dopo divisione): righe come stringhe sulle colonne 2..10,A
const HARD = {
  9: 'C D D D D C C C C C', 10: 'D D D D D D D D C C', 11: 'D D D D D D D D C C',
  12: 'C C S S S C C C C C', 13: 'S S S S S C C C C C', 14: 'S S S S S C C C C C', 15: 'S S S S S C C C C C', 16: 'S S S S S C C C C C',
  17: 'S S S S S S S S S S'
};
// per ogni totale duro con due carte non uguali
const HARD_CARDS = { 9: ['4', '5'], 10: ['4', '6'], 11: ['4', '7'], 12: ['4', '8'], 13: ['4', '9'], 14: ['4', '10'], 15: ['5', '10'], 16: ['6', '10'], 17: ['7', '10'] };
const ACT = { C: 'hit', S: 'stand', D: 'double', P: 'split' };
test('Venezia: strategia dura uguale alle tabelle europee pubblicate', () => {
  for (const h of Object.keys(HARD)) {
    const row = HARD[h].split(' ');
    ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'].forEach((u, i) => {
      assert.equal(move(V, HARD_CARDS[h], U[u]), ACT[row[i]], 'duro ' + h + ' contro ' + u);
    });
  }
});
const SOFT = { 13: 'C C C D D C C C C C', 14: 'C C C D D C C C C C', 15: 'C C D D D C C C C C', 16: 'C C D D D C C C C C', 17: 'C D D D D C C C C C', 18: 'S D D D D S S C C C', 19: 'S S S S S S S S S S' };
test('Venezia: strategia morbida (A+2 ... A+8) uguale alle tabelle europee pubblicate', () => {
  for (const k of Object.keys(SOFT)) {
    const row = SOFT[k].split(' ');
    const other = String(Number(k) - 11);
    ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'].forEach((u, i) => {
      assert.equal(move(V, ['A', other], U[u]), ACT[row[i]], 'A+' + other + ' contro ' + u);
    });
  }
});
test('Venezia: coppie', () => {
  const PAIRS = {
    A: 'P P P P P P P P P C', 8: 'P P P P P P P P C C', 9: 'P P P P P S P P S S', 7: 'P P P P P P C C C C', 6: 'P P P P P C C C C C',
    5: 'D D D D D D D D C C', 4: 'C C C P P C C C C C', 3: 'P P P P P P C C C C', 2: 'P P P P P P C C C C', 10: 'S S S S S S S S S S'
  };
  for (const r of Object.keys(PAIRS)) {
    const row = PAIRS[r].split(' ');
    ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'].forEach((u, i) => {
      assert.equal(move(V, [r, r], U[u]), ACT[row[i]], 'coppia ' + r + ' contro ' + u);
    });
  }
});
test('Online (americana, resa tardiva): differenze attese', () => {
  assert.equal(move(O, ['4', '7'], 10), 'double', '11 contro 10 si raddoppia');
  assert.equal(move(O, ['4', '7'], 2), 'double');
  assert.equal(move(O, ['4', '7'], 11), 'hit', '11 contro Asso carta');
  assert.equal(move(O, ['6', '10'], 9), 'surrender', '16 contro 9');
  assert.equal(move(O, ['6', '10'], 10), 'surrender');
  assert.equal(move(O, ['6', '10'], 11), 'surrender');
  assert.equal(move(O, ['5', '10'], 10), 'surrender', '15 contro 10');
  assert.equal(move(O, ['5', '10'], 9), 'hit');
  assert.equal(move(O, ['8', '8'], 10), 'split'); assert.equal(move(O, ['8', '8'], 11), 'split');
  assert.equal(move(O, ['A', 'A'], 11), 'split');
  assert.equal(move(O, ['K', 'Q'], 6), 'stand', 'Re+Donna online: 20, si sta');
  assert.equal(move(O, ['6', '10'], 8), 'hit');
});
test('Venezia: 11 contro 10 e Asso non si raddoppia, 8-8 contro 10/Asso non si divide', () => {
  assert.equal(move(V, ['4', '7'], 10), 'hit'); assert.equal(move(V, ['4', '7'], 11), 'hit');
  assert.equal(move(V, ['8', '8'], 10), 'hit'); assert.equal(move(V, ['8', '8'], 11), 'hit');
  assert.equal(move(V, ['A', 'A'], 11), 'hit');
  assert.equal(move(V, ['6', '10'], 10), 'hit', 'niente resa a Venezia');
});
test('mosse alternative quando raddoppio, resa o divisione non sono permessi', () => {
  const noDouble = { canDouble: false, canSplit: false, canSurrender: false };
  assert.equal(move(V, ['A', '7'], 6, noDouble), 'stand', 'A7 contro 6 senza raddoppio: stai');
  assert.equal(move(V, ['A', '6'], 6, noDouble), 'hit');
  assert.equal(move(V, ['4', '7'], 6, noDouble), 'hit');
  assert.equal(move(V, ['A', '2', '4'], 6, noDouble), 'hit');
  assert.equal(move(O, ['6', '10'], 10, noDouble), 'hit', 'senza resa: carta');
  assert.equal(move(O, ['8', '8'], 6, { canDouble: true, canSplit: false, canSurrender: false }), 'stand', '16 contro 6 non divisibile: stai');
  assert.equal(move(V, ['8', '8'], 6, { canDouble: false, canSplit: false, canSurrender: false }), 'stand');
  assert.equal(move(V, ['5', '5'], 6, { canDouble: true, canSplit: true, canSurrender: false }), 'double');
  assert.equal(move(V, ['5', '5'], 6, { canDouble: false, canSplit: false, canSurrender: false }), 'hit');
});
test('ogni casella ha un codice valido e le mosse del motore sono coerenti', () => {
  for (const id of ['venezia', 'online']) {
    const P = A.PROFILES[id];
    for (const kind of ['hard', 'soft', 'pair']) {
      for (const key of Object.keys(A.TABLES[id].cells[kind])) {
        const row = A.TABLES[id].cells[kind][key];
        assert.equal(row.length, 10);
        row.forEach(code => assert.match(code, /^([CSD]|[RA]\/[CS])$/));
      }
    }
    // non si dice mai "arrenditi" a Venezia e mai "dividi" per mani non coppia
    if (id === 'venezia') Object.values(A.TABLES[id].cells.hard).concat(Object.values(A.TABLES[id].cells.soft)).forEach(r => r.forEach(c => assert.ok(!c.startsWith('A') && c !== 'D')));
  }
});
test('decisioni ovvie escluse dal punteggio', () => {
  assert.equal(A.isObvious('hard', 8), true); assert.equal(A.isObvious('hard', 9), false);
  assert.equal(A.isObvious('hard', 17), true); assert.equal(A.isObvious('hard', 16), false);
  assert.equal(A.isObvious('soft', 19), true); assert.equal(A.isObvious('soft', 18), false);
  assert.equal(A.isObvious('pair', 10), false);
});
test('pannello probabilità: banco che sballa e blackjack', () => {
  const full = A.buildDeck(6);
  // 6 mazzi tolta la carta del banco (6): sballo del banco con 6 circa 42%
  const six = full.slice(); six.splice(six.findIndex(c => c.rank === '6'), 1);
  const counts = A.unseenCounts(six, null);
  const d6 = A.dealerOutcomes(counts, 6, false);
  assert.ok(Math.abs(d6.reduce((s, x) => s + x, 0) - 1) < 1e-9, 'la distribuzione somma a 1');
  assert.ok(d6[5] > 0.38 && d6[5] < 0.46, 'sballo con 6: ' + d6[5]);
  const ace = full.slice(); ace.splice(ace.findIndex(c => c.rank === 'A'), 1);
  const dA = A.dealerOutcomes(A.unseenCounts(ace, null), 11, false);
  assert.ok(Math.abs(dA[6] - 96 / 311) < 1e-9, 'blackjack con Asso: 96/311 = ' + dA[6]);
  const pk = A.dealerOutcomes(A.unseenCounts(ace, null), 11, true);
  assert.equal(pk[6], 0, 'con carta coperta già controllata il blackjack non c\'è');
  const pr = A.computeProbs(A.unseenCounts(ace, null), 11, cards(['10', '9']), false);
  assert.ok(Math.abs(pr.win + pr.push + pr.lose - 1) < 1e-9);
  assert.ok(pr.lose >= pr.dealerBJ);
});
test('spiegazioni: non vuote e con i numeri', () => {
  const rec = A.bestMove(V, cards(['4', '7']), 10, ALL);
  const t = A.explainMove(V, cards(['4', '7']), '10', rec, { double: true }, '');
  assert.match(t, /senza carta coperta/i);
  assert.match(t, /ogni 100 €/);
  const rec2 = A.bestMove(O, cards(['6', '10']), 10, ALL);
  assert.match(A.explainMove(O, cards(['6', '10']), '10', rec2, { double: false, surrender: true }, ''), /metà puntata/);
  const rec3 = A.bestMove(V, cards(['A', '7']), 6, { canDouble: false, canSplit: false, canSurrender: false });
  assert.match(A.explainMove(V, cards(['A', '7']), '6', rec3, { double: false }, 'Si raddoppia solo con le prime due carte.'), /non si può/);
});

// ---------- spiegazioni delle scelte ----------
const countEv = t => (t.match(/ogni 100 €/g) || []).length;
const allLegal = (P, c) => { const L = A.examLegal(P, c); return { L, ctx: { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender } }; };
const zero = () => 0;

test('spiegazione: Venezia 5-5 contro 10, scelto Raddoppia: risponde prima alla scelta, una sola riga di cifre', () => {
  const cs = cards(['5', '5']);
  const { L, ctx } = allLegal(V, cs);
  const rec = A.bestMove(V, cs, 10, ctx);
  assert.equal(rec.action, 'hit');
  const t = A.explainChoice(V, cs, '10', rec, L, 'double', '');
  assert.match(t, /^Raddoppia qui è peggio/);
  assert.match(t, /blackjack/);
  assert.match(t, /perdi il doppio/);
  assert.equal(countEv(t), 1, 'una sola riga di cifre');
  assert.ok(t.lastIndexOf('ogni 100 €') > t.indexOf('chiedi carta'), 'le cifre stanno alla fine');
});
test('spiegazione: ogni scelta sbagliata in ogni casella ha motivo, mossa giusta e una sola riga di cifre', () => {
  for (const id of ['venezia', 'online']) {
    const P = A.PROFILES[id];
    for (const cell of A.allCells(P, 'all')) {
      const cs = A.makeCards(P, cell, zero, false);
      const { L, ctx } = allLegal(P, cs);
      const rec = A.bestMove(P, cs, cell.up, ctx);
      const upRank = cell.up === 11 ? 'A' : String(cell.up);
      for (const chosen of ['hit', 'stand', 'double', 'split', 'surrender']) {
        if (!L[chosen] || chosen === rec.action) continue;
        const t = A.explainChoice(P, cs, upRank, rec, L, chosen, '');
        assert.match(t, new RegExp('^' + A.ACTION_NAME[chosen] + ' qui è peggio: '), id + ' ' + JSON.stringify(cell) + ' ' + chosen);
        assert.ok(countEv(t) <= 1, 'cifre ripetute: ' + t);
        assert.ok(t.length > 80);
      }
    }
  }
});
test('spiegazione: per ogni casella diversa tra Venezia e online, il testo Venezia cita il blackjack del banco (o la resa)', () => {
  let diffs = 0;
  for (const kind of ['hard', 'soft', 'pair']) {
    for (const key of Object.keys(A.TABLES.venezia.cells[kind])) {
      for (let up = 2; up <= 11; up++) {
        const cv = A.TABLES.venezia.cells[kind][key][up - 2], co = A.TABLES.online.cells[kind][key][up - 2];
        if (cv === co) continue;
        diffs++;
        const cell = { kind, key: Number(key), up };
        const cs = A.makeCards(V, cell, zero, false);
        const { L, ctx } = allLegal(V, cs);
        const rec = A.bestMove(V, cs, up, ctx);
        const t = A.explainMove(V, cs, up === 11 ? 'A' : String(up), rec, L, '');
        const nome = kind + ' ' + key + ' contro ' + up + ' (V ' + cv + ', online ' + co + ')';
        if (up >= 10) assert.match(t, /blackjack/i, nome + ' manca il blackjack del banco: ' + t);
        if (co.charAt(0) === 'A') assert.match(t, /resa/i, nome + ' manca la resa: ' + t);
        assert.match(t, /Venezia|carta coperta|resa/i, nome);
      }
    }
  }
  assert.ok(diffs >= 6, 'caselle diverse trovate: ' + diffs);
});
test('spiegazione: 10 e 11 contro 10/Asso, 8-8 e Asso-Asso contro Asso a Venezia citano il blackjack', () => {
  for (const [ranks, up] of [[['4', '6'], 10], [['4', '6'], 11], [['4', '7'], 10], [['4', '7'], 11], [['8', '8'], 10], [['8', '8'], 11], [['A', 'A'], 11], [['5', '5'], 10]]) {
    const cs = cards(ranks);
    const { L, ctx } = allLegal(V, cs);
    const rec = A.bestMove(V, cs, up, ctx);
    assert.match(A.explainMove(V, cs, up === 11 ? 'A' : String(up), rec, L, ''), /blackjack/i, ranks.join('+') + ' contro ' + up);
  }
});

test('spiegazioni: "ogni 100 €" al massimo una volta, per ogni casella e scelta sbagliata, anche con 3+ carte e dopo divisione', () => {
  let n = 0;
  for (const id of ['venezia', 'online']) {
    const P = A.PROFILES[id];
    for (const cell of A.allCells(P, 'all')) {
      for (const variant of ['due', 'tre', 'dopo-divisione']) {
        const cs = A.makeCards(P, cell, zero, variant === 'tre');
        if (variant === 'tre' && cs.length < 3) continue;
        let L;
        if (variant === 'dopo-divisione') {
          const h = A.newHand(cs, 1, true, false);
          const fake = { P: P, hands: [h, A.newHand([card('2')], 1, true, false)], active: 0, phase: 'player', free: 1e9, acted: true };
          L = A.legalMoves(fake);
        } else L = A.examLegal(P, cs);
        const rec = A.bestMove(P, cs, cell.up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
        const upRank = cell.up === 11 ? 'A' : String(cell.up);
        for (const chosen of ['hit', 'stand', 'double', 'split', 'surrender']) {
          if (!L[chosen] || chosen === rec.action) continue;
          const txt = A.explainChoice(P, cs, upRank, rec, L, chosen, '');
          n++;
          assert.ok(countEv(txt) <= 1, id + ' ' + variant + ' ' + JSON.stringify(cell) + ' ' + chosen + ': ' + txt);
          assert.ok(!/[+−-]\d+,\d €/.test(txt.split('In cifre')[0]), 'cifre fuori dalla riga finale: ' + txt);
        }
        // anche la mossa giusta, spiegata da sola
        assert.ok(countEv(A.explainChoice(P, cs, upRank, rec, L, rec.action, '')) <= 1);
      }
    }
  }
  assert.ok(n > 1000, 'combinazioni controllate: ' + n);
});
test('spiegazione: Venezia, A+4+2 contro 3, scelto Stai: motivo a parole e una sola riga di cifre', () => {
  const cs = cards(['A', '4', '2']);
  const { L, ctx } = allLegal(V, cs);
  const rec = A.bestMove(V, cs, 3, ctx);
  assert.equal(rec.action, 'hit');
  const txt = A.explainChoice(V, cs, '3', rec, L, 'stand', '');
  assert.match(txt, /^Stai qui è peggio: fermarti a 17 morbido vince solo se il banco sballa/);
  assert.equal(countEv(txt), 1);
});
