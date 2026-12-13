// HRNtrack — Admin → Catalogue → « Page Nouveautés » : choisir les sections de nouveautes.html sans toucher au code.
// Enregistré dans market_prices/new_releases (lu en direct par la page, voir assets/new-releases.js).
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { DEFAULT_SECTIONS, DEFAULT_TAG, RELEASES_DOC, MAX_SECTIONS, cleanSections } from './new-releases.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (v) => JSON.parse(JSON.stringify(v));

let db, byId = new Map(), series = [], sections = [], saved = false, dirty = false, loading = null;
const root = () => document.getElementById('nr-root');

export function initReleases(database, baseData) {
    db = database;
    byId = new Map(baseData.map(b => [b.ID, b]));
    series = [...new Set(baseData.map(b => b.Serie))].sort((a, b) => a.localeCompare(b));
    document.getElementById('nr-catalog').innerHTML = baseData.map(b => `<option value="${esc(b.ID)} — ${esc(b.Name)} (${esc(b.Serie)})"></option>`).join('');
    const r = root();
    r.addEventListener('click', onClick);
    r.addEventListener('input', onInput);
    r.addEventListener('change', onChange);
    r.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-f="add"]')) { e.preventDefault(); addFromInput(e.target); } });
    window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
    return load();
}

function load() {
    if (loading) return loading;
    loading = (async () => {
        try {
            const snap = await getDoc(doc(db, ...RELEASES_DOC));
            const list = snap.exists() ? cleanSections(snap.data().sections) : null;
            saved = !!list;
            sections = list || clone(DEFAULT_SECTIONS);
        } catch (e) {
            sections = clone(DEFAULT_SECTIONS);
            msg('Réglages illisibles (' + (e.code || e.message) + ') : liste du code affichée.', 'var(--color-red)');
        }
        render();
    })();
    return loading;
}

// Appelé par la veille POP MART (« Ajouter aux Nouveautés » à la validation) : la section va en haut, puis on enregistre
export async function addReleaseSection({ title, ids }) {
    await load();
    const same = sections.find(s => s.title.fr === title);
    if (same) same.ids = [...new Set([...same.ids, ...ids])];
    else sections.unshift({ title: { fr: title, en: title }, tag: { ...DEFAULT_TAG }, ids: [...ids] });
    sections = sections.slice(0, MAX_SECTIONS);
    render();
    return save();
}

function msg(txt, color) { const m = document.getElementById('nr-msg'); if (m) { m.style.color = color || 'var(--text-sub)'; m.textContent = txt; } }
function touch() { dirty = true; msg('Modifié : pense à enregistrer.'); }

function chip(id, si) {
    const b = byId.get(id);
    return `<li class="nr-chip${b ? '' : ' nr-pending'}" title="${esc(b ? b.Serie : 'Pas encore dans data.js : visible dès que sa ligne est collée')}">
        ${b ? `<img src="${esc(b.Image)}" alt="" width="32" height="32" loading="lazy" decoding="async">` : '<span class="nr-noimg">⏳</span>'}
        <span>${esc(b ? b.Name : id)} <span class="pm-id">${esc(id)}${b ? '' : ' · en attente'}</span></span>
        <button type="button" class="nr-x" data-act="rm" data-s="${si}" data-id="${esc(id)}" aria-label="Retirer ${esc(b ? b.Name : id)}">✕</button></li>`;
}

