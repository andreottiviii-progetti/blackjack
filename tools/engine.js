'use strict';
// Motore di calcolo della strategia base: valore atteso (EV) di ogni mossa, per ogni mano e carta del banco.
//
// Metodo (spiegato anche in JOURNAL.md):
//  - Per ogni combinazione (carta del banco, due carte del giocatore) si parte da una scarpa di 6 mazzi e si tolgono le tre
//    carte viste. Le carte che arrivano dopo sono pescate con le probabilità di quella scarpa "ridotta", tenute fisse
//    (cioè: niente ulteriore esaurimento durante la mano). È l'approssimazione standard "dipendente dal totale".
//  - L'EV di ogni cella della tabella (es. "duro 10 contro 6") è la media pesata delle combinazioni che danno quel totale.
//  - EV in unità della puntata iniziale. Il banco sta su ogni 17 (anche morbido) in tutti i profili.
//
// Profili:
//  venezia: senza carta coperta; il blackjack del banco fa perdere TUTTE le puntate (anche raddoppi e divisioni);
//           raddoppio con totale (Asso = 1) fino a 11; dopo divisione solo 9-10-11; divisione solo di carte dello stesso rango;
//           niente resa; obbligo di chiedere carta fino a 11.
//  online:  carta coperta con controllo del blackjack (10/Asso: se c'è, la mano finisce e si perde solo la puntata iniziale);
//           raddoppio su qualsiasi coppia di carte e dopo divisione; divisione di carte di pari valore; resa tardiva.

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 11 = Asso
const VALS = UPS;

const PROFILES = {
  venezia: { id: 'venezia', hole: false, mustHitLow: true, doubleHardMax: 11, dasHard: [9, 10, 11], samePairByRank: true, surrender: false, decks: 6 },
  online: { id: 'online', hole: true, mustHitLow: false, doubleHardMax: 99, dasHard: null, samePairByRank: false, surrender: true, decks: 6 },
  // varianti con l'interruttore "Resa" al contrario
  // Venezia + resa: resa "tardiva equivalente": il banco prende comunque la seconda carta; se fa blackjack la resa non vale e si perde tutta la puntata, altrimenti metà
  venezia_resa: { id: 'venezia_resa', hole: false, mustHitLow: true, doubleHardMax: 11, dasHard: [9, 10, 11], samePairByRank: true, surrender: true, surrenderBJLoss: true, decks: 6 },
  online_noresa: { id: 'online_noresa', hole: true, mustHitLow: false, doubleHardMax: 99, dasHard: null, samePairByRank: false, surrender: false, decks: 6 }
};

function deckCounts(decks) {
  const c = {};
  VALS.forEach(v => { c[v] = (v === 10 ? 16 : 4) * decks; });
  return c;
}
function without(counts) { // copia con le carte tolte (argomenti: valori)
  const c = Object.assign({}, counts);
  for (let i = 1; i < arguments.length; i++) c[arguments[i]]--;
  return c;
}
function sum(c) { let s = 0; VALS.forEach(v => { s += c[v]; }); return s; }
function totalOf(hard, ace) { return (ace && hard + 10 <= 21) ? hard + 10 : hard; }
const cv = v => (v === 11 ? 1 : v); // contributo "duro" di una carta

