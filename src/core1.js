// CORE-START
// Funzioni pure (nessun accesso al DOM): carte, regole dei due profili, motore di una mano, strategia, conteggio.
// Testate in Node: vedi cartella test/.
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];
const UP_VALUES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

// Regole dei due profili. Le note spiegano da dove viene ogni scelta.
const PROFILES = {
  venezia: {
    id: 'venezia', tableKey: 'venezia', name: 'Venezia / Italia', decks: 6,
    hole: false,            // il banco riceve la seconda carta solo dopo i giocatori
    surrender: false,       // la resa non esiste
    mustHitLow: true,       // obbligo di chiedere carta con totale 11 o meno
    splitByRank: true,      // si divide solo con due carte dello stesso rango
    doubleFirst: 'hard11',  // raddoppio con totale (Asso = 1) fino a 11
    doubleAfterSplit: 'hard9to11',
    maxHands: 4,
    bjLossAll: true         // assunzione: col blackjack del banco si perde tutto (anche raddoppi e divisioni)
  },
  online: {
    id: 'online', tableKey: 'online', name: 'Online / estero', decks: 6,
    hole: true, surrender: true, mustHitLow: false, splitByRank: false,
    doubleFirst: 'any', doubleAfterSplit: 'any', maxHands: 4, bjLossAll: false
  }
};

// Profilo con l'interruttore "Resa": Venezia di base senza resa, online di base con resa tardiva.
// A Venezia, con la resa accesa, si sceglie prima che il banco prenda la seconda carta (resa "anticipata" per forza di cose).
function makeProfile(id, resa) {
  const p = Object.assign({}, PROFILES[id]);
  p.surrender = !!resa;
  p.tableKey = id === 'venezia' ? (resa ? 'venezia_resa' : 'venezia') : (resa ? 'online' : 'online_noresa');
  return p;
}
const TABLE_KEYS = ['venezia', 'venezia_resa', 'online', 'online_noresa'];

function cardValue(rank) {
  if (rank === 'A') return 11;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank);
}
// Totale della mano. soft = true se un Asso conta ancora 11; hard = totale con tutti gli Assi a 1.
function handValue(cards) {
  let total = 0, aces = 0, hard = 0;
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].rank;
    if (r === 'A') { aces++; total += 11; hard += 1; } else { const v = cardValue(r); total += v; hard += v; }
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return { total: total, soft: aces > 0, hard: hard };
}
// Coppia dividibile secondo il profilo: Venezia = stesso rango, online = stesso valore.
function isPair(P, cards) {
  if (cards.length !== 2) return false;
  return P.splitByRank ? cards[0].rank === cards[1].rank : cardValue(cards[0].rank) === cardValue(cards[1].rank);
}
function dealerCardName(rank) {
  switch (rank) {
    case 'A': return 'un Asso';
    case 'K': return 'un Re (vale 10)';
    case 'Q': return 'una Donna (vale 10)';
    case 'J': return 'un Fante (vale 10)';
    default: return 'un ' + rank;
  }
}
function fmtNum(x, dec) { // numero all'italiana, con la virgola
  const s = (Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec).replace('.', ',');
  return s;
}
function fmtEur(x) { // 1.234,5 €  (senza decimali se interi)
  const neg = x < 0; const a = Math.abs(Math.round(x * 100) / 100);
  let s = a % 1 === 0 ? String(a) : a.toFixed(2);
  let parts = s.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  s = parts.join(',');
  return (neg ? '−' : '') + s + ' €';
}
function fmtSigned(x, suffix) { // +12,3 oppure −4,5
  const r = Math.round(x * 10) / 10;
  const s = fmtNum(Math.abs(r), 1);
  return (r > 0 ? '+' : r < 0 ? '−' : '') + s + (suffix || '');
}

// ---------- scarpa (usata dalla pagina e dai test) ----------
function buildDeck(decks) {
  const d = [];
  for (let n = 0; n < decks; n++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) d.push({ rank: RANKS[r], suit: SUITS[s] });
  return d;
}
function shuffle(d, rng) {
  rng = rng || Math.random;
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
  return d;
}

// ---------- Hi-Lo ----------
function hiLo(rank) {
  if (rank === 'A' || rank === '10' || rank === 'J' || rank === 'Q' || rank === 'K') return -1;
  const v = Number(rank);
  return v <= 6 ? 1 : 0;
}
function trueCount(running, cardsLeft) {
  const decksLeft = Math.max(cardsLeft / 52, 0.25);
  return running / decksLeft;
}
// Assicurazione: conviene solo con conteggio reale +3 o più (deviazione unica).
function insuranceAdvice(tc) { return tc >= 3; }

