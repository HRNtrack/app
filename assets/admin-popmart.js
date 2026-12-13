// HRNtrack — onglet « Catalogue » de la page admin : veille POP MART + validation.
// Les données viennent de tools/popmart-sync.mjs (tâche GitHub hebdomadaire) qui écrit admin_private/popmart.
// Les décisions de l'admin sont dans admin_private/popmart_review (lecture/écriture admin seulement).
// Ensuite : « Copier les lignes » → coller dans data.js sur GitHub (le robot « Catalogue » fait le reste),
// ou « Télécharger le fichier pour le catalogue » → node tools/popmart-apply.mjs <fichier> (voir tools/POPMART.md).
import { doc, getDoc, setDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { makeId, catalogLine, badgeLine } from './catalog-line.js';
import { addReleaseSection } from './admin-releases.js';

const STATE = ['admin_private', 'popmart'];
const REVIEW = ['admin_private', 'popmart_review'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Les photos et liens viennent de popmart.com : on n'accepte que des adresses https
const safeUrl = (u) => /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i.test(String(u || '')) ? String(u) : '';
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtWhen = (iso) => iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const price = (v, c) => v == null ? '' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c || 'USD' }).format(v);

let db, catalog, state = null, review = { products: {}, names: {} }, series = [];
const ui = { open: {}, draft: {} };   // cartes « Ajouter au catalogue » ouvertes et leur brouillon

export async function initPopmart(database, baseData) {
    db = database; catalog = baseData;
    series = [...new Set(baseData.map(b => b.Serie))].sort((a, b) => a.localeCompare(b));
    const root = document.getElementById('pm-root');
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    await load();
}

async function load() {
    const status = document.getElementById('pm-status');
    try {
        const [a, b] = await Promise.all([getDoc(doc(db, ...STATE)), getDoc(doc(db, ...REVIEW))]);
        state = a.exists() ? a.data() : null;
        const r = b.exists() ? b.data() : {};
        review = { products: r.products || {}, names: r.names || {} };
        await settle();
    } catch (e) {
        status.textContent = '';
        document.getElementById('pm-root').innerHTML = `<div class="pm-box pm-warn"><strong>Veille illisible</strong> (${esc(e.code || e.message)}).
            Vérifie que la règle Firestore <code>admin_private</code> est publiée (voir <code>tools/POPMART.md</code>).</div>`;
        return;
    }
    render();
}

// ------------------------------------------------------------------ ID et lignes de data.js
const catalogIds = () => new Set(catalog.map(b => b.ID));
const keptToys = (r) => (r.toys || []).filter(t => t.include);

// Donne un ID à chaque figurine gardée, sans doublon avec le catalogue ni avec les autres séries validées
function assignIds(r, exceptId) {
    const used = catalogIds();
    for (const [pid, o] of Object.entries(review.products)) if (pid !== exceptId && o.status === 'validated') for (const t of keptToys(o)) if (t.id) used.add(t.id);
    for (const t of keptToys(r)) { if (!t.id || used.has(t.id) && !catalog.some(b => b.ID === t.id && b.Name === t.name)) t.id = makeId(r.prefix, t.name, used); used.add(t.id); }
    return r;
}
// Lignes à coller dans data.js (et la ligne du badge pour une nouvelle série)
function linesOf(r) {
    const lines = keptToys(r).filter(t => !catalogIds().has(t.id)).map(t => catalogLine({ id: t.id, name: t.name, serie: r.serie, secret: t.secret }));
    const badge = r.mode === 'new' && !catalog.some(b => b.Serie === r.serie) ? badgeLine(r.serie) : '';
    return { lines, badge };
}
const inCatalog = (r) => keptToys(r).length > 0 && keptToys(r).every(t => t.id && catalog.some(b => b.ID === t.id));

