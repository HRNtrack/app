// HRNtrack — veille POP MART (une fois par semaine, tâche GitHub « Veille POP MART »).
// Lit la page 1 de la collection Hirono sur popmart.com, repère les produits qu'on ne relie à aucune série
// du catalogue, ouvre leur fiche (liste des figurines), et compare une série connue par semaine avec data.js.
// Le résultat va dans Firestore admin_private/popmart, affiché dans l'onglet Catalogue de la page admin.
// Il n'écrit JAMAIS dans data.js ni dans image/ : l'ajout au catalogue passe par la validation (tools/popmart-apply.mjs).
//
//   node tools/popmart-sync.mjs                 → Firestore (variable FIREBASE_SERVICE_ACCOUNT = clé JSON du compte de service)
//   node tools/popmart-sync.mjs --local         → sans Firestore : tools/popmart-local/state.json (+ review.json s'il existe)
//   node tools/popmart-sync.mjs --offline DIR   → aucune requête : lit DIR/collection-hirono.html et DIR/product-ID.html (tests)
//
// Règles : robots.txt respecté, User-Agent honnête, 2 s entre deux requêtes, 7 requêtes au plus,
// arrêt immédiat sur 403 / 429 / captcha (on garde alors les résultats de la semaine précédente).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://www.popmart.com';
const UA = 'HRNtrack-veille/1.0 (+https://www.hrntrack.app)';
const MAX_REQUESTS = 7, MAX_NEW_PAGES = 4, PAUSE_MS = 2000;
const args = process.argv.slice(2);
const OFFLINE = args.includes('--offline') ? args[args.indexOf('--offline') + 1] : null;
const LOCAL = args.includes('--local') || !!OFFLINE;
const LOCAL_DIR = path.join(ROOT, 'tools', 'popmart-local');

// Sur GitHub Actions, la cause s'affiche aussi dans les « Annotations » de l'essai (visibles sans ouvrir les logs)
const annotate = (level, msg) => { if (process.env.GITHUB_ACTIONS) console.log(`::${level}::${String(msg).replace(/\s+/g, ' ')}`); };

// ------------------------------------------------------------------ réseau (poli)
let requests = 0, lastAt = 0;
class Blocked extends Error {}
async function get(url) {
    if (OFFLINE) {
        const m = url.match(/\/products\/(\d+)/);
        const file = path.join(OFFLINE, m ? `product-${m[1]}.html` : url.endsWith('robots.txt') ? 'robots.txt' : 'collection-hirono.html');
        if (!fs.existsSync(file)) return null;
        return fs.readFileSync(file, 'utf8');
    }
    if (requests >= MAX_REQUESTS) return null;
    const wait = lastAt + PAUSE_MS - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    requests++; lastAt = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.8' }, redirect: 'follow' });
    const text = await res.text();
    console.log(`${res.status} ${url}`);
    if (res.status === 403 || res.status === 429 || /captcha|access denied|are you a robot|cf-chl/i.test(text.slice(0, 5000)))
        throw new Blocked(`popmart.com a bloqué la requête (${res.status}) sur ${url}`);
    if (!res.ok) throw new Error(`réponse ${res.status} sur ${url}`);
    return text;
}

