'use strict';
// Lancia tutti i test (senza librerie esterne): node test/run.js
const { spawnSync } = require('child_process');
const path = require('path');
const files = ['regole', 'strategia', 'resa-libero', 'pagina', 'simulazione'].map(n => path.join(__dirname, n + '.test.js'));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec'].concat(files), { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