// ---------- strategia ----------
function tableOf(P) { return TABLES[P.tableKey]; }
function codeOf(P, kind, key, up) {
  const t = tableOf(P).cells[kind][key];
  return t ? t[up - 2] : null;
}
function evOfCell(P, kind, key, up) {
  const t = tableOf(P).ev[kind][key];
  return t ? t[up - 2] : null;
}
// Quale casella della tabella vale per queste carte? Restituisce {kind, key, code}.
function cellFor(P, cards, up, canSplit) {
  if (canSplit && isPair(P, cards)) {
    const v = cardValue(cards[0].rank);
    return { kind: 'pair', key: v, code: codeOf(P, 'pair', v, up) };
  }
  const hv = handValue(cards);
  if (hv.soft) return { kind: 'soft', key: hv.total, code: codeOf(P, 'soft', Math.min(hv.total, 21), up) };
  const h = Math.max(4, Math.min(hv.total, 21));
  return { kind: 'hard', key: h, code: codeOf(P, 'hard', h, up) };
}
const ACTION_OF = { C: 'hit', S: 'stand', R: 'double', A: 'surrender', D: 'split' };
// Mossa giusta per la mano, tenendo conto di ciò che è davvero permesso adesso.
// ctx = { canDouble, canSplit, canSurrender }. Restituisce { action, cell, code, fallback }.
function bestMove(P, cards, up, ctx) {
  const cell = cellFor(P, cards, up, !!ctx.canSplit);
  const code = cell.code;
  const first = code.charAt(0), alt = code.length > 1 ? code.charAt(2) : first;
  let act = ACTION_OF[first], fallback = false;
  if (first === 'R' && !ctx.canDouble) { act = ACTION_OF[alt]; fallback = true; }
  if (first === 'A' && !ctx.canSurrender) { act = ACTION_OF[alt]; fallback = true; }
  if (first === 'D' && !ctx.canSplit) { act = 'hit'; fallback = true; }
  return { action: act, cell: cell, code: code, fallback: fallback };
}
// Decisione "ovvia"? (non conta nella percentuale di scelte giuste)
function isObvious(kind, key, code) {
  if (code && /^[ARD]/.test(code)) return false; // raddoppio, resa e divisione non sono mai "ovvi"
  if (kind === 'hard') return key <= 8 || key >= 17;
  if (kind === 'soft') return key >= 19;
  return false;
}
function cellKey(kind, key, up) { return (kind === 'hard' ? 'h' : kind === 'soft' ? 's' : 'p') + key + '-' + up; }

// ---------- mano: regole di raddoppio, divisione, resa ----------
function newHand(cards, bet, fromSplit, splitAces) {
  return { cards: cards, bet: bet, fromSplit: !!fromSplit, splitAces: !!splitAces, done: false, doubled: false, surrendered: false, result: null, net: 0 };
}
function isNatural(r, h) {
  return r.hands.length === 1 && !h.fromSplit && h.cards.length === 2 && handValue(h.cards).total === 21;
}
function doubleAllowedByRule(P, h) {
  if (h.cards.length !== 2 || h.splitAces || h.doubled) return false;
  const hv = handValue(h.cards);
  if (P.doubleFirst === 'any') return true;
  if (h.fromSplit) return hv.hard >= 9 && hv.hard <= 11;
  return hv.hard <= 11;
}
function legalMoves(r) {
  const P = r.P, h = r.hands[r.active];
  const out = { hit: false, stand: false, double: false, split: false, surrender: false, standReason: '' };
  if (r.phase !== 'player' || !h || h.done) return out;
  const hv = handValue(h.cards);
  out.hit = hv.total < 21 && !h.doubled && !h.splitAces;
  out.stand = true;
  if (P.mustHitLow && hv.total <= 11) {
    out.stand = false;
    out.standReason = 'Con 11 o meno il regolamento obbliga a chiedere carta: non si può restare.';
  }
  out.double = doubleAllowedByRule(P, h) && r.free >= h.bet;
  out.split = h.cards.length === 2 && isPair(P, h.cards) && !h.splitAces && r.hands.length < P.maxHands && r.free >= h.bet;
  out.surrender = P.surrender && r.hands.length === 1 && !h.fromSplit && h.cards.length === 2 && !r.acted;
  return out;
}
// Spiega perché una mossa che sembrerebbe possibile non lo è (per i messaggi della pagina).
function whyNot(r, move) {
  const P = r.P, h = r.hands[r.active];
  if (!h) return '';
  if (move === 'double') {
    if (h.cards.length !== 2) return 'Si raddoppia solo con le prime due carte.';
    if (!doubleAllowedByRule(P, h)) return h.fromSplit ? 'Dopo una divisione si raddoppia solo con 9, 10 o 11 (Asso = 1).' : 'A Venezia si raddoppia solo con totale 11 o meno (Asso = 1).';
    if (r.free < h.bet) return 'Non hai abbastanza saldo per raddoppiare.';
  }
  if (move === 'split') {
    if (!isPair(P, h.cards)) return P.splitByRank ? 'A Venezia si dividono solo carte dello stesso rango (Re + Donna no).' : 'Si divide solo con due carte di pari valore.';
    if (r.hands.length >= P.maxHands) return 'Hai già 4 mani: non si divide ancora.';
    if (r.free < h.bet) return 'Non hai abbastanza saldo per dividere.';
  }
  return '';
}

