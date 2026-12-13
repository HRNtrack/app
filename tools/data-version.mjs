// HRNtrack — met à jour le « ?v= » de data.js dans les pages, d'après son contenu (lancé par le robot « Catalogue »).
// Les navigateurs rechargent ainsi le catalogue dès qu'il change. Même contenu = même version : rien ne bouge.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8').replace(/\r\n/g, '\n');
const v = 'c' + crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
let changed = 0;
for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) {
    const p = path.join(ROOT, f), s = fs.readFileSync(p, 'utf8');
    const out = s.replace(/data\.js\?v=[\w-]+/g, 'data.js?v=' + v);
    if (out !== s) { fs.writeFileSync(p, out); changed++; }
}
console.log(`Version de data.js : ${v} (${changed} page(s) mise(s) à jour).`);
