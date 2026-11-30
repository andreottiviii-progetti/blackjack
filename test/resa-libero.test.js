'use strict';
// Resa (interruttore per profilo) e modalità libera (scheda Libero).
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, card, seq, mulberry32 } = require('./helper.js');
const A = load();
const cards = r => r.map(card);
const VR = A.makeProfile('venezia', true), VN = A.makeProfile('venezia', false);
const ON = A.makeProfile('online', false), OR = A.makeProfile('online', true);
function start(P, ranks, bet, free) { return A.newRound(P, bet || 10, free === undefined ? 1e6 : free, seq(ranks)); }
function finishDealer(r) { let g = 0; while (r.phase === 'dealer' && g++ < 20) A.dealerStep(r); return r; }
const countEv = t => (t.match(/ogni 100 €/g) || []).length;

test('profili e tabelle per ogni combinazione di profilo e resa', () => {
  assert.equal(VR.tableKey, 'venezia_resa'); assert.equal(VN.tableKey, 'venezia');
  assert.equal(OR.tableKey, 'online'); assert.equal(ON.tableKey, 'online_noresa');
  assert.equal(VR.surrender, true); assert.equal(VN.surrender, false); assert.equal(OR.surrender, true); assert.equal(ON.surrender, false);
  for (const P of [VR, VN, OR, ON]) assert.ok(A.TABLES[P.tableKey], P.tableKey);
  assert.equal(A.PROFILES.venezia.surrender, false, 'predefinito: Venezia senza resa');
  assert.equal(A.PROFILES.online.surrender, true, 'predefinito: online con resa');
});
test('Venezia con resa: il banco prende comunque la seconda carta; col blackjack la resa non vale (si perde tutto), altrimenti metà', () => {
  // banco con blackjack: la resa non salva
  let r = start(VR, ['10', '10', '6', 'A']); // tu 16, banco 10; la seconda carta del banco è un Asso
  assert.equal(A.legalMoves(r).surrender, true);
  A.actSurrender(r);
  assert.equal(r.phase, 'dealer');
  finishDealer(r);
  assert.equal(r.phase, 'done');
  assert.equal(r.dealer.length, 2, 'il banco prende la seconda carta');
  assert.equal(r.dealerBJ, true);
  assert.equal(r.net, -10, 'perdi tutta la puntata');
  assert.equal(r.results[0], 'lose');
  // banco senza blackjack: metà puntata, e il banco non pesca oltre
  r = start(VR, ['10', '10', '6', '7', '5']);
  A.actSurrender(r); finishDealer(r);
  assert.equal(r.net, -5); assert.equal(r.results[0], 'surrender');
  assert.equal(r.dealer.length, 2);
  // con assicurazione presa e blackjack del banco: -10 della puntata e +10 dell'assicurazione
  r = start(VR, ['10', 'A', '6', 'K']);
  A.answerInsurance(r, true);
  A.actSurrender(r); finishDealer(r);
  assert.equal(r.dealerBJ, true);
  assert.equal(r.net, -10 + 10);
});
test('il bottone Resa non c\'è dopo la divisione, con 3 carte o dopo la prima mossa; spento non c\'è mai', () => {
  for (const P of [VR, OR]) {
    let r = start(P, ['8', '6', '8', '3', '2', '5', '9', '9']);
    if (P.hole) r = start(P, ['8', '6', '8', '9', '3', '2', '5', '9', '9']);
    assert.equal(A.legalMoves(r).surrender, true, P.tableKey + ' prima mossa');
    A.actSplit(r);
    assert.equal(A.legalMoves(r).surrender, false, P.tableKey + ' dopo divisione');
    r = start(P, ['2', '6', '3', '2', '5', '9']);
    if (P.hole) r = start(P, ['2', '6', '3', '9', '2', '5', '9']);
    A.actHit(r);
    assert.equal(r.hands[0].cards.length, 3);
    assert.equal(A.legalMoves(r).surrender, false, P.tableKey + ' con 3 carte');
  }
  for (const P of [VN, ON]) {
    const r = start(P, ['10', '10', '6', '9', '4']);
    assert.equal(A.legalMoves(r).surrender, false, P.tableKey + ' interruttore spento');
    assert.equal(A.bestMove(P, cards(['6', '10']), 10, { canDouble: true, canSplit: false, canSurrender: false }).action, 'hit');
  }
});
test('Online resta resa tardiva: dopo il controllo del blackjack, si perde metà puntata', () => {
  const r = start(OR, ['10', '10', '6', '7']);
  A.actSurrender(r); finishDealer(r);
  assert.equal(r.net, -5);
  const r2 = start(OR, ['10', 'A', '6', 'K']); // il banco ha blackjack: la mano finisce prima, si perde tutta la puntata
  A.answerInsurance(r2, false);
  assert.equal(r2.net, -10);
});
test('spiegazioni: una sola riga di cifre in tutte le quattro varianti (anche 3 carte e dopo divisione)', () => {
  let n = 0;
  for (const P of [VR, VN, OR, ON]) {
    for (const cell of A.allCells(P, 'all')) {
      for (const variant of ['due', 'tre', 'div']) {
        const cs = A.makeCards(P, cell, () => 0, variant === 'tre');
        if (variant === 'tre' && cs.length < 3) continue;
        let L;
        if (variant === 'div') L = A.legalMoves({ P, hands: [A.newHand(cs, 1, true, false), A.newHand([card('2')], 1, true, false)], active: 0, phase: 'player', free: 1e9, acted: true });
        else L = A.examLegal(P, cs);
        const rec = A.bestMove(P, cs, cell.up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
        const upRank = cell.up === 11 ? 'A' : String(cell.up);
        for (const chosen of ['hit', 'stand', 'double', 'split', 'surrender']) {
          if (!L[chosen] || chosen === rec.action) continue;
          const t = A.explainChoice(P, cs, upRank, rec, L, chosen, '');
          n++;
          assert.ok(countEv(t) <= 1, P.tableKey + ' ' + JSON.stringify(cell) + ' ' + chosen + ': ' + t);
        }
      }
    }
  }
  assert.ok(n > 2000, String(n));
});
test('Venezia con resa: ogni casella di resa ha una spiegazione a parole', () => {
  let found = 0;
  for (const cell of A.allCells(VR, 'all')) {
    if (A.codeOf(VR, cell.kind, cell.key, cell.up).charAt(0) !== 'A') continue;
    const cs = A.makeCards(VR, cell, () => 0, false);
    const L = A.examLegal(VR, cs);
    const rec = A.bestMove(VR, cs, cell.up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
    assert.equal(rec.action, 'surrender');
    const t = A.explainMove(VR, cs, cell.up === 11 ? 'A' : String(cell.up), rec, L, '');
    assert.match(t, /mezza puntata/); found++;
  }
  assert.ok(found >= 5);
});
for (const P of [VR, ON]) {
  test('simulazione 150000 mani, strategia perfetta, ' + P.tableKey, () => {
    const rng = mulberry32(99), deck = A.buildDeck(6), n = 150000;
    let sum = 0, sum2 = 0;
    for (let i = 0; i < n; i++) {
      const sh = deck.slice();
      const draw = () => { const k = Math.floor(rng() * sh.length); const c = sh[k]; sh[k] = sh[sh.length - 1]; sh.pop(); return c; };
      const r = A.newRound(P, 10, 1e9, draw);
      A.playPerfect(r);
      assert.equal(r.phase, 'done');
      const x = r.net / 10; sum += x; sum2 += x * x;
    }
    const mean = sum / n, se = Math.sqrt(sum2 / n - mean * mean) / Math.sqrt(n), theory = -A.TABLES[P.tableKey].edge;
    console.log('  ' + P.tableKey + ': ' + (mean * 100).toFixed(3) + '% ± ' + (se * 100).toFixed(3) + ' (teorico ' + (theory * 100).toFixed(3) + '%)');
    assert.ok(Math.abs((mean - theory) / se) < 4);
  });
}

// ---------- scheda Libero ----------
test('Libero: nessun testo di consiglio nei messaggi del tavolo', () => {
  const P = VN, cs = cards(['10', '6']);
  const L = A.examLegal(P, cs);
  const rec = A.bestMove(P, cs, 10, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
  assert.equal(A.decisionFeedback(true, P, cs, '10', rec, L, 'stand', ''), null, 'nessun riquadro in modalità libera');
  assert.equal(A.decisionFeedback(true, P, cs, '10', rec, L, 'hit', ''), null);
  assert.equal(A.outcomeQualityLine(true, [false, true], 'lose'), '', 'nessuna riga sulla qualità nell\'esito');
  assert.equal(A.outcomeQualityLine(true, [true], 'win'), '');
  // la scheda Gioca invece commenta
  const fb = A.decisionFeedback(false, P, cs, '10', rec, L, 'stand', '');
  assert.equal(fb.correct, false); assert.match(fb.head, /Scelta da evitare/); assert.ok(fb.text.length > 50);
  assert.match(A.outcomeQualityLine(false, [false], 'lose'), /scelta da evitare/);
});
test('Libero: il riepilogo elenca esattamente le decisioni sbagliate registrate', () => {
  const sess = A.newSession();
  const rec = (P, ranks, up, chosen) => {
    const cs = cards(ranks), L = A.examLegal(P, cs);
    const r = A.bestMove(P, cs, up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
    const correct = r.action === chosen;
    A.sessionAddDecision(sess, { correct, obvious: A.isObvious(r.cell.kind, r.cell.key, r.code), err: correct ? null : A.makeErrorEntry(P, cs, up === 11 ? 'A' : String(up), r, L, chosen, '') });
    return correct;
  };
  assert.equal(rec(VN, ['10', '6'], 10, 'stand'), false);       // giusto: carta
  assert.equal(rec(VN, ['10', '6'], 6, 'stand'), true);
  assert.equal(rec(VN, ['5', '5'], 10, 'double'), false);       // giusto: carta
  assert.equal(rec(VN, ['4', '3'], 5, 'hit'), true);            // ovvio
  assert.equal(rec(VN, ['4', '3'], 5, 'stand'), false);         // errore su mano ovvia (non conta nella %)
  assert.equal(rec(OR, ['6', '10'], 9, 'hit'), false);          // giusto: arrendersi
  assert.equal(rec(VN, ['8', '8'], 6, 'split'), true);
  A.sessionAddHand(sess, 10); A.sessionAddHand(sess, -25); A.sessionAddHand(sess, 7.5);
  const s = A.sessionSummary(sess);
  assert.equal(s.hands, 3); assert.equal(s.net, -7.5);
  assert.equal(s.errors.length, 4, 'esattamente le decisioni sbagliate');
  assert.deepEqual(Array.from(s.errors.map(e => e.title)), [
    'Duro 16 contro 10: hai fatto Stai, meglio Carta',
    'Coppia 5-5 contro 10: hai fatto Raddoppia, meglio Carta',
    'Duro 7 contro 5: hai fatto Stai, meglio Carta',
    'Duro 16 contro 9: hai fatto Carta, meglio Arrenditi'
  ]);
  s.errors.forEach(e => { assert.equal(countEv(e.text), 1); assert.ok(e.text.length > 80); });
  assert.match(s.errors[1].text, /blackjack/);
  // % di scelte giuste: solo non ovvie (le due scelte sul 7 contro 5 sono ovvie): 7 decisioni, 5 non ovvie, 2 giuste
  assert.equal(sess.all, 7);
  assert.equal(sess.total, 5);
  assert.equal(sess.correct, 2);
  assert.equal(s.pct, 40);
  // sessione vuota
  const e = A.sessionSummary(A.newSession());
  assert.equal(e.errors.length, 0); assert.equal(e.pct, null);
});
test('Libero: l\'errore sull\'assicurazione si rispiega a fine sessione', () => {
  const sess = A.newSession();
  A.sessionAddDecision(sess, { correct: false, obvious: false, err: { ins: true, p: 'venezia', take: true, nat: false, useCount: false, tc: 0 } });
  const s = A.sessionSummary(sess);
  assert.equal(s.errors.length, 1);
  assert.match(s.errors[0].title, /Assicurazione: hai preso l'assicurazione, meglio niente assicurazione/);
  assert.match(s.errors[0].text, /30,9%/);
});
