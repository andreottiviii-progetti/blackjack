
// ---------- spiegazioni in parole semplici ----------
function dealerWord(up) { // "debole" / "media" / "forte"
  return up <= 6 ? 'debole' : up <= 8 ? 'media' : 'forte';
}
function nameOfPair(v) { return v === 11 ? 'Assi' : String(v); }
const ACTION_NAME = { hit: 'Carta', stand: 'Stai', double: 'Raddoppia', split: 'Dividi', surrender: 'Arrenditi' };
const ACTION_NAME_LOW = { hit: 'chiedere carta', stand: 'stare', double: 'raddoppiare', split: 'dividere', surrender: 'arrenderti' };

// Riga con i valori attesi: quanto rende in media ogni mossa, per 100 € puntati.
function evLine(P, cell, up, L) {
  const ev = evOfCell(P, cell.kind, cell.key, up);
  if (!ev) return '';
  const opts = [];
  if (ev[1] !== null) opts.push(['Carta', ev[1]]);
  if (ev[0] !== null) opts.push(['Stai', ev[0]]);
  if (ev[2] !== null && (!L || L.double !== false)) opts.push(['Raddoppia', ev[2]]);
  if (ev[3] !== null && cell.kind === 'pair') opts.push(['Dividi', ev[3]]);
  if (ev[4] !== null) opts.push(['Arrenditi', ev[4]]);
  opts.sort(function (a, b) { return b[1] - a[1]; });
  if (opts.length < 2) return '';
  return 'In cifre, ogni 100 € puntati in questa situazione rendono in media: ' +
    opts.map(function (o) { return o[0] + ' ' + fmtSigned(o[1], ' €'); }).join(', ') + '. Sono medie su molte mani: la singola mano può andare diversamente.';
}

function handLabel(cell, cards) {
  if (cell.kind === 'pair') return 'due ' + nameOfPair(cell.key) + ' (' + (cell.key === 11 ? 12 : cell.key * 2) + ' in tutto)';
  if (cell.kind === 'soft') return cell.key + ' morbido';
  return String(cell.key);
}

