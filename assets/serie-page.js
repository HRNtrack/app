// HRNtrack — script des pages de série (/serie/<slug>.html) et de la liste des séries (/serie/).
// Les pages arrivent déjà remplies (générées par tools/build-figures.mjs, en français, cotes du jour de la génération).
// Ce script : traduit, met les cotes à jour en direct, et connecté montre la progression avec les boutons ✓ / ♥.
import { db } from './db.js';
import { withCommon, syncLangToggle } from './i18n.js';
import { auth, setupAuthModal, updateAuthButtons, updateAuthLabel } from './auth.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { coteValue } from './market.js';
import { FIG_TEXT, fill, serieAboutText } from './figure-text.js';
import { formatMoney, refreshRates } from './money.js';
import { OWNED, WISH, statusOf, toggleStatus, saveCollection } from './collection-save.js';

const dataVersion = new URL(import.meta.url).searchParams.get('v') || '';
const { baseData } = await import('../data.js' + (dataVersion ? '?v=' + dataVersion : ''));

const translations = withCommon(FIG_TEXT);
const currentLang = (() => { try { return localStorage.getItem('HRN_LANG') || 'fr'; } catch (e) { return 'fr'; } })();
const T = translations[currentLang] || translations.fr;
const t = (k) => T[k] ?? translations.fr[k] ?? k;
const loc = () => (window.HRN_LOCALES && window.HRN_LOCALES[currentLang]) || 'fr-FR';
const eur = (n) => formatMoney(n || 0, currentLang, loc());
const $ = (id) => document.getElementById(id);
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isSecret = (f) => String(f['Secret Rare']).toLowerCase() === 'yes';

const serie = document.documentElement.dataset.serie || null;
const isIndex = !!document.documentElement.dataset.seriesIndex;
const list = serie ? baseData.filter(f => f.Serie === serie) : [];
const byId = new Map(baseData.map(f => [String(f.ID), f]));
let community = null;
let currentUser = null, myItems = [];

// ---------- Cotes ----------
function renderCotes() {
    if (!community || !serie) return;
    let total = 0, missing = 0;
    const cotes = [];
    document.querySelectorAll('.serie-list a[data-id]').forEach(a => {
        const c = coteValue(community[a.dataset.id]);
        if (c > 0) { total += c; cotes.push(c); } else missing++;
        const small = a.querySelector('small');
        if (small) small.textContent = c > 0 ? eur(c) : t('noCote');
    });
    const val = $('set-val');
    val.classList.toggle('none', !(total > 0));
    val.innerHTML = total > 0 ? `<span>${escH(eur(total))}</span>` : escH(t('coteNone'));
    $('set-hint').textContent = fill(t('setCoteHint'), { n: list.length }) + (missing && total > 0 ? ' ' + fill(t('setCoteMissing'), { m: missing }) : '');
    $('series-avg').textContent = cotes.length ? fill(t('seriesAvg'), { c: eur(cotes.reduce((a, b) => a + b, 0) / cotes.length) }) : '';
}

// ---------- Textes ----------
function updateUIText() {
    syncLangToggle(currentLang);
    if (currentLang !== 'fr') {
        document.querySelectorAll('[data-t]').forEach(el => { const v = T[el.getAttribute('data-t')]; if (v) el.textContent = v; });
        document.querySelectorAll('[data-t-aria]').forEach(el => { const v = T[el.getAttribute('data-t-aria')]; if (v) el.setAttribute('aria-label', v); });
        if (serie) {
            const k = list.filter(isSecret).length;
            if ($('tag-count')) $('tag-count').textContent = fill(t('cardCount'), { n: list.length });
            if ($('tag-secrets')) $('tag-secrets').textContent = fill(t('cardSecrets'), { k });
            $('about').textContent = serieAboutText(T, { serie, list });
        }
        if (isIndex) {
            const intro = $('series-intro');
            intro.textContent = fill(t('allSeriesIntro'), { s: intro.dataset.s, n: intro.dataset.n });
            document.querySelectorAll('[data-n]').forEach(el => { if (el !== intro) el.textContent = fill(t('cardCount'), { n: el.dataset.n }); });
            document.querySelectorAll('[data-k]').forEach(el => { el.textContent = fill(t('cardSecrets'), { k: el.dataset.k }); });
        }
    }
    updateAuthLabel(T);
    renderCotes();
    renderMine();
}
window.updateUIText = updateUIText;

// ---------- Ma progression (connecté) ----------
const statusMap = () => new Map(myItems.map(i => [String(i.ID), statusOf(i)]));