function render() {
    const r = root();
    if (!r) return;
    r.innerHTML = `
        <p class="pm-hint">${saved ? 'Ces sections sont affichées sur la page Nouveautés, dans cet ordre.' : 'Rien n\'est encore enregistré : la page affiche la liste ci-dessous (celle du code). Enregistre une fois pour la piloter d\'ici.'}
            Les figurines <em>en attente</em> (pas encore dans data.js) sont cachées sur le site jusqu'à ce que leur ligne soit collée.</p>
        ${sections.map((s, i) => `
        <fieldset class="nr-sec">
            <legend>Section ${i + 1}</legend>
            <div class="nr-fields">
                <label>Titre (français)<input type="text" data-f="title-fr" data-s="${i}" value="${esc(s.title.fr)}" maxlength="80"></label>
                <label>Titre (anglais)<input type="text" data-f="title-en" data-s="${i}" value="${esc(s.title.en)}" maxlength="80"></label>
                <label>Étiquette FR<input type="text" data-f="tag-fr" data-s="${i}" value="${esc(s.tag.fr)}" maxlength="20" placeholder="NOUVEAU"></label>
                <label>Étiquette EN<input type="text" data-f="tag-en" data-s="${i}" value="${esc(s.tag.en)}" maxlength="20" placeholder="NEW"></label>
            </div>
            <ul class="nr-chips">${s.ids.map(id => chip(id, i)).join('') || '<li class="pm-hint">Aucune figurine : la section sera cachée.</li>'}</ul>
            <div class="nr-add">
                <input type="text" list="nr-catalog" data-f="add" data-s="${i}" placeholder="Ajouter une figurine (nom ou ID)…" aria-label="Ajouter une figurine à la section ${i + 1}">
                <button type="button" class="pm-btn" data-act="add" data-s="${i}">Ajouter</button>
                <select data-f="serie" data-s="${i}" aria-label="Ajouter toute une série à la section ${i + 1}"><option value="">+ toute une série…</option>${series.map(x => `<option>${esc(x)}</option>`).join('')}</select>
            </div>
            <div class="pm-actions">
                <button type="button" class="pm-link" data-act="up" data-s="${i}"${i ? '' : ' disabled'}>↑ monter</button>
                <button type="button" class="pm-link" data-act="down" data-s="${i}"${i < sections.length - 1 ? '' : ' disabled'}>↓ descendre</button>
                <button type="button" class="pm-link" data-act="del" data-s="${i}">supprimer la section</button>
            </div>
        </fieldset>`).join('')}
        <div class="pm-actions">
            ${sections.length < MAX_SECTIONS ? '<button type="button" class="pm-btn" data-act="new">+ Nouvelle section</button>' : ''}
            <button type="button" class="btn-calc" data-act="save">Enregistrer les Nouveautés</button>
            <a class="pm-link" href="nouveautes.html" target="_blank" rel="noopener">voir la page ↗</a>
        </div>
        <p id="nr-msg" class="pm-hint" role="status" aria-live="polite"></p>`;
}

function onInput(e) {
    const f = e.target.dataset.f, s = sections[+e.target.dataset.s];
    if (!s || !f || f === 'add') return;
    const [k, lang] = f.split('-');
    if (k === 'title' || k === 'tag') { s[k][lang] = e.target.value; touch(); }
}

function onChange(e) {
    if (e.target.dataset.f !== 'serie' || !e.target.value) return;
    const s = sections[+e.target.dataset.s];
    const ids = [...byId.values()].filter(b => b.Serie === e.target.value).map(b => b.ID);
    s.ids = [...new Set([...s.ids, ...ids])];
    if (!s.title.fr) { s.title.fr = e.target.value; s.title.en = e.target.value; }
    touch(); render();
}

function addFromInput(input) {
    const v = input.value.trim(), s = sections[+input.dataset.s];
    if (!v || !s) return;
    const id = v.split(' — ')[0].trim();
    const found = byId.has(id) ? id : [...byId.values()].find(b => b.Name.toLowerCase() === v.toLowerCase())?.ID;
    if (!found) { msg(`« ${v} » : introuvable dans le catalogue. Choisis dans la liste proposée.`, 'var(--color-red)'); return; }
    if (!s.ids.includes(found)) s.ids.push(found);
    touch(); render();
    root().querySelector(`[data-f="add"][data-s="${input.dataset.s}"]`)?.focus();
}

async function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = +b.dataset.s, act = b.dataset.act;
    if (act === 'add') return addFromInput(root().querySelector(`[data-f="add"][data-s="${i}"]`));
    if (act === 'rm') { sections[i].ids = sections[i].ids.filter(x => x !== b.dataset.id); touch(); return render(); }
    if (act === 'up' || act === 'down') { const j = act === 'up' ? i - 1 : i + 1; [sections[i], sections[j]] = [sections[j], sections[i]]; touch(); return render(); }
    if (act === 'del') { if (!confirm(`Supprimer la section « ${sections[i].title.fr || sections[i].title.en || i + 1} » ?`)) return; sections.splice(i, 1); touch(); return render(); }
    if (act === 'new') { sections.unshift({ title: { fr: '', en: '' }, tag: { ...DEFAULT_TAG }, ids: [] }); touch(); render(); root().querySelector('[data-f="title-fr"][data-s="0"]')?.focus(); return; }
    if (act === 'save') { b.disabled = true; try { await save(); } finally { b.disabled = false; } }
}

async function save() {
    // Une section sans titre prend l'autre langue ; sans figurine, elle n'est pas gardée
    for (const s of sections) { if (!s.title.fr) s.title.fr = s.title.en; if (!s.title.en) s.title.en = s.title.fr; }
    const clean = cleanSections(sections);
    const dropped = sections.length - clean.length;
    try {
        await setDoc(doc(db, ...RELEASES_DOC), { sections: clean, updatedAt: new Date().toISOString() });
        sections = clean; saved = true; dirty = false;
        render();
        msg(`✓ Nouveautés enregistrées (${clean.length} section${clean.length > 1 ? 's' : ''})${dropped ? ` · ${dropped} section(s) vide(s) retirée(s)` : ''}. Visibles tout de suite sur le site.`, 'var(--color-green)');
    } catch (err) {
        msg('Échec de l\'enregistrement : ' + (err.code || err.message), 'var(--color-red)');
        throw err;
    }
}