// Testo del PERCHÉ della mossa giusta. rec = risultato di bestMove; L = mosse permesse adesso; r = mano (opzionale, per i messaggi).
function explainBody(P, cards, upRank, rec, L, whyDouble) {
  const cell = rec.cell, up = cardValue(upRank), d = dealerCardName(upRank);
  const act = rec.action, t = cell.kind === 'pair' ? (cell.key === 11 ? 12 : cell.key * 2) : cell.key;
  const venezia = P.id === 'venezia';
  const strong = up >= 9, weak = up <= 6;
  const parts = [];
  const lbl = handLabel(cell, cards);
  const noHole = venezia && (up === 10 || up === 11);

  if (cell.kind === 'pair') {
    const v = cell.key;
    if (act === 'split') {
      if (v === 11) parts.push('Hai due Assi: insieme valgono solo 12. Un Asso da solo parte da 11, la migliore partenza possibile, e ogni 10 o figura ti porta a 21: dividi. Ogni Asso diviso riceve una sola carta.');
      else if (v === 8) parts.push('Hai due 8, cioè 16: il peggior punteggio possibile. Due 8 separati partono da 8 e possono migliorare: dividi' + (P.id === 'online' && up >= 10 ? ' anche contro ' + d + ' (online la mano finisce subito se il banco ha blackjack, quindi rischi solo la puntata iniziale).' : ', anche se il banco mostra ' + d + '.'));
      else if (v === 9) parts.push('Hai due 9, cioè 18, e il banco mostra ' + d + '. Contro questa carta un 9 da solo è una buona partenza: dividi e gioca due mani forti invece di un 18 che qui vince meno spesso.');
      else if (v === 7) parts.push('Hai due 7, cioè 14, e il banco mostra ' + d + '. 14 è una mano debole; contro questa carta due mani che partono da 7 rendono di più: dividi.');
      else if (v === 6) parts.push('Hai due 6, cioè 12, e il banco mostra ' + d + ': carta debole, il banco rischia di sballare. Dividere mette due mani in gioco proprio quando il banco è in difficoltà.');
      else if (v === 4) parts.push('Hai due 4, cioè 8, e il banco mostra ' + d + ': è una carta molto debole, il banco sballa spesso. Due mani che partono da 4 rendono più di un solo 8: dividi.');
      else parts.push('Hai due ' + nameOfPair(v) + ' (' + t + ' in tutto) e il banco mostra ' + d + '. Contro questa carta il banco finisce spesso a 17 o sballa, e due mani che partono da ' + nameOfPair(v) + ' rendono più di un solo ' + t + ': dividi.');
    } else {
      // pair non diviso: spiega perché
      if (act === 'surrender') parts.push('Hai ' + lbl + ' e il banco mostra ' + d + '. Giocare questa mano, dividendo o no, costa in media più di mezza puntata. Arrendersi costa mezza puntata: è la mossa che perde meno. Si può fare solo come primissima mossa' + (venezia ? (noHole ? '. Attenzione: senza carta coperta, se il banco fa blackjack la resa non vale e perdi tutta la puntata' : '') : '') + '.');
      else if (v === 10) parts.push('Hai 20 con due carte da 10: è già quasi imbattibile. Dividere rovina una mano fortissima: stai.');
      else if (v === 9 && act === 'stand') parts.push(up === 7 ? 'Hai due 9, cioè 18, e il banco mostra un 7: probabilmente ha 17, quindi 18 già vince. Dividere rovina una buona mano: stai.' : 'Hai due 9, cioè 18, e il banco mostra ' + d + ': è una carta forte. Due mani da 9 contro questa carta perdono spesso entrambe: tieni il 18 e stai.');
      else if (v === 8 && act === 'hit') parts.push('Hai due 8, cioè 16, e il banco mostra ' + d + '. A Venezia contro un 10 o un Asso non si divide: metteresti due puntate contro un banco forte e, se il banco ha blackjack, le perderesti entrambe. Si gioca il 16 come mano normale: chiedi carta.');
      else if (v === 11 && act === 'hit') parts.push('Hai due Assi e il banco mostra un Asso. A Venezia non conviene dividere: metteresti due puntate in gioco e, se il banco ha blackjack, le perderesti entrambe. Si gioca come 12 morbido: chiedi carta.');
      else if (v === 7 && act === 'hit') parts.push('Hai due 7, cioè 14, e il banco mostra ' + d + ': è una carta forte. Due mani da 7 finirebbero spesso battute entrambe: gioca il 14 come mano normale e chiedi carta.');
      else if (v === 6 && act === 'hit') parts.push('Hai due 6, cioè 12, e il banco mostra ' + d + '. ' + (up === 7 ? 'Contro un 7 due mani da 6 sono due mani deboli: gioca il 12 e chiedi carta.' : 'Due mani da 6 sarebbero due mani deboli contro una carta così: gioca il 12 e chiedi carta.'));
      else if (v === 5) parts.push('Hai due 5, cioè 10: un ottimo punto di partenza per fare 20. Non dividere (due mani da 5 sono molto più deboli): ' + (act === 'double' ? 'raddoppia, come con qualsiasi 10.' : 'chiedi carta.'));
      else if (v === 4) parts.push('Hai due 4, cioè 8: è basso, ma due mani da 4 sono peggio. Chiedi carta: con 8 sei al sicuro dallo sballo.');
      else if (v <= 3 || v === 2) parts.push('Hai due ' + v + ' (' + t + ' in tutto) e il banco mostra ' + d + '. Qui dividere rende poco: gioca il ' + t + ' come mano normale e chiedi carta, con ' + t + ' sei al sicuro dallo sballo.');
      else parts.push('Hai ' + lbl + ' e il banco mostra ' + d + '. Qui dividere non conviene: gioca la mano come un totale normale (' + ACTION_NAME_LOW[act] + ').');
    }
    if (v === 5 && noHole && act === 'hit') parts.push(noHoleDouble(10, up));
    return parts.join(' ');
  }

  // ----- mani senza divisione -----
  if (act === 'surrender' && venezia) {
    parts.push('Hai ' + lbl + ' e il banco mostra ' + d + '. Arrendersi costa mezza puntata; giocare questa mano costa in media di più. Si può fare solo come primissima mossa, sulle prime due carte' + (noHole ? '. Attenzione: senza carta coperta, se il banco fa blackjack la resa non vale e perdi tutta la puntata' : '') + '.');
  } else if (act === 'surrender') {
    parts.push('Hai ' + lbl + ' e il banco mostra ' + d + '. È una delle situazioni peggiori: chiedendo carta o stando perdi in media più di mezza puntata. Arrendersi costa esattamente metà puntata, quindi qui è la mossa che perde di meno. Si può fare solo come primissima mossa.');
  } else if (act === 'double') {
    if (cell.kind === 'hard') {
      parts.push('Hai ' + t + ': con una sola carta in più hai buone probabilità di arrivare a ' + Math.min(21, t + 10) + ' (basta un 10 o una figura), e il banco mostra ' + d + ', una carta ' + dealerWord(up) + '. Quando sei in vantaggio conviene mettere sul tavolo il doppio: raddoppia. Riceverai una sola carta.');
      if (t === 11 && venezia) parts.push('Contro un 2-9 si raddoppia; contro 10 e Asso no (vedi sotto).');
    } else {
      parts.push('Hai ' + lbl + ': l\'Asso ti protegge dallo sballo, quindi una carta in più non ti fa perdere subito. Il banco mostra ' + d + ', una carta debole: è il momento di raddoppiare. Riceverai una sola carta' + (rec.code.charAt(2) === 'S' ? ' (se non puoi raddoppiare, resta con ' + t + ').' : ' (se non puoi raddoppiare, chiedi carta).'));
    }
  } else if (act === 'hit') {
    if (cell.kind === 'hard' && t <= 11) {
      parts.push('Hai ' + t + ': qualunque carta arrivi, resti a 21 o meno. Chiedere carta è senza rischio e puoi solo migliorare.' + (t >= 10 ? ' Con ' + t + ' un 10 o una figura ti porta vicinissimo al 21.' : ''));
      if (rec.code.charAt(0) === 'R' && rec.fallback) parts.push('Qui raddoppiare sarebbe ancora meglio, ma ora non si può' + (whyDouble ? ' (' + lowerFirst(whyDouble) + ')' : ' (si raddoppia solo con le prime due carte)') + ': quindi carta.');
      else if (t >= 9 && t <= 11 && noHole && t >= 10) parts.push(noHoleDouble(t, up));
      else if (t >= 9 && t <= 11 && up >= 10 && !venezia) parts.push('Contro ' + d + ' il banco è forte: la carta semplice rende più del raddoppio.');
      else if (t === 9 && (up === 2 || up >= 7)) parts.push('Contro ' + d + ' il raddoppio rende meno della carta semplice.');
    } else if (cell.kind === 'hard' && t === 12 && up <= 3) {
      parts.push('Hai 12 e il banco mostra ' + d + '. È una carta debole, ma con 12 sballi solo pescando un 10 o una figura (4 tipi di carta su 13). Il rischio è piccolo e 12 vale poco: qui conviene chiedere carta.');
    } else if (cell.kind === 'hard') {
      parts.push('Hai ' + t + ' e il banco mostra ' + d + ': è una carta forte, con buone probabilità il banco arriva a 17 o più. Fermarti a ' + t + ' perde quasi sempre, quindi conviene rischiare e chiedere carta.');
      if (rec.code.charAt(0) === 'A' && rec.fallback) parts.push('Come prima mossa ci si potrebbe anche arrendere (costa metà puntata): ora che non è più possibile, si chiede carta.');
      if (venezia && !P.surrender) {
        const on = codeOf(PROFILES.online, 'hard', t, up);
        if (on && on.charAt(0) === 'A') parts.push('Online qui ci si arrende (si perde metà puntata); a Venezia la resa non esiste, quindi si chiede carta.' + (noHole ? ' In più, senza carta coperta, il banco con ' + d + ' può ancora avere blackjack, e questo rende la mano ancora peggiore.' : ''));
      }
    } else { // morbido
      if (t === 18) parts.push('Hai 18 morbido e il banco mostra ' + d + ': è una carta forte, il banco arriva spesso a 19 o 20. Con l\'Asso flessibile la carta in più non ti fa sballare, quindi prova a migliorare.');
      else parts.push('Hai ' + t + ' morbido: l\'Asso può scendere da 11 a 1, quindi con una carta in più sei al sicuro dallo sballo. ' + (t === 17 ? 'Anche 17 morbido va migliorato: è un punteggio basso e vince solo se il banco sballa, mentre con una carta in più puoi salire senza rischio.' : t + ' è poco per vincere: chiedi carta.'));
      if (rec.code.charAt(0) === 'R' && rec.fallback) parts.push('Qui raddoppiare sarebbe ancora meglio, ma ora non si può' + (whyDouble ? ' (' + lowerFirst(whyDouble) + ')' : ' (si raddoppia solo con le prime due carte)') + ': quindi carta.');
    }
  } else if (act === 'stand') {
    if (cell.kind === 'hard' && t >= 17) {
      if (t === 21) parts.push('Hai 21: è il massimo. Stai.');
      else parts.push('Hai ' + t + ': è un buon punteggio. Da ' + t + ' sballi con qualsiasi carta da ' + (22 - t) + ' in su, quindi una carta in più è un rischio troppo alto. Stai, qualunque carta mostri il banco (ora ' + d + ').');
    } else if (cell.kind === 'hard') {
      parts.push('Hai ' + t + ' e il banco mostra ' + d + ': è una carta debole. Il banco deve pescare fino ad arrivare almeno a 17 e ha buone probabilità di sballare, quindi conviene stare e lasciarlo sbagliare.');
    } else {
      if (t >= 19) parts.push('Hai ' + t + ' morbido: è un punteggio alto. Stai e tieniti il vantaggio.');
      else if (rec.code.charAt(0) === 'R') parts.push('Hai 18 morbido e il banco mostra ' + d + ': contro una carta debole raddoppiare rende di più, ma ora non si può' + (whyDouble ? ' (' + lowerFirst(whyDouble) + ')' : '') + ': quindi stai, 18 vince spesso.');
      else parts.push('Hai 18 morbido e il banco mostra ' + d + ': contro questa carta 18 è un punteggio che vince spesso. Stai.');
    }
  }
  return parts.join(' ');
}
function lowerFirst(s) { return s ? s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, '') : s; }
// Frase della regola europea: senza carta coperta, contro 10 o Asso, il banco può ancora avere blackjack.
function noHoleDouble(t, up) {
  return 'Senza carta coperta non si raddoppia ' + t + ' contro ' + (up === 11 ? 'un Asso' : 'un 10') + ': il banco può ancora fare blackjack dopo che hai raddoppiato, e in quel caso perdi il doppio (tutta la puntata raddoppiata). Quindi carta semplice.';
}
// Spiegazione con una sola riga di cifre, alla fine.
function explainMove(P, cards, upRank, rec, L, whyDouble) {
  const body = explainBody(P, cards, upRank, rec, L, whyDouble);
  const ev = evLine(P, rec.cell, cardValue(upRank), L);
  return body + (ev ? ' ' + ev : '');
}
// Quante carte su 13 (10, J, Q, K contano come quattro) fanno sballare un totale duro t con una carta sola.
function bustRanks(t) {
  let n = 0;
  for (let v = 22 - t; v <= 10; v++) if (v >= 2) n += (v === 10 ? 4 : 1);
  if (22 - t <= 1) n += 1; // anche l'Asso (vale 1) farebbe sballare: solo oltre 21
  return Math.min(n, 13);
}
// Perché la mossa scelta è peggiore di quella giusta: sempre a parole, mai cifre (le cifre stanno nella riga finale).
function whyWorse(P, cell, up, chosen, best) {
  const venezia = P.id === 'venezia', noHole = venezia && up >= 10;
  const name = up === 11 ? 'un Asso' : 'un ' + up;
  const soft = cell.kind === 'soft';
  const t = cell.kind === 'pair' ? (cell.key === 11 ? 12 : cell.key * 2) : cell.key;
  const v = cell.kind === 'pair' ? cell.key : 0;
  const hand = soft ? t + ' morbido' : String(t);
  const risk = (!soft && t >= 12) ? ' Da ' + t + ' sballi con ' + bustRanks(t) + ' carte su 13.' : '';
  const W = ACTION_NAME[chosen] + ' qui è peggio: ';
  if (chosen === 'double') {
    if (noHole) return W + 'a Venezia il banco non ha la carta coperta, quindi contro ' + name + ' può ancora fare blackjack dopo che hai raddoppiato, e in quel caso perdi il doppio (tutta la puntata raddoppiata). Con una sola carta in più il vantaggio non compensa questo rischio.';
    if (best === 'stand') return W + 'con ' + hand + ' hai già un buon punteggio e con una sola carta in più rischi di sballare, senza poter più fermarti.' + risk;
    if (best === 'surrender') return W + 'raddoppiando metti in gioco due puntate in una situazione in cui se ne perde già più di mezza.';
    if (best === 'split') return W + 'due mani che partono da ' + nameOfPair(v) + ' rendono più di un raddoppio solo.';
    if (best === 'hit') return W + 'contro ' + name + ' il banco non è abbastanza debole, o la tua mano non è abbastanza forte: mettere il doppio sul tavolo costa più di quanto rende, e dopo il raddoppio non puoi più chiedere altre carte.' + risk;
    return W + 'dopo il raddoppio hai una sola carta e nessuna scelta: qui conviene tenere la puntata semplice.';
  }
  if (chosen === 'hit') {
    if (best === 'stand') {
      if (soft) return W + hand + ' è già un punteggio che vince spesso contro ' + name + ', e una carta in più rischia di peggiorarlo.';
      return up <= 6
        ? W + 'il banco mostra ' + name + ', una carta debole che spesso lo porta a sballare. Chiedendo carta rischi di sballare tu per primo e di buttare via quel vantaggio.' + risk
        : W + 'con ' + t + ' il punteggio è già buono e chiedere carta rischia di farti sballare.' + risk;
    }
    if (best === 'double') return W + 'qui sei in vantaggio e raddoppiare rende di più: con la carta semplice metti in gioco una puntata sola.';
    if (best === 'split') return W + 'due mani che partono da ' + nameOfPair(v) + ' contro ' + name + ' rendono più di una sola mano da ' + t + '.';
    if (best === 'surrender') return W + 'con ' + hand + ' contro ' + name + ' chiedere carta perde in media più di mezza puntata; arrendersi costa esattamente mezza puntata.';
  }
  if (chosen === 'stand') {
    if (best === 'hit') {
      if (soft) return W + 'fermarti a ' + hand + ' vince solo se il banco sballa, e con l\'Asso flessibile una carta in più non ti fa sballare: puoi solo migliorare.';
      if (t <= 11) return W + 'con ' + t + ' non rischi di sballare con una carta sola: fermarti è un punteggio troppo basso.';
      return W + 'il banco mostra ' + name + ', una carta ' + dealerWord(up) + ': con buone probabilità arriva a 17 o più, e fermarti a ' + t + ' perde quasi sempre.';
    }
    if (best === 'double') return W + 'stando lasci sul tavolo un vantaggio: qui conviene raddoppiare.';
    if (best === 'split') return W + 'due mani che partono da ' + nameOfPair(v) + ' rendono più di un solo ' + t + '.';
    if (best === 'surrender') return W + 'con ' + hand + ' contro ' + name + ' stare perde in media più di mezza puntata.';
  }
  if (chosen === 'split') {
    if (noHole && (v === 8 || v === 11)) return W + 'a Venezia il banco non ha la carta coperta, quindi contro ' + name + ' può ancora fare blackjack: dividendo avresti due puntate in gioco e le perderesti tutte e due.';
    if (v === 10) return W + 'dividere due 10 rovina un 20, che vince quasi sempre.';
    if (v === 5) return W + 'due 5 valgono 10, ottimo per raddoppiare o fare 20; due mani da 5 sono molto più deboli.';
    if (v === 4) return W + 'due 4 valgono 8 e con 8 non si sballa: due mani da 4 sono più deboli di una sola mano da 8 giocata bene.';
    return W + 'contro ' + name + ' due mani che partono da ' + nameOfPair(v) + ' rendono meno che giocare ' + t + ' come mano sola.';
  }
  if (chosen === 'surrender') return W + 'arrendersi costa sempre mezza puntata, e qui ' + ACTION_NAME_LOW[best] + ' perde in media meno.';
  return W + ACTION_NAME_LOW[best] + ' è la mossa che rende di più in questa situazione.';
}
// Spiegazione completa di una scelta: prima perché quella scelta è peggiore (se lo è), poi perché la giusta è giusta, poi una sola riga di cifre.
function explainChoice(P, cards, upRank, rec, L, chosen, whyDouble) {
  const up = cardValue(upRank);
  const body = explainBody(P, cards, upRank, rec, L, whyDouble);
  const ev = evLine(P, rec.cell, up, L);
  const worse = chosen === rec.action ? '' : whyWorse(P, rec.cell, up, chosen, rec.action);
  let b2 = body;
  if (worse && /perdi il doppio/.test(worse)) { // la regola europea è già spiegata sopra: non ripeterla
    const tt = rec.cell.kind === 'pair' ? (rec.cell.key === 11 ? 12 : rec.cell.key * 2) : rec.cell.key;
    b2 = body.split(' ' + noHoleDouble(tt, up)).join('');
  }
  return (worse ? worse + ' ' : '') + b2 + (ev ? ' ' + ev : '');
}