// Strumenti per una scarpa ridotta `n` (conteggi per valore), carta del banco `up`.
function analyzer(R, up, n) {
  const N = sum(n);
  const Pv = {}; VALS.forEach(v => { Pv[v] = n[v] / N; });

  // distribuzione finale del banco: indici 0-4 = 17..21, 5 = sballa, 6 = blackjack
  const dmemo = new Map();
  function drec(hard, ace, k) {
    if (hard > 21) return [0, 0, 0, 0, 0, 1, 0];
    const t = totalOf(hard, ace);
    if (t >= 17) { const r = [0, 0, 0, 0, 0, 0, 0]; if (t === 21 && k === 2) r[6] = 1; else r[t - 17] = 1; return r; }
    const key = hard * 4 + (ace ? 1 : 0) + (k > 2 ? 2 : 0);
    if (dmemo.has(key)) return dmemo.get(key);
    const out = [0, 0, 0, 0, 0, 0, 0];
    for (const v of VALS) {
      const sub = drec(hard + cv(v), ace || v === 11, k + 1);
      for (let i = 0; i < 7; i++) out[i] += Pv[v] * sub[i];
    }
    dmemo.set(key, out);
    return out;
  }
  let D = drec(cv(up), up === 11, 1);
  const pBJ = D[6];
  if (R.hole && pBJ > 0) { const k = 1 - pBJ; D = D.map((x, i) => (i === 6 ? 0 : x / k)); }

  function standEV(total) {
    if (total > 21) return -1;
    let ev = D[5] - D[6];
    for (let d = 17; d <= 21; d++) { if (total > d) ev += D[d - 17]; else if (total < d) ev -= D[d - 17]; }
    return ev;
  }
  const vmemo = new Map();
  function V(h, a) { // mano con 3+ carte o dopo carta: giocata ottimale (carta o stai)
    if (h > 21) return -1;
    const key = h * 2 + (a ? 1 : 0);
    if (vmemo.has(key)) return vmemo.get(key);
    const t = totalOf(h, a);
    let val;
    if (t === 21) val = standEV(21);
    else {
      const stand = (R.mustHitLow && t <= 11) ? -Infinity : standEV(t);
      val = Math.max(hitEV(h, a), stand);
    }
    vmemo.set(key, val);
    return val;
  }
  function hitEV(h, a) {
    let s = 0;
    for (const v of VALS) s += Pv[v] * V(h + cv(v), a || v === 11);
    return s;
  }
  function doubleEV(h, a) {
    let s = 0;
    for (const v of VALS) s += Pv[v] * standEV(totalOf(h + cv(v), a || v === 11));
    return 2 * s;
  }
  const canDoubleAfterSplit = h => (R.dasHard ? R.dasHard.includes(h) : true);

  // valore di una divisione (2 mani) partendo dalla carta c; ridivisione ammessa con la stessa regola (approssimata, senza tetto)
  function splitEV(c) {
    if (c === 11) { // Assi: una carta ciascuno, niente ridivisione
      let s = 0;
      for (const v of VALS) s += Pv[v] * standEV(totalOf(1 + cv(v), true));
      return 2 * s;
    }
    let two = -Infinity;
    for (let it = 0; it < 15; it++) {
      let w = 0;
      for (const v of VALS) {
        const h = c + cv(v), a = v === 11;
        const t = totalOf(h, a);
        let best;
        if (t === 21) best = standEV(21);
        else {
          const stand = (R.mustHitLow && t <= 11) ? -Infinity : standEV(t);
          best = Math.max(stand, hitEV(h, a));
          if (canDoubleAfterSplit(h)) best = Math.max(best, doubleEV(h, a));
        }
        let contrib = Pv[v] * best;
        if (v === c && it > 0) {
          const share = (R.samePairByRank && c === 10) ? Pv[10] / 4 : Pv[v];
          contrib = (Pv[v] - share) * best + share * Math.max(best, two);
        }
        w += contrib;
      }
      two = 2 * w;
    }
    return two;
  }
  return { D, pBJ, standEV, hitEV, doubleEV, splitEV, V };
}

