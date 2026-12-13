// HRNtrack — fabrique les lignes de data.js (admin « Copier la ligne » et tools/popmart-apply.mjs).
// Une ligne finit toujours par une virgule : elle se colle juste au-dessus du repère « COLLE ICI » de data.js.

// ID = PRÉFIXE-CODE, CODE tiré du nom (3 lettres du mot principal, comme HPO-LUN, TAM-BOUND…), unique dans `used`
export function makeId(prefix, name, used) {
    const words = String(name).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)
        .filter(w => w && !['THE', 'A', 'AN', 'OF', 'AND', 'DE', 'LE', 'LA'].includes(w));
    const main = words[0] || 'FIG';
    const tries = [main.slice(0, 3), main.slice(0, 4), main.slice(0, 3) + (words[1] || '').slice(0, 1), main.slice(0, 6)];
    for (const t of tries) if (t.length >= 3 && !used.has(`${prefix}-${t}`)) return `${prefix}-${t}`;
    for (let i = 2; i < 100; i++) if (!used.has(`${prefix}-${main.slice(0, 3)}${i}`)) return `${prefix}-${main.slice(0, 3)}${i}`;
    throw new Error('ID impossible pour ' + name);
}

const q = (s) => JSON.stringify(String(s));

// { id, name, serie, secret } → ligne prête à coller (8 espaces, virgule finale)
export function catalogLine({ id, name, serie, secret }) {
    return `        { "ID": ${q(id)}, "Name": ${q(name)}, "Serie": ${q(serie)}, "Secret Rare": "${secret ? 'Yes' : 'No'}", "Status": "No status", "Image": "https://hrntrack.app/image/${id}.webp" },`;
}

// Ligne du badge d'une nouvelle série (objet seriesBadges, en bas de data.js)
export const badgeLine = (serie, icon = '🧸') => `    ${q(serie)}: ${q(icon)},`;

// Repère de data.js : les nouvelles lignes se collent juste au-dessus
export const PASTE_MARK = '// ↑ COLLE ICI';
