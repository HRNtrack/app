// HRNtrack — fil de la communauté : « Léa a ajouté The Still à sa collection · il y a 5 min ».
// Collection Firestore « feed » : { uid, pseudo, ID, s: 'owned' | 'wish', t: date du serveur }.
//  • Écrit par syncPublicProfile (assets/public-profile.js) : on compare l'ancienne et la nouvelle fiche publique,
//    chaque figurine nouvellement possédée ou recherchée donne une ligne (3 au plus par enregistrement).
//  • Comptes privés : jamais dans le fil (pas de fiche publique ; les règles Firestore refusent l'écriture),
//    et passer en privé ou supprimer son compte efface ses lignes (purgeMyFeed).
//  • Lu sans compte par l'API REST (accueil) ; la page admin efface les lignes de plus de 60 jours.
import { collection, addDoc, serverTimestamp, query, where, getDocs, deleteDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

export const FEED = 'feed';
const MAX_PER_SAVE = 3;
const PROJECT = 'https://firestore.googleapis.com/v1/projects/hrntrack-1cfe3/databases/(default)/documents';

/** Fonction pure : figurines nouvellement possédées ou recherchées entre deux fiches publiques. */
export function feedAdds(oldPub, newPub) {
    if (!oldPub || !newPub) return [];   // création de la fiche (premier enregistrement, import) : rien
    const before = new Map((oldPub.items || []).map(i => [String(i.ID), i.s]));
    return (newPub.items || [])
        .filter(i => (i.s === 'owned' || i.s === 'wish') && before.get(String(i.ID)) !== i.s)
        .map(i => ({ ID: String(i.ID), s: i.s }));
}

/** Ajoute au fil les nouveautés d'un membre public (silencieux en cas d'échec). */
export async function postFeed(db, uid, oldPub, newPub) {
    const adds = feedAdds(oldPub, newPub);
    // Plus de 10 changements d'un coup = import ou remise en ordre : on n'inonde pas le fil
    if (!adds.length || adds.length > 10) return 0;
    // Pas deux fois la même ligne en 24 h (coché, décoché, recoché…)
    const KEY = 'HRN_FEED_SENT';
    let sent = {};
    try { sent = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* stockage indisponible */ }
    const now = Date.now();
    for (const k in sent) if (now - sent[k] > 86400000) delete sent[k];
    let n = 0;
    for (const a of adds) {
        if (n >= MAX_PER_SAVE) break;
        const k = uid + ':' + a.ID + ':' + a.s;
        if (sent[k]) continue;
        try {
            await addDoc(collection(db, FEED), { uid, pseudo: String(newPub.pseudo || '').slice(0, 40), ID: a.ID.slice(0, 40), s: a.s, t: serverTimestamp() });
            sent[k] = now; n++;
        } catch (e) { console.warn('Fil : ligne non ajoutée', e.code || e.message); break; }
    }
    try { localStorage.setItem(KEY, JSON.stringify(sent)); } catch (e) { /* stockage indisponible */ }
    return n;
}

/** Efface toutes les lignes d'un membre (collection passée en privé, compte supprimé). */
export async function purgeMyFeed(db, uid) {
    try {
        const snap = await getDocs(query(collection(db, FEED), where('uid', '==', uid)));
        await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
        return snap.size;
    } catch (e) { console.warn('Fil : lignes non effacées', e.code || e.message); return 0; }
}

/** Dernières lignes du fil, sans compte (API REST). Gardé 2 min par session. */
export async function loadFeed(limit = 30) {
    const KEY = 'HRN_FEED';
    try {
        const c = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        if (c && Date.now() - c.at < 120000 && c.limit >= limit) return c.rows.slice(0, limit);
    } catch (e) { /* stockage indisponible */ }
    const res = await fetch(PROJECT + ':runQuery', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: FEED }], orderBy: [{ field: { fieldPath: 't' }, direction: 'DESCENDING' }], limit } })
    });
    if (!res.ok) throw new Error('feed ' + res.status);
    const rows = (await res.json()).filter(r => r.document).map(r => {
        const f = r.document.fields || {};
        const str = (k) => (f[k] && f[k].stringValue) || '';
        return { uid: str('uid'), pseudo: str('pseudo'), ID: str('ID'), s: str('s'), t: (f.t && f.t.timestampValue) || '' };
    });
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), limit, rows })); } catch (e) { /* stockage indisponible */ }
    return rows;
}