// Assicurazione e blackjack alla pari.
function insuranceExplain(P, shoeCards, tc, usingCount, isEvenMoney) {
  const tens = 96, total = 311;
  let s = '';
  if (isEvenMoney) {
    s += 'Blackjack alla pari: incassi subito 1 puntata invece di aspettare. Ma il blackjack paga 3 a 2, e il banco ha un blackjack solo in circa il 31% dei casi: rifiutando prendi in media 1,5 × 69% ≈ 1,04 puntate, accettando esattamente 1. Quindi in media è meglio rifiutare (e a Venezia la mano si risolve dopo che il banco prende la seconda carta).';
  } else {
    s += 'L\'assicurazione paga 2 a 1 e vince solo se il banco ha un 10 o una figura sotto l\'Asso. Per andare in pari servirebbe che le carte da 10 fossero almeno 1 su 3 (33,3%). Con 6 mazzi pieni sono circa 30,9% (96 su 311): quindi in media perdi. È una scommessa a parte che il casinò paga male.';
  }
  if (usingCount) {
    s += ' Con il conteggio reale a ' + fmtNum(tc, 1) + (tc >= 3 ? ' (+3 o più) le carte da 10 rimaste sono tante: qui l\'assicurazione conviene.' : ' (sotto +3) le carte da 10 non sono abbastanza: non conviene.');
  } else {
    s += ' Solo contando le carte (sezione Conteggio) con conteggio reale +3 o più cambia.';
  }
  return s;
}

