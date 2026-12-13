// HRNtrack — vérifie le site avant publication (lancé par le robot GitHub « Catalogue », ou à la main).
//   node tools/check-site.mjs              → data.js + syntaxe de tous les scripts (pages .html, assets, sw.js, tools)
//   node tools/check-site.mjs --repair     → répare d'abord les virgules oubliées entre deux lignes de data.js
//   node tools/check-site.mjs --data FICHIER → vérifie seulement ce fichier data.js
// Code de sortie : 0 = tout va bien, 2 = data.js est faux, 1 = autre erreur de syntaxe.
// Dans GitHub Actions, écrit data=bad dans les sorties de l'étape quand data.js est faux.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dataArg = args.includes('--data') ? path.resolve(args[args.indexOf('--data') + 1]) : null;
const gh = !!process.env.GITHUB_ACTIONS;
const warn = (m) => console.log(gh ? `::warning::${m}` : `  ! ${m}`);
const fail = (m) => console.log(gh ? `::error::${m}` : `  ✗ ${m}`);

// ------------------------------------------------------------------ data.js
// Virgule oubliée à la fin d'une ligne de figurine, avant la suivante ou avant le repère « COLLE ICI »
function repairData(file) {
    const src = fs.readFileSync(file, 'utf8');
    const out = src.replace(/(\{ "ID": [^\n]*\})([ \t]*)(\r?\n[ \t]*(?:\{ "ID"|\/\/ ↑ COLLE ICI))/g, '$1,$2$3');
    if (out !== src) { fs.writeFileSync(file, out); console.log('data.js : virgule(s) oubliée(s) ajoutée(s).'); }
}

async function checkData(file) {
    const errors = [];
    // Copie en .mjs : le fichier est toujours lu comme un module, où qu'il soit
    const tmp = path.join(os.tmpdir(), `hrn-data-${process.pid}-${Date.now()}.mjs`);
    fs.copyFileSync(file, tmp);
    let mod;
    try { mod = await import(pathToFileURL(tmp).href); }
    catch (e) { fs.rmSync(tmp, { force: true }); return [`data.js ne se charge pas : ${e.message.split('\n')[0]} (ligne collée au mauvais endroit, guillemet ou virgule en trop ?)`]; }
    fs.rmSync(tmp, { force: true });
    const list = mod.baseData;
    if (!Array.isArray(list) || list.length < 100) return ['data.js : la liste baseData est absente ou presque vide'];
    if (!mod.seriesBadges || typeof mod.seriesBadges !== 'object') errors.push('data.js : seriesBadges est absent');
    const seen = new Map();
    list.forEach((b, i) => {
        const where = `ligne de figurine n° ${i + 1}${b && b.ID ? ` (${b.ID})` : ''}`;
        if (!b || typeof b !== 'object') { errors.push(`${where} : ce n'est pas une figurine`); return; }
        // Quelques anciens ID ont des espaces ou des minuscules (déjà dans les collections) : on exige seulement un ID non vide, sans espace autour ni caractère qui casse une adresse
        if (typeof b.ID !== 'string' || !b.ID || b.ID !== b.ID.trim() || /["<>\\/?#]/.test(b.ID)) errors.push(`${where} : ID invalide « ${b.ID} » (ex. SPE-CAS)`);
        if (seen.has(b.ID)) errors.push(`${where} : ID en double (déjà utilisé par « ${seen.get(b.ID)} »)`);
        seen.set(b.ID, b.Name);
        for (const k of ['Name', 'Serie']) if (typeof b[k] !== 'string' || !b[k].trim()) errors.push(`${where} : « ${k} » vide`);
        if (!['Yes', 'No'].includes(b['Secret Rare'])) errors.push(`${where} : « Secret Rare » doit valoir "Yes" ou "No"`);
        if (typeof b.Image !== 'string' || !/^https:\/\//.test(b.Image)) errors.push(`${where} : « Image » doit être une adresse https://`);
        else {
            const local = b.Image.match(/^https:\/\/(?:www\.)?hrntrack\.app\/(image\/[^?#]+)$/);
            if (local && !dataArg && !fs.existsSync(path.join(ROOT, local[1]))) warn(`photo manquante pour ${b.ID} : ${local[1]} (la carte s'affichera sans image)`);
        }
    });
    return errors;
}

// ------------------------------------------------------------------ scripts
function listScripts() {
    const html = (dir) => fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.html')).map(f => path.join(dir, f)) : [];
    const js = (dir, re = /\.m?js$/) => fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter(f => re.test(f)).map(f => path.join(dir, f)) : [];
    return { pages: [...html('.'), ...html('figurine'), ...html('serie')], files: [...js('assets'), ...js('assets/lang'), 'sw.js', ...js('tools')] };
}

function checkScripts() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hrn-check-'));
    const errors = [];
    const check = (file, label) => {
        try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); }
        catch (e) { errors.push(`${label} : ${String(e.stderr).split('\n').filter(l => /Error/.test(l))[0] || 'erreur de syntaxe'}`); }
    };
    const { pages, files } = listScripts();
    let n = 0;
    for (const f of pages) {
        const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
        let i = 0;
        for (const m of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
            const attrs = m[1];
            if (/\bsrc=/.test(attrs) || /speculationrules|ld\+json|application\/json|importmap/.test(attrs) || !m[2].trim()) continue;
            const isMod = /type=["']module["']/.test(attrs);
            const p = path.join(tmp, `${f.replace(/[\\/]/g, '__')}.${i++}${isMod ? '.mjs' : '.cjs'}`);
            fs.writeFileSync(p, m[2]);
            check(p, `${f} (script ${i}${isMod ? ', module' : ''})`); n++;
        }
    }
    for (const f of files) if (fs.existsSync(path.join(ROOT, f))) { check(path.join(ROOT, f), f); n++; }
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`${n} scripts vérifiés.`);
    return errors;
}

// ------------------------------------------------------------------ main
const dataFile = dataArg || path.join(ROOT, 'data.js');
if (args.includes('--repair') && !dataArg) repairData(dataFile);
const dataErrors = await checkData(dataFile);
if (dataErrors.length) {
    dataErrors.slice(0, 20).forEach(fail);
    if (gh && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'data=bad\n');
    process.exit(2);
}
console.log('data.js : OK.');
if (dataArg) process.exit(0);
const scriptErrors = checkScripts();
if (scriptErrors.length) { scriptErrors.forEach(fail); process.exit(1); }
console.log('Tout est bon.');
