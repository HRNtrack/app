// HRNtrack — soutien du site (Ko-fi).
//  • supportMoment(items, uid) : petite carte « un café ? » quand un membre franchit un palier
//    (25, 50, 100… figurines ou une série complète), sur la Collection. Pas une fenêtre bloquante :
//    elle se ferme d'un clic, n'apparaît qu'une fois par palier et au plus une fois tous les 14 jours.
//  • monthGoal() / goalHtml() : objectif du mois (réglé dans l'admin, total = dons du mois saisis sur la page Donateurs).
//  • isSupporter(uid) / supporterBadge() : badge « ☕ Soutien » des donateurs (liste réglée dans l'admin).
//  • Club HRNtrack (abonnement mensuel Ko-fi) : clubUntil / isClub, badge « 💛 Club », cadre doré sur la page
//    de partage, couleurs exclusives (assets/theme.js les applique) et la section « Club » de Mon compte (mountClub).
//    Liste réglée dans l'admin : site_config.club = [{ uid, until: 'AAAA-MM-JJ' }] (avantages coupés après cette date).
// Réglages : market_prices/site_config, lus par assets/site.js (window.hrnSiteConfig).
// Textes : français et anglais ici, autres langues dans assets/lang/*.js → modules.support.

export const KOFI_URL = 'https://ko-fi.com/hrntrack';
const PROJECT = 'https://firestore.googleapis.com/v1/projects/hrntrack-1cfe3/databases/(default)/documents';

const TEXT = {
    fr: {
        seriesDone: '🎉 Série « {s} » complète !', countDone: '🎉 {n} figurines dans ta collection !',
        body: 'HRNtrack est gratuit, sans pub, et tenu par une seule personne. Si le site t\'aide, un café aide à le garder en ligne.',
        cta: '☕ Offrir un café', later: 'Plus tard', close: 'Fermer',
        goalOf: 'Objectif de {m}', goalReached: 'Objectif atteint, merci ! 💛',
        badge: '☕ Soutien', badgeTitle: 'Soutient HRNtrack sur Ko-fi',
        clubBadge: '💛 Club', clubBadgeTitle: 'Membre du Club HRNtrack',
        clubTitle: '💛 Club HRNtrack',
        clubPitch: 'Un petit abonnement mensuel sur Ko-fi pour garder le site gratuit et sans pub. En remerciement :',
        clubPerks: ['le badge 💛 Club sur ta collection publique et dans la bourse aux échanges', 'un cadre doré sur ta page de partage', 'des couleurs exclusives pour le site'],
        clubJoin: 'Rejoindre le Club sur Ko-fi',
        clubJoinHint: 'Écris ton pseudo HRNtrack dans le message Ko-fi : tes avantages arrivent sous 48 h.',
        clubMember: 'Merci ! Tu es membre du Club jusqu\'au {d}.',
        clubColors: 'Couleurs du site (sur cet appareil)',
        accents: { none: 'Classique', sakura: 'Sakura', ocean: 'Océan', lavande: 'Lavande' }
    },
    en: {
        seriesDone: '🎉 “{s}” series complete!', countDone: '🎉 {n} figures in your collection!',
        body: 'HRNtrack is free, ad-free and run by one person. If the site helps you, a coffee helps keep it online.',
        cta: '☕ Buy me a coffee', later: 'Later', close: 'Close',
        goalOf: '{m} goal', goalReached: 'Goal reached, thank you! 💛',
        badge: '☕ Supporter', badgeTitle: 'Supports HRNtrack on Ko-fi',
        clubBadge: '💛 Club', clubBadgeTitle: 'HRNtrack Club member',
        clubTitle: '💛 HRNtrack Club',
        clubPitch: 'A small monthly membership on Ko-fi to keep the site free and ad-free. As a thank-you:',
        clubPerks: ['the 💛 Club badge on your public collection and in the trading board', 'a golden frame on your share page', 'exclusive colours for the site'],
        clubJoin: 'Join the Club on Ko-fi',
        clubJoinHint: 'Write your HRNtrack nickname in the Ko-fi message: your perks arrive within 48 h.',
        clubMember: 'Thank you! You are a Club member until {d}.',
        clubColors: 'Site colours (on this device)',
        accents: { none: 'Classic', sakura: 'Sakura', ocean: 'Ocean', lavande: 'Lavender' }
    }
};
const LOCALES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', zh: 'zh-CN' };
const lang = () => { try { const l = localStorage.getItem('HRN_LANG'); return LOCALES[l] ? l : 'fr'; } catch (e) { return 'fr'; } };
export function supportText(l = lang()) {
    if (TEXT[l]) return TEXT[l];
    const pack = globalThis.HRN_PACK && globalThis.HRN_PACK.modules && globalThis.HRN_PACK.modules.support;
    return { ...TEXT.en, ...(pack || {}) };
}
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function siteConfig() {
    return typeof window !== 'undefined' && window.hrnSiteConfig ? window.hrnSiteConfig() : Promise.resolve({});
}