// ---------------------------------------------------------------- affichage
const TEXT = {
    fr: { owned: 'a ajouté {f} à sa collection', wish: 'cherche {f}', someone: 'Un collectionneur', title: 'En direct de la communauté',
          desc: 'Les dernières figurines ajoutées par les collectionneurs (collections publiques seulement).', more: 'Voir plus', empty: 'Rien pour l\'instant : ajoutez une figurine pour lancer le fil !', see: 'Voir la collection de {p}',
          verbOwned: 'a ajouté à sa collection', verbWish: 'cherche', tagOwned: '✓ Collection', tagWish: '♥ Wishlist' },
    en: { owned: 'added {f} to their collection', wish: 'is looking for {f}', someone: 'A collector', title: 'Live from the community',
          desc: 'The latest figures added by collectors (public collections only).', more: 'See more', empty: 'Nothing yet: add a figure to get the feed going!', see: 'See {p}\'s collection',
          verbOwned: 'added to their collection', verbWish: 'is looking for', tagOwned: '✓ Collection', tagWish: '♥ Wishlist' }
};
const LOCALES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', zh: 'zh-CN' };
export function feedText(l) {
    if (TEXT[l]) return TEXT[l];
    const pack = globalThis.HRN_PACK && globalThis.HRN_PACK.modules && globalThis.HRN_PACK.modules.feed;
    return { ...TEXT.en, ...(pack || {}) };
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function ago(iso, l, now = Date.now()) {
    const d = (new Date(iso).getTime() - now) / 1000;
    if (!Number.isFinite(d)) return '';
    const rtf = new Intl.RelativeTimeFormat(LOCALES[l] || 'fr-FR', { numeric: 'auto' });
    const a = Math.abs(d);
    if (a < 60) return rtf.format(Math.round(d), 'second');
    if (a < 3600) return rtf.format(Math.round(d / 60), 'minute');
    if (a < 86400) return rtf.format(Math.round(d / 3600), 'hour');
    return rtf.format(Math.round(d / 86400), 'day');
}

/**
 * Lignes du fil en HTML. catalog : Map ID → figurine (data.js) ; hrefOf(ID) → adresse de la fiche figurine.
 * Les noms et photos viennent toujours du catalogue (jamais du document), le pseudo est échappé.
 */
export function feedHtml(rows, catalog, hrefOf, l, now = Date.now(), opts = {}) {
    const t = feedText(l);
    let lastDay = '';
    return rows.map(r => {
        const b = catalog.get(r.ID);
        if (!b || (r.s !== 'owned' && r.s !== 'wish') || !/^[A-Za-z0-9_-]{6,128}$/.test(r.uid)) return '';
        const who = r.pseudo || t.someone, href = esc(hrefOf(r.ID)), share = 'share.html?uid=' + encodeURIComponent(r.uid);
        let head = '';
        if (opts.days) {
            const d = dayLabel(r.t, l, now);
            if (d && d !== lastDay) { lastDay = d; head = `<li class="feed-day">${esc(d)}</li>`; }
        }
        return head + `<li class="feed-row feed-${r.s}">
            <a class="feed-avatar" href="${share}" style="--h:${hue(who)}" tabindex="-1" aria-hidden="true">${esc(initial(who))}</a>
            <div class="feed-txt">
                <p class="feed-line"><a class="feed-who" href="${share}" title="${esc(t.see.replace('{p}', who))}">${esc(who)}</a> ${esc(r.s === 'owned' ? t.verbOwned : t.verbWish)}</p>
                <a class="feed-fig" href="${href}">${esc(b.Name)}</a>
                <p class="feed-meta"><span class="feed-tag">${esc(r.s === 'owned' ? t.tagOwned : t.tagWish)}</span><span>${esc(b.Serie)}</span><time datetime="${esc(r.t)}">${esc(ago(r.t, l, now))}</time></p>
            </div>
            <a class="feed-photo" href="${href}" tabindex="-1" aria-hidden="true"><img src="${esc(b.Image)}" alt="" width="72" height="72" loading="lazy" decoding="async"></a>
        </li>`;
    }).join('');
}

// Pastille : initiale du pseudo, teinte stable tirée du pseudo
const initial = (s) => ([...String(s).trim()][0] || '?').toUpperCase();
function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) % 360; return h; }
// « Aujourd'hui », « Hier », puis « Mardi 2 décembre »
function dayLabel(iso, l, now) {
    const d = new Date(iso); if (!Number.isFinite(d.getTime())) return '';
    const loc = LOCALES[l] || 'fr-FR', a = new Date(now); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    const diff = Math.round((b - a) / 86400000);
    const txt = diff >= -1 && diff <= 0 ? new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }).format(diff, 'day')
        : d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
    return txt.charAt(0).toLocaleUpperCase(loc) + txt.slice(1);
}
