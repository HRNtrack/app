// HRNtrack — ajoute au catalogue (data.js) les figurines validées dans l'onglet Catalogue de l'admin.
//   node tools/popmart-apply.mjs popmart-valides-AAAA-MM-JJ.json          → montre ce qui va changer (rien n'est écrit)
//   node tools/popmart-apply.mjs popmart-valides-AAAA-MM-JJ.json --write  → écrit data.js
// Ce script ne touche qu'à data.js : la liste des étapes restantes (photos, badges, nouveautés…) s'affiche à la fin.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data.js');
const [file] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const WRITE = process.argv.includes('--write');
if (!file) { console.error('Usage : node tools/popmart-apply.mjs <fichier.json> [--write]'); process.exit(1); }

const input = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
const { baseData } = await import(pathToFileURL(DATA).href);
let src = fs.readFileSync(DATA, 'utf8');
const crlf = src.includes('\r\n'); src = src.replace(/\r\n/g, '\n');
const ids = new Set(baseData.map(b => b.ID));
const q = (s) => JSON.stringify(String(s));

// ID = PRÉFIXE-CODE, CODE tiré du nom (3 lettres du mot principal, comme HPO-LUN, TAM-BOUND…), unique
function makeId(prefix, name) {
    const words = name.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)
        .filter(w => w && !['THE', 'A', 'AN', 'OF', 'AND', 'DE', 'LE', 'LA'].includes(w));
    const main = words[0] || 'FIG';
    const tries = [main.slice(0, 3), main.slice(0, 4), main.slice(0, 3) + (words[1] || '').slice(0, 1), main.slice(0, 6)];
    for (const t of tries) if (t.length >= 3 && !ids.has(`${prefix}-${t}`)) return `${prefix}-${t}`;
    for (let i = 2; i < 100; i++) if (!ids.has(`${prefix}-${main.slice(0, 3)}${i}`)) return `${prefix}-${main.slice(0, 3)}${i}`;
    throw new Error('ID impossible pour ' + name);
}

const added = [], renamed = [], warnings = [];
for (const p of input.products || []) {
    if (!/^[A-Z0-9]{2,6}$/.test(p.prefix || '')) { warnings.push(`préfixe invalide pour ${p.serie} : ${p.prefix}`); continue; }
    for (const t of p.toys || []) {
        if (baseData.some(b => b.Serie === p.serie && b.Name.toLowerCase() === t.name.toLowerCase())) { warnings.push(`déjà au catalogue : ${t.name} (${p.serie})`); continue; }
        const id = makeId(p.prefix, t.name); ids.add(id);
        added.push({ id, line: `        { "ID": ${q(id)}, "Name": ${q(t.name)}, "Serie": ${q(p.serie)}, "Secret Rare": "${t.secret ? 'Yes' : 'No'}", "Status": "No status", "Image": "https://hrntrack.app/image/${id}.webp" }`, serie: p.serie, name: t.name, photo: t.photo });
    }
}
for (const r of input.renames || []) {
    const re = new RegExp(`(\\{ "ID": ${q(r.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, "Name": )"((?:[^"\\\\]|\\\\.)*)"`);
    const m = src.match(re);
    if (!m) { warnings.push(`ID introuvable pour le renommage : ${r.id}`); continue; }
    if (JSON.parse(`"${m[2]}"`) !== r.from) { warnings.push(`${r.id} s'appelle « ${JSON.parse(`"${m[2]}"`)} », pas « ${r.from} » : renommage ignoré`); continue; }
    src = src.replace(re, `$1${q(r.to)}`);
    renamed.push(r);
}

// Insertion à la fin de baseData (avant le « ] » qui ferme la liste)
if (added.length) {
    const end = src.indexOf('\n]\n');
    if (end < 0) throw new Error('fin de baseData introuvable dans data.js');
    const before = src.slice(0, end).replace(/\s*$/, '');
    src = (before.endsWith(',') ? before : before + ',') + '\n' + added.map(a => a.line).join(',\n') + src.slice(end);
}

console.log(`\n${added.length} figurine(s) à ajouter, ${renamed.length} nom(s) à corriger${warnings.length ? `, ${warnings.length} avertissement(s)` : ''}\n`);
for (const a of added) console.log(`  + ${a.id.padEnd(14)} ${a.name}  (${a.serie})`);
for (const r of renamed) console.log(`  ~ ${r.id.padEnd(14)} ${r.from} → ${r.to}`);
for (const w of warnings) console.log(`  ! ${w}`);
if (!WRITE) { console.log('\nRien n\'a été écrit. Relance avec --write pour modifier data.js.'); process.exit(0); }

fs.writeFileSync(DATA, crlf ? src.replace(/\n/g, '\r\n') : src);
await import(pathToFileURL(DATA).href + '?check=' + Date.now());   // data.js doit toujours se charger
console.log('\ndata.js mis à jour. Il reste (procédure « Ajouter des figurines ») :');
const newSeries = [...new Set(added.map(a => a.serie))].filter(s => !baseData.some(b => b.Serie === s));
console.log(`  1. Photos du site en WebP dans image/ : ${added.map(a => a.id + '.webp').join(', ') || '—'}`);
console.log('     (les photos POP MART ont un décor et leur appartiennent : seulement comme référence)');
if (newSeries.length) console.log(`  2. Icône de badge dans seriesBadges (data.js) pour : ${newSeries.join(', ')}`);
console.log('  3. NEW_SECTIONS dans nouveautes.html, puis le ?v= de data.js à changer');
console.log('  4. node tools/build-figures.mjs (pages figurines + sitemap)');
console.log('  5. Journal releases.html, référencement, git fetch puis push');
console.log('  6. Admin → Catalogue → « Marquer comme ajoutées »');