// ---------------------------------------------------------------- badge « Soutien »
// Les membres du Club comptent aussi comme soutiens (pas de carte « un café ? » pour eux).
export async function isSupporter(uid) {
    if (!uid) return false;
    const c = await siteConfig();
    return (Array.isArray(c.supporters) && c.supporters.includes(uid)) || !!clubUntil(c, uid);
}
export function supporterBadge(l = lang(), club = false) {
    const t = supportText(l);
    return club
        ? `<span class="supporter-badge club" title="${esc(t.clubBadgeTitle)}">${esc(t.clubBadge)}</span>`
        : `<span class="supporter-badge" title="${esc(t.badgeTitle)}">${esc(t.badge)}</span>`;
}

// ---------------------------------------------------------------- Club HRNtrack
export const ACCENTS = ['none', 'sakura', 'ocean', 'lavande'];
const ACCENT_KEY = 'HRN_ACCENT';
const today = (now = new Date()) => new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** Date de fin ('AAAA-MM-JJ') si le membre est au Club aujourd'hui, sinon ''. Fonction pure (testée). */
export function clubUntil(config, uid, now = new Date()) {
    if (!uid || !config || !Array.isArray(config.club)) return '';
    const d = today(now);
    const e = config.club.find(x => x && x.uid === uid && typeof x.until === 'string' && x.until >= d);
    return e ? e.until : '';
}
export async function isClub(uid) { return !!clubUntil(await siteConfig(), uid); }
/** Statut de chaque membre pour une liste (bourse aux échanges) : Map uid → 'club' | 'supporter'. */
export async function supportLevels() {
    const c = await siteConfig(), m = new Map();
    for (const uid of Array.isArray(c.supporters) ? c.supporters : []) m.set(uid, 'supporter');
    for (const e of Array.isArray(c.club) ? c.club : []) if (e && clubUntil(c, e.uid)) m.set(e.uid, 'club');
    return m;
}
// Couleurs : mémorisées sur l'appareil avec la date de fin du Club ; assets/theme.js les applique avant l'affichage.
function storeAccent(accent, uid, until) {
    try {
        if (!accent || accent === 'none' || !until) localStorage.removeItem(ACCENT_KEY);
        else localStorage.setItem(ACCENT_KEY, JSON.stringify({ a: accent, uid, until }));
    } catch (e) { /* stockage indisponible */ }
    if (accent && accent !== 'none' && until) document.documentElement.dataset.accent = accent;
    else delete document.documentElement.dataset.accent;
}
function storedAccent() {
    try { return JSON.parse(localStorage.getItem(ACCENT_KEY) || 'null') || {}; } catch (e) { return {}; }
}