// À l'ouverture : ID donnés aux anciennes validations, et séries dont toutes les lignes sont dans data.js → « ajoutées »
async function settle() {
    const patch = { products: {}, names: {} };
    for (const [pid, r] of Object.entries(review.products)) {
        if (r.status !== 'validated') continue;
        if (keptToys(r).some(t => !t.id)) { assignIds(r, pid); patch.products[pid] = r; }
        if (inCatalog(r)) { r.status = 'added'; r.addedAt = new Date().toISOString(); patch.products[pid] = r; }
    }
    for (const n of renames()) if (catalog.some(b => b.ID === n.hrnId && b.Name === n.theirs)) { review.names[n.key] = 'done'; patch.names[n.key] = 'done'; }
    if (Object.keys(patch.products).length || Object.keys(patch.names).length) {
        try { await setDoc(doc(db, ...REVIEW), { ...patch, updatedAt: new Date().toISOString() }, { merge: true }); } catch (e) { console.warn('Veille : mise à jour automatique impossible', e); }
    }
}

// ------------------------------------------------------------------ classement
const decision = (p) => review.products[p.id]?.status || (p.serie ? 'auto' : 'new');

function buckets() {
    const prods = state?.products || [];
    const out = { todo: [], validated: [], done: [] };
    for (const p of prods) {
        const d = decision(p);
        if (d === 'new') out.todo.push(p);
        else if (d === 'validated') out.validated.push(p);
        else out.done.push(p);
    }
    // Produits validés qui ne sont plus dans la page 1 de POP MART : on les garde jusqu'à « ajoutées »
    for (const [id, r] of Object.entries(review.products)) {
        if (r.status === 'validated' && !prods.some(p => String(p.id) === id)) out.validated.push({ id, title: r.title || r.serie, toys: [] });
    }
    out.names = (state?.nameIssues || []).filter(n => !review.names[n.key]);
    out.namesDone = (state?.nameIssues || []).filter(n => review.names[n.key]);
    return out;
}

function setBadge(n) {
    const b = document.getElementById('tabbadge-catalogue');
    if (!b) return;
    b.hidden = !n; b.textContent = n;
    b.setAttribute('aria-label', n + ' élément(s) à trier');
}

