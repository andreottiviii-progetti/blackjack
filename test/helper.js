'use strict';
// Estrae dall'HTML finale i blocchi di funzioni pure (marcatori START/END) e li carica in un contesto isolato.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function between(startMark, endMark) {
  const a = HTML.indexOf(startMark), b = HTML.indexOf(endMark);
  if (a < 0 || b < 0 || b < a) throw new Error('marcatori non trovati: ' + startMark);
  return HTML.slice(a, b + endMark.length);
}
const TABLES_SRC = between('// TABLES-START', '// TABLES-END');
const CORE_SRC = between('// CORE-START', '// CORE-END');

function load() {
  const ctx = {};
  vm.createContext(ctx);
  const exportNames = ['TABLES', 'PROFILES', 'RANKS', 'SUITS', 'cardValue', 'handValue', 'isPair', 'bestMove', 'cellFor', 'isObvious', 'cellKey', 'newHand',
    'legalMoves', 'whyNot', 'newRound', 'answerInsurance', 'offersEvenMoney', 'canInsure', 'insuranceAmount', 'actHit', 'actStand', 'actDouble', 'actSplit', 'actSurrender',
    'dealerStep', 'finalize', 'recommend', 'playPerfect', 'buildDeck', 'shuffle', 'hiLo', 'trueCount', 'insuranceAdvice', 'dealerOutcomes', 'computeProbs', 'unseenCounts',
    'explainMove', 'explainChoice', 'explainBody', 'whyWorse', 'makeProfile', 'TABLE_KEYS', 'decisionFeedback', 'outcomeQualityLine', 'newSession', 'sessionAddHand', 'sessionAddDecision', 'makeErrorEntry', 'sessionSummary', 'cellTitle', 'insuranceExplain', 'allCells', 'pickCell', 'makeCards', 'examLegal', 'codeOf', 'fmtEur', 'fmtNum', 'curHand',
    'doubleAllowedByRule', 'isNatural', 'ACTION_NAME', 'roundCards', 'dealerNeedsToPlay', 'evOfCell'];
  vm.runInContext(TABLES_SRC + '\n' + CORE_SRC + '\nglobalThis.API = {' + exportNames.join(',') + '};', ctx);
  return ctx.API;
}

// carta da stringa: 'K' -> {rank:'K', suit:'♠'}
function card(r) { return { rank: r, suit: '♠' }; }
// funzione "pesca" che dà le carte indicate, nell'ordine
function seq(ranks) {
  const a = ranks.slice();
  return function () { if (!a.length) throw new Error('carte finite'); return card(a.shift()); };
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

module.exports = { HTML, ROOT, TABLES_SRC, CORE_SRC, load, card, seq, mulberry32 };