// ---------- probabilità (pannello) ----------
const PROB_VALUES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
function unseenCounts(shoe, hole) {
  const c = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < shoe.length; i++) c[cardValue(shoe[i].rank)]++;
  if (hole) c[cardValue(hole.rank)]++;
  return c;
}
function sumCounts(c) { let n = 0; for (let i = 2; i <= 11; i++) n += c[i]; return n; }
function holeForbidden(up, v) { return (up === 11 && v === 10) || (up === 10 && v === 11); }

let __dealerCache = {}, __dealerCacheSize = 0;
// Distribuzione finale del banco: [17, 18, 19, 20, 21, sballa, blackjack]. peek = true: la carta coperta esiste già e non è blackjack.
function dealerOutcomes(counts, up, peek) {
  const key = up + ':' + (peek ? 'p' : 'n') + ':' + counts.join(',');
  if (__dealerCache[key]) return __dealerCache[key];
  const c = counts.slice();
  const drawn = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const memo = {};
  function rec(hard, ace, n, k) {
    if (hard > 21) return [0, 0, 0, 0, 0, 1, 0];
    const val = (ace && hard + 10 <= 21) ? hard + 10 : hard;
    if (val >= 17) { const r = [0, 0, 0, 0, 0, 0, 0]; if (val === 21 && k === 2) r[6] = 1; else r[val - 17] = 1; return r; }
    if (n <= 0) return [1, 0, 0, 0, 0, 0, 0]; // caso teorico: scarpa vuota
    const mk = drawn.join(',');
    if (memo[mk]) return memo[mk];
    const out = [0, 0, 0, 0, 0, 0, 0];
    for (let j = 0; j < PROB_VALUES.length; j++) {
      const v = PROB_VALUES[j];
      if (!c[v]) continue;
      const p = c[v] / n;
      c[v]--; drawn[v]++;
      const sub = rec(hard + (v === 11 ? 1 : v), ace || v === 11, n - 1, k + 1);
      c[v]++; drawn[v]--;
      for (let q = 0; q < 7; q++) out[q] += p * sub[q];
    }
    memo[mk] = out;
    return out;
  }
  const n = sumCounts(c);
  let allowed = 0, j, v;
  for (j = 0; j < PROB_VALUES.length; j++) { v = PROB_VALUES[j]; if (!(peek && holeForbidden(up, v))) allowed += c[v]; }
  const res = [0, 0, 0, 0, 0, 0, 0];
  const upHard = up === 11 ? 1 : up;
  for (j = 0; j < PROB_VALUES.length && allowed > 0; j++) {
    v = PROB_VALUES[j];
    if (!c[v] || (peek && holeForbidden(up, v))) continue;
    const ph = c[v] / allowed;
    c[v]--; drawn[v]++;
    const sub = rec(upHard + (v === 11 ? 1 : v), up === 11 || v === 11, n - 1, 2);
    c[v]++; drawn[v]--;
    for (let q = 0; q < 7; q++) res[q] += ph * sub[q];
  }
  if (__dealerCacheSize > 300) { __dealerCache = {}; __dealerCacheSize = 0; }
  __dealerCache[key] = res; __dealerCacheSize++;
  return res;
}
// Probabilità di sballare chiedendo carta.
function hitBustProb(counts, up, hardMin, peek) {
  const n = sumCounts(counts);
  let allowed = 0, busts = 0, j, v;
  if (n < 2) return 0;
  const isBust = function (x) { return hardMin + (x === 11 ? 1 : x) > 21; };
  for (j = 0; j < PROB_VALUES.length; j++) {
    v = PROB_VALUES[j];
    if (!(peek && holeForbidden(up, v))) allowed += counts[v];
    if (isBust(v)) busts += counts[v];
  }
  if (!peek) return busts / n;
  if (!allowed) return busts / n;
  let p = 0;
  for (j = 0; j < PROB_VALUES.length; j++) {
    v = PROB_VALUES[j];
    if (!counts[v] || holeForbidden(up, v)) continue;
    p += (counts[v] / allowed) * (busts - (isBust(v) ? 1 : 0)) / (n - 1);
  }
  return p;
}
// Tutto il pannello in una chiamata (puntata singola). In "perdi" rientra anche il blackjack del banco.
function computeProbs(counts, up, playerCards, peek) {
  let hardMin = 0, aces = 0;
  for (let i = 0; i < playerCards.length; i++) {
    const v = cardValue(playerCards[i].rank);
    if (v === 11) { aces++; hardMin += 1; } else hardMin += v;
  }
  const total = (aces && hardMin + 10 <= 21) ? hardMin + 10 : hardMin;
  const dist = dealerOutcomes(counts, up, peek);
  let win = dist[5], push = 0, lose = dist[6];
  for (let d = 17; d <= 21; d++) {
    const pd = dist[d - 17];
    if (d < total) win += pd; else if (d === total) push += pd; else lose += pd;
  }
  const hitBust = Math.min(1, Math.max(0, hitBustProb(counts, up, hardMin, peek)));
  return { total: total, soft: aces > 0 && hardMin + 10 <= 21, dealerBust: dist[5], dealerBJ: dist[6], dist: dist,
    hitBust: hitBust, hitSafe: 1 - hitBust, win: win, push: push, lose: lose };
}