// ---------- motore di una mano ----------
// P = profilo; bet = puntata iniziale; free = saldo disponibile DOPO aver puntato; draw = funzione che dà la prossima carta.
function newRound(P, bet, free, draw) {
  const r = { P: P, bet: bet, free: free, draw: draw, dealer: [], hands: [], active: 0, insurance: 0, evenMoney: false,
    phase: 'player', holeShown: false, acted: false, peekBJ: false, net: 0, staked: bet, results: null, dealerBJ: false, endNote: '' };
  const p1 = draw(), d1 = draw(), p2 = draw();
  r.hands = [newHand([p1, p2], bet, false, false)];
  r.dealer = [d1];
  if (P.hole) r.dealer.push(draw());
  if (cardValue(d1.rank) === 11) { r.phase = 'insurance'; return r; }
  afterInsurance(r);
  return r;
}
function dealerHasBJ(r) { return r.dealer.length >= 2 && handValue(r.dealer.slice(0, 2)).total === 21; }
function insuranceAmount(r) { return r.bet / 2; }
function canInsure(r) { return r.phase === 'insurance' && r.free >= insuranceAmount(r) && !isNatural(r, r.hands[0]); }
function offersEvenMoney(r) { return r.phase === 'insurance' && isNatural(r, r.hands[0]); }

// take = true: prende l'assicurazione (o il blackjack alla pari se hai blackjack).
function answerInsurance(r, take) {
  if (r.phase !== 'insurance') return r;
  if (take && offersEvenMoney(r)) {
    r.evenMoney = true;
    r.net = r.bet; r.staked = r.bet;
    r.hands[0].result = 'evenmoney'; r.hands[0].net = r.bet; r.hands[0].done = true;
    r.results = ['evenmoney'];
    r.phase = 'done'; r.holeShown = true;
    return r;
  }
  if (take && canInsure(r)) { r.insurance = insuranceAmount(r); r.free -= r.insurance; r.staked += r.insurance; }
  afterInsurance(r);
  return r;
}
function afterInsurance(r) {
  const P = r.P, up = cardValue(r.dealer[0].rank);
  const nat = isNatural(r, r.hands[0]);
  if (P.hole && (up === 10 || up === 11) && dealerHasBJ(r)) {
    r.peekBJ = true; r.holeShown = true; r.dealerBJ = true;
    finalize(r); return;
  }
  if (nat) {
    if (P.hole) { r.holeShown = true; finalize(r); return; }
    r.phase = 'dealer'; return; // Venezia: il banco prende la seconda carta, poi si paga
  }
  r.phase = 'player';
  advance(r);
}
// Passa alla prossima mano da giocare; dopo una divisione la mano riceve la seconda carta.
function advance(r) {
  for (let i = 0; i < r.hands.length; i++) {
    const h = r.hands[i];
    if (h.done) continue;
    r.active = i;
    if (h.cards.length === 1) h.cards.push(r.draw());
    const hv = handValue(h.cards);
    if (h.splitAces || hv.total >= 21 || h.doubled) { h.done = true; continue; }
    return; // questa mano aspetta una decisione
  }
  r.phase = 'dealer';
  r.active = Math.min(r.active, r.hands.length - 1);
}
function curHand(r) { return r.hands[r.active]; }

