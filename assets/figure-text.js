// HRNtrack — textes des fiches figurines (fr / en). Partagés par le générateur (texte vu par Google, en français)
// et par la page (assets/figure-page.js). es / de / zh : assets/lang/*.js → pages.figurine.
export const FIG_TEXT = {
    fr: {
        mineTitle: "Ma collection", stNone: "Pas à moi", stOwned: "Je l'ai", stWish: "Je la cherche", stLegend: "Statut",
        lblQty: "Quantité", lblCondition: "État", condUnknown: "Inconnu", condMint: "Neuf", condGood: "Bon", condFair: "Moyen", condDamaged: "Abîmé",
        lblPrice: "Prix payé", lblCurrency: "Devise", lblDate: "Date d'achat", lblPriority: "Priorité",
        prioNone: "Sans priorité", prioHigh: "🔴 Haute", prioMedium: "🟠 Moyenne", prioLow: "🟡 Basse",
        lblNotes: "Notes", notesPh: "Où l'avez-vous trouvée ? Un détail ?", btnSaveMine: "Enregistrer", saving: "Enregistrement…",
        saved: "Enregistré dans votre collection ✓", saveErr: "Impossible d'enregistrer pour le moment. Réessayez.",
        openInCollection: "Voir dans ma collection", addedOn: "Ajoutée à votre collection le {d}.",
        mineOwned: "dans votre collection", mineWish: "dans votre wishlist",
        crumbHome: "Accueil", crumbMarket: "Marché", crumbCollection: "Collection", crumbsAria: "Fil d'Ariane",
        seriesOpen: "Voir la série dans ma collection →", secretSr: "Secrète :",
        tagSecret: "★ Secrète", tagSerie: "Série", tagSpecial: "Édition spéciale", tagAccessory: "Accessoire",
        coteLabel: "Cote actuelle", coteNone: "Pas encore de cote",
        coteHint: "Prix médian payé par les collectionneurs HRNtrack, en euros.",
        trend: "{s}{n} % sur {m} mois",
        ownedBy: "Possédée par {p} % des collectionneurs", wantedBy: "Recherchée par {p} % des collectionneurs",
        rarityNone: "La rareté de cette figurine n'est pas encore connue.",
        btnAdd: "Ajouter à ma collection", btnTrade: "Trouver un échange", btnShare: "Partager",
        copied: "Lien copié !", copyPrompt: "Copiez ce lien :",
        histTitle: "Évolution de la cote", histSub: "6 derniers mois",
        histNone: "Pas encore assez d'achats datés pour tracer l'évolution de cette figurine.",
        seriesTitle: "Toute la série", seriesSum: "{n} figurines · {k} secrète(s)", seriesAvg: "Cote moyenne : {c}",
        noCote: "pas de cote", prev: "Précédente", next: "Suivante",
        aboutTitle: "À propos",
        aboutSerie: "{name} est une figurine Hirono{secret} de la série {serie}, éditée par POP MART. La série compte {n} figurines, dont {k} secrète(s). Avec HRNtrack, ajoutez-la à votre collection ou à votre wishlist, suivez sa cote calculée par la communauté et trouvez des collectionneurs pour l'échanger.",
        aboutSpecial: "{name} est une édition Hirono de la catégorie {serie}{secret}, éditée par POP MART. Avec HRNtrack, ajoutez-la à votre collection ou à votre wishlist, suivez sa cote calculée par la communauté et trouvez des collectionneurs pour l'échanger.",
        secretWord: " secrète", secretSpecial: " (version secrète)",
        method: "Cote : prix médian payé par les collectionneurs HRNtrack qui ont renseigné un prix, hors valeurs aberrantes, converti en euros. Rareté : part des collectionneurs HRNtrack qui possèdent ou recherchent la figurine. Aucune donnée personnelle n'est publiée.",
        // Pages de série (/serie/*.html)
        crumbSeries: "Séries", seriePageOpen: "Toute la série sur une page →",
        setCoteLabel: "Cote de la série complète", setCoteHint: "Somme des cotes des {n} figurines.", setCoteMissing: "{m} figurine(s) sans cote : non comptée(s).",
        progressTitle: "Ma progression", progressText: "{o} / {n} figurines", progressDone: "Série complète ! 🎉", progressLeft: "Il vous en manque {m}.",
        progressLogin: "Connectez-vous pour cocher vos figurines et suivre votre progression.", btnLoginShort: "Se connecter",
        btnOwnAll: "✓ Je les ai toutes", ownAllConfirm: "Marquer les {m} figurine(s) manquante(s) comme possédée(s) ?",
        quickOwn: "Je l'ai", quickWish: "Je la cherche", quickAria: "{name} : {act}", quickSaved: "Enregistré ✓",
        figListTitle: "Les figurines",
        serieAbout: "La série {serie} est une série de figurines Hirono éditée par POP MART. Elle compte {n} figurines, dont {k} secrète(s) : {names}. Avec HRNtrack, cochez celles que vous avez, ajoutez les autres à votre wishlist et suivez la cote de chacune.",
        specialAbout: "{serie} regroupe {n} éditions Hirono de POP MART, dont {k} secrète(s). Avec HRNtrack, cochez celles que vous avez, ajoutez les autres à votre wishlist et suivez la cote de chacune.",
        allSeriesTitle: "Toutes les séries Hirono", allSeriesIntro: "{s} séries et éditions, {n} figurines au catalogue. Choisissez une série pour voir toutes ses figurines, leur cote et cocher celles que vous avez.",
        groupSerie: "Séries", groupSpecial: "Éditions spéciales et limitées", groupAccessory: "Accessoires",
        cardCount: "{n} figurines", cardSecrets: "{k} secrète(s)"
    },
    en: {
        mineTitle: "My collection", stNone: "Not mine", stOwned: "I have it", stWish: "I want it", stLegend: "Status",
        lblQty: "Quantity", lblCondition: "Condition", condUnknown: "Unknown", condMint: "Mint", condGood: "Good", condFair: "Fair", condDamaged: "Damaged",
        lblPrice: "Price paid", lblCurrency: "Currency", lblDate: "Purchase date", lblPriority: "Priority",
        prioNone: "No priority", prioHigh: "🔴 High", prioMedium: "🟠 Medium", prioLow: "🟡 Low",
        lblNotes: "Notes", notesPh: "Where did you find it? Any detail?", btnSaveMine: "Save", saving: "Saving…",
        saved: "Saved to your collection ✓", saveErr: "Couldn't save right now. Please try again.",
        openInCollection: "Open in my collection", addedOn: "Added to your collection on {d}.",
        mineOwned: "in your collection", mineWish: "in your wishlist",
        crumbHome: "Home", crumbMarket: "Market", crumbCollection: "Collection", crumbsAria: "Breadcrumb",
        seriesOpen: "See the series in my collection →", secretSr: "Secret:",
        tagSecret: "★ Secret", tagSerie: "Series", tagSpecial: "Special edition", tagAccessory: "Accessory",
        coteLabel: "Current value", coteNone: "No value yet",
        coteHint: "Median price paid by HRNtrack collectors, in US dollars at today's rate.",
        trend: "{s}{n}% over {m} months",
        ownedBy: "Owned by {p}% of collectors", wantedBy: "Wanted by {p}% of collectors",
        rarityNone: "This figure's rarity isn't known yet.",
        btnAdd: "Add to my collection", btnTrade: "Find a trade", btnShare: "Share",
        copied: "Link copied!", copyPrompt: "Copy this link:",
        histTitle: "Value over time", histSub: "last 6 months",
        histNone: "Not enough dated purchases yet to chart this figure.",
        seriesTitle: "The whole series", seriesSum: "{n} figures · {k} secret(s)", seriesAvg: "Average value: {c}",
        noCote: "no value", prev: "Previous", next: "Next",
        aboutTitle: "About",
        aboutSerie: "{name} is a{secret} Hirono figure from the {serie} series by POP MART. The series has {n} figures, including {k} secret(s). With HRNtrack, add it to your collection or wishlist, follow its community market value and find collectors to trade with.",
        aboutSpecial: "{name} is a Hirono edition from the {serie} category{secret}, by POP MART. With HRNtrack, add it to your collection or wishlist, follow its community market value and find collectors to trade with.",
        secretWord: " secret", secretSpecial: " (secret version)",
        method: "Value: median price paid by HRNtrack collectors who entered a price, outliers excluded, converted to US dollars. Rarity: share of HRNtrack collectors who own or want the figure. No personal data is published.",
        crumbSeries: "Series", seriePageOpen: "The whole series on one page →",
        setCoteLabel: "Full set value", setCoteHint: "Sum of the values of the {n} figures.", setCoteMissing: "{m} figure(s) without a value: not counted.",
        progressTitle: "My progress", progressText: "{o} / {n} figures", progressDone: "Set complete! 🎉", progressLeft: "{m} to go.",
        progressLogin: "Sign in to tick your figures and follow your progress.", btnLoginShort: "Sign in",
        btnOwnAll: "✓ I have them all", ownAllConfirm: "Mark the {m} missing figure(s) as owned?",
        quickOwn: "I have it", quickWish: "I want it", quickAria: "{name}: {act}", quickSaved: "Saved ✓",
        figListTitle: "The figures",
        serieAbout: "{serie} is a Hirono figure series by POP MART. It has {n} figures, including {k} secret(s): {names}. With HRNtrack, tick the ones you have, add the others to your wishlist and follow the value of each one.",
        specialAbout: "{serie} brings together {n} Hirono editions by POP MART, including {k} secret(s). With HRNtrack, tick the ones you have, add the others to your wishlist and follow the value of each one.",
        allSeriesTitle: "All Hirono series", allSeriesIntro: "{s} series and editions, {n} figures in the catalog. Pick a series to see all its figures, their value and tick the ones you have.",
        groupSerie: "Series", groupSpecial: "Special and limited editions", groupAccessory: "Accessories",
        cardCount: "{n} figures", cardSecrets: "{k} secret(s)"
    }
};