// ---------- esame: scelta e costruzione delle mani ----------
function allCells(P, filter) { // [{kind,key,up}]
  const out = [];
  const T = TABLES[P.tableKey].cells;
  ['hard', 'soft', 'pair'].forEach(function (kind) {
    if (filter && filter !== 'all' && filter !== kind) return;
    Object.keys(T[kind]).forEach(function (k) {
      const key = Number(k);
      if (kind === 'hard' && (key < 5 || key > 20)) return;
      if (kind === 'soft' && (key < 13 || key > 20)) return;
      for (let up = 2; up <= 11; up++) out.push({ kind: kind, key: key, up: up });
    });
  });
  return out;
}
// Peso di una casella: più alto per le difficili e per quelle sbagliate. errs = { chiave: [domande, errori] }.
function cellWeight(P, c, errs) {
  const code = codeOf(P, c.kind, c.key, c.up);
  let w = isObvious(c.kind, c.key) ? 0.15 : 1;
  if (code.length > 1 || code === 'D' || code.charAt(0) === 'R') w += 0.8; // caselle di raddoppio, divisione, resa
  const e = errs && errs[cellKey(c.kind, c.key, c.up)];
  if (e) w += 6 * (e[1] / Math.max(e[0], 1)) + 0.5 * Math.min(e[1], 6);
  else w += 0.3; // mai incontrata: leggero bonus
  return w;
}
function pickCell(P, filter, errs, rng) {
  rng = rng || Math.random;
  const cells = allCells(P, filter);
  let sum = 0; const ws = cells.map(function (c) { const w = cellWeight(P, c, errs); sum += w; return w; });
  let x = rng() * sum;
  for (let i = 0; i < cells.length; i++) { x -= ws[i]; if (x < 0) return cells[i]; }
  return cells[cells.length - 1];
}
function pickRank(v, rng) { // rango casuale per un valore
  if (v === 11) return 'A';
  if (v === 10) return ['10', 'J', 'Q', 'K'][Math.floor(rng() * 4)];
  return String(v);
}
function randSuit(rng) { return SUITS[Math.floor(rng() * 4)]; }
// Costruisce le carte per una casella. Con extra = true prova a usare 3 carte (per fare vedere che il raddoppio non c'è).
function makeCards(P, cell, rng, extra) {
  rng = rng || Math.random;
  const mk = function (vals) { return vals.map(function (v) { return { rank: pickRank(v, rng), suit: randSuit(rng) }; }); };
  let vals = null;
  if (cell.kind === 'pair') {
    const v = cell.key;
    if (v === 10) { let a = pickRank(10, rng), b = pickRank(10, rng); if (P.splitByRank) b = a; return [{ rank: a, suit: randSuit(rng) }, { rank: b, suit: randSuit(rng) }]; }
    vals = [v, v];
  } else if (cell.kind === 'soft') {
    const rest = cell.key - 11; // somma delle altre carte
    if (extra && rest >= 4) {
      for (let k = 0; k < 40 && !vals; k++) { const a = 2 + Math.floor(rng() * 8); const b = rest - a; if (b >= 2 && b <= 9) vals = [11, a, b]; }
    }
    if (!vals) vals = [11, rest];
  } else {
    const h = cell.key;
    if (extra && h >= 9) {
      for (let k = 0; k < 60 && !vals; k++) { const a = 2 + Math.floor(rng() * 8); const b = 2 + Math.floor(rng() * 8); const c3 = h - a - b; if (c3 >= 2 && c3 <= 10 && !(a === b && b === c3 && false)) vals = [a, b, c3]; }
    }
    if (!vals) {
      const options = [];
      for (let a = 2; a <= 10; a++) { const b = h - a; if (b >= 2 && b <= 10 && a !== b && a <= b) options.push([a, b]); }
      if (h === 20) options.push([10, 10]);
      if (!options.length) options.push([2, h - 2 >= 2 ? h - 2 : 2]);
      const o = options[Math.floor(rng() * options.length)];
      vals = rng() < 0.5 ? o : [o[1], o[0]];
    }
  }
  const cards = mk(vals);
  if (cell.kind === 'hard' && cards.length === 2 && vals[0] === 10 && vals[1] === 10 && P.splitByRank && cards[0].rank !== cards[1].rank) { /* K+Q a Venezia: non coppia, resta 20 duro */ }
  return cards;
}
// Mosse ammesse in una domanda dell'esame (prime due carte, o 3 carte senza raddoppio).
function examLegal(P, cards) {
  const hv = handValue(cards);
  const first = cards.length === 2;
  const fake = { P: P, hands: [newHand(cards, 1, false, false)], active: 0, phase: 'player', free: 1e9, acted: false };
  const L = legalMoves(fake);
  return { hit: true, stand: L.stand, double: first && L.double, split: first && L.split, surrender: first && L.surrender, standReason: L.standReason };
}