/** Section « Club » de Mon compte : avantages + couleurs pour les membres, présentation discrète sinon. */
export async function mountClub(el, uid, l = lang()) {
    if (!el || !uid) return;
    const t = supportText(l);
    const until = clubUntil(await siteConfig(), uid);
    const mine = storedAccent();
    if (!until) {
        // Plus (ou pas) membre : les couleurs du Club de cet appareil sont retirées
        if (mine.a) storeAccent('none');
        el.innerHTML = `<div class="club-box">
            <p class="club-title">${esc(t.clubTitle)}</p>
            <p class="club-text">${esc(t.clubPitch)}</p>
            <ul class="club-perks">${t.clubPerks.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
            <a class="club-join" href="${KOFI_URL}/tiers" target="_blank" rel="noopener">${esc(t.clubJoin)}</a>
            <p class="club-hint">${esc(t.clubJoinHint)}</p>
        </div>`;
        return;
    }
    const date = new Intl.DateTimeFormat(LOCALES[l] || 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(until + 'T12:00:00'));
    const current = mine.uid === uid && ACCENTS.includes(mine.a) ? mine.a : 'none';
    if (current !== 'none') storeAccent(current, uid, until);   // date de fin tenue à jour
    el.innerHTML = `<div class="club-box member">
        <p class="club-title">${esc(t.clubTitle)} ${supporterBadge(l, true)}</p>
        <p class="club-text">${esc(fill(t.clubMember, { d: date }))}</p>
        <p class="club-label" id="club-colors-label">${esc(t.clubColors)}</p>
        <div class="club-accents" role="radiogroup" aria-labelledby="club-colors-label">
            ${ACCENTS.map(a => `<button type="button" role="radio" class="club-accent" data-accent-pick="${a}" aria-checked="${a === current}">
                <span class="club-swatch" data-swatch="${a}" aria-hidden="true"></span>${esc((t.accents || {})[a] || a)}</button>`).join('')}
        </div>
    </div>`;
    el.querySelector('.club-accents').addEventListener('click', (e) => {
        const b = e.target.closest('[data-accent-pick]');
        if (!b) return;
        storeAccent(b.dataset.accentPick, uid, until);
        el.querySelectorAll('[data-accent-pick]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    });
}

// ---------------------------------------------------------------- objectif du mois
// Total = dons du mois en cours (collection « donations », lecture publique), objectif et raison = site_config.goal.
let goalPromise = null;
export function monthGoal(now = new Date()) {
    if (goalPromise) return goalPromise;
    goalPromise = siteConfig().then(async (c) => {
        const g = c.goal;
        if (!g || !g.on || !(Number(g.target) > 0)) return null;
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        let raised = 0;
        try {
            const res = await fetch(PROJECT + ':runQuery', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ structuredQuery: {
                    from: [{ collectionId: 'donations' }],
                    where: { fieldFilter: { field: { fieldPath: 'date' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: start.toISOString() } } },
                    select: { fields: [{ fieldPath: 'amount' }] }
                } })
            });
            const rows = res.ok ? await res.json() : [];
            for (const r of rows) {
                const a = r.document && r.document.fields && r.document.fields.amount;
                raised += Number(a && (a.integerValue ?? a.doubleValue)) || 0;
            }
        } catch (e) { /* hors ligne : jauge à 0 */ }
        const target = Number(g.target);
        return { raised, target, pct: Math.min(100, Math.round(raised / target * 100)), fr: g.fr || '', en: g.en || '', month: now };
    }).catch(() => null);
    return goalPromise;
}
// Montants : euros (le site encaisse en euros sur Ko-fi), affichés sans décimales inutiles
const money = (n, l) => new Intl.NumberFormat(LOCALES[l] || 'fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
export function goalHtml(goal, l = lang(), opts = {}) {
    if (!goal) return '';
    const t = supportText(l);
    const month = new Intl.DateTimeFormat(LOCALES[l] || 'fr-FR', { month: 'long' }).format(goal.month);
    const why = l === 'fr' ? goal.fr : (goal.en || goal.fr);
    const done = goal.raised >= goal.target;
    return `<div class="kofi-goal${opts.compact ? ' compact' : ''}">
        <div class="kofi-goal-head"><span class="kofi-goal-title">${esc(fill(t.goalOf, { m: month }))}</span>
            <span class="kofi-goal-num"><b>${esc(money(goal.raised, l))}</b> / ${esc(money(goal.target, l))}</span></div>
        <div class="kofi-goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${goal.pct}" aria-label="${esc(fill(t.goalOf, { m: month }))}"><span style="width:${goal.pct}%"></span></div>
        ${done ? `<div class="kofi-goal-why">${esc(t.goalReached)}</div>` : (why ? `<div class="kofi-goal-why">${esc(why)}</div>` : '')}
    </div>`;
}

// ---------------------------------------------------------------- carte aux paliers
const STEPS = [25, 50, 100, 150, 200, 300];
const PAUSE = 14 * 86400000;
const OWNED = 'Possédé';

// Paliers atteints : 'n50' (nombre de figurines possédées), 's:Nom de série' (série complète, 3 figurines minimum)
export function milestonesOf(items) {
    const series = new Map();
    let owned = 0;
    for (const i of items || []) {
        const own = i.Status === OWNED;
        if (own) owned++;
        if (!i.Serie) continue;
        const s = series.get(i.Serie) || { total: 0, owned: 0 };
        s.total++; if (own) s.owned++;
        series.set(i.Serie, s);
    }
    const done = [...series].filter(([, s]) => s.total >= 3 && s.owned === s.total).map(([n]) => 's:' + n);
    return { owned, list: [...STEPS.filter(n => owned >= n).map(n => 'n' + n), ...done] };
}

// Choisit la carte à montrer (fonction pure, testée) : la série complétée en dernier, sinon le plus haut palier.
export function pickMoment(milestones, memory, now = Date.now()) {
    const seen = new Set(memory.seen || []);
    const fresh = milestones.filter(m => !seen.has(m));
    if (!fresh.length) return null;
    if (memory.last && now - memory.last < PAUSE) return { silent: true, fresh };
    const serie = fresh.filter(m => m.startsWith('s:')).pop();
    const count = fresh.filter(m => m.startsWith('n')).sort((a, b) => Number(b.slice(1)) - Number(a.slice(1)))[0];
    return { show: serie || count, fresh };
}

// Une seule carte par page : appelée au chargement ET après chaque enregistrement, elle ne doit jamais
// s'afficher deux fois (deux appels rapprochés empilaient deux cartes ; fermer l'une révélait l'autre).
let momentLock = false;
export async function supportMoment(items, uid) {
    if (!uid || !items || !items.length || typeof document === 'undefined') return;
    if (momentLock || document.querySelector('.kofi-card')) return;
    const KEY = 'HRN_KOFI_' + uid;
    let mem = {};
    try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return; }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* stockage indisponible */ } };
    const { list } = milestonesOf(items);
    const pick = pickMoment(list, mem);
    if (!pick) return;
    // Paliers notés tout de suite (avant toute attente) : un second appel ne les voit plus comme nouveaux
    mem.seen = [...new Set([...(mem.seen || []), ...pick.fresh])];
    if (pick.silent) { save(); return; }
    momentLock = true;
    mem.last = Date.now();
    save();
    const c = await siteConfig();
    // Option coupée dans l'admin, ou donateur : rien à montrer
    if (c.kofiMoments === false || (Array.isArray(c.supporters) && c.supporters.includes(uid))) return;

    const l = lang(), t = supportText(l);
    const title = pick.show.startsWith('s:') ? fill(t.seriesDone, { s: pick.show.slice(2) }) : fill(t.countDone, { n: pick.show.slice(1) });
    const goal = await monthGoal();
    const card = document.createElement('aside');
    card.className = 'kofi-card';
    card.setAttribute('aria-labelledby', 'kofi-card-title');
    card.innerHTML = `<button type="button" class="kofi-card-x" aria-label="${esc(t.close)}">✕</button>
        <p class="kofi-card-title" id="kofi-card-title">${esc(title)}</p>
        <p class="kofi-card-body">${esc(t.body)}</p>
        ${goalHtml(goal, l, { compact: true })}
        <div class="kofi-card-actions">
            <a class="kofi-card-cta" href="${KOFI_URL}" target="_blank" rel="noopener">${esc(t.cta)}</a>
            <button type="button" class="kofi-card-later">${esc(t.later)}</button>
        </div>`;
    const close = () => { card.classList.add('leaving'); setTimeout(() => card.remove(), 250); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    card.querySelector('.kofi-card-x').addEventListener('click', close);
    card.querySelector('.kofi-card-later').addEventListener('click', close);
    card.querySelector('.kofi-card-cta').addEventListener('click', () => setTimeout(close, 300));
    document.addEventListener('keydown', onKey);
    // Petit délai : la carte arrive après l'affichage de la collection, sans gêner le chargement
    setTimeout(() => document.body.appendChild(card), 1200);
}