function actHit(r) {
  const h = curHand(r);
  h.cards.push(r.draw()); r.acted = true;
  const hv = handValue(h.cards);
  if (hv.total >= 21) h.done = true;
  if (h.done) advance(r);
  return r;
}
function actStand(r) { const h = curHand(r); h.done = true; r.acted = true; advance(r); return r; }
function actDouble(r) {
  const h = curHand(r);
  r.free -= h.bet; r.staked += h.bet; h.bet *= 2; h.doubled = true; r.acted = true;
  h.cards.push(r.draw()); h.done = true;
  advance(r); return r;
}
function actSplit(r) {
  const h = curHand(r);
  const aces = h.cards[0].rank === 'A';
  r.free -= h.bet; r.staked += h.bet; r.acted = true;
  const h1 = newHand([h.cards[0]], h.bet, true, aces), h2 = newHand([h.cards[1]], h.bet, true, aces);
  r.hands.splice(r.active, 1, h1, h2);
  advance(r); return r;
}
function actSurrender(r) {
  const h = curHand(r);
  h.surrendered = true; h.done = true; r.acted = true;
  advance(r); return r;
}
function dealerNeedsToPlay(r) {
  // a Venezia il banco prende sempre la seconda carta (regola 13: completa la mano; se ti sei arreso non pesca oltre, ma la seconda carta serve: col blackjack la resa non vale)
  if (!r.P.hole) return r.dealer.length < 2 || r.hands.some(function (h) { return !h.surrendered; });
  return r.hands.some(function (h) { return !h.surrendered && handValue(h.cards).total <= 21; });
}
// Un passo del banco. Restituisce 'reveal' (scopre la carta), 'draw' (pesca) o null quando ha finito (e chiude la mano).
function dealerStep(r) {
  if (r.phase !== 'dealer') return null;
  if (!r.P.hole && !dealerNeedsToPlay(r)) { finalize(r); return null; }
  if (!r.holeShown) {
    r.holeShown = true;
    if (!r.P.hole) { r.dealer.push(r.draw()); return 'draw'; }
    return 'reveal';
  }
  if (dealerNeedsToPlay(r) && handValue(r.dealer).total < 17) { r.dealer.push(r.draw()); return 'draw'; }
  finalize(r);
  return null;
}
// Paga tutte le mani. Valori in euro (la puntata della mano include già il raddoppio).
function finalize(r) {
  const P = r.P;
  const d = handValue(r.dealer).total;
  const dBJ = r.dealer.length === 2 && d === 21;
  r.dealerBJ = dBJ;
  let net = 0;
  r.results = r.hands.map(function (h) {
    const hv = handValue(h.cards), p = hv.total;
    let res, n;
    if (h.surrendered) { if (dBJ) { res = 'lose'; n = -h.bet; } else { res = 'surrender'; n = -h.bet / 2; } } // col blackjack del banco la resa non vale (solo Venezia: online il blackjack si controlla prima)
    else if (isNatural(r, h)) { if (dBJ) { res = 'push'; n = 0; } else { res = 'blackjack'; n = h.bet * 1.5; } }
    else if (p > 21) { res = 'lose'; n = -h.bet; }
    else if (dBJ) { res = 'lose'; n = -h.bet; }
    else if (d > 21) { res = 'win'; n = h.bet; }
    else if (p > d) { res = 'win'; n = h.bet; }
    else if (p < d) { res = 'lose'; n = -h.bet; }
    else { res = 'push'; n = 0; }
    h.result = res; h.net = n; net += n;
    return res;
  });
  if (r.insurance > 0) net += dBJ ? 2 * r.insurance : -r.insurance;
  r.net = net;
  r.phase = 'done';
  r.holeShown = true;
  return r;
}
function roundStaked(r) { return r.staked; }
// Carte viste da tutti (per il conteggio): tutto ciò che è sul tavolo a fine mano.
function roundCards(r) {
  let all = r.dealer.slice();
  r.hands.forEach(function (h) { all = all.concat(h.cards); });
  return all;
}

// ---------- strategia applicata a una mano in corso ----------
function recommend(r) {
  const h = curHand(r), L = legalMoves(r);
  const up = cardValue(r.dealer[0].rank);
  return bestMove(r.P, h.cards, up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
}
// Gioca una mano intera con la strategia giusta (usata dai test e dalla simulazione). Non prende mai l'assicurazione.
function playPerfect(r) {
  if (r.phase === 'insurance') answerInsurance(r, false);
  let guard = 0;
  while (r.phase === 'player' && guard++ < 60) {
    const rec = recommend(r);
    switch (rec.action) {
      case 'hit': actHit(r); break;
      case 'stand': actStand(r); break;
      case 'double': actDouble(r); break;
      case 'split': actSplit(r); break;
      case 'surrender': actSurrender(r); break;
    }
  }
  let g2 = 0;
  while (r.phase === 'dealer' && g2++ < 30) dealerStep(r);
  return r;
}
