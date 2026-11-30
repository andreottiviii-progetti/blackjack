
  // ---------- scheda Libero ----------
  function renderFreeLine() {
    const el = $('freeLine'), s = S.session;
    if (el) el.textContent = 'Sessione: ' + s.hands + (s.hands === 1 ? ' mano' : ' mani') + ' · saldo sessione ' + signedEur(s.net);
  }
  function renderFreeTab() {
    const s = S.session;
    $('freeBar').hidden = s.ended; $('freeSlot').hidden = s.ended; $('freeSummary').hidden = !s.ended;
    $('freeHint').textContent = '';
    if (s.ended) renderSessionSummary();
    renderFreeLine();
  }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderSessionSummary() {
    const sm = sessionSummary(S.session);
    let h = '<p class="outcome-title">Riepilogo della sessione</p><ul>' +
      '<li>Mani giocate: <strong>' + sm.hands + '</strong></li>' +
      '<li>Risultato: <strong>' + signedEur(sm.net) + '</strong></li>' +
      '<li>Scelte giuste (solo decisioni non ovvie): <strong>' + (sm.pct === null ? '–' : sm.pct + '%') + '</strong>' + (sm.total ? ' (' + sm.correct + ' su ' + sm.total + ')' : '') + '</li></ul>';
    if (!sm.errors.length) h += '<p><strong>Nessun errore</strong> in questa sessione' + (sm.hands ? ': tutte le scelte erano giuste.' : ' (non hai ancora giocato).') + '</p>';
    else h += '<h3>Errori (' + sm.errors.length + ')</h3><p class="muted small">Tocca un errore per leggere la spiegazione.</p>' +
      sm.errors.map(function (e) { return '<details class="sum"><summary>' + esc(e.title) + '</summary><p>' + esc(e.text) + '</p></details>'; }).join('');
    $('freeSummaryBody').innerHTML = h;
  }
  $('btnEndSession').addEventListener('click', function () {
    if (uiPhase !== 'bet' && uiPhase !== 'done') { $('freeHint').textContent = 'Finisci prima la mano in corso.'; return; }
    S.session.ended = true; save(); renderFreeTab();
    try { window.scrollTo(0, 0); } catch (e) { /* ok */ }
  });
  $('btnNewSession').addEventListener('click', function () {
    S.session = newSession(); save();
    if (uiPhase === 'done') toBet();
    renderFreeTab();
  });

  // ---------- scheda Saldo ----------
  function edgeFor(id) { return TABLES[id].edge; }
  function pct2(x) { const r = Math.round(x * 100) / 100; return (r > 0 ? '+' : r < 0 ? '−' : '') + fmtNum(Math.abs(r), 2); }
  function renderStats() {
    let hands = 0, initial = 0, staked = 0, net = 0, edgeW = 0;
    TABLE_KEYS.forEach(function (k) { const t = S.stats[k]; hands += t.hands; initial += t.initial; staked += t.staked; net += t.net; edgeW += t.initial * edgeFor(k); });
    const P = curP();
    const expectedEdge = initial > 0 ? edgeW / initial : edgeFor(P.tableKey);
    const pctNet = initial > 0 ? net / initial * 100 : 0;
    const k = function (label, val) { return '<div class="kpi"><span class="muted">' + label + '</span><b>' + val + '</b></div>'; };
    $('kpis').innerHTML =
      k('Saldo finto', fmtEur(S.bankroll)) + k('Mani giocate', String(hands)) +
      k('Puntate iniziali', fmtEur(initial)) + k('Messi in gioco in tutto', fmtEur(staked)) +
      k('Risultato netto', signedEur(net)) + k('Il tuo risultato in % delle puntate iniziali', initial > 0 ? signed1(pctNet) + '%' : '–') +
      k('Vantaggio del banco (gioco perfetto)', (expectedEdge < 0 ? '−' : '') + fmtNum(Math.abs(expectedEdge) * 100, 2) + '%') + k('Scelte giuste (non ovvie)', S.score.total ? Math.round(S.score.correct / S.score.total * 100) + '%' : '–');
    const e0 = edgeFor(P.tableKey) * 1000;
    const E = function (key) { return pct2(edgeFor(key) * 100).replace('+', ''); };
    $('edgeBox').innerHTML =
      '<p><strong>Anche giocando perfetto, sul lungo periodo ' + (e0 >= 0 ? 'il banco vince' : 'il giocatore vince') + ' circa ' + fmtNum(Math.abs(e0), 1) + ' € ogni 1.000 € puntati con le regole in uso (' + P.name + (P.surrender ? ', con resa' : ', senza resa') + ').</strong> Il "puntato" è la puntata iniziale di ogni mano.</p>' +
      '<p class="muted">Vantaggio del banco, tutte le combinazioni: Venezia senza resa ' + E('venezia') + '% · Venezia con resa ' + E('venezia_resa') + '% · online con resa ' + E('online') + '% · online senza resa ' + E('online_noresa') + '%. A Venezia la resa non esiste davvero: l\'interruttore serve per allenarsi in casinò che la offrono.</p>' +
      '<p>Il tuo risultato' + (initial > 0 ? ' finora è ' + signed1(pctNet) + '% delle puntate iniziali. Tu, giocando perfetto: in media ' + pct2(-expectedEdge * 100) + '%.' : ': gioca qualche mano.') +
      ' Con poche centinaia di mani la fortuna conta molto più della strategia: il tuo risultato può essere lontanissimo dal teorico, in positivo o in negativo. Una buona strategia non fa vincere: fa perdere il meno possibile. La percentuale di scelte giuste conta solo le decisioni non ovvie (esclusi duro fino a 8, duro 17 o più, morbido 19 o più, e il 21, salvo raddoppio, divisione e resa).</p>';
    renderChart();
    $('optReminder').checked = S.reminder;
  }
  function renderChart() {
    const h = S.history, svg = $('chart');
    if (h.length < 2) { svg.innerHTML = ''; $('chartNote').textContent = 'Il grafico compare dopo la prima mano.'; return; }
    const W = 320, H = 150, pad = 8;
    let lo = Math.min.apply(null, h.concat([START_BANK])), hi = Math.max.apply(null, h.concat([START_BANK]));
    if (hi - lo < 1) { hi += 1; lo -= 1; }
    const X = function (i) { return pad + (i / (h.length - 1)) * (W - 2 * pad); };
    const Y = function (v) { return H - pad - ((v - lo) / (hi - lo)) * (H - 2 * pad); };
    let pts = '';
    const step = Math.max(1, Math.floor(h.length / 300));
    for (let i = 0; i < h.length; i += step) pts += X(i).toFixed(1) + ',' + Y(h[i]).toFixed(1) + ' ';
    pts += X(h.length - 1).toFixed(1) + ',' + Y(h[h.length - 1]).toFixed(1);
    svg.innerHTML = '<line class="base" x1="' + pad + '" x2="' + (W - pad) + '" y1="' + Y(START_BANK).toFixed(1) + '" y2="' + Y(START_BANK).toFixed(1) + '"></line><polyline class="line" points="' + pts + '"></polyline>';
    $('chartNote').textContent = 'Linea tratteggiata: 1.000 € di partenza. Massimo ' + fmtEur(hi) + ', minimo ' + fmtEur(lo) + ', ora ' + fmtEur(h[h.length - 1]) + ' (dopo ' + (h.length - 1) + ' mani).';
  }
  let resetArm = false;
  $('btnResetAll').addEventListener('click', function () {
    if (!resetArm) { resetArm = true; $('resetHint').textContent = 'Cancella saldo, statistiche, errori e punteggi di questo telefono. Tocca di nuovo "Azzera tutto" per confermare.'; return; }
    resetArm = false; $('resetHint').textContent = 'Tutto azzerato.';
    const keep = { profile: S.profile, csm: S.csm, decks: S.decks, showProb: S.showProb, showCount: S.showCount, reminder: S.reminder };
    S = defaults(); Object.keys(keep).forEach(function (kk) { S[kk] = keep[kk]; });
    save(); runBase = 0; if (uiPhase === 'bet' || uiPhase === 'done') toBet(); renderStats();
  });

  // ---------- promemoria a tempo ----------
  let sessionSec = 0, nextRemind = 1800, lastActive = Date.now();
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true }); });
  setInterval(function () {
    if (document.visibilityState !== 'visible' || Date.now() - lastActive > 5 * 60 * 1000) return;
    sessionSec += 15;
    if (S.reminder && sessionSec >= nextRemind) {
      nextRemind += 1800;
      const mins = Math.round(sessionSec / 60);
      const st = S.stats.venezia, st2 = S.stats.online;
      $('reminderText').textContent = 'Stai giocando da circa ' + mins + ' minuti. Saldo finto: ' + fmtEur(S.bankroll) + ' (risultato ' + signedEur(S.bankroll - START_BANK) + ' rispetto ai 1.000 € di partenza). Se vuoi, fai una pausa.';
      $('reminder').hidden = false;
    }
  }, 15000);
  $('reminderClose').addEventListener('click', function () { $('reminder').hidden = true; });

  // ---------- scheda Esame ----------
  const X = { filter: 'all', n: 0, total: 20, right: 0, q: null, answered: false, byKind: null, wrong: [] };
  const KIND_NAME = { hard: 'mani dure', soft: 'mani morbide', pair: 'coppie' };
  function examSetFilter(f) {
    X.filter = f;
    document.querySelectorAll('#examFilter button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.f === f ? 'true' : 'false'); });
  }
  document.querySelectorAll('#examFilter button').forEach(function (b) { b.addEventListener('click', function () { examSetFilter(b.dataset.f); }); });
  function examStart() {
    X.n = 0; X.right = 0; X.byKind = { hard: [0, 0], soft: [0, 0], pair: [0, 0] }; X.wrong = [];
    $('examStart').hidden = true; $('examEnd').hidden = true; $('examRun').hidden = false;
    examNext();
  }
  function showCards(container, cards, big) {
    container.innerHTML = '';
    const tmp = shown; shown = new Set();
    cards.forEach(function (c) { container.appendChild(cardEl(c, false, false, big)); });
    shown = tmp;
  }
  function examNext() {
    X.n++;
    if (X.n > X.total) { examEnd(); return; }
    const P = curP();
    const cell = pickCell(P, X.filter, S.errors[P.tableKey]);
    const code = codeOf(P, cell.kind, cell.key, cell.up);
    const extra = cell.kind !== 'pair' && /^[RA]/.test(code) && Math.random() < 0.3;
    const cards = makeCards(P, cell, Math.random, extra);
    const upCard = { rank: pickRank(cell.up, Math.random), suit: randSuit(Math.random) };
    const L = examLegal(P, cards);
    const rec = bestMove(P, cards, cell.up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
    X.q = { P: P, cards: cards, upCard: upCard, L: L, rec: rec, up: cell.up };
    X.answered = false;
    $('examCount').textContent = 'Domanda ' + X.n + ' di ' + X.total;
    $('examScore').textContent = 'giuste ' + X.right;
    $('examBar').style.width = ((X.n - 1) / X.total * 100) + '%';
    showCards($('qDealer'), [upCard], false);
    showCards($('qHand'), cards, false);
    const hv = handValue(cards);
    $('qTotal').innerHTML = hv.total + (hv.soft ? ' morbido' : '') + (isPair(P, cards) ? ' <small>coppia</small>' : '');
    const box = $('qAnswers'); box.innerHTML = '';
    const opts = [['hit', 'hit'], ['stand', 'stand'], ['double', 'double'], ['split', 'split'], ['surrender', 'sur']];
    opts.forEach(function (o) {
      if (!L[o[0]]) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + o[1]; b.textContent = ACTION_NAME[o[0]]; b.dataset.a = o[0];
      b.addEventListener('click', function () { examAnswer(o[0]); });
      box.appendChild(b);
    });
    let hint = P.name + '. ';
    if (P.mustHitLow && hv.total <= 11) hint += 'Con 11 o meno non si può stare.';
    else if (cards.length > 2) hint += 'Hai più di due carte: non si raddoppia e non ci si arrende.';
    $('qHint').textContent = hint;
    $('qFeedback').hidden = true; $('examNext').hidden = true;
  }
  function examAnswer(a) {
    if (X.answered) return;
    X.answered = true;
    const q = X.q, P = q.P, rec = q.rec, cell = rec.cell;
    const correct = a === rec.action;
    if (correct) X.right++;
    const bucket = X.byKind[cell.kind]; bucket[0]++; if (!correct) bucket[1]++;
    if (!correct) X.wrong.push({ kind: cell.kind, key: cell.key, up: q.up, best: rec.action, chosen: a });
    const k = cellKey(cell.kind, cell.key, q.up);
    const e = S.errors[P.tableKey][k] || (S.errors[P.tableKey][k] = [0, 0]);
    e[0]++; if (!correct) e[1]++;
    save();
    document.querySelectorAll('#qAnswers button').forEach(function (b) { b.disabled = true; if (b.dataset.a === rec.action) b.style.outline = '3px solid #2f9e57'; });
    const text = explainChoice(P, q.cards, q.upCard.rank, rec, q.L, a, '');
    const fb = $('qFeedback');
    fb.hidden = false; fb.className = 'box ' + (correct ? 'good' : 'bad');
    fb.innerHTML = '<p class="verdict">' + (correct ? 'Giusto: ' + ACTION_NAME[a] + '.' : 'Sbagliato. La mossa giusta era: ' + ACTION_NAME[rec.action] + '.') + '</p><p>' + text + '</p>';
    $('examScore').textContent = 'giuste ' + X.right;
    $('examNext').hidden = false;
    $('examNext').textContent = X.n >= X.total ? 'Vedi il risultato' : 'Avanti';
    bringIntoView($('examNext'));
    try { $('examNext').focus({ preventScroll: true }); } catch (err) { /* ok */ }
  }
  function examEnd() {
    $('examRun').hidden = true; $('examEnd').hidden = false;
    S.exam.series++; if (X.right > S.exam.bestRight) S.exam.bestRight = X.right; save();
    let html = '<p class="outcome-title">' + X.right + ' giuste su ' + X.total + '</p>';
    html += '<p>' + (X.right === X.total ? 'Serie perfetta.' : X.right >= 18 ? 'Molto bene: pochissimi errori.' : X.right >= 14 ? 'Buono, ma ripassa le caselle sbagliate.' : 'Serve ancora allenamento: rivedi la Tabella e rifai la serie.') + ' Il tuo record è ' + S.exam.bestRight + ' su ' + X.total + '.</p>';
    html += '<h3>Errori per tipo di mano</h3><ul>';
    ['hard', 'soft', 'pair'].forEach(function (kd) {
      const b = X.byKind[kd];
      if (b[0]) html += '<li>' + KIND_NAME[kd] + ': ' + (b[0] - b[1]) + ' giuste su ' + b[0] + '</li>';
    });
    html += '</ul>';
    if (X.wrong.length) {
      html += '<h3>Da rivedere</h3><ul>' + X.wrong.map(function (w) { return '<li>' + cellTitle(w.kind, w.key, w.up) + ': era ' + ACTION_NAME[w.best] + ' (tu: ' + ACTION_NAME[w.chosen] + ')</li>'; }).join('') + '</ul>';
    }
    $('examSummary').className = 'box ' + (X.right >= 18 ? 'good' : 'note');
    $('examSummary').innerHTML = html;
  }
  $('examGo').addEventListener('click', examStart);
  $('examNext').addEventListener('click', examNext);
  $('examAgain').addEventListener('click', function () { $('examEnd').hidden = true; $('examStart').hidden = false; refreshExamIntro(); });
  function refreshExamIntro() {
    $('examProfile').textContent = 'Regole in uso: ' + curP().name + (curP().surrender ? ', con resa' : ', senza resa') + (S.exam.series ? ' · serie fatte: ' + S.exam.series + ', record ' + S.exam.bestRight + ' su 20' : '') + '.';
  }

  // ---------- scheda Tabella ----------
  const HARD_ROWS = [['5-8', 8], ['9', 9], ['10', 10], ['11', 11], ['12', 12], ['13', 13], ['14', 14], ['15', 15], ['16', 16], ['17+', 17]];
  const SOFT_ROWS = [['A+2', 13], ['A+3', 14], ['A+4', 15], ['A+5', 16], ['A+6', 17], ['A+7', 18], ['A+8', 19], ['A+9', 20]];
  const PAIR_ROWS = [['2-2', 2], ['3-3', 3], ['4-4', 4], ['5-5', 5], ['6-6', 6], ['7-7', 7], ['8-8', 8], ['9-9', 9], ['10-10', 10], ['A-A', 11]];
  let selCell = null;
  function renderStrat() {
    const P = curP(), T = TABLES[P.tableKey].cells, errs = S.errors[P.tableKey];
    $('tabProfile').textContent = 'Regole: ' + P.name + (P.surrender ? ', con resa' : ', senza resa') + '. Vantaggio del banco giocando perfetto: ' + (TABLES[P.tableKey].edge < 0 ? '−' : '') + fmtNum(Math.abs(TABLES[P.tableKey].edge) * 100, 2) + '%. Cambia profilo in alto, la resa nelle opzioni della scheda Gioca.';
    const head = '<tr><th scope="col"></th>' + UP_VALUES.map(function (u) { return '<th scope="col" class="upstripe">' + (u === 11 ? 'A' : u) + '</th>'; }).join('') + '</tr>';
    function table(title, kind, rows) {
      let h = '<table class="strat"><caption>' + title + ' <span class="muted small">(carta del banco in alto)</span></caption><thead>' + head + '</thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr><th scope="row" class="rowh">' + r[0] + '</th>';
        UP_VALUES.forEach(function (u) {
          const code = T[kind][r[1]][u - 2], f = code.charAt(0), alt = code.length > 1 ? code.charAt(2) : '';
          const e = errs[cellKey(kind, r[1], u)], wrong = e ? e[1] : 0;
          const label = cellTitle(kind, r[1], u) + ': ' + ACTION_NAME[ACTION_OF[f]] + (alt ? ', altrimenti ' + ACTION_NAME[ACTION_OF[alt]] : '') + (wrong ? '. Errori: ' + wrong : '');
          h += '<td><button type="button" class="cell c-' + f + (wrong >= 2 ? ' hot' : '') + (selCell === kind + ':' + r[1] + ':' + u ? ' sel' : '') + '" data-kind="' + kind + '" data-key="' + r[1] + '" data-up="' + u + '" aria-label="' + label + '">' + f +
            (alt ? '<span class="alt" aria-hidden="true">' + alt + '</span>' : '') + (wrong ? '<span class="err" aria-hidden="true">' + wrong + '</span>' : '') + '</button></td>';
        });
        h += '</tr>';
      });
      return h + '</tbody></table>';
    }
    $('stratTables').innerHTML = table('Mani dure', 'hard', HARD_ROWS) + table('Mani morbide (con un Asso)', 'soft', SOFT_ROWS) + table('Coppie', 'pair', PAIR_ROWS);
    // differenze
    const e1 = fmtNum(TABLES.venezia.edge * 100, 2), e2 = fmtNum(TABLES.online.edge * 100, 2);
    $('diffList').innerHTML =
      '<li><strong>Carta coperta.</strong> In Europa (Venezia) il banco prende la seconda carta solo dopo che hai giocato. In America il banco ha già due carte e, con un 10 o un Asso, controlla subito se ha blackjack.</li>' +
      '<li><strong>Blackjack del banco.</strong> In Europa, se esce dopo, perdi tutte le puntate, anche raddoppi e divisioni (nostra assunzione, il regolamento non lo dice). In America la mano finisce subito e perdi solo la puntata iniziale.</li>' +
      '<li><strong>Raddoppio.</strong> A Venezia solo con totale 11 o meno (Asso = 1; dopo una divisione solo 9, 10, 11). Online con qualsiasi prima coppia di carte.</li>' +
      '<li><strong>Resa.</strong> A Venezia non esiste (l\'interruttore Resa nelle opzioni serve per allenarsi dove c\'è: lì, senza carta coperta, se il banco fa blackjack la resa non vale e perdi tutta la puntata). Online c\'è la resa tardiva: come prima mossa perdi metà puntata (16 contro 9, 10, Asso; 15 contro 10).</li>' +
      '<li><strong>Divisione.</strong> A Venezia solo carte dello stesso rango (Re + Donna no). Online basta lo stesso valore (Re + Donna sì).</li>' +
      '<li><strong>Effetti sulla tabella.</strong> A Venezia contro 10 e Asso: 11 non si raddoppia e 8-8 non si divide; Asso-Asso contro Asso non si divide. Online si raddoppia 11 contro 10 e si divide sempre 8-8 e Asso-Asso. Vantaggio del banco giocando perfetto: ' + e1 + '% a Venezia contro ' + e2 + '% online.</li>';
    $('cellDetail').hidden = true; selCell = null;
    renderWorst();
  }
  function renderWorst() {
    const P = curP(), errs = S.errors[P.tableKey];
    const list = Object.keys(errs).map(function (k) { return { k: k, n: errs[k][0], w: errs[k][1] }; }).filter(function (x) { return x.w > 0; }).sort(function (a, b) { return b.w - a.w || b.n - a.n; }).slice(0, 5);
    const box = $('worst');
    if (!list.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<p><strong>Dove sbagli di più</strong></p><ul>' + list.map(function (x) {
      const m = /^([hsp])(\d+)-(\d+)$/.exec(x.k);
      const kind = m[1] === 'h' ? 'hard' : m[1] === 's' ? 'soft' : 'pair';
      return '<li>' + cellTitle(kind, Number(m[2]), Number(m[3])) + ': ' + x.w + (x.w === 1 ? ' errore' : ' errori') + ' su ' + x.n + '</li>';
    }).join('') + '</ul>';
  }
  $('stratTables').addEventListener('click', function (ev) {
    const b = ev.target.closest ? ev.target.closest('button.cell') : null;
    if (!b) return;
    const P = curP(), kind = b.dataset.kind, key = Number(b.dataset.key), up = Number(b.dataset.up);
    const cell = { kind: kind, key: key, up: up };
    const cards = makeCards(P, cell, function () { return 0; }, false);
    const upRank = pickRank(up, function () { return 0; });
    const L = examLegal(P, cards);
    const rec = bestMove(P, cards, up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
    const code = rec.code, alt = code.length > 1 ? code.charAt(2) : '';
    let html = '<p class="verdict">' + cellTitle(kind, key, up) + ': ' + ACTION_NAME[ACTION_OF[code.charAt(0)]] + '</p>';
    if (alt) html += '<p><strong>Se non puoi ' + (code.charAt(0) === 'R' ? 'raddoppiare' : 'arrenderti') + ':</strong> ' + ACTION_NAME[ACTION_OF[alt]] + '.</p>';
    html += '<p>' + explainMove(P, cards, upRank, rec, L, '') + '</p>';
    const e = S.errors[P.tableKey][cellKey(kind, key, up)];
    html += '<p class="muted">' + (e ? 'Qui hai risposto ' + e[0] + (e[0] === 1 ? ' volta' : ' volte') + ' e hai sbagliato ' + e[1] + '.' : 'Non hai ancora incontrato questa casella.') + '</p>';
    const box = $('cellDetail'); box.hidden = false; box.className = 'box'; box.innerHTML = html;
    selCell = kind + ':' + key + ':' + up;
    document.querySelectorAll('#stratTables .cell.sel').forEach(function (x) { x.classList.remove('sel'); });
    b.classList.add('sel');
    bringIntoView(box);
  });

  // ---------- scheda Conteggio ----------
  function buildKeypad(keysId, showId, onOk) {
    const box = $(keysId), show = $(showId);
    let val = '';
    function paint() { show.textContent = val === '' ? ' ' : val.replace('-', '−'); }
    ['7', '8', '9', '4', '5', '6', '1', '2', '3', '±', '0', '⌫'].forEach(function (k) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
      b.setAttribute('aria-label', k === '±' ? 'cambia segno' : k === '⌫' ? 'cancella' : k);
      b.addEventListener('click', function () {
        if (k === '±') val = val.charAt(0) === '-' ? val.slice(1) : '-' + val;
        else if (k === '⌫') val = val.slice(0, -1);
        else if (val.replace('-', '').length < 3) val += k;
        paint();
      });
      box.appendChild(b);
    });
    const ok = document.createElement('button'); ok.type = 'button'; ok.textContent = 'Controlla'; ok.style.gridColumn = '1 / -1'; ok.style.background = 'var(--btn-hit)'; ok.style.color = 'var(--btn-hit-ink)';
    ok.addEventListener('click', function () { if (val === '' || val === '-') return; onOk(parseInt(val, 10)); });
    box.appendChild(ok);
    return { reset: function () { val = ''; paint(); } };
  }
  const flash = { timer: null, cards: [], count: 0 };
  const padA = buildKeypad('cAkeys', 'cAkey', function (n) {
    const ok = n === flash.count;
    $('cAask').hidden = true;
    const res = $('cAres'); res.hidden = false; res.className = 'box ' + (ok ? 'good' : 'bad');
    const list = '<div class="cards-list">' + flash.cards.map(function (c) { const v = hiLo(c.rank); return '<span class="' + (c.suit === '♥' || c.suit === '♦' ? 'red' : '') + '">' + c.rank + c.suit + ' ' + (v > 0 ? '+1' : v < 0 ? '−1' : '0') + '</span>'; }).join('') + '</div>';
    res.innerHTML = '<p class="verdict">' + (ok ? 'Giusto!' : 'Il conteggio era ' + signed(flash.count) + ', tu hai scritto ' + signed(n) + '.') + '</p><p>Le carte, con il loro valore:</p>' + list;
    $('cAgo').disabled = false; $('cAgo').textContent = 'Un altro giro';
  });
  $('cAspeed').addEventListener('input', function () { $('cAspeedTxt').textContent = fmtNum(Number($('cAspeed').value) / 10, 1) + ' secondi a carta'; });
  $('cAgo').addEventListener('click', function () {
    clearInterval(flash.timer);
    const n = Number($('cAn').value), per = Number($('cAper').value), ms = Number($('cAspeed').value) * 100 * per;
    const deck = shuffle(buildDeck(1)).slice(0, n);
    flash.cards = deck; flash.count = deck.reduce(function (s, c) { return s + hiLo(c.rank); }, 0);
    $('cAres').hidden = true; $('cAask').hidden = true; $('cAgo').disabled = true; $('cAgo').textContent = 'In corso…';
    padA.reset();
    let i = 0;
    const fl = $('cAflash');
    function tick() {
      fl.innerHTML = '';
      if (i >= deck.length) { clearInterval(flash.timer); $('cAask').hidden = false; return; }
      const tmp = shown; shown = new Set();
      for (let k = 0; k < per && i < deck.length; k++, i++) fl.appendChild(cardEl(deck[i], false, false, true));
      shown = tmp;
    }
    tick();
    flash.timer = setInterval(tick, ms);
    // dopo l'ultima carta, un ultimo passo vuoto apre la domanda
  });
  const cB = { exact: 0 };
  const padB = buildKeypad('cBkeys', 'cBkey', function (n) {
    const ok = Math.abs(n - cB.exact) <= 0.5;
    const res = $('cBres'); res.hidden = false; res.className = 'box ' + (ok ? 'good' : 'bad');
    res.innerHTML = '<p class="verdict">' + (ok ? 'Giusto!' : 'Non proprio.') + '</p><p>' + cB.text + ' = ' + signed1(cB.exact) + ' (arrotondato: ' + signed(Math.round(cB.exact)) + '). Va bene un\'approssimazione entro mezzo punto.</p>';
  });
  function newConv() {
    const run = Math.floor(Math.random() * 31) - 12;
    const decks = (2 + Math.floor(Math.random() * 11)) / 2;
    cB.exact = run / decks;
    cB.text = signed(run) + ' ÷ ' + fmtNum(decks, 1) + ' mazzi';
    $('cBq').textContent = 'Conteggio corrente ' + signed(run) + ', mazzi rimasti ' + fmtNum(decks, 1) + '. Quanto è il conteggio reale?';
    $('cBq').className = '';
    $('cBres').hidden = true; padB.reset();
  }
  $('cBnew').addEventListener('click', newConv);

  // ---------- scheda Regole ----------
  function renderRules() {
    const P = curP(), v = P.id === 'venezia';
    const e = fmtNum(TABLES[P.tableKey].edge * 100, 2);
    let h = '<p class="muted">Profilo scelto: <strong>' + P.name + '</strong>. Cambialo in alto.</p>';
    if (v) {
      h += '<ul class="rules">' +
        '<li><strong>Mazzi:</strong> 6 mazzi da 52 carte. Ai tavoli normali la mescolatrice continua rimette le carte nel mazzo a ogni mano (interruttore nelle opzioni). Col sabot (tavoli riservati) si rimescola dopo il taglio, a circa un mazzo e mezzo dalla fine.</li>' +
        '<li><strong>Senza carta coperta:</strong> il banco riceve una sola carta all\'inizio; la seconda arriva solo dopo che tutti hanno giocato. Nessun controllo anticipato del blackjack.</li>' +
        '<li><strong>Banco:</strong> chiede carta fino a 16 e sta con qualsiasi 17, anche morbido.</li>' +
        '<li><strong>Obbligo:</strong> con totale 11 o meno devi chiedere carta (o raddoppiare). Con 21 non si chiede carta.</li>' +
        '<li><strong>Blackjack:</strong> Asso + 10 o figura con le prime due carte, paga 3 a 2 e batte il 21. Gli altri premi sono alla pari. Pareggio: puntata restituita.</li>' +
        '<li><strong>Raddoppio:</strong> solo sulle prime due carte, se il totale contando l\'Asso come 1 è al massimo 11 (quindi tutte le mani morbide da Asso+2 ad Asso+9: esempio ufficiale Asso+8). Dopo una divisione: solo con 9, 10 o 11. Una sola carta in più.</li>' +
        '<li><strong>Divisione:</strong> solo due carte dello stesso rango (Re + Re sì; Re + Donna e 10 + Re no). Fino a 4 mani (tre divisioni). Assi divisi: una carta ciascuno e niente nuova divisione; Asso + 10 dopo la divisione vale 21 normale, pagato alla pari.</li>' +
        '<li><strong>Assicurazione:</strong> quando il banco mostra un Asso, massimo metà puntata, paga 2 a 1. Con le regole senza carta coperta si risolve dopo che il banco prende la seconda carta. Se hai blackjack puoi chiedere il pagamento alla pari subito. Sono quasi sempre sconsigliati: con 6 mazzi le carte da 10 sono circa 30,9% e servirebbe più di 1 su 3.</li>' +
        (P.surrender ? '<li><strong>Resa (interruttore acceso):</strong> a Venezia la resa non esiste: serve per allenarti in casinò che la offrono. Si sceglie solo come prima mossa sulle prime due carte (mai dopo una divisione). Il banco prende comunque la seconda carta: se fa blackjack la resa non vale e perdi tutta la puntata, come nei casinò europei che la offrono; altrimenti perdi metà puntata.</li>' : '<li><strong>Resa:</strong> a Venezia non c\'è (il bottone non compare; puoi accendere l\'interruttore Resa per allenarti altrove).</li>') +
        '<li><strong>Al tavolo:</strong> chi gioca da solo deve puntare su almeno due caselle (qui giochi una casella per semplicità).</li>' +
        '</ul>' +
        '<h3>Fonte e assunzioni</h3>' +
        '<p>Regolamento ufficiale del Casinò di Venezia, pubblicato dal Comune di Venezia (manuale tecnico del Black Jack).</p>' +
        '<ul class="rules"><li><strong>Assunzione nostra:</strong> il regolamento non dice cosa succede a raddoppi e divisioni se il banco fa blackjack. Abbiamo scelto il caso peggiore, comune in Europa: <strong>perdi tutte le puntate</strong>. Se al tavolo fosse diverso, cambierebbero solo poche caselle (11 contro 10 e Asso, 8-8 e A-A contro 10 e Asso).</li>' +
        (P.surrender ? '<li><strong>Resa (interruttore acceso):</strong> se il banco fa blackjack la resa non vale e perdi tutta la puntata, come nei casinò europei che la offrono.</li>' : '') +
        '<li>Le altre scelte di Venezia (regolamento e tavoli riservati) possono cambiare: controlla sempre il regolamento esposto al tavolo.</li></ul>';
    } else {
      h += '<ul class="rules">' +
        '<li><strong>Mazzi:</strong> 6 o 8 mazzi (scegli nelle opzioni), rimescolati quando resta meno di un quarto delle carte.</li>' +
        '<li><strong>Carta coperta:</strong> il banco ha subito due carte. Con un 10 o un Asso controlla il blackjack: se ce l\'ha la mano finisce e perdi solo la puntata iniziale (il tuo blackjack pareggia).</li>' +
        '<li><strong>Banco:</strong> sta con qualsiasi 17, anche morbido.</li>' +
        '<li><strong>Blackjack:</strong> paga 3 a 2.</li>' +
        '<li><strong>Raddoppio:</strong> su qualsiasi prima coppia di carte, anche dopo una divisione. Una sola carta in più.</li>' +
        '<li><strong>Divisione:</strong> carte dello stesso valore (anche Re + Donna), fino a 4 mani. Assi divisi: una carta ciascuno; 21 dopo la divisione paga alla pari.</li>' +
        (P.surrender ? '<li><strong>Resa tardiva:</strong> solo come prima mossa, dopo il controllo del blackjack: perdi metà puntata.</li>' : '<li><strong>Resa:</strong> spenta (interruttore nelle opzioni).</li>') +
        '<li><strong>Assicurazione</strong> con Asso del banco (2 a 1, massimo metà puntata) e blackjack alla pari: sempre sconsigliati, salvo conteggio alto.</li>' +
        '</ul>' +
        '<h3>Fonte e assunzioni</h3>' +
        '<p>Sono le regole "americane" più diffuse nei casinò online e all\'estero: non quelle di un casinò preciso. Controlla sempre le regole del tavolo prima di giocare: piccole differenze cambiano la strategia.</p>';
    }
    h += '<h3>Vantaggio del banco</h3><p>Giocando sempre la mossa giusta, ' + 'il banco ha in media un vantaggio di circa <strong>' + e + '%</strong> sulle puntate iniziali: ' + fmtNum(TABLES[P.tableKey].edge * 1000, 1) + ' € ogni 1.000 € puntati.' + ' Calcolato dal nostro motore sul valore atteso di ogni mano (6 mazzi, strategia per totale).</p>';
    h += '<h3>Soldi finti, scelte vere</h3><p>Qui si gioca con 1.000 € finti: serve a imparare le mosse. Nei casinò veri vale il Gioca sicuro (scheda Saldo): Telefono Verde Nazionale per le problematiche legate al gioco d\'azzardo, 800 558 822.</p>';
    $('rulesBody').innerHTML = h;
  }

  // ---------- schede e opzioni ----------
  // Il tavolo è lo stesso nelle schede Gioca e Libero: si sposta nella scheda aperta.
  function placeTable(name) {
    const dst = name === 'libero' ? $('freeSlot') : name === 'gioca' ? $('tab-gioca') : null;
    if (!dst || $('colMain').parentNode === dst) return;
    dst.appendChild($('colMain')); dst.appendChild($('colSide'));
  }
  function showTab(name) {
    TAB_NAMES.forEach(function (n) { $('tab-' + n).hidden = n !== name; });
    document.querySelectorAll('#tabs button').forEach(function (b) { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (name === 'gioca' || name === 'libero') {
      tabMode = name; placeTable(name);
      if (name === 'libero') { els.feedback.hidden = true; renderFreeTab(); }
      render();
    }
    if (name === 'saldo') renderStats();
    else if (name === 'tabella') renderStrat();
    else if (name === 'regole') renderRules();
    else if (name === 'esame') refreshExamIntro();
    else if (name === 'conta' && !cB.text) newConv();
    try { window.scrollTo(0, 0); } catch (e) { /* ok */ }
  }
  document.querySelectorAll('#tabs button').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });

  function applySettingsUI() {
    const P = curP();
    $('profilo').value = S.profile; $('optCsm').checked = S.csm; $('optProb').checked = S.showProb; $('optCount').checked = S.showCount;
    $('optDecks').value = String(S.decks); $('optReminder').checked = S.reminder;
    $('optCsmRow').hidden = P.id !== 'venezia'; $('optDecksRow').hidden = P.id !== 'online';
    $('optResa').checked = !!S.resa[S.profile];
    $('optResaNote').textContent = P.id === 'venezia'
      ? 'Al Casinò di Venezia la resa non c\'è: accendila per allenarti in casinò che la offrono. Se il banco fa blackjack la resa non vale e perdi tutta la puntata.'
      : 'Resa tardiva: solo come prima mossa, dopo il controllo del blackjack del banco.';
    $('optCsmNote').textContent = S.csm
      ? 'Ogni mano riparte da 6 mazzi completi: contare le carte non serve. È come ai tavoli normali del casinò.'
      : 'Sabot (tavoli riservati): 6 mazzi in scarpa, si rimescola a fine mano quando restano circa un mazzo e mezzo (taglio).';
  }
  $('profilo').addEventListener('change', function () {
    S.profile = $('profilo').value === 'online' ? 'online' : 'venezia'; save(); applySettingsUI();
    if (uiPhase === 'bet') render();
    else els.info.textContent = 'Le nuove regole valgono dalla prossima mano.';
    if (!$('tab-tabella').hidden) renderStrat();
    if (!$('tab-regole').hidden) renderRules();
    if (!$('tab-esame').hidden) refreshExamIntro();
  });
  $('optResa').addEventListener('change', function () {
    S.resa[S.profile] = $('optResa').checked; save(); applySettingsUI();
    if (uiPhase === 'bet') render(); else els.info.textContent = 'La resa cambia dalla prossima mano.';
    if (!$('tab-tabella').hidden) renderStrat();
    if (!$('tab-regole').hidden) renderRules();
    if (!$('tab-esame').hidden) refreshExamIntro();
  });
  $('optCsm').addEventListener('change', function () { S.csm = $('optCsm').checked; save(); applySettingsUI(); renderCount(); renderDeckInfo(); });
  $('optDecks').addEventListener('change', function () { S.decks = Number($('optDecks').value) === 8 ? 8 : 6; save(); renderDeckInfo(); });
  $('optProb').addEventListener('change', function () { S.showProb = $('optProb').checked; save(); updateProbPanel(); });
  $('optCount').addEventListener('change', function () { S.showCount = $('optCount').checked; save(); renderCount(); });
  $('optReminder').addEventListener('change', function () { S.reminder = $('optReminder').checked; save(); });

  // ---------- avvio ----------
  load();
  applySettingsUI();
  bet = Math.min(S.lastBet, S.bankroll); if (bet < MIN_BET) bet = 0;
  say('Scegli la puntata e tocca Distribuisci.');
  render();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* senza uso offline si funziona lo stesso */ }); });
  }
  // Esposto solo per i controlli automatici.
  window.__bj = { state: function () { return S; }, round: function () { return R; }, phase: function () { return uiPhase; }, shoe: function () { return shoe; }, setShoe: function (s) { shoe = s; shoeKey = curP().id + ':' + numDecks(curP()) + ':' + (usesCsm(curP()) ? 'csm' : 'shoe'); } };
})();
