'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, card, seq } = require('./helper.js');
const A = load();
const V = A.PROFILES.venezia, O = A.PROFILES.online;
const cards = ranks => ranks.map(card);
function pick(h) { return { total: h.total, soft: h.soft, hard: h.hard }; }

test('valore delle mani', () => {
  assert.deepEqual(pick(A.handValue(cards(['A', 'K']))), { total: 21, soft: true, hard: 11 });
  assert.deepEqual(pick(A.handValue(cards(['A', 'A', '9']))), { total: 21, soft: true, hard: 11 });
  assert.deepEqual(pick(A.handValue(cards(['A', '6', '10']))), { total: 17, soft: false, hard: 17 });
  assert.deepEqual(pick(A.handValue(cards(['K', 'Q', '5']))), { total: 25, soft: false, hard: 25 });
  assert.equal(A.handValue(cards(['A', 'A'])).total, 12);
  assert.equal(A.handValue(cards(['A', '2', '3'])).total, 16);
});

function h2(P, ranks, fromSplit) { const h = A.newHand(cards(ranks), 10, !!fromSplit, false); return A.doubleAllowedByRule(P, h); }

test('raddoppio a Venezia: totale (Asso = 1) fino a 11', () => {
  assert.equal(h2(V, ['A', '8']), true, 'Asso+8 (esempio ufficiale)');
  assert.equal(h2(V, ['A', '9']), true);
  assert.equal(h2(V, ['A', '2']), true);
  assert.equal(h2(V, ['6', '5']), true);
  assert.equal(h2(V, ['2', '2']), true);
  assert.equal(h2(V, ['6', '6']), false, '6+6 = 12 no');
  assert.equal(h2(V, ['10', '2']), false);
  assert.equal(h2(V, ['K', '9']), false);
  assert.equal(h2(V, ['2', '3', '4']), false, 'dopo tre carte no');
});
test('raddoppio dopo la divisione a Venezia: solo 9, 10, 11 (Asso = 1)', () => {
  assert.equal(h2(V, ['8', 'A'], true), true, '8+Asso = 9');
  assert.equal(h2(V, ['8', '2'], true), true);
  assert.equal(h2(V, ['8', '3'], true), true);
  assert.equal(h2(V, ['8', '4'], true), false);
  assert.equal(h2(V, ['2', '5'], true), false, '7 no');
});
test('raddoppio online: qualsiasi prima coppia di carte', () => {
  assert.equal(h2(O, ['6', '6']), true);
  assert.equal(h2(O, ['10', '9']), true);
  assert.equal(h2(O, ['8', '4'], true), true);
  assert.equal(h2(O, ['2', '3', '4']), false);
});
test('divisione: Venezia solo stesso rango, online stesso valore', () => {
  assert.equal(A.isPair(V, cards(['K', 'K'])), true);
  assert.equal(A.isPair(V, cards(['K', 'Q'])), false);
  assert.equal(A.isPair(V, cards(['10', 'K'])), false);
  assert.equal(A.isPair(O, cards(['K', 'Q'])), true);
  assert.equal(A.isPair(O, cards(['10', 'K'])), true);
  assert.equal(A.isPair(O, cards(['9', '8'])), false);
});

function start(P, ranks, bet, free) { return A.newRound(P, bet || 10, free === undefined ? 1e6 : free, seq(ranks)); }
function finishDealer(r) { let g = 0; while (r.phase === 'dealer' && g++ < 20) A.dealerStep(r); return r; }

test('Venezia: vincoli di Stai e Carta', () => {
  const r = start(V, ['5', '6', '5']); // tu 5+5 = 10, banco 6
  assert.equal(r.phase, 'player');
  const L = A.legalMoves(r);
  assert.equal(L.stand, false, 'con 10 non si sta');
  assert.match(L.standReason, /obblig/);
  assert.equal(L.hit, true);
  const r2 = start(V, ['10', '6', '9']);
  assert.equal(A.legalMoves(r2).stand, true);
  const r3 = start(V, ['10', '6', '10']);
  assert.equal(r3.hands[0].done, false);
});
test('21 non si chiede carta: fermata automatica', () => {
  const r = start(V, ['5', '6', '6', '10']); // 5+6 = 11 contro 6; chiede, 10 -> 21
  A.actHit(r);
  assert.equal(r.hands[0].done, true);
  assert.equal(r.phase, 'dealer');
});

