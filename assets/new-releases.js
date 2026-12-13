// HRNtrack — sections de la page Nouveautés.
// Réglées dans Admin → Catalogue → « Page Nouveautés » et enregistrées dans market_prices/new_releases
// (lecture publique, écriture admin). Tant que rien n'est enregistré, la page utilise DEFAULT_SECTIONS.
// Une figurine dont l'ID n'est pas encore dans data.js est simplement cachée : elle apparaît dès que sa ligne est collée.

export const RELEASES_DOC = ['market_prices', 'new_releases'];

export const DEFAULT_TAG = { fr: 'NOUVEAU', en: 'NEW' };

export const DEFAULT_SECTIONS = [
    { title: { fr: 'Hirono × Casa Batlló (200 %)', en: 'Hirono × Casa Batlló (200%)' }, tag: { ...DEFAULT_TAG }, ids: ['SPE-CAS'] },
    { title: { fr: 'Série Between Places', en: 'Between Places Series' }, tag: { ...DEFAULT_TAG },
        ids: ['BETP-AUS', 'BETP-WIN', 'BETP-BLT', 'BETP-DEE', 'BETP-VER', 'BETP-PEA', 'BETP-STI'] },
    { title: { fr: 'Between Places Mini Bag', en: 'Between Places Mini Bag' }, tag: { ...DEFAULT_TAG },
        ids: ['BEMB-VER', 'BEMB-WIN', 'BEMB-DEE', 'BEMB-BLT', 'BEMB-AUS', 'BEMB-PEA', 'BEMB-STI'] },
    { title: { fr: 'Between Places Scented Sachet', en: 'Between Places Scented Sachet' }, tag: { ...DEFAULT_TAG },
        ids: ['BESS-WIN', 'BESS-DEE', 'BESS-PEA', 'BESS-AUS', 'BESS-BLT', 'BESS-VER', 'BESS-STI'] }
];

export const MAX_SECTIONS = 12;

const str = (v, n) => String(v ?? '').trim().slice(0, n);

// Remet en forme ce qui vient de Firestore (ou de l'admin) ; null si ce n'est pas une liste
export function cleanSections(list) {
    if (!Array.isArray(list)) return null;
    return list.slice(0, MAX_SECTIONS).map(s => {
        const title = { fr: str(s?.title?.fr, 80), en: str(s?.title?.en, 80) };
        const tag = { fr: str(s?.tag?.fr, 20), en: str(s?.tag?.en, 20) };
        const ids = [...new Set((Array.isArray(s?.ids) ? s.ids : []).map(i => str(i, 30)).filter(Boolean))].slice(0, 60);
        return { title, tag, ids };
    }).filter(s => (s.title.fr || s.title.en) && s.ids.length);
}