// ---------- titoli delle caselle ----------
function cellTitle(kind, key, up) {
  const upn = up === 11 ? 'Asso' : String(up);
  const h = kind === 'hard' ? 'Duro ' + key : kind === 'soft' ? 'Morbido ' + key + ' (A+' + (key - 11) + ')' : 'Coppia ' + (key === 11 ? 'A-A' : key + '-' + key);
  return h + ' contro ' + upn;
}

// ---------- commenti sulle scelte (scheda Gioca) e silenzio (scheda Libero) ----------
function qualityLine(dec, result) {
  if (!dec.length) return '';
  const allGood = dec.every(function (x) { return x; });
  const many = dec.length > 1, won = result === 'win';
  if (allGood) {
    if (won) return (many ? 'Scelte giuste' : 'Scelta giusta') + ' e mano vinta: così si gioca.';
    if (result === 'push') return (many ? 'Scelte giuste' : 'Scelta giusta') + '. Il pareggio dipende dalle carte.';
    return (many ? 'Scelte giuste' : 'Scelta giusta') + ', ma a volte le carte vanno male: sul lungo periodo paga.';
  }
  if (won) return 'Hai vinto per fortuna: c\'era una scelta da evitare. Sul lungo periodo quella mossa fa perdere.';
  if (result === 'push') return 'Pareggio, ma con una scelta da evitare: rivedi il consiglio qui sopra.';
  return 'C\'era una scelta da evitare: con la mossa giusta avevi più possibilità.';
}
// In modalità libera nessuna riga sulla qualità delle scelte.
function outcomeQualityLine(free, dec, result) { return free ? '' : qualityLine(dec, result); }
// Riquadro "Scelta giusta/da evitare": in modalità libera non esiste (restituisce null).
function decisionFeedback(free, P, cards, upRank, rec, L, chosen, whyDouble) {
  if (free) return null;
  const correct = rec.action === chosen;
  return {
    correct: correct,
    head: correct ? 'Scelta giusta: ' + ACTION_NAME[chosen] + '.' : 'Scelta da evitare. La mossa giusta era: ' + ACTION_NAME[rec.action] + '.',
    text: explainChoice(P, cards, upRank, rec, L, chosen, whyDouble)
  };
}

