'use strict';
// Assembla index.html e sw.js dai pezzi in src/. Uso: node tools/build.js
// Prima rigenera le tabelle: node tools/genera-tabelle.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, 'src', f), 'utf8').replace(/\r\n/g, '\n');

const css = rd('style.css').replace(/\s+$/, '');
const js = [rd('tables.generated.js'), rd('core1.js'), rd('core2.js'), rd('ui1.js'), rd('ui2.js')].join('\n').replace(/\s+$/, '');
let html = rd('template.html');
html = html.replace('/*@CSS*/', () => css).replace('/*@JS*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html);

const version = crypto.createHash('sha1').update(html).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(root, 'sw.js'), rd('sw.template.js').replace('__VERSION__', version));
console.log('index.html ' + html.length + ' byte, sw.js versione ' + version);