// EV [stai, carta, raddoppia, dividi, arrenditi] di una mano iniziale (c1,c2) contro `up`, scarpa n3 già ridotta
function firstDecisionEVs(R, up, c1, c2, n3) {
  const A = analyzer(R, up, n3);
  const pair = c1 === c2;
  const ace = c1 === 11 || c2 === 11;
  const h = cv(c1) + cv(c2);
  const t = totalOf(h, ace);
  const stand = (R.mustHitLow && t <= 11) ? null : A.standEV(t);
  const hit = A.hitEV(h, ace);
  const dbl = (h <= R.doubleHardMax) ? A.doubleEV(h, ace) : null;
  const spl = pair ? A.splitEV(c1) : null;
  const sur = R.surrender ? (R.surrenderBJLoss ? -0.5 - 0.5 * A.pBJ : -0.5) : null; // senza carta coperta: col blackjack del banco la resa non vale
  return { ev: [stand, hit, dbl, spl, sur], pBJ: A.pBJ, hard: h, soft: ace && h + 10 <= 21, total: t };
}

function decideCell(R, evs) { // evs medi [stai, carta, raddoppia, dividi, arrenditi]
  const [stand, hit, dbl, spl, sur] = evs;
  let alt = 'C', altEV = hit;
  if (stand !== null && stand > hit + 1e-9) { alt = 'S'; altEV = stand; }
  let code = alt, best = altEV;
  if (dbl !== null && dbl > best + 1e-9) { code = 'R'; best = dbl; }
  if (sur !== null && sur > best + 1e-9) { code = 'A'; best = sur; }
  if (spl !== null && spl > best + 1e-9) { code = 'D'; best = spl; }
  if (code === 'R' || code === 'A') code += '/' + alt;
  return { code, best };
}

function evOfCode(code, evs, alt) {
  const k = code[0];
  if (k === 'S') return evs[0];
  if (k === 'C') return evs[1];
  if (k === 'R') return evs[2];
  if (k === 'A') return evs[4];
  return evs[3];
}