// ------------------------------------------------------------------ rendu
function render() {
    const status = document.getElementById('pm-status'), root = document.getElementById('pm-root');
    if (!state) {
        status.textContent = 'jamais lancée';
        root.innerHTML = `<div class="pm-box"><strong>La veille n'a pas encore tourné.</strong>
            Elle passe chaque lundi matin (tâche GitHub « Veille POP MART »). Pour la lancer tout de suite : GitHub → Actions → Veille POP MART → <em>Run workflow</em>.
            Installation (une seule fois) : voir <code>tools/POPMART.md</code>.</div>`;
        setBadge(0);
        return;
    }
    const b = buckets();
    setBadge(b.todo.length + b.names.length);
    status.innerHTML = `${state.ok ? '' : '<span class="pm-bad">⚠️ dernière veille en erreur · </span>'}dernière veille ${esc(fmtWhen(state.checkedAt))} · ${esc(state.requests ?? '?')} requête(s) · ${esc(state.seen ?? '?')} produits lus sur ${esc(state.total ?? '?')}`;

    root.innerHTML = `
        ${state.ok ? '' : `<div class="pm-box pm-warn"><strong>La dernière veille s'est arrêtée :</strong> ${esc(state.error || 'erreur inconnue')}. Les résultats affichés sont ceux de la veille précédente.</div>`}
        <div class="pm-head"><h3>À trier <span class="pm-count">${b.todo.length}</span></h3><span class="pm-hint">Produits POP MART qu'on ne relie à aucune série du catalogue.</span></div>
        ${b.todo.length ? `<div class="pm-grid">${b.todo.map(cardTodo).join('')}</div>` : '<p class="pm-empty">Rien à trier 🎉</p>'}

        <div class="pm-head"><h3>Différences de noms <span class="pm-count">${b.names.length}</span></h3><span class="pm-hint">Comparaison des figurines POP MART avec data.js, une série vérifiée par semaine.</span></div>
        ${b.names.length ? namesTable(b.names, true) : '<p class="pm-empty">Aucune différence en attente.</p>'}

        <div class="pm-head"><h3>Validées, à ajouter au catalogue <span class="pm-count">${b.validated.length + renames().length}</span></h3></div>
        ${b.validated.length || renames().length ? `
            <ul class="pm-valid">${b.validated.map(p => { const r = review.products[p.id]; const n = keptToys(r).length; const { lines, badge } = linesOf(r);
                return `<li>${r.mode === 'existing' ? 'Ajout à' : 'Nouvelle série'} <strong>${esc(r.serie)}</strong> · ${n} figurine(s) · préfixe ${esc(r.prefix)} <button type="button" class="pm-link" data-act="reset" data-id="${esc(p.id)}">annuler</button>
                    <div class="pm-lines">
                        <div class="pm-actions"><button type="button" class="btn-calc" data-act="copy" data-id="${esc(p.id)}">📋 Copier les lignes (${lines.length})</button>
                            <span class="pm-hint">Photos à envoyer dans <code>image/</code> : ${keptToys(r).map(t => `<code>${esc(t.id)}.webp</code>`).join(', ')}</span></div>
                        <pre>${esc(lines.join('\n'))}</pre>
                        ${badge ? `<p class="pm-hint">Nouvelle série : icône de son badge (facultatif, sinon 🏁), à coller dans <code>seriesBadges</code> en bas de data.js en changeant l'emoji :</p>
                            <div class="pm-actions"><button type="button" class="pm-btn" data-act="copy-badge" data-id="${esc(p.id)}">Copier la ligne du badge</button></div><pre>${esc(badge)}</pre>` : ''}
                    </div></li>`; }).join('')}
            ${renames().map(n => `<li>Corriger le nom <strong>${esc(n.ours)}</strong> → <strong>${esc(n.theirs)}</strong> (${esc(n.hrnId)})</li>`).join('')}</ul>
            <p class="pm-hint"><strong>Pour ajouter :</strong> sur GitHub, ouvre <code>data.js</code> → ✏️, colle les lignes <strong>juste au-dessus du repère « ↑ COLLE ICI »</strong>, puis « Commit changes ». Envoie aussi les photos dans <code>image/</code> (WebP 500 × 500, fond transparent ; celles de POP MART ont un décor et leur appartiennent).
                Le robot « Catalogue » vérifie le fichier, crée les pages et met le site à jour. À la prochaine ouverture de l'admin, la série passe toute seule en « ajoutée ».</p>
            <div class="pm-actions"><button type="button" class="pm-btn" data-act="export">Télécharger le fichier pour le catalogue</button>
                <button type="button" class="pm-link" data-act="added">tout marquer comme ajouté</button></div>`
            : '<p class="pm-empty">Rien en attente.</p>'}

        <details class="pm-done"><summary>Déjà au catalogue ou ignorés (${b.done.length}) · différences tranchées (${b.namesDone.length})</summary>
            <table class="data-table pm-table"><thead><tr><th>Produit</th><th>Décision</th><th>Série</th><th></th></tr></thead><tbody>
            ${b.done.map(p => { const d = decision(p); const r = review.products[p.id];
                return `<tr><td><a href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a></td>
                    <td>${{ auto: 'reconnu automatiquement', known: 'déjà au catalogue', ignored: 'ignoré', added: 'ajouté' }[d] || esc(d)}</td>
                    <td>${esc(r?.serie || p.serie || '')}</td>
                    <td><button type="button" class="pm-link" data-act="reset" data-id="${esc(p.id)}">remettre à trier</button></td></tr>`; }).join('')}
            </tbody></table>
            ${b.namesDone.length ? namesTable(b.namesDone, false) : ''}
        </details>`;
}

function toysHtml(toys) {
    if (!toys) return '<p class="pm-hint">Liste des figurines pas encore lue (fiche ouverte à la prochaine veille).</p>';
    if (!toys.length) return '<p class="pm-hint">POP MART ne liste pas de figurines pour ce produit.</p>';
    return `<ul class="pm-toys">${toys.map(t => `<li${t.secret ? ' class="is-secret"' : ''}>
        ${safeUrl(t.photo) ? `<img src="${esc(safeUrl(t.photo))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="56" height="56">` : '<span class="pm-nophoto"></span>'}
        <span>${esc(t.name)}${t.secret ? ` <em>${t.superSecret ? 'super secrète' : 'secrète'}</em>` : ''}</span></li>`).join('')}</ul>`;
}

function cardTodo(p) {
    const open = ui.open[p.id];
    const r = review.products[p.id] || {};
    return `<article class="pm-card" data-id="${esc(p.id)}">
        <div class="pm-card-top">
            ${safeUrl(p.cover) ? `<img class="pm-cover" src="${esc(safeUrl(p.cover))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="88" height="88">` : ''}
            <div>
                <a class="pm-title" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>
                <div class="pm-meta">${esc(p.type || '')}${p.price != null ? ' · ' + esc(price(p.price, p.currency)) : ''}${p.priceSet ? ' (set ' + esc(price(p.priceSet, p.currency)) + ')' : ''}</div>
                <div class="pm-meta">Sortie ${esc(fmtDate(p.release || p.upTime))}${p.soldOut ? ' · épuisé' : ''}</div>
            </div>
        </div>
        ${toysHtml(p.toys)}
        ${open ? formAdd(p) : `<div class="pm-actions">
            <button type="button" class="btn-calc" data-act="new" data-id="${esc(p.id)}">Ajouter au catalogue…</button>
            <label class="pm-known" title="Toutes ses figurines sont déjà dans le catalogue : rien à ajouter, le produit sort de la liste.">Déjà tout au catalogue :
                <select data-act="known" data-id="${esc(p.id)}"><option value="">dans quelle série ?</option>${series.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
            <button type="button" class="pm-btn" data-act="ignore" data-id="${esc(p.id)}">Ignorer</button></div>`}
    </article>`;
}

// Série du catalogue dont le nom apparaît dans le titre POP MART (la plus longue), sinon rien
function matchSerie(title) {
    const t = normName(title);
    // On ne propose une série que si le titre ne dit rien de plus que son nom : une peluche, un pendentif,
    // une coque… n'est pas la série de figurines du même nom
    const FILLER = new Set(['hirono', 'series', 'figures', 'figure', 'figurine', 'figurines', 'x', 'collaboration', 'blind', 'box']);
    const rest = (s) => (' ' + t + ' ').replace(' ' + normName(s) + ' ', ' ').trim().split(' ').filter(w => w && !FILLER.has(w));
    return series.filter(s => s.length > 3 && (' ' + t + ' ').includes(' ' + normName(s) + ' ') && !rest(s).length)
        .sort((a, b) => b.length - a.length)[0] || '';
}
const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Préfixe le plus utilisé dans une série existante (ex. « Special Plush Doll » → SPD)
function seriePrefix(serie) {
    const n = {};
    for (const b of catalog) if (b.Serie === serie) { const k = String(b.ID).split('-')[0]; n[k] = (n[k] || 0) + 1; }
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}
const inSerie = (serie, name) => catalog.some(b => b.Serie === serie && normName(b.Name) === normName(name));

// Brouillon du formulaire : série existante ou nouvelle, figurines à garder
function draftOf(p) {
    if (ui.draft[p.id]) return ui.draft[p.id];
    const r = review.products[p.id] || {};
    const guess = matchSerie(p.title);
    const mode = r.mode || (guess ? 'existing' : 'new');
    const d = { mode, existing: r.mode === 'existing' ? r.serie : guess, newName: r.mode === 'new' ? r.serie : guessSerie(p.title), prefix: r.mode === 'new' ? r.prefix : '',
        toys: r.toys || (p.toys || []).map(t => ({ name: t.name, secret: !!t.secret, include: true, photo: t.photo || '' })) };
    return (ui.draft[p.id] = d);
}

function formAdd(p) {
    const d = draftOf(p);
    const existing = d.mode === 'existing';
    const serie = existing ? d.existing : d.newName;
    const prefix = existing ? seriePrefix(d.existing) : (d.prefix || guessPrefix(d.newName || 'NEW'));
    const name = 'pm-mode-' + esc(p.id);
    return `<div class="pm-form">
        <div class="pm-modes" role="radiogroup" aria-label="Où ajouter ces figurines">
            <label><input type="radio" name="${name}" data-f="mode" value="existing"${existing ? ' checked' : ''}> Dans une série existante</label>
            <label><input type="radio" name="${name}" data-f="mode" value="new"${existing ? '' : ' checked'}> Nouvelle série</label>
        </div>
        <div class="pm-fields">
            ${existing
                ? `<label>Série<select data-f="existing"><option value="">choisir la série</option>${series.map(s => `<option${s === d.existing ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
                   <label>Préfixe des ID<input type="text" value="${esc(prefix || '—')}" readonly tabindex="-1" title="Celui déjà utilisé dans cette série"></label>`
                : `<label>Nom de la série<input type="text" data-f="serie" value="${esc(serie)}" maxlength="60"></label>
                   <label>Préfixe des ID<input type="text" data-f="prefix" value="${esc(prefix)}" maxlength="6" pattern="[A-Z0-9]{2,6}"></label>`}
        </div>
        <table class="pm-toyform"><thead><tr><th>Garder</th><th>Nom</th><th>Secrète</th></tr></thead><tbody>
        ${d.toys.map((t, i) => { const dup = existing && d.existing && inSerie(d.existing, t.name);
            return `<tr data-i="${i}" data-photo="${esc(safeUrl(t.photo))}"><td><input type="checkbox" data-f="include"${t.include && !dup ? ' checked' : ''}${dup ? ' disabled' : ''} aria-label="Garder"></td>
            <td><input type="text" data-f="name" value="${esc(t.name)}" maxlength="80" aria-label="Nom">${dup ? '<span class="pm-dup">déjà dans la série</span>' : ''}</td>
            <td><input type="checkbox" data-f="secret"${t.secret ? ' checked' : ''} aria-label="Secrète"></td></tr>`; }).join('')}
        </tbody></table>
        <label class="pm-check"><input type="checkbox" data-f="toNew"${d.toNew === false ? '' : ' checked'}> Ajouter aux Nouveautés (en haut de la page, dès que les lignes sont dans data.js)</label>
        <div class="pm-actions"><button type="button" class="pm-btn" data-act="addtoy" data-id="${esc(p.id)}">+ figurine</button>
            <button type="button" class="btn-calc" data-act="validate" data-id="${esc(p.id)}">Valider</button>
            <button type="button" class="pm-link" data-act="cancel" data-id="${esc(p.id)}">annuler</button></div>
    </div>`;
}

// Nom de série et préfixe d'ID proposés à partir du titre POP MART
function guessSerie(title) {
    return String(title || '').replace(/hirono/ig, '').replace(/[×x]\s/g, '').replace(/\bseries\b|\bfigures?\b|\bfigurine\b|\bcollaboration\b/ig, '')
        .replace(/\s*[-–]\s*/g, ' ').replace(/\s+/g, ' ').trim();
}
function guessPrefix(serie) {
    const used = new Set(catalog.map(b => b.ID.split('-')[0]));
    const words = serie.toUpperCase().replace(/[^A-Z ]/g, '').split(' ').filter(Boolean);
    const cands = [(words.map(w => w[0]).join('') + (words.length < 3 ? (words[0] || '').slice(1, 4 - words.length) : '')).slice(0, 4), (words[0] || 'NEW').slice(0, 4), (words.join('')).slice(0, 4)];
    for (const c of cands) if (c.length >= 3 && !used.has(c)) return c;
    for (let i = 2; i < 99; i++) if (!used.has(cands[0] + i)) return cands[0] + i;
    return 'NEW';
}

function namesTable(list, pending) {
    const kind = { name: 'nom différent', secret: 'statut secret différent', missing_us: 'manque chez nous', missing_pm: 'absente chez POP MART' };
    return `<table class="data-table pm-table"><thead><tr><th>Série</th><th>Chez nous</th><th>POP MART</th><th>Écart</th><th></th></tr></thead><tbody>
        ${list.map(n => `<tr><td>${esc(n.serie)}</td><td>${esc(n.ours || '—')}${n.hrnId ? ` <span class="pm-id">${esc(n.hrnId)}</span>` : ''}</td><td>${esc(n.theirs || '—')}</td><td>${esc(kind[n.kind] || n.kind)}</td>
            <td>${pending ? (n.kind === 'name'
                ? `<button type="button" class="pm-btn" data-act="name-fix" data-key="${esc(n.key)}">Faute chez nous</button> <button type="button" class="pm-link" data-act="name-keep" data-key="${esc(n.key)}">C'est voulu</button>`
                : `<button type="button" class="pm-link" data-act="name-keep" data-key="${esc(n.key)}">Vu</button>`)
                : `${review.names[n.key] === 'fix' ? 'à corriger' : review.names[n.key] === 'done' ? 'corrigé' : 'gardé'} <button type="button" class="pm-link" data-act="name-reset" data-key="${esc(n.key)}">annuler</button>`}</td></tr>`).join('')}
    </tbody></table>`;
}

const renames = () => (state?.nameIssues || []).filter(n => n.kind === 'name' && review.names[n.key] === 'fix');

// ------------------------------------------------------------------ actions
async function save(patch, okMsg) {
    try {
        await setDoc(doc(db, ...REVIEW), { ...patch, updatedAt: new Date().toISOString() }, { merge: true });
        if (okMsg) document.getElementById('sync-line').textContent = okMsg;
    } catch (e) { alert('Enregistrement impossible : ' + (e.code || e.message)); throw e; }
}
function setProduct(id, value) {
    review.products[id] = value;
    return save({ products: { [id]: value } });
}

// Lit le formulaire d'une carte et met à jour son brouillon
function readForm(card) {
    const d = ui.draft[card.dataset.id];
    d.mode = card.querySelector('[data-f="mode"]:checked')?.value || d.mode;
    const ex = card.querySelector('[data-f="existing"]'); if (ex) d.existing = ex.value;
    const nn = card.querySelector('[data-f="serie"]'); if (nn) d.newName = nn.value.trim();
    const px = card.querySelector('[data-f="prefix"]'); if (px) d.prefix = px.value.trim().toUpperCase();
    const tn = card.querySelector('[data-f="toNew"]'); if (tn) d.toNew = tn.checked;
    d.toys = [...card.querySelectorAll('.pm-toyform tbody tr')].map(tr => ({
        name: tr.querySelector('[data-f="name"]').value.trim(),
        secret: tr.querySelector('[data-f="secret"]').checked,
        include: tr.querySelector('[data-f="include"]').checked || tr.querySelector('[data-f="include"]').disabled && d.toys[+tr.dataset.i]?.include,
        photo: tr.dataset.photo || ''
    })).filter(t => t.name);
    const existing = d.mode === 'existing';
    const serie = existing ? d.existing : d.newName;
    const prefix = existing ? seriePrefix(d.existing) : (d.prefix || guessPrefix(d.newName || 'NEW'));
    // Les figurines déjà présentes dans la série choisie ne sont jamais exportées
    const toys = d.toys.map(t => ({ ...t, include: t.include && !(existing && inSerie(serie, t.name)) }));
    return { mode: d.mode, serie, prefix, toys, toNew: d.toNew !== false };
}

async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const id = b.dataset.id, act = b.dataset.act;
    const p = (state?.products || []).find(x => String(x.id) === String(id));
    if (act === 'new') { ui.open[id] = true; render(); return; }
    if (act === 'cancel') { delete ui.open[id]; delete ui.draft[id]; render(); return; }
    if (act === 'addtoy') {
        readForm(b.closest('.pm-card'));
        ui.draft[id].toys.push({ name: 'Nouvelle figurine', secret: false, include: true });
        render(); return;
    }
    b.disabled = true;
    try {
        if (act === 'validate') {
            const f = readForm(b.closest('.pm-card'));
            if (!f.serie) { alert(f.mode === 'existing' ? 'Choisis la série où ajouter ces figurines.' : 'Il faut un nom de série.'); b.disabled = false; return; }
            if (f.mode === 'new' && series.includes(f.serie)) { alert(`La série « ${f.serie} » existe déjà : choisis « Dans une série existante ».`); b.disabled = false; return; }
            if (!/^[A-Z0-9]{2,6}$/.test(f.prefix)) { alert('Le préfixe des ID doit faire 2 à 6 lettres ou chiffres.'); b.disabled = false; return; }
            if (!f.toys.some(t => t.include)) { alert(f.mode === 'existing' ? 'Aucune nouvelle figurine à ajouter : elles sont toutes déjà dans cette série. Utilise plutôt « Déjà tout au catalogue ».' : 'Garde au moins une figurine.'); b.disabled = false; return; }
            delete ui.open[id]; delete ui.draft[id];
            const { toNew, ...rest } = f;
            const r = assignIds({ status: 'validated', title: p?.title || '', at: new Date().toISOString(), ...rest }, id);
            await setProduct(id, r);
            if (toNew) {
                try { await addReleaseSection({ title: r.serie, ids: keptToys(r).map(t => t.id) }); }
                catch (err) { alert('Validé, mais les Nouveautés n\'ont pas pu être enregistrées : ' + (err.code || err.message)); }
            }
        } else if (act === 'ignore') {
            await setProduct(id, { status: 'ignored', title: p?.title || '', at: new Date().toISOString() });
        } else if (act === 'reset') {
            delete review.products[id];
            await save({ products: { [id]: deleteField() } });
        } else if (act === 'name-fix' || act === 'name-keep' || act === 'name-reset') {
            const key = b.dataset.key;
            if (act === 'name-reset') { delete review.names[key]; await save({ names: { [key]: deleteField() } }); }
            else { review.names[key] = act === 'name-fix' ? 'fix' : 'keep'; await save({ names: { [key]: review.names[key] } }); }
        } else if (act === 'copy' || act === 'copy-badge') {
            const { lines, badge } = linesOf(review.products[id]);
            const text = act === 'copy' ? lines.join('\n') : badge;
            try { await navigator.clipboard.writeText(text); b.textContent = '✓ Copié'; }
            catch (err) { const pre = b.closest('.pm-lines').querySelector('pre'); getSelection().selectAllChildren(pre); b.textContent = 'Sélectionné : Ctrl + C'; }
            setTimeout(() => { b.disabled = false; }, 300);
            return;
        } else if (act === 'export') {
            exportFile(); b.disabled = false; return;
        } else if (act === 'added') {
            if (!confirm('Normalement inutile : une série passe toute seule en « ajoutée » quand ses lignes sont dans data.js. Tout marquer comme ajouté quand même ?')) { b.disabled = false; return; }
            const patch = { products: {}, names: {} };
            for (const [pid, r] of Object.entries(review.products)) if (r.status === 'validated') { r.status = 'added'; patch.products[pid] = r; }
            for (const n of renames()) { review.names[n.key] = 'done'; patch.names[n.key] = 'done'; }
            await save(patch, 'Veille POP MART : séries marquées comme ajoutées.');
        }
    } catch (err) { /* message déjà affiché */ }
    render();
}

async function onChange(e) {
    const f = e.target.closest('[data-f="mode"], [data-f="existing"]');
    if (f) { const card = f.closest('.pm-card'); readForm(card); render(); card.ownerDocument.querySelector(`.pm-card[data-id="${CSS.escape(card.dataset.id)}"] [data-f="${f.dataset.f}"]${f.type === 'radio' ? ':checked' : ''}`)?.focus(); return; }
    const sel = e.target.closest('select[data-act="known"]');
    if (!sel || !sel.value) return;
    const p = (state?.products || []).find(x => String(x.id) === sel.dataset.id);
    sel.disabled = true;
    try { await setProduct(sel.dataset.id, { status: 'known', serie: sel.value, title: p?.title || '', at: new Date().toISOString() }); } catch (err) {}
    render();
}

// Fichier lu par tools/popmart-apply.mjs
function exportFile() {
    const products = Object.entries(review.products).filter(([, r]) => r.status === 'validated')
        .map(([id, r]) => ({ popmartId: id, title: r.title, serie: r.serie, prefix: r.prefix, toys: (r.toys || []).filter(t => t.include).map(t => ({ id: t.id || '', name: t.name, secret: !!t.secret, photo: t.photo || '' })) }));
    const data = { source: 'HRNtrack admin · veille POP MART', exportedAt: new Date().toISOString(), products,
        renames: renames().map(n => ({ id: n.hrnId, from: n.ours, to: n.theirs })) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'popmart-valides-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
