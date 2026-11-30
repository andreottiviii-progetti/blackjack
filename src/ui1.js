
// ============================================================
// Parte che tocca la pagina (DOM): tavolo, saldo, esame, tabella, conteggio, regole.
// ============================================================
(function () {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const DELAY = 750;
  const KEY = 'bjAllenatore', SCHEMA = 1;
  const START_BANK = 1000, MIN_BET = 5, MAX_HISTORY = 1500;
  const TAB_NAMES = ['gioca', 'libero', 'saldo', 'esame', 'tabella', 'conta', 'regole'];

  // ---------- memoria del browser ----------
  function defaults() {
    return {
      v: SCHEMA, profile: 'venezia', csm: true, decks: 6, showProb: true, showCount: false, reminder: false,
      bankroll: START_BANK, lastBet: 10, history: [START_BANK],
      resa: { venezia: false, online: true },
      stats: { venezia: emptyStat(), venezia_resa: emptyStat(), online: emptyStat(), online_noresa: emptyStat() },
      score: { total: 0, correct: 0, all: 0, allCorrect: 0, streak: 0, best: 0 },
      errors: { venezia: {}, venezia_resa: {}, online: {}, online_noresa: {} },
      exam: { series: 0, bestRight: 0 },
      session: newSession()
    };
  }
  function emptyStat() { return { hands: 0, initial: 0, staked: 0, net: 0 }; }
  let S = defaults();
  const num = function (x, d) { return typeof x === 'number' && isFinite(x) ? x : d; };
  function load() {
    try {
      const raw = window.localStorage && window.localStorage.getItem(KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (!s || s.v !== SCHEMA) return;
      const d = defaults();
      S = d;
      if (s.profile === 'online') S.profile = 'online';
      S.csm = s.csm !== false; S.decks = s.decks === 8 ? 8 : 6;
      S.showProb = s.showProb !== false; S.showCount = !!s.showCount; S.reminder = !!s.reminder;
      S.bankroll = Math.max(0, num(s.bankroll, START_BANK)); S.lastBet = Math.max(MIN_BET, num(s.lastBet, 10));
      if (Array.isArray(s.history) && s.history.length) S.history = s.history.filter(function (x) { return typeof x === 'number' && isFinite(x); }).slice(-MAX_HISTORY);
      if (!S.history.length) S.history = [S.bankroll];
      if (s.resa && typeof s.resa === 'object') { S.resa.venezia = !!s.resa.venezia; S.resa.online = s.resa.online !== false; }
      TABLE_KEYS.forEach(function (id) {
        const t = s.stats && s.stats[id];
        if (t) S.stats[id] = { hands: num(t.hands, 0), initial: num(t.initial, 0), staked: num(t.staked, 0), net: num(t.net, 0) };
        const e = s.errors && s.errors[id];
        if (e && typeof e === 'object') Object.keys(e).forEach(function (k) { if (Array.isArray(e[k]) && e[k].length === 2) S.errors[id][k] = [num(e[k][0], 0), num(e[k][1], 0)]; });
      });
      if (s.score) S.score = { total: num(s.score.total, 0), correct: num(s.score.correct, 0), all: num(s.score.all, 0), allCorrect: num(s.score.allCorrect, 0), streak: num(s.score.streak, 0), best: num(s.score.best, 0) };
      if (s.session && typeof s.session === 'object' && Array.isArray(s.session.errors)) {
        const q = s.session;
        S.session = { ended: !!q.ended, hands: num(q.hands, 0), net: num(q.net, 0), total: num(q.total, 0), correct: num(q.correct, 0), all: num(q.all, 0), allCorrect: num(q.allCorrect, 0),
          errors: q.errors.filter(function (e) { return e && typeof e === 'object' && (e.ins || (Array.isArray(e.cards) && e.L)); }).slice(0, 300) };
      }
      if (s.exam) S.exam = { series: num(s.exam.series, 0), bestRight: num(s.exam.bestRight, 0) };
    } catch (e) { S = defaults(); }
  }
  function save() {
    try { if (window.localStorage) window.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* memoria piena o bloccata: si va avanti */ }
  }
  const profileCache = {};
  function curP() {
    const resa = !!S.resa[S.profile], key = S.profile + (resa ? ':r' : ':n');
    return profileCache[key] || (profileCache[key] = makeProfile(S.profile, resa));
  }
  function round2(x) { return Math.round(x * 100) / 100; }

  // ---------- scarpa e conteggio ----------
  let shoe = [], shoeKey = '', runBase = 0, shoeNote = '';
  function usesCsm(P) { return P.id === 'venezia' && S.csm; }
  function numDecks(P) { return P.id === 'online' ? S.decks : 6; }
  function prepareShoe(P) {
    const dk = numDecks(P), mode = usesCsm(P) ? 'csm' : 'shoe', key = P.id + ':' + dk + ':' + mode;
    let re = false;
    if (key !== shoeKey || mode === 'csm') re = true;
    else if (P.id === 'venezia' && shoe.length <= 78) re = true; // taglio a circa un mazzo e mezzo dalla fine
    else if (P.id === 'online' && shoe.length < dk * 52 * 0.25) re = true;
    shoeNote = '';
    if (re) { shoe = shuffle(buildDeck(dk)); runBase = 0; shoeKey = key; if (mode === 'shoe') shoeNote = 'Scarpa appena rimescolata.'; }
  }
  function drawCard() { if (!shoe.length) shoe = shuffle(buildDeck(numDecks(curP()))); return shoe.pop(); }
  function roundCount(r) { // conteggio delle carte che si vedono adesso
    let c = 0;
    r.dealer.forEach(function (card, i) { if (i === 0 || r.holeShown || !r.P.hole) c += hiLo(card.rank); });
    r.hands.forEach(function (h) { h.cards.forEach(function (card) { c += hiLo(card.rank); }); });
    return c;
  }

  // ---------- stato della partita ----------
  let tabMode = 'gioca'; // 'gioca' (con commenti) o 'libero' (senza)
  function freeNow() { return R && R.mode ? R.mode === 'libero' : tabMode === 'libero'; }
  let R = null, uiPhase = 'bet', bet = 10, shown = new Set(), decisions = [], mistakesThisRound = 0;
  let timers = [];
  function later(fn, ms) { const t = setTimeout(fn, ms); timers.push(t); return t; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  const els = {
    bankTop: $('bankTop'), dealerHand: $('dealerHand'), dealerTotal: $('dealerTotal'), playerHands: $('playerHands'), betShown: $('betShown'),
    info: $('info'), feedback: $('feedback'), outcome: $('outcome'), deckInfo: $('deckInfo'),
    betPanel: $('betPanel'), betAmount: $('betAmount'), betHint: $('betHint'), insPanel: $('insPanel'), insText: $('insText'),
    actions: $('actions'), actionHint: $('actionHint'), next: $('btnNext'), probPanel: $('probPanel'), probBody: $('probBody'), probSummary: $('probSummary'),
    countBox: $('countBox'), dealerArea: $('dealerArea')
  };

  // ---------- disegno delle carte ----------
  function cardEl(card, hidden, flip, big) {
    const div = document.createElement('div');
    if (hidden) {
      div.className = 'card back' + (shown.has('hole') ? '' : ' new') + (big ? ' big' : '');
      shown.add('hole');
      div.setAttribute('role', 'img'); div.setAttribute('aria-label', 'carta coperta');
      return div;
    }
    const isNew = !flip && !shown.has(card);
    shown.add(card);
    const red = card.suit === '♥' || card.suit === '♦';
    div.className = 'card' + (red ? ' red' : '') + (flip ? ' flip' : (isNew ? ' new' : '')) + (big ? ' big' : '');
    div.setAttribute('role', 'img'); div.setAttribute('aria-label', card.rank + ' di ' + suitName(card.suit));
    div.innerHTML = '<span class="corner">' + card.rank + '<br>' + card.suit + '</span><span class="pip">' + card.suit + '</span>';
    return div;
  }
  function suitName(s) { return s === '♠' ? 'picche' : s === '♥' ? 'cuori' : s === '♦' ? 'quadri' : 'fiori'; }
  function cardText(c) { return c.rank + c.suit; }
  function upLabel(card) { return card.rank === 'A' ? 'Asso (1 o 11)' : String(cardValue(card.rank)); }
  const RESULT_LABEL = { win: 'vinta', lose: 'persa', push: 'pareggio', blackjack: 'blackjack', surrender: 'resa', evenmoney: 'alla pari' };

  function totalLabel(cards, natural) {
    const hv = handValue(cards);
    if (natural) return 'Blackjack!';
    if (hv.total > 21) return hv.total + ' <small>sballato</small>';
    if (hv.soft) return hv.total + ' morbido <small>Asso contato 11</small>';
    return String(hv.total);
  }

  function bankShown() {
    if (R && R.phase !== 'done') return R.free;
    return S.bankroll;
  }
  function renderBank() { els.bankTop.textContent = fmtEur(bankShown()); }

  function render(opts) {
    opts = opts || {};
    const P = R ? R.P : curP();
    const hands = R ? R.hands : [], multi = hands.length > 1;
    els.playerHands.innerHTML = '';
    els.playerHands.className = 'hands' + (multi ? ' multi n' + hands.length : '') + (R && R.phase === 'done' ? ' over' : '');
    hands.forEach(function (h, i) {
      const block = document.createElement('div');
      const active = uiPhase === 'play' && R.phase === 'player' && i === R.active;
      block.className = 'pblock' + (active ? ' active' : '');
      const label = multi ? '<span class="hlabel">mano ' + (i + 1) + ' di ' + hands.length + (h.splitAces ? ' (Asso diviso)' : '') + ' · ' + fmtEur(h.bet) + '</span>' : '';
      const res = R.results && multi ? ' <span class="badge">' + RESULT_LABEL[R.results[i]] + '</span>' : '';
      const natural = isNatural(R, h);
      block.innerHTML = '<div class="area-head">' + (label || '<span></span>') + '<span class="total">' + (h.cards.length ? totalLabel(h.cards, natural) : '') + res + '</span></div>';
      const row = document.createElement('div');
      row.className = 'hand' + (h.cards.length > (multi ? 3 : 5) ? ' many' : '');
      h.cards.forEach(function (c, ci) {
        const el = cardEl(c, false, false);
        if (h.doubled && ci === 2 - 1 + 0 && false) el.classList.add('sideways');
        row.appendChild(el);
      });
      block.appendChild(row);
      els.playerHands.appendChild(block);
    });
    els.dealerHand.innerHTML = '';
    if (R) {
      const d = R.dealer;
      els.dealerHand.className = 'hand' + (d.length > 5 ? ' many' : '');
      d.forEach(function (c, i) {
        const hidden = i === 1 && P.hole && !R.holeShown;
        els.dealerHand.appendChild(cardEl(c, hidden, i === 1 && !!opts.flip));
      });
      if (!P.hole && d.length === 1 && R.phase !== 'done') {
        const ph = document.createElement('div'); ph.className = 'card back'; ph.style.opacity = '0.25'; ph.setAttribute('aria-label', 'la seconda carta del banco arriva dopo di te'); ph.setAttribute('role', 'img');
        els.dealerHand.appendChild(ph);
      }
      const hidden2 = P.hole && !R.holeShown;
      els.dealerTotal.innerHTML = (hidden2 || (!P.hole && d.length === 1)) ? 'mostra ' + upLabel(d[0]) : totalLabel(d, d.length === 2 && handValue(d).total === 21);
      const stake = R.hands.reduce(function (s, h) { return s + h.bet; }, 0) + R.insurance;
      els.betShown.textContent = 'puntata ' + fmtEur(stake);
    } else {
      els.dealerHand.className = 'hand';
      els.dealerTotal.textContent = '';
      els.betShown.textContent = '';
    }
    renderBank();
    renderFreeLine();
    renderDeckInfo();
    renderCount();
    setButtons();
  }

  function renderDeckInfo() {
    const P = R ? R.P : curP();
    if (usesCsm(P)) els.deckInfo.textContent = 'Mescolatrice continua: a ogni mano si riparte da 6 mazzi completi.';
    else if (shoe.length) els.deckInfo.textContent = 'Carte rimaste nella scarpa: ' + shoe.length + ' su ' + numDecks(P) * 52 + (shoeNote ? ' (' + shoeNote.toLowerCase().replace(/\.$/, '') + ')' : '');
    else els.deckInfo.textContent = '';
  }
  function renderCount() {
    const P = R ? R.P : curP();
    if (!S.showCount || freeNow()) { els.countBox.hidden = true; return; }
    els.countBox.hidden = false;
    if (usesCsm(P)) {
      els.countBox.className = 'box note';
      els.countBox.innerHTML = '<p>Con la mescolatrice continua contare non serve: le carte giocate tornano nel mazzo a ogni mano. Spegnila nelle opzioni per giocare col sabot (tavoli riservati).</p>';
      return;
    }
    const running = runBase + (R ? roundCount(R) : 0);
    const left = Math.max(shoe.length, 1) / 52;
    const tc = running / left;
    els.countBox.className = 'box';
    els.countBox.innerHTML = '<p><strong>Conteggio corrente: ' + signed(running) + '</strong> · mazzi rimasti: ' + fmtNum(left, 1) + ' · <strong>conteggio reale: ' + signed1(tc) + '</strong></p>' +
      '<p class="muted small">Esempio di puntata (solo per esercizio, non un consiglio): ' + fmtEur(exampleUnits(tc) * MIN_BET) + ' (' + exampleUnits(tc) + (exampleUnits(tc) === 1 ? ' unità' : ' unità') + ', con unità = ' + fmtEur(MIN_BET) + '). Conteggio reale +1 o meno = 1 unità, poi una in più per ogni punto.</p>';
  }
  function exampleUnits(tc) { return tc <= 1 ? 1 : Math.min(8, Math.floor(tc)); }
  function signed(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); }
  function signed1(x) { const r = Math.round(x * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + fmtNum(Math.abs(r), 1); }
  function currentTrueCount() {
    const running = runBase + (R ? roundCount(R) : 0);
    return running / (Math.max(shoe.length, 1) / 52);
  }

  function say(text) { els.info.textContent = text.charAt(0).toUpperCase() + text.slice(1); }
  function handName() { return R.hands.length > 1 ? 'Mano ' + (R.active + 1) + ': ' : ''; }

  // ---------- pulsanti ----------
  function setButtons() {
    const inBet = uiPhase === 'bet', inIns = uiPhase === 'insurance', inPlay = uiPhase === 'play', inWait = uiPhase === 'wait';
    els.betPanel.hidden = !inBet;
    els.insPanel.hidden = !inIns;
    els.actions.hidden = !(inPlay || inWait);
    els.next.hidden = uiPhase !== 'done';
    if (inBet) renderBetPanel();
    if (inIns) renderInsPanel();
    let hint = '';
    if (inPlay || inWait) {
      const L = inPlay && R && R.phase === 'player' ? legalMoves(R) : legalMoves({ P: R.P, hands: [], active: 0, phase: 'x', free: 0 });
      const h = inPlay && R.phase === 'player' ? curHand(R) : null;
      const P = R.P;
      const ruleDouble = !!h && doubleAllowedByRule(P, h);
      const ruleSplit = !!h && h.cards.length === 2 && isPair(P, h.cards) && !h.splitAces && R.hands.length < P.maxHands;
      $('btnHit').disabled = !L.hit;
      $('btnStand').disabled = !L.stand;
      $('btnDouble').hidden = !ruleDouble; $('btnDouble').disabled = !L.double;
      $('btnSplit').hidden = !ruleSplit; $('btnSplit').disabled = !L.split;
      $('btnSurrender').hidden = !L.surrender;
      if (inPlay && h) {
        if (!L.stand) hint = L.standReason;
        if (ruleDouble && !L.double) hint += ' Per raddoppiare ti serve altro saldo.';
        if (ruleSplit && !L.split) hint += ' Per dividere ti serve altro saldo.';
      }
    }
    els.actionHint.textContent = hint.trim();
    updateProbPanel();
  }
  function renderBetPanel() {
    els.betAmount.textContent = fmtEur(bet);
    const bank = S.bankroll;
    document.querySelectorAll('.chip').forEach(function (b) { b.disabled = bet + Number(b.dataset.chip) > bank; });
    $('btnDeal').disabled = bet < MIN_BET || bet > bank;
    $('btnClear').disabled = bet === 0;
    $('btnRebet').disabled = S.lastBet > bank || S.lastBet < MIN_BET;
    $('btnRefill').hidden = bank >= MIN_BET;
    let h = 'Puntata minima ' + fmtEur(MIN_BET) + '. Tocca i gettoni per aggiungere.';
    if (bank < MIN_BET) h = 'Hai finito i soldi finti: ricarica per continuare. (A Venezia ti fermeresti: è proprio il punto.)';
    else if (curP().id === 'venezia') h += ' Chi gioca da solo al tavolo deve puntare su almeno due caselle: qui ne giochi una sola per semplicità.';
    els.betHint.textContent = h;
  }
  function renderInsPanel() {
    const nat = offersEvenMoney(R), amt = insuranceAmount(R);
    if (nat) {
      els.insText.textContent = 'Hai blackjack e il banco mostra un Asso. Vuoi il blackjack alla pari? Incassi subito ' + fmtEur(R.bet) + ' (1 a 1) invece di aspettare il pagamento 3 a 2.';
      $('btnInsYes').textContent = 'Alla pari (' + fmtEur(R.bet) + ')'; $('btnInsNo').textContent = 'Aspetto il 3 a 2';
      $('btnInsYes').disabled = false;
    } else {
      els.insText.textContent = 'Il banco mostra un Asso. Vuoi assicurarti contro il blackjack? Costa ' + fmtEur(amt) + ' (al massimo metà puntata) e paga 2 a 1 se il banco ha blackjack.' + (R.free < amt ? ' Non hai abbastanza saldo.' : '');
      $('btnInsYes').textContent = 'Assicurati (' + fmtEur(amt) + ')'; $('btnInsNo').textContent = 'No, grazie';
      $('btnInsYes').disabled = !canInsure(R);
    }
  }

  // ---------- riquadro probabilità ----------
  function pct(x) { return (Math.round(x * 1000) / 10).toFixed(1).replace('.', ',') + '%'; }
  function barRow(label, x, cls) {
    const w = Math.max(0, Math.min(100, x * 100)).toFixed(1);
    return '<div class="prow"><span>' + label + '</span><span class="bar" aria-hidden="true"><i class="' + cls + '" style="width:' + w + '%"></i></span><b>' + pct(x) + '</b></div>';
  }
  function updateProbPanel() {
    const deciding = uiPhase === 'play' && R && R.phase === 'player' && curHand(R) && !curHand(R).done;
    if (!S.showProb || !deciding || freeNow()) { els.probPanel.hidden = true; return; }
    const P = R.P, h = curHand(R), L = legalMoves(R);
    const up = cardValue(R.dealer[0].rank);
    const counts = unseenCounts(shoe, P.hole ? R.dealer[1] : null);
    const pr = computeProbs(counts, up, h.cards, P.hole);
    const t = pr.total + (pr.soft ? ' morbido' : '');
    els.probSummary.textContent = 'Probabilità: banco sballa ' + pct(pr.dealerBust) + ', tu sballi ' + pct(pr.hitBust);
    let html = '<div class="pblk"><div class="ptitle">Il banco mostra ' + upLabel(R.dealer[0]) + '</div>' + barRow('Il banco sballa', pr.dealerBust, 'k-neutral') + '</div>';
    html += '<div class="pblk"><div class="ptitle">Se chiedi carta</div>' + barRow('Sballi', pr.hitBust, 'k-bad') + barRow('Resti a 21 o meno', pr.hitSafe, 'k-good') + '</div>';
    if (L.stand) html += '<div class="pblk"><div class="ptitle">Se stai con ' + t + '</div>' + barRow('Vinci', pr.win, 'k-good') + barRow('Pareggi', pr.push, 'k-mid') + barRow('Perdi', pr.lose, 'k-bad') + '</div>';
    html += '<p class="pnote">Stime sulle carte non ancora viste, per la puntata singola.' + (pr.dealerBJ > 0 ? ' Il blackjack del banco (' + pct(pr.dealerBJ) + ') è dentro "Perdi".' : '') + ' Non prevedono la prossima carta e non cambiano il vantaggio del banco.</p>';
    els.probBody.innerHTML = html;
    els.probPanel.hidden = false;
    if (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) els.probPanel.open = true;
  }

  // ---------- messaggi di scelta ----------
  const MOVE_NAME = ACTION_NAME;
  function showFeedback(correct, head, text) {
    els.feedback.hidden = false;
    els.feedback.className = 'box ' + (correct ? 'good' : 'bad');
    els.feedback.innerHTML = '<p class="verdict">' + head + '</p><p>' + text + '</p>';
    bringIntoView(els.feedback);
  }
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function bringIntoView(el, block) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    const smooth = !(reduceMq && reduceMq.matches);
    try { el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: block || 'nearest' }); } catch (e) { /* vecchi browser */ }
  }

  function recordDecision(P, cell, up, correct, obvious, err) {
    const sc = S.score;
    sc.all++; if (correct) sc.allCorrect++;
    if (!obvious) {
      sc.total++;
      if (correct) { sc.correct++; sc.streak++; if (sc.streak > sc.best) sc.best = sc.streak; } else sc.streak = 0;
    }
    if (cell) {
      const k = cellKey(cell.kind, cell.key, up);
      const e = S.errors[P.tableKey][k] || (S.errors[P.tableKey][k] = [0, 0]);
      e[0]++; if (!correct) e[1]++;
    }
    if (R && R.mode === 'libero') sessionAddDecision(S.session, { correct: correct, obvious: obvious, err: err });
    decisions.push(correct);
    if (!correct) mistakesThisRound++;
    save();
  }

  // ---------- flusso della mano ----------
  function toBet() {
    clearTimers();
    R = null; uiPhase = 'bet'; shown = new Set(); decisions = []; mistakesThisRound = 0;
    els.feedback.hidden = true; els.outcome.hidden = true;
    bet = Math.min(S.lastBet, S.bankroll);
    if (bet < MIN_BET) bet = 0;
    say('Scegli la puntata e tocca Distribuisci.');
    render();
  }
  function deal() {
    if (uiPhase !== 'bet') return;
    const P = curP();
    if (bet < MIN_BET || bet > S.bankroll) return;
    prepareShoe(P);
    shown = new Set(); decisions = []; mistakesThisRound = 0;
    R = newRound(P, bet, round2(S.bankroll - bet), drawCard);
    R.mode = tabMode;
    S.lastBet = bet; save();
    els.feedback.hidden = true; els.outcome.hidden = true;
    if (R.phase === 'insurance') {
      uiPhase = 'insurance';
      say(offersEvenMoney(R) ? 'Hai blackjack, ma il banco mostra un Asso: scegli.' : 'Il banco mostra un Asso: vuoi assicurarti?');
      render(); bringIntoView(els.insPanel);
      return;
    }
    afterDeal();
  }
  function announceHand() {
    const h = curHand(R), hv = handValue(h.cards);
    const label = R.hands.length > 1 ? 'Mano ' + (R.active + 1) + ' di ' + R.hands.length : 'La tua mano';
    say(label + ': hai ' + hv.total + (hv.soft ? ' morbido' : '') + (isPair(R.P, h.cards) ? ' (una coppia)' : '') + ' e il banco mostra ' + dealerCardName(R.dealer[0].rank) + '. Cosa fai?');
  }
  function afterDeal() {
    const P = R.P, up = cardValue(R.dealer[0].rank);
    let pre = '';
    if (P.hole && (up === 10 || up === 11) && !R.peekBJ) pre = 'Il banco controlla la carta coperta: niente blackjack. ';
    if (R.phase === 'done') {
      uiPhase = 'wait';
      if (R.evenMoney) say('Blackjack alla pari: incassi subito ' + fmtEur(R.bet) + '.');
      else if (R.peekBJ) say('Il banco controlla la carta coperta: ha blackjack. La mano finisce subito, senza scelte da fare.');
      else say(pre + 'Hai blackjack!');
      render({ flip: true });
      later(finishRound, DELAY * 1.2);
      return;
    }
    if (R.phase === 'dealer') {
      uiPhase = 'wait';
      say('Hai blackjack! Il banco prende la seconda carta' + (up === 10 || up === 11 ? ' e potrebbe averlo anche lui.' : '.'));
      render();
      later(runDealer, DELAY);
      return;
    }
    uiPhase = 'play';
    announceHand();
    if (pre) els.info.textContent = pre + els.info.textContent;
    render();
  }

  function onInsurance(take) {
    if (uiPhase !== 'insurance') return;
    const nat = offersEvenMoney(R);
    const useCount = S.showCount && !usesCsm(R.P);
    const tc = currentTrueCount();
    const adviceYes = useCount && insuranceAdvice(tc);
    const correct = take === adviceYes;
    recordDecision(R.P, null, 0, correct, false, correct ? null : { ins: true, p: R.P.tableKey, take: take, nat: nat, useCount: useCount, tc: Math.round(tc * 10) / 10 });
    if (!freeNow()) {
      const head = correct
        ? 'Scelta giusta: ' + (take ? (nat ? 'alla pari' : 'assicurarti') : (nat ? 'aspettare il 3 a 2' : 'niente assicurazione')) + '.'
        : 'Scelta da evitare. La mossa giusta era: ' + (adviceYes ? (nat ? 'alla pari' : 'assicurarti') : (nat ? 'aspettare il 3 a 2' : 'niente assicurazione')) + '.';
      els.feedback.hidden = false; els.feedback.className = 'box ' + (correct ? 'good' : 'bad');
      els.feedback.innerHTML = '<p class="verdict">' + head + '</p><p>' + insuranceExplain(R.P, shoe, tc, useCount, nat) + '</p>';
    } else els.feedback.hidden = true;
    answerInsurance(R, take);
    uiPhase = 'wait';
    afterDealFromInsurance();
  }
  function afterDealFromInsurance() { uiPhase = 'play'; afterDeal(); }

  function decide(action) {
    if (uiPhase !== 'play' || !R || R.phase !== 'player') return;
    const L = legalMoves(R);
    if (!L[action]) return;
    const hand = curHand(R), P = R.P, upRank = R.dealer[0].rank, up = cardValue(upRank);
    const rec = recommend(R);
    const correct = rec.action === action;
    const obvious = isObvious(rec.cell.kind, rec.cell.key, rec.code);
    const whyD = L.double ? '' : whyNot(R, 'double');
    recordDecision(P, rec.cell, up, correct, obvious, correct ? null : makeErrorEntry(P, hand.cards, upRank, rec, L, action, whyD));
    const prefix = R.hands.length > 1 ? 'Mano ' + (R.active + 1) + ' di ' + R.hands.length + '. ' : '';
    const fb = decisionFeedback(freeNow(), P, hand.cards, upRank, rec, L, action, whyD);
    if (fb) showFeedback(fb.correct, fb.head, prefix + fb.text); else els.feedback.hidden = true;
    const name = handName();
    const activeBefore = R.active;
    if (action === 'hit') actHit(R);
    else if (action === 'stand') actStand(R);
    else if (action === 'double') actDouble(R);
    else if (action === 'split') actSplit(R);
    else if (action === 'surrender') actSurrender(R);

    // messaggio
    let msg;
    const last = hand.cards[hand.cards.length - 1], hv = handValue(hand.cards);
    if (action === 'hit') msg = name + 'peschi ' + cardText(last) + (hv.total > 21 ? ' e arrivi a ' + hv.total + ': sballato.' : hv.total === 21 ? ' e hai 21: ti fermi qui.' : '. Ora hai ' + hv.total + (hv.soft ? ' morbido' : '') + ': cosa fai?');
    else if (action === 'stand') msg = name + 'ti fermi a ' + hv.total + '.';
    else if (action === 'double') msg = name + 'raddoppi (puntata ' + fmtEur(hand.bet) + '), peschi ' + cardText(last) + ' e arrivi a ' + hv.total + (hv.total > 21 ? ': sballato.' : '.');
    else if (action === 'surrender') msg = 'Ti arrendi: perdi metà puntata (' + fmtEur(hand.bet / 2) + ').' + (P.hole ? '' : ' Il banco prende la seconda carta: se fa blackjack la resa non vale e perdi tutta la puntata.');
    else msg = (hand.cards[0].rank === 'A' ? 'Dividi gli Assi: ognuno riceve una sola carta.' : 'Dividi: ora giochi ' + R.hands.length + ' mani, una alla volta da sinistra.');
    say(msg);

    if (R.phase === 'dealer') { uiPhase = 'wait'; render(); later(runDealer, DELAY * 0.8); return; }
    if (R.phase === 'done') { uiPhase = 'wait'; render(); later(finishRound, DELAY * 0.8); return; }
    // la partita continua: stessa mano o mano successiva
    const sameHandContinues = R.active === activeBefore && !hand.done && action !== 'split';
    if (sameHandContinues) { uiPhase = 'play'; render(); return; }
    uiPhase = 'wait'; render();
    later(function () { uiPhase = 'play'; announceHand(); els.info.textContent = msg + ' ' + els.info.textContent; render(); }, DELAY * 0.7);
  }

  function runDealer() {
    uiPhase = 'wait'; render();
    let firstDraw = true;
    function step() {
      const st = dealerStep(R);
      if (st === null) { finishRound(); return; }
      render({ flip: st === 'reveal' });
      const hv = handValue(R.dealer);
      if (st === 'reveal') say('Il banco scopre la carta coperta: ha ' + hv.total + '.');
      else if (!R.P.hole && R.dealer.length === 2 && firstDraw) say('Il banco prende la seconda carta: ha ' + hv.total + (hv.total === 21 ? ' (blackjack).' : '.'));
      else say('Il banco ha meno di 17 e pesca: ora ha ' + hv.total + '.');
      firstDraw = false;
      later(step, DELAY);
    }
    later(step, DELAY * 0.7);
  }

  function finishRound() {
    if (!R) return;
    if (R.phase !== 'done') finalize(R);
    S.bankroll = Math.max(0, round2(S.bankroll + R.net));
    const st = S.stats[R.P.tableKey];
    if (R.mode === 'libero') sessionAddHand(S.session, R.net);
    st.hands++; st.initial = round2(st.initial + R.bet); st.staked = round2(st.staked + R.staked); st.net = round2(st.net + R.net);
    S.history.push(S.bankroll);
    if (S.history.length > MAX_HISTORY) S.history = S.history.slice(-MAX_HISTORY);
    runBase += roundCount(R);
    save();
    uiPhase = 'done';
    render();
    showOutcome();
    try { els.next.focus({ preventScroll: true }); } catch (e) { /* ok */ }
  }

  function signedEur(x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + fmtEur(Math.abs(x)); }
  function showOutcome() {
    const P = R.P, results = R.results, d = handValue(R.dealer).total, dBJ = R.dealerBJ;
    let title, detail = '';
    const dealerTxt = dBJ ? 'blackjack' : (d > 21 ? d + ' (sballato)' : String(d));
    if (R.evenMoney) { title = 'Blackjack alla pari'; detail = '<p>Hai incassato subito ' + fmtEur(R.bet) + '.</p>'; }
    else if (results.length === 1) {
      const h = R.hands[0], p = handValue(h.cards).total, r = results[0];
      if (r === 'blackjack') { title = 'Blackjack!'; detail = 'Asso + 10 con le prime due carte: sei pagato 3 a 2.'; }
      else if (r === 'surrender') { title = 'Ti sei arreso'; detail = 'Perdi metà puntata.'; }
      else if (r === 'push') { title = 'Pareggio'; detail = isNatural(R, h) ? 'Blackjack per te e per il banco: nessuno vince.' : 'Tu e il banco avete ' + p + ': nessuno vince.'; }
      else if (r === 'win') { title = 'Hai vinto'; detail = d > 21 ? 'Il banco ha sballato con ' + d + '. Vinci alla pari.' : 'Hai ' + p + ' contro ' + d + ' del banco. Vinci alla pari.'; }
      else {
        title = 'Hai perso';
        if (p > 21) detail = 'Sei andato oltre 21 con ' + p + '.';
        else if (dBJ) detail = h.surrendered ? 'Il banco ha blackjack: la resa non vale e perdi tutta la puntata.' : h.doubled ? 'Il banco ha blackjack: perdi anche il raddoppio.' : 'Il banco ha blackjack.';
        else detail = 'Il banco ha ' + d + ' contro il tuo ' + p + '.';
      }
      detail = '<p>' + detail + '</p>';
    } else {
      let w = 0, l = 0, pu = 0;
      const items = R.hands.map(function (h, i) {
        const p = handValue(h.cards).total, r = results[i];
        if (r === 'win' || r === 'blackjack') w++; else if (r === 'lose') l++; else pu++;
        const why = p > 21 ? 'sballata con ' + p : dBJ ? 'il banco ha blackjack' : d > 21 ? p + ', il banco sballa' : p + ' contro ' + d;
        return '<li>Mano ' + (i + 1) + ': ' + RESULT_LABEL[r] + ' ' + signedEur(h.net) + ' (' + why + ')</li>';
      });
      title = R.net > 0 ? 'Bilancio positivo' : R.net < 0 ? 'Bilancio negativo' : 'Bilancio in pari';
      detail = '<p>' + w + (w === 1 ? ' vinta' : ' vinte') + ', ' + l + (l === 1 ? ' persa' : ' perse') + ', ' + pu + ' in pareggio. Il banco ha ' + dealerTxt + '.</p><ul>' + items.join('') + '</ul>';
    }
    if (dBJ && P.bjLossAll && R.hands.some(function (h) { return h.doubled; }) || (dBJ && P.bjLossAll && R.hands.length > 1)) detail += '<p>A Venezia (nostra assunzione, vedi Regole) col blackjack del banco si perdono tutte le puntate, anche raddoppi e divisioni.</p>';
    if (R.insurance > 0) detail += '<p>Assicurazione: ' + (dBJ ? 'vinta ' + signedEur(2 * R.insurance) : 'persa ' + signedEur(-R.insurance)) + '.</p>';
    const overall = R.net > 0 ? 'win' : R.net < 0 ? 'lose' : 'push';
    const q = outcomeQualityLine(freeNow(), decisions, overall);
    els.outcome.hidden = false;
    els.outcome.className = 'box';
    els.outcome.innerHTML = '<p class="outcome-title">' + title + ' · ' + signedEur(R.net) + '</p>' + detail + (q ? '<p class="quality">' + q + '</p>' : '');
    bringIntoView(els.outcome);
  }
  // ---------- eventi del tavolo ----------
  document.querySelectorAll('.chip').forEach(function (b) {
    b.addEventListener('click', function () { const v = Number(b.dataset.chip); if (uiPhase === 'bet' && bet + v <= S.bankroll) { bet += v; renderBetPanel(); } });
  });
  $('btnClear').addEventListener('click', function () { bet = 0; renderBetPanel(); });
  $('btnRebet').addEventListener('click', function () { bet = Math.min(S.lastBet, S.bankroll); renderBetPanel(); });
  $('btnDeal').addEventListener('click', deal);
  $('btnInsYes').addEventListener('click', function () { onInsurance(true); });
  $('btnInsNo').addEventListener('click', function () { onInsurance(false); });
  $('btnHit').addEventListener('click', function () { decide('hit'); });
  $('btnStand').addEventListener('click', function () { decide('stand'); });
  $('btnDouble').addEventListener('click', function () { decide('double'); });
  $('btnSplit').addEventListener('click', function () { decide('split'); });
  $('btnSurrender').addEventListener('click', function () { decide('surrender'); });
  els.next.addEventListener('click', toBet);
  function refill() {
    S.bankroll = round2(S.bankroll + START_BANK);
    S.history.push(S.bankroll); save();
    if (uiPhase === 'bet') toBetKeep(); else renderBank();
    renderStats();
  }
  function toBetKeep() { if (!bet || bet < MIN_BET) bet = Math.min(S.lastBet, S.bankroll); render(); }
  $('btnRefill').addEventListener('click', refill);
  $('btnRefill2').addEventListener('click', refill);