function computeProfile(profileId) {
  const R = PROFILES[profileId];
  const n0 = deckCounts(R.decks);
  const N0 = sum(n0);
  const cells = { hard: {}, soft: {}, pair: {} };
  const evsOut = { hard: {}, soft: {}, pair: {} };
  const round2 = x => (x === null || x === undefined || !isFinite(x)) ? null : (Math.round(x * 10000) / 100) || 0;
  let edgeTotal = 0;

  for (const up of UPS) {
    const n1 = without(n0, up);
    const N1 = sum(n1);
    const pUp = n0[up] / N0;
    // tutte le coppie ordinate (c1,c2): peso e valutazione
    const combos = []; // { c1, c2, w, info }
    for (const c1 of VALS) {
      if (n1[c1] <= 0) continue;
      const n2 = without(n1, c1);
      const N2 = sum(n2);
      for (const c2 of VALS) {
        if (n2[c2] <= 0) continue;
        const w = (n1[c1] / N1) * (n2[c2] / N2);
        const n3 = without(n2, c2);
        const natural = (c1 === 11 && c2 === 10) || (c1 === 10 && c2 === 11);
        let info = null;
        if (!natural) info = firstDecisionEVs(R, up, c1, c2, n3);
        combos.push({ c1, c2, w, info, natural, n3 });
      }
    }
    // ----- celle -----
    const groups = {}; // chiave "kind:key" -> lista combo
    const push = (k, c) => { (groups[k] = groups[k] || []).push(c); };
    for (const c of combos) {
      if (c.natural) continue;
      const i = c.info;
      if (c.c1 === c.c2) push('pair:' + c.c1, c);
      else if (i.soft) push('soft:' + i.total, c);
      else push('hard:' + i.hard, c);
    }
    // cella "morbido 12" = A,A senza divisione; "duro 4" = 2,2; "duro 20" quando solo 10-10: usa le coppie senza divisione
    const aggregate = (list, dropSplit) => {
      let tw = 0; const acc = [0, 0, 0, 0, 0], has = [true, true, true, true, true];
      for (const c of list) {
        const wt = c.w * (R.hole ? (1 - c.info.pBJ) : 1);
        tw += wt;
        for (let k = 0; k < 5; k++) {
          const val = c.info.ev[k];
          if (val === null || (dropSplit && k === 3)) { has[k] = false; continue; }
          acc[k] += wt * val;
        }
      }
      return acc.map((x, k) => (has[k] && tw > 0 ? x / tw : null));
    };
    const store = (kind, key, evs, code) => {
      cells[kind][key] = cells[kind][key] || {};
      evsOut[kind][key] = evsOut[kind][key] || {};
      cells[kind][key][up] = code;
      evsOut[kind][key][up] = evs.map(round2);
    };
    const cellOf = {}; // "kind:key" -> {evs, code}
    const decideAndStore = (kind, key, list, dropSplit) => {
      const evs = aggregate(list, dropSplit);
      const d = decideCell(R, evs);
      store(kind, key, evs, d.code);
      cellOf[kind + ':' + key] = { evs, code: d.code };
    };
    for (let h = 5; h <= 19; h++) { const g = groups['hard:' + h]; if (g) decideAndStore('hard', h, g, false); }
    for (let t = 13; t <= 20; t++) { const g = groups['soft:' + t]; if (g) decideAndStore('soft', t, g, false); }
    for (const v of VALS) { const g = groups['pair:' + v]; if (g) decideAndStore('pair', v, g, false); }
    // celle speciali (senza divisione)
    decideAndStore('hard', 4, groups['pair:2'], true);
    decideAndStore('soft', 12, groups['pair:11'], true);
    // duro 20 = 10-10 (non divisibile in modo conveniente; senza divisione)
    decideAndStore('hard', 20, groups['pair:10'], true);
    store('hard', 21, [0, 0, 0, 0, 0].map(() => null), 'S');
    store('soft', 21, [0, 0, 0, 0, 0].map(() => null), 'S');

    // ----- vantaggio del banco: somma sulle combinazioni, con la mossa scelta dalla cella -----
    let evUp = 0;
    for (const c of combos) {
      let val;
      if (c.natural) {
        // blackjack del giocatore: 3:2 se il banco non ha blackjack, pareggio altrimenti
        const pb = analyzer(R, up, c.n3).pBJ;
        val = 1.5 * (1 - pb);
      } else {
        const i = c.info;
        let key;
        if (c.c1 === c.c2) key = 'pair:' + c.c1; else if (i.soft) key = 'soft:' + i.total; else key = 'hard:' + i.hard;
        const cell = cellOf[key];
        const cond = evOfCode(cell.code, i.ev);
        val = R.hole ? (1 - i.pBJ) * cond + i.pBJ * (-1) : cond;
      }
      evUp += c.w * val;
    }
    edgeTotal += pUp * evUp;
  }
  return { cells, evs: evsOut, edge: -edgeTotal };
}

function computeAll() {
  const out = {};
  for (const id of Object.keys(PROFILES)) {
    const r = computeProfile(id);
    const fmt = { hard: {}, soft: {}, pair: {} }, ev = { hard: {}, soft: {}, pair: {} };
    for (const kind of ['hard', 'soft', 'pair']) {
      for (const key of Object.keys(r.cells[kind])) {
        fmt[kind][key] = UPS.map(u => r.cells[kind][key][u]);
        ev[kind][key] = UPS.map(u => r.evs[kind][key][u]);
      }
    }
    out[id] = { cells: fmt, ev, edge: Math.round(r.edge * 1e6) / 1e6 || 0 };
  }
  return out;
}

module.exports = { computeAll, PROFILES, UPS };

if (require.main === module) {
  const all = computeAll();
  for (const id of Object.keys(all)) {
    console.log('== ' + id + ' vantaggio banco: ' + (all[id].edge * 100).toFixed(3) + '%   (colonne: 2 3 4 5 6 7 8 9 10 A)');
    for (const kind of ['hard', 'soft', 'pair']) {
      for (const key of Object.keys(all[id].cells[kind])) console.log(kind, String(key).padStart(2), all[id].cells[kind][key].map(x => x.padEnd(3)).join(' '));
    }
  }
}
