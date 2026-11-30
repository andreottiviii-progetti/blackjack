'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, HTML, load } = require('./helper.js');

test('index.html è aggiornato rispetto ai sorgenti (src/)', () => {
  const before = HTML;
  // ricostruisce in memoria con lo stesso script e confronta
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bjbuild-'));
  const rd = f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').replace(/\r\n/g, '\n');
  const css = rd('style.css').replace(/\s+$/, '');
  const js = [rd('tables.generated.js'), rd('core1.js'), rd('core2.js'), rd('ui1.js'), rd('ui2.js')].join('\n').replace(/\s+$/, '');
  const html = rd('template.html').replace('/*@CSS*/', () => css).replace('/*@JS*/', () => js);
  assert.equal(before, html, 'esegui: node tools/build.js');
  fs.rmSync(tmp, { recursive: true, force: true });
});
test('requisiti della pagina', () => {
  assert.match(HTML, /<html lang="it">/);
  assert.match(HTML, /<meta name="robots" content="noindex">/);
  assert.match(HTML, /<title>Allenamento Blackjack<\/title>/);
  assert.match(HTML, /800 558 822/);
  assert.match(HTML, /Telefono Verde Nazionale/);
  assert.ok(!/(claude|anthropic|intelligenza artificiale|\bIA\b)/i.test(HTML), 'nessun riferimento all\'IA nella pagina');
  assert.ok(!/(https?:)?\/\/(?!www\.w3\.org)[a-z0-9.-]+\.[a-z]{2,}/i.test(HTML.replace(/xmlns="[^"]*"/g, '')), 'nessun indirizzo esterno');
  assert.ok(!/<script[^>]+src=/i.test(HTML), 'nessuno script esterno');
  assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(HTML), 'nessuna chiamata di rete');
});
test('file sotto i 2 MB (obiettivo: 250 KB)', () => {
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png']) {
    const size = fs.statSync(path.join(ROOT, f)).size;
    assert.ok(size < 2 * 1024 * 1024, f + ' ' + size);
    if (f === 'index.html') assert.ok(size < 250 * 1024, 'index.html ' + size);
  }
});
test('manifest e service worker', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.lang, 'it'); assert.equal(m.start_url, './'); assert.equal(m.display, 'standalone');
  m.icons.forEach(i => assert.ok(fs.existsSync(path.join(ROOT, i.src)), i.src));
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'].forEach(f => assert.ok(sw.includes(f), f));
  assert.match(HTML, /register\('sw\.js'\)/, 'registrazione con percorso relativo');
  assert.match(HTML, /rel="manifest" href="manifest\.webmanifest"/);
});
test('il codice della pagina si compila e contiene i sei blocchi', () => {
  const m = /<script>\n([\s\S]*)\n<\/script>/.exec(HTML);
  assert.ok(m);
  new Function(m[1]); // errore di sintassi => il test fallisce
  ['tab-gioca', 'tab-saldo', 'tab-esame', 'tab-tabella', 'tab-conta', 'tab-regole'].forEach(id => assert.ok(HTML.includes('id="' + id + '"'), id));
});
test('esame: le domande generate sono coerenti con la strategia', () => {
  const A = load();
  const { mulberry32 } = require('./helper.js');
  const rng = mulberry32(7);
  for (const id of ['venezia', 'online']) {
    const P = A.PROFILES[id];
    for (let i = 0; i < 400; i++) {
      const cell = A.pickCell(P, 'all', {}, rng);
      const extra = rng() < 0.3;
      const cards = A.makeCards(P, cell, rng, extra);
      const L = A.examLegal(P, cards);
      const rec = A.bestMove(P, cards, cell.up, { canDouble: L.double, canSplit: L.split, canSurrender: L.surrender });
      // la mossa consigliata deve essere tra quelle ammesse
      const ok = rec.action === 'hit' || (rec.action === 'stand' && L.stand) || (rec.action === 'double' && L.double) || (rec.action === 'split' && L.split) || (rec.action === 'surrender' && L.surrender);
      assert.ok(ok, id + ' ' + JSON.stringify(cell) + ' -> ' + rec.action);
      assert.ok(cards.length >= 2);
    }
  }
});

test('testi della resa: nessuna assunzione vecchia, regola europea sul blackjack del banco', () => {
  assert.ok(!/Assunzione nostra \(resa\)/.test(HTML));
  assert.ok(!/prima che il banco abbia la seconda carta|anche se poi il banco avrebbe fatto blackjack/.test(HTML));
  assert.match(HTML, /se il banco fa blackjack la resa non vale e perdi tutta la puntata, come nei casinò europei che la offrono/);
});