// Règles robots.txt (norme RFC 9309) : « * » = n'importe quels caractères, « $ » = fin d'adresse,
// la règle la plus longue qui correspond gagne, et Allow l'emporte à longueur égale.
// Renvoie la règle qui interdit l'adresse, ou null si elle est autorisée.
function robotsBlockingRule(txt, p) {
    const groups = []; let cur = null, lastWasAgent = false;
    for (const raw of String(txt || '').split(/\r?\n/)) {
        const line = raw.replace(/#.*/, '').trim(); const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
        if (!m) continue;
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === 'user-agent') {
            if (!lastWasAgent) groups.push(cur = { agents: [], rules: [] });
            cur.agents.push(v.toLowerCase()); lastWasAgent = true;
        } else {
            lastWasAgent = false;
            if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push({ allow: k === 'allow', path: v });
        }
    }
    // Groupe qui nous vise nommément, sinon le groupe « * »
    const mine = groups.filter(g => g.agents.some(a => a !== '*' && 'hrntrack-veille'.includes(a)));
    const rules = (mine.length ? mine : groups.filter(g => g.agents.includes('*'))).flatMap(g => g.rules);
    const toRe = (pat) => new RegExp('^' + pat.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$'));
    let best = null;
    for (const r of rules) {
        if (!toRe(r.path).test(p)) continue;
        if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
    }
    return best && !best.allow ? 'Disallow: ' + best.path : null;
}

// ------------------------------------------------------------------ lecture des pages
function nextData(html) {
    const m = String(html || '').match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) throw new Error('structure de popmart.com changée : __NEXT_DATA__ introuvable');
    return JSON.parse(m[1]);
}
const toIso = (ts) => { if (!ts) return null; const ms = ts > 1e12 ? ts : ts * 1000; const d = new Date(ms); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
function releaseFromDesc(desc) {
    const m = String(desc || '').match(/Online Release[^:]*:\s*([A-Za-z]+ \d{1,2}, \d{4})/);
    if (!m) return null; const d = new Date(m[1] + ' UTC'); return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
function typeOf(title, prices) {
    const t = title.toLowerCase();
    const ratio = prices.length === 2 && prices[0] ? Math.round(prices[1] / prices[0]) : null;
    const set = ratio && ratio > 1 ? ` + set x${ratio}` : '';
    if (/plush|puppet/.test(t)) return 'Peluche' + set;
    if (/blind box/.test(t)) return 'Boîte mystère' + set;
    if (/series figures|series$/.test(t) && set) return 'Figurines' + set;
    if (/figure|figurine/.test(t)) return 'Figurine unique';
    if (/gift set/.test(t)) return 'Coffret';
    if (/shirt|pants|jacket|coat|cardigan|jeans|shorts|sweatshirt/.test(t)) return 'Vêtement';
    return 'Autre';
}
const cleanToy = (s) => String(s || '').replace(/\s*[（(]\s*(super\s*)?secret\s*[)）]\s*/i, '').replace(/\s+/g, ' ').trim();
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

function readCollection(html) {
    const raw = nextData(html).props?.pageProps?.serverCollectionRaw;
    if (!raw || !Array.isArray(raw.productData)) throw new Error('structure de popmart.com changée : productData introuvable');
    const slugs = {};
    for (const m of String(html).matchAll(/href="\/us\/products\/(\d+)\/([^"?#]+)"/g)) slugs[m[1]] = m[2];
    const products = raw.productData.filter(p => p && p.title && Array.isArray(p.skus) && p.itemType !== 1).map(p => {
        const prices = p.skus.map(s => s.price).filter(Boolean);
        return {
            id: String(p.id), title: p.title,
            url: `${BASE}/us/products/${p.id}/${slugs[p.id] || ''}`,
            cover: p.skus[0]?.mainImage || p.coverImg || '',
            price: prices[0] != null ? prices[0] / 100 : null,
            priceSet: prices.length > 1 ? prices[prices.length - 1] / 100 : null,
            currency: p.skus[0]?.currency || 'USD',
            upTime: toIso(p.upTime), release: releaseFromDesc(p.desc),
            soldOut: p.skus.length ? p.skus.every(s => s.isSkuSoldOut === true) : false,
            type: typeOf(p.title, prices)
        };
    });
    return { total: raw.total ?? null, products };
}
function readToys(html) {
    const ci = nextData(html).props?.pageProps?.serverSeoData?.commonInfo;
    if (!ci) throw new Error('structure de popmart.com changée : commonInfo introuvable');
    return {
        release: releaseFromDesc(ci.desc),
        toys: (Array.isArray(ci.toys) ? ci.toys : []).map(t => ({ name: cleanToy(t.name), raw: String(t.name || ''), secret: t.type === 2 || /secret/i.test(t.name || ''), superSecret: /super\s*secret/i.test(t.name || ''), photo: t.url || '' }))
    };
}

// ------------------------------------------------------------------ rapprochement avec le catalogue
const KINDS = [[/plush doll pendant|plush pendant/i, 'pendant'], [/pendant chain/i, 'pendant chain'], [/fridge magnet/i, 'magnet'], [/mini bag/i, 'mini bag'],
    [/scented sachet/i, 'scented sachet'], [/phone lanyard/i, 'phone lanyard'], [/felt ornament/i, 'felt ornament'], [/cable/i, 'cable'], [/charm/i, 'charm']];
function guessSerie(title, ourSeries) {
    const core = norm(title.replace(/hirono/ig, '').replace(/×/g, ' ').replace(/\bseries\b.*$/i, ''));
    const byNorm = new Map(ourSeries.map(s => [norm(s), s]));
    for (const [re, word] of KINDS) if (re.test(title)) return byNorm.get(norm(core + ' ' + word)) || null;
    // Le nom seul ne vaut que pour les figurines : « … Series Figures » ou « … Series » en fin de titre
    return /\bseries(\s+figures)?\s*$/i.test(title.trim()) ? byNorm.get(core) || null : null;
}

function compare(serie, product, toys, baseData) {
    const ours = baseData.filter(b => b.Serie === serie);
    const issues = [];
    const used = new Set();
    for (const t of toys) {
        let o = ours.find(b => norm(b.Name) === norm(t.name));
        if (!o) {
            // nom proche (une lettre de différence, comme « Digital Blind » / « Digital Bind »)
            o = ours.find(b => !used.has(b.ID) && !toys.some(x => norm(x.name) === norm(b.Name)) && close(norm(b.Name), norm(t.name)));
            if (o) issues.push({ kind: 'name', serie, productId: product.id, hrnId: o.ID, ours: o.Name, theirs: t.name, key: `name|${o.ID}|${norm(t.name)}` });
            else { issues.push({ kind: 'missing_us', serie, productId: product.id, hrnId: null, ours: null, theirs: t.name, key: `missing_us|${norm(serie)}|${norm(t.name)}` }); continue; }
        }
        used.add(o.ID);
        if ((o['Secret Rare'] === 'Yes') !== !!t.secret) issues.push({ kind: 'secret', serie, productId: product.id, hrnId: o.ID, ours: `${o.Name} (${o['Secret Rare'] === 'Yes' ? 'secrète' : 'normale'})`, theirs: `${t.name} (${t.secret ? 'secrète' : 'normale'})`, key: `secret|${o.ID}` });
    }
    for (const o of ours) if (!used.has(o.ID)) issues.push({ kind: 'missing_pm', serie, productId: product.id, hrnId: o.ID, ours: o.Name, theirs: null, key: `missing_pm|${o.ID}` });
    return issues;
}
function close(a, b) {   // distance d'édition ≤ 2 sur des noms d'au moins 5 lettres
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 2) return false;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length] <= 2;
}

// ------------------------------------------------------------------ stockage (Firestore ou fichiers locaux)
async function storage() {
    if (LOCAL) {
        fs.mkdirSync(LOCAL_DIR, { recursive: true });
        const readJson = (f) => fs.existsSync(path.join(LOCAL_DIR, f)) ? JSON.parse(fs.readFileSync(path.join(LOCAL_DIR, f), 'utf8')) : null;
        return { state: readJson('state.json'), review: readJson('review.json') || {}, save: async (s) => fs.writeFileSync(path.join(LOCAL_DIR, 'state.json'), JSON.stringify(s, null, 2)) };
    }
    const key = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!key) throw new Error('FIREBASE_SERVICE_ACCOUNT manquant (ou lance avec --local)');
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    let json;
    try { json = JSON.parse(key); } catch (e) { throw new Error("le secret FIREBASE_SERVICE_ACCOUNT n'est pas un JSON valide (il faut coller tout le contenu du fichier de clé)"); }
    const fdb = getFirestore(initializeApp({ credential: cert(json) }));
    const ref = fdb.doc('admin_private/popmart'), rev = fdb.doc('admin_private/popmart_review');
    const [a, b] = await Promise.all([ref.get(), rev.get()]);
    return { state: a.exists ? a.data() : null, review: b.exists ? b.data() : {}, save: (s) => ref.set(s) };
}

// ------------------------------------------------------------------ veille
async function main() {
    const { baseData } = await import(pathToFileURL(path.join(ROOT, 'data.js')).href);
    const ourSeries = [...new Set(baseData.map(b => b.Serie))];
    const store = await storage();
    const prev = store.state || {};
    const review = store.review?.products || {};
    const prevById = new Map((prev.products || []).map(p => [p.id, p]));
    const out = { checkedAt: new Date().toISOString(), ok: true, error: null, requests: 0, total: prev.total ?? null, seen: prev.seen ?? null,
        products: prev.products || [], nameIssues: prev.nameIssues || [], checkIndex: prev.checkIndex || 0 };

    try {
        if (!OFFLINE) {
            const robots = await get(`${BASE}/robots.txt`);
            for (const p of ['/us/collection/hirono', '/us/products/1/x']) {
                const rule = robotsBlockingRule(robots, p);
                if (rule) throw new Blocked(`robots.txt de popmart.com interdit ${p} (règle « ${rule} ») : veille arrêtée`);
            }
        }
        const col = readCollection(await get(`${BASE}/us/collection/hirono`));
        out.total = col.total; out.seen = col.products.length;

        // Produits du jour + ce qu'on savait déjà (liste des figurines, gardée d'une semaine à l'autre)
        const products = col.products.map(p => {
            const old = prevById.get(p.id) || {};
            const r = review[p.id];
            const serie = r?.status === 'known' ? r.serie : guessSerie(p.title, ourSeries);
            return { ...p, release: p.release || old.release || null, toys: old.toys ?? null, toysAt: old.toysAt || null, serie: serie || null };
        });
        const open = async (p) => {
            const html = await get(p.url);
            if (html == null) return false;
            const r = readToys(html);
            p.toys = r.toys; p.toysAt = out.checkedAt; if (r.release) p.release = r.release;
            return true;
        };

        // 1. Nouveautés : produits sans série et pas encore triés → on lit leurs figurines (les plus récents d'abord)
        const fresh = products.filter(p => !p.serie && !review[p.id] && p.toys == null && /figure|plush|blind box|pendant/i.test(p.title))
            .sort((a, b) => String(b.upTime).localeCompare(String(a.upTime))).slice(0, MAX_NEW_PAGES);
        for (const p of fresh) if (!await open(p)) break;

        // 2. Vérification des noms : une série connue par semaine, à tour de rôle
        const mapped = products.filter(p => p.serie && /series/i.test(p.title));
        if (mapped.length) {
            const p = mapped[out.checkIndex % mapped.length];
            out.checkIndex = (out.checkIndex + 1) % mapped.length;
            await open(p);
        }
        const issues = new Map((out.nameIssues || []).map(n => [n.key, n]));
        for (const p of products.filter(x => x.serie && x.toys && x.toysAt === out.checkedAt && /series/i.test(x.title))) {
            for (const k of [...issues.keys()]) if (issues.get(k).productId === p.id) issues.delete(k);
            for (const n of compare(p.serie, p, p.toys, baseData)) issues.set(n.key, n);
        }
        out.products = products;
        out.nameIssues = [...issues.values()];
    } catch (e) {
        out.ok = false; out.error = e.message;
        console.error((e instanceof Blocked ? 'BLOQUÉ : ' : 'ERREUR : ') + e.message);
        annotate('error', (e instanceof Blocked ? 'BLOQUÉ : ' : 'ERREUR : ') + e.message);
    }
    out.requests = requests;
    await store.save(out);
    const todo = out.products.filter(p => !p.serie && !review[p.id]).length;
    annotate(out.ok ? 'notice' : 'warning', `Veille POP MART : ${out.ok ? 'OK' : 'ÉCHEC'}, ${requests} requête(s), ${out.seen} produits lus, ${out.products.filter(p => !p.serie && !review[p.id]).length} à trier`);
    console.log(`${out.ok ? 'OK' : 'ÉCHEC'} · ${requests} requête(s) · ${out.seen} produits lus · ${todo} à trier · ${out.nameIssues.length} différence(s) de noms`);
    if (!out.ok) process.exitCode = 1;
}
main().catch(e => { console.error(e); annotate('error', 'ERREUR : ' + (e && e.message || e)); process.exitCode = 1; });