/** Type d'une figurine : vraie série, édition spéciale / limitée, ou accessoire */
export function figureKind(serie) {
    if (/^accessor/i.test(serie)) return 'accessory';
    if (/^(special|limited)\b/i.test(serie)) return 'special';
    return 'serie';
}

/** Remplit un modèle « {clé} » */
export const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** Paragraphe « À propos » d'une page de série */
export function serieAboutText(T, { serie, list }) {
    const isS = (f) => String(f['Secret Rare']).toLowerCase() === 'yes';
    const k = list.filter(isS).length;
    if (figureKind(serie) !== 'serie') return fill(T.specialAbout, { serie, n: list.length, k });
    return fill(T.serieAbout, { serie, n: list.length, k, names: list.map(f => f.Name + (isS(f) ? ' (★)' : '')).join(', ') });
}

/** Adresse de la page d'une série (relative à la racine du site) */
export const serieSlug = (serie) => String(serie || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/%/g, ' pct').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'serie';
export const serieHref = (serie) => `serie/${serieSlug(serie)}.html`;

/** Paragraphe « À propos » dans la langue du dictionnaire T */
export function aboutText(T, { name, serie, secret, kind, count, secrets }) {
    if (kind === 'serie') return fill(T.aboutSerie, { name, serie, secret: secret ? T.secretWord : '', n: count, k: secrets });
    return fill(T.aboutSpecial, { name, serie, secret: secret ? T.secretSpecial : '' });
}