// ---------- sessione di gioco libero ----------
function newSession() {
  return { ended: false, hands: 0, net: 0, total: 0, correct: 0, all: 0, allCorrect: 0, errors: [] };
}
function sessionAddHand(sess, net) {
  sess.hands++; sess.net = Math.round((sess.net + net) * 100) / 100;
}
// d = { correct, obvious, err }: err = dati per rispiegare l'errore a fine sessione
function sessionAddDecision(sess, d) {
  sess.all++; if (d.correct) sess.allCorrect++;
  if (!d.obvious) { sess.total++; if (d.correct) sess.correct++; }
  if (!d.correct && d.err && sess.errors.length < 300) sess.errors.push(d.err);
}
// Dati minimi per rispiegare una scelta sbagliata più tardi (solo numeri e testo semplice: si salvano in localStorage).
function makeErrorEntry(P, cards, upRank, rec, L, chosen, whyDouble) {
  return {
    p: P.tableKey, cards: cards.map(function (c) { return { rank: c.rank, suit: c.suit }; }), up: upRank, chosen: chosen, best: rec.action,
    L: { hit: !!L.hit, stand: !!L.stand, double: !!L.double, split: !!L.split, surrender: !!L.surrender }, why: whyDouble || ''
  };
}
function profileOfKey(key) {
  return key === 'venezia_resa' ? makeProfile('venezia', true) : key === 'online_noresa' ? makeProfile('online', false) : PROFILES[key] || PROFILES.venezia;
}
// Riepilogo: mani, risultato, % di scelte giuste (solo non ovvie) e ogni errore con la spiegazione completa.
function sessionSummary(sess) {
  const errors = sess.errors.map(function (e) {
    if (e.ins) {
      const nome = e.nat ? 'Blackjack alla pari' : 'Assicurazione';
      const fatto = e.take ? (e.nat ? 'hai preso l\'alla pari' : 'hai preso l\'assicurazione') : (e.nat ? 'hai aspettato il 3 a 2' : 'non ti sei assicurato');
      const meglio = e.take ? (e.nat ? 'aspettare il 3 a 2' : 'niente assicurazione') : (e.nat ? 'alla pari' : 'assicurarti');
      return { title: nome + ': ' + fatto + ', meglio ' + meglio, text: insuranceExplain(profileOfKey(e.p), null, e.tc, e.useCount, e.nat) };
    }
    const P = profileOfKey(e.p), cs = e.cards, up = cardValue(e.up);
    const rec = bestMove(P, cs, up, { canDouble: e.L.double, canSplit: e.L.split, canSurrender: e.L.surrender });
    return {
      title: cellTitle(rec.cell.kind, rec.cell.key, up) + ': hai fatto ' + ACTION_NAME[e.chosen] + ', meglio ' + ACTION_NAME[rec.action],
      text: explainChoice(P, cs, e.up, rec, e.L, e.chosen, e.why)
    };
  });
  return { hands: sess.hands, net: sess.net, total: sess.total, correct: sess.correct, pct: sess.total ? Math.round(sess.correct / sess.total * 100) : null, errors: errors };
}
// CORE-END