test('pagamento: blackjack 3:2 (Venezia, il banco prende la seconda carta dopo)', () => {
  const r = start(V, ['A', '6', 'K', '5', '9']); // banco 6, poi 5, poi 9 = 20
  assert.equal(r.phase, 'dealer');
  finishDealer(r);
  assert.equal(r.phase, 'done'); assert.equal(r.results[0], 'blackjack'); assert.equal(r.net, 15);
});
test('pagamento: blackjack contro blackjack del banco = pareggio (Venezia)', () => {
  const r = start(V, ['A', '10', 'K', 'A']);
  finishDealer(r);
  assert.equal(r.net, 0); assert.equal(r.results[0], 'push');
});
test('Venezia: blackjack del banco dopo il raddoppio = si perde tutto (-2 puntate)', () => {
  const r = start(V, ['5', 'A', '6', '10', 'K']); // tu 11, banco Asso: assicurazione offerta
  assert.equal(r.phase, 'insurance');
  A.answerInsurance(r, false);
  assert.equal(r.phase, 'player');
  assert.equal(A.legalMoves(r).double, true);
  A.actDouble(r); // +10 -> 21
  assert.equal(r.hands[0].bet, 20);
  finishDealer(r); // banco Asso + K
  assert.equal(r.dealerBJ, true);
  assert.equal(r.net, -20);
});
test('Venezia: blackjack del banco dopo la divisione = si perdono entrambe le mani', () => {
  const r = start(V, ['8', 'A', '8', '3', '10', '2', '9', 'K']);
  A.answerInsurance(r, false);
  assert.equal(A.legalMoves(r).split, true);
  A.actSplit(r); // mano 1: 8+3
  assert.equal(r.hands.length, 2);
  A.actHit(r); // +10 = 21, chiusa; passa alla mano 2: 8+2
  A.actHit(r); // +9 = 19
  A.actStand(r);
  assert.equal(r.phase, 'dealer');
  finishDealer(r);
  assert.equal(r.dealerBJ, true);
  assert.equal(r.net, -20);
  assert.deepEqual(Array.from(r.results), ['lose', 'lose']);
});
test('Online: con blackjack del banco si perde solo la puntata iniziale (controllo subito)', () => {
  const r = start(O, ['10', 'A', '9', 'K']); // tu 19, banco Asso + K
  assert.equal(r.phase, 'insurance');
  A.answerInsurance(r, false);
  assert.equal(r.phase, 'done'); assert.equal(r.peekBJ, true); assert.equal(r.net, -10);
});
test('Online: tuo blackjack contro blackjack del banco = pareggio; tuo blackjack contro 6 = 3:2', () => {
  const r = start(O, ['A', '10', 'K', 'A']);
  A.answerInsurance(r, false);
  assert.equal(r.phase, 'done'); assert.equal(r.net, 0);
  const r2 = start(O, ['A', '6', 'K', '10']);
  assert.equal(r2.phase, 'done'); assert.equal(r2.net, 15);
});
test('blackjack alla pari (even money)', () => {
  const r = start(V, ['A', 'A', 'K']);
  assert.equal(r.phase, 'insurance'); assert.equal(A.offersEvenMoney(r), true);
  A.answerInsurance(r, true);
  assert.equal(r.phase, 'done'); assert.equal(r.net, 10); assert.equal(r.evenMoney, true);
});
test('assicurazione: paga 2:1 se il banco ha blackjack, si perde altrimenti', () => {
  let r = start(V, ['10', 'A', '7', 'K']); // tu 17, banco Asso; assicurati (5); stai; banco K = blackjack
  assert.equal(A.insuranceAmount(r), 5);
  A.answerInsurance(r, true);
  assert.equal(r.insurance, 5);
  A.actStand(r); finishDealer(r);
  assert.equal(r.net, -10 + 10); // perdi la puntata, l'assicurazione paga 2:1 (10)
  r = start(V, ['10', 'A', '7', '6']); // banco Asso + 6 = 17 morbido: sta; pareggio; assicurazione persa -5
  A.answerInsurance(r, true); A.actStand(r); finishDealer(r);
  assert.equal(r.net, -5);
});
test('resa online: si perde metà puntata, solo come prima mossa', () => {
  const r = start(O, ['10', '10', '6', '7']);
  assert.equal(r.phase, 'player');
  assert.equal(A.legalMoves(r).surrender, true);
  A.actSurrender(r);
  assert.equal(r.phase, 'dealer');
  finishDealer(r);
  assert.equal(r.net, -5);
  const rv = start(V, ['10', '10', '6']);
  assert.equal(A.legalMoves(rv).surrender, false, 'a Venezia non c\'è');
  const r2 = start(O, ['3', '10', '3', '6', '10']);
  A.actHit(r2);
  assert.equal(A.legalMoves(r2).surrender, false, 'dopo la prima mossa no');
});
test('raddoppio vincente e perdente (puntata aggiuntiva)', () => {
  let r = start(V, ['5', '6', '6', '10', 'K', '9']); // tu 11, banco 6; raddoppi: 10 -> 21; banco 6+K+9 sballa
  A.actDouble(r); finishDealer(r);
  assert.equal(r.net, 20); assert.equal(r.staked, 20);
  r = start(V, ['5', '9', '6', '2', '10']); // tu 11, banco 9: raddoppi, prendi 2 -> 13; banco 9+10 = 19
  A.actDouble(r); finishDealer(r);
  assert.equal(r.net, -20);
});
test('Assi divisi: una carta sola, 21 non è blackjack (alla pari), niente ridivisione', () => {
  const r = start(V, ['A', '6', 'A', 'K', '5', '10', '10']);
  assert.equal(A.legalMoves(r).split, true);
  A.actSplit(r);
  assert.equal(r.hands.length, 2);
  assert.equal(r.hands.every(h => h.done), true);
  assert.equal(r.phase, 'dealer');
  finishDealer(r); // banco 6+10+10 = 26 sballa
  assert.deepEqual(Array.from(r.results), ['win', 'win']);
  assert.equal(r.net, 20);
  assert.equal(A.handValue(r.hands[0].cards).total, 21);
  assert.notEqual(r.results[0], 'blackjack');
});
test('divisione: massimo 4 mani', () => {
  const r = start(V, ['8', '6', '8', '8', '8', '8', '8', '8', '8']);
  A.actSplit(r);
  assert.equal(A.legalMoves(r).split, true);
  A.actSplit(r);
  A.actSplit(r);
  assert.equal(r.hands.length, 4);
  assert.equal(A.legalMoves(r).split, false);
  assert.match(A.whyNot(r, 'split'), /4 mani/);
});
test('saldo insufficiente: niente raddoppio né divisione né assicurazione', () => {
  const r = start(V, ['8', '6', '8'], 10, 5);
  assert.equal(A.legalMoves(r).split, false);
  assert.match(A.whyNot(r, 'split'), /saldo/);
  const r2 = start(V, ['5', '6', '6'], 10, 5);
  assert.equal(A.legalMoves(r2).double, false);
  const r3 = start(V, ['10', 'A', '7'], 10, 4);
  assert.equal(A.canInsure(r3), false);
});
test('vittorie, sconfitte e pareggi semplici', () => {
  let r = start(V, ['10', '9', 'K', '8']); // tu 20, banco 9+8 = 17
  A.actStand(r); finishDealer(r); assert.equal(r.net, 10);
  r = start(V, ['10', '9', '8', '10']); // tu 18, banco 19
  A.actStand(r); finishDealer(r); assert.equal(r.net, -10);
  r = start(V, ['10', '9', '8', '9']); // 18 contro 18
  A.actStand(r); finishDealer(r); assert.equal(r.net, 0);
  r = start(V, ['10', '6', '6', 'K']); // tu 16, chiedi K: sballi; il banco completa comunque
  A.actHit(r); assert.equal(A.handValue(r.hands[0].cards).total, 26);
  r.draw = seq(['K', '9']);
  finishDealer(r);
  assert.equal(r.net, -10);
});
test('Hi-Lo e conteggio reale', () => {
  const deck = A.buildDeck(1);
  assert.equal(deck.reduce((s, c) => s + A.hiLo(c.rank), 0), 0, 'un mazzo intero fa 0');
  assert.equal(A.hiLo('2'), 1); assert.equal(A.hiLo('6'), 1); assert.equal(A.hiLo('7'), 0); assert.equal(A.hiLo('9'), 0);
  assert.equal(A.hiLo('10'), -1); assert.equal(A.hiLo('K'), -1); assert.equal(A.hiLo('A'), -1);
  assert.equal(A.trueCount(6, 156), 2);
  assert.equal(A.insuranceAdvice(3), true); assert.equal(A.insuranceAdvice(2.9), false);
});
