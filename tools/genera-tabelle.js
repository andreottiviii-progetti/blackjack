'use strict';
// Rigenera src/tables.generated.js dal motore di calcolo (tools/engine.js).
// Uso: node tools/genera-tabelle.js
const fs = require('fs');
const path = require('path');
const { computeAll } = require('./engine.js');

const all = computeAll();
const out = {};
for (const id of Object.keys(all)) out[id] = { edge: all[id].edge, cells: all[id].cells, ev: all[id].ev };
const body = '// TABLES-START\n' +
  '// Generato da tools/genera-tabelle.js (motore di calcolo: tools/engine.js). Non modificare a mano.\n' +
  '// Codici: C carta, S stai, R raddoppia, D dividi, A arrenditi; "R/C" = raddoppia, se non puoi carta. Colonne: banco 2..10, Asso.\n' +
  '// ev: [stai, carta, raddoppia, dividi, arrenditi] in euro ogni 100 puntati. edge: vantaggio del banco giocando perfetto.\n' +
  'const TABLES = ' + JSON.stringify(out) + ';\n' +
  '// TABLES-END\n';
fs.writeFileSync(path.join(__dirname, '..', 'src', 'tables.generated.js'), body);
console.log('scritto src/tables.generated.js (' + body.length + ' byte)');
for (const id of Object.keys(all)) console.log(id, 'vantaggio banco', (all[id].edge * 100).toFixed(3) + '%');