function renderMine() {
    if (isIndex) return renderIndexProgress();
    if (!serie) return;
    const box = $('progress');
    const st = statusMap();
    // Vignettes : ✓ / ♥ et boutons rapides
    document.querySelectorAll('.serie-list li[data-id]').forEach(li => {
        const id = li.dataset.id, s = currentUser ? st.get(id) : null;
        const a = li.querySelector('a');
        a.classList.toggle('owned', s === OWNED);
        a.classList.toggle('wish', s === WISH);
        let tag = a.querySelector('.mine-tag');
        if (s === OWNED || s === WISH) {
            if (!tag) { tag = document.createElement('span'); tag.className = 'mine-tag'; a.appendChild(tag); }
            tag.innerHTML = `<span aria-hidden="true">${s === OWNED ? '✓' : '♥'}</span><span class="sr-only">${escH(t(s === OWNED ? 'mineOwned' : 'mineWish'))}</span>`;
        } else if (tag) tag.remove();
        let q = li.querySelector('.quick');
        if (!currentUser) { if (q) q.remove(); return; }
        if (!q) { q = document.createElement('div'); q.className = 'quick'; li.appendChild(q); }
        const name = (byId.get(id) || {}).Name || id;
        q.innerHTML = [['own', OWNED, '✓', 'quickOwn'], ['wish', WISH, '♥', 'quickWish']].map(([act, val, icon, k]) =>
            `<button type="button" data-act="${act}" data-id="${escH(id)}" aria-pressed="${s === val}" aria-label="${escH(fill(t('quickAria'), { name, act: t(k) }))}" title="${escH(t(k))}"><span aria-hidden="true">${icon}</span></button>`).join('');
    });
    // Encart progression
    if (!currentUser) {
        box.innerHTML = `<h2 id="h-progress">${escH(t('progressTitle'))}</h2><p class="hint">${escH(t('progressLogin'))}</p><button type="button" class="btn" id="btn-login">${escH(t('btnLoginShort'))}</button>`;
        return;
    }
    const owned = list.filter(f => st.get(String(f.ID)) === OWNED).length;
    const left = list.length - owned;
    const p = list.length ? Math.round(owned / list.length * 100) : 0;
    box.innerHTML = `<h2 id="h-progress">${escH(t('progressTitle'))}</h2>
        <div class="meter owned"><span><strong>${escH(fill(t('progressText'), { o: owned, n: list.length }))}</strong> · ${escH(left ? fill(t('progressLeft'), { m: left }) : t('progressDone'))}</span><i aria-hidden="true" style="--p:${p}%"></i></div>
        ${left ? `<button type="button" class="btn ghost" id="btn-own-all">${escH(t('btnOwnAll'))}</button>` : ''}
        <p class="mine-msg" role="status" aria-live="polite"></p>`;
}

function renderIndexProgress() {
    const st = statusMap();
    document.querySelectorAll('.serie-card[data-serie]').forEach(a => {
        const em = a.querySelector('.serie-card-progress');
        if (!currentUser) { em.hidden = true; a.classList.remove('done'); return; }
        const items = baseData.filter(f => f.Serie === a.dataset.serie);
        const owned = items.filter(f => st.get(String(f.ID)) === OWNED).length;
        em.hidden = owned === 0;
        em.textContent = owned === items.length ? '✓ ' + fill(t('progressText'), { o: owned, n: items.length }) : fill(t('progressText'), { o: owned, n: items.length });
        em.style.setProperty('--p', Math.round(owned / items.length * 100) + '%');
        a.classList.toggle('done', owned === items.length);
    });
}

async function loadMine(user) {
    try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        myItems = snap.exists() && Array.isArray(snap.data().collection) ? snap.data().collection : [];
    } catch (e) { myItems = []; }
    renderMine();
}

/** Relit la collection juste avant d'écrire (une modification faite ailleurs n'est pas écrasée), applique, enregistre */
async function applyAndSave(change) {
    const snap = await getDoc(doc(db, 'users', currentUser.uid));
    let fresh = snap.exists() && Array.isArray(snap.data().collection) ? snap.data().collection : [];
    fresh = change(fresh);
    await saveCollection(db, currentUser.uid, fresh);
    myItems = fresh;
    renderMine();
}

const say = (msg) => { const m = document.querySelector('#progress .mine-msg'); if (m) m.textContent = msg; };

document.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'btn-login') { if (window.toggleAuthModal) window.toggleAuthModal(); return; }
    if (btn.id === 'btn-share') {
        const url = location.href.split('#')[0];
        if (navigator.share) { try { await navigator.share({ title: document.title, url }); } catch (err) { /* annulé */ } return; }
        try { await navigator.clipboard.writeText(url); if (window.hrnNotify) window.hrnNotify(t('copied'), 'success'); }
        catch (err) { window.prompt(t('copyPrompt'), url); }
        return;
    }
    if (!currentUser) return;
    if (btn.id === 'btn-own-all') {
        const st = statusMap();
        const missing = list.filter(f => st.get(String(f.ID)) !== OWNED).map(f => String(f.ID));
        if (!missing.length || !window.confirm(fill(t('ownAllConfirm'), { m: missing.length }))) return;
        btn.disabled = true;
        try {
            await applyAndSave(fresh => {
                const now = new Map(fresh.map(i => [String(i.ID), statusOf(i)]));
                return missing.reduce((l, id) => now.get(id) === OWNED ? l : toggleStatus(l, id, 'own').list, fresh);
            });
            say(t('quickSaved'));
        } catch (err) { console.error('Enregistrement :', err); btn.disabled = false; say(t('saveErr')); }
        return;
    }
    if (btn.dataset.act && btn.dataset.id) {
        const { act, id } = btn.dataset;
        btn.closest('.quick').querySelectorAll('button').forEach(b => { b.disabled = true; });
        try {
            await applyAndSave(fresh => toggleStatus(fresh, id, act).list);
            say(t('quickSaved'));
        } catch (err) {
            console.error('Enregistrement :', err);
            say(t('saveErr'));
            renderMine();
        }
    }
});

setupAuthModal(() => currentLang);
onAuthStateChanged(auth, (user) => {
    updateAuthButtons(!!user); updateAuthLabel(T);
    currentUser = user || null;
    if (user) loadMine(user); else { myItems = []; renderMine(); }
});

fetch('footer.html').then(r => r.text()).then(d => {
    $('footer-placeholder').innerHTML = d;
    if (window.initCookieLogic) window.initCookieLogic();
    updateUIText();
}).catch(e => console.error('Erreur Footer:', e));
updateUIText();

// Cotes en direct (données publiques)
if (serie) {
    try { const s = await getDoc(doc(db, 'market_prices', 'community')); community = s.exists() ? s.data() : null; } catch (e) { community = null; }
    renderCotes();
    if (await refreshRates(currentLang)) renderCotes();
}
