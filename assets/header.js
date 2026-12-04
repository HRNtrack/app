// HRNtrack — en-tête commun (barre de navigation + tiroir mobile).
// Utilisation, juste après <body> :
//   <script src="assets/header.js" data-active="dashboard"></script>
// Options : data-active = page à souligner (index, dashboard, statistiques, donateurs, contact)
//           data-auth-label = clé de traduction du bouton compte (par défaut "authLogin")
// Le script est synchrone : le menu existe déjà quand les scripts de la page s'exécutent.
(function () {
    const script = document.currentScript;
    const active = script.dataset.active || '';
    const authLabelKey = script.dataset.authLabel || 'authLogin';
    const authLabel = authLabelKey === 'navAccount' ? 'Mon Compte' : 'Connexion';

    const links = [
        { page: 'index', key: 'navHome', label: 'Accueil' },
        { page: 'dashboard', key: 'navCollection', label: 'Collection' },
        { page: 'statistiques', key: 'navStats', label: 'Stats' },
        { page: 'communaute', key: 'navCommunity', label: 'Communauté' },
        { page: 'contact', key: 'navContact', label: 'Contact' }
    ];
    // Le fil, les Échanges et le Marché sont les 3 onglets de la page Communauté
    const activeNav = ['echanges', 'marche'].includes(active) ? 'communaute' : active;
    const navLinks = links.map(l =>
        `<a href="${l.page}.html" class="nav-link${l.page === activeNav ? ' active' : ''}"><span data-t="${l.key}">${l.label}</span></a>`
    ).join('\n');

    // Choix de la langue : une liste (5 langues) ; le choix recharge la page (assets/site.js → setSiteLanguage)
    const currentLang = (function () { try { return localStorage.getItem('HRN_LANG') || 'fr'; } catch (e) { return 'fr'; } })();
    const langToggle = (suffix) => `
            <select class="lang-select" id="lang-select${suffix}" aria-label="Langue / Language / Idioma / Sprache / 语言" onchange="window.setSiteLanguage(this.value)">
                <option value="fr">FR</option><option value="en">EN</option><option value="es">ES</option><option value="de">DE</option><option value="zh">中文</option>
            </select>`.replace('id="lang-select"', 'id="lang-select' + suffix + '"').replace('value="' + currentLang + '"', 'value="' + currentLang + '" selected');

    // ☕ Un café : mène à la page Donateurs (objectif du mois, mur des donateurs, bouton Ko-fi).
    // Barre du haut : petite icône discrète, comme la recherche et le thème. Menu mobile : bouton texte.
    const coffeeIcon = `
        <a href="donateurs.html" class="theme-toggle nav-coffee-icon${active === 'donateurs' ? ' active' : ''}"${active === 'donateurs' ? ' aria-current="page"' : ''} aria-label="Soutenir HRNtrack / Support HRNtrack" title="Un café ? ☕ / Buy me a coffee ☕">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z"></path><path d="M16 9h1.5a2.5 2.5 0 0 1 0 5H16"></path><path d="M8 2.5c-.6.8-.6 1.7 0 2.5M12 2.5c-.6.8-.6 1.7 0 2.5"></path><path d="M3 21h14"></path></svg>
        </a>`;
    const supportLink = `
        <a href="donateurs.html" class="btn-auth-trigger nav-coffee${active === 'donateurs' ? ' active' : ''}"${active === 'donateurs' ? ' aria-current="page"' : ''} style="text-decoration:none;">
            <span class="nav-coffee-cup" aria-hidden="true">☕</span><span class="nav-coffee-txt" data-t="navSupport">Un café</span>
        </a>`;

    // Bouton clair / sombre (géré par assets/theme.js) : lune en mode clair, soleil en mode sombre
    const themeToggle = `
        <button type="button" class="theme-toggle" onclick="window.toggleTheme && window.toggleTheme()" aria-label="Mode sombre / Dark mode">
            <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
            <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg>
        </button>`;

    // Recherche globale (Ctrl + K) : la fenêtre est créée par assets/site.js
    const searchButton = `
        <button type="button" class="theme-toggle search-trigger" onclick="window.openGlobalSearch && window.openGlobalSearch()" aria-label="Rechercher une figurine (Ctrl + K)" title="Rechercher une figurine (Ctrl + K)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>
        </button>`;

    // Lien « Aller au contenu » (clavier, lecteur d'écran) : il n'apparaît qu'au premier Tab.
    // Cible : <main id="main">, sinon le premier <main> ou titre <h1> de la page.
    window.hrnSkipToContent = function (e) {
        const target = document.getElementById('main') || document.querySelector('main, #main-container, h1');
        if (!target) return true;
        e.preventDefault();
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus();
        target.scrollIntoView({ block: 'start' });
        return false;
    };
    script.insertAdjacentHTML('beforebegin', `
    <a class="skip-link" href="#main" data-t="skipLink" onclick="return window.hrnSkipToContent(event)">Aller au contenu</a>
    <nav class="top-nav" aria-label="Navigation principale">
        <div class="nav-logo-group">
            <a href="index.html" aria-label="HRNtrack Accueil" style="text-decoration:none; display:flex; align-items:center;">
                <img src="assets/img/logo-blanc.png" class="site-logo" alt="HRNtrack Logo" width="400" height="400">
            </a>
        </div>

        <div class="nav-center">
            ${navLinks}
        </div>

        <div class="nav-right">
            ${coffeeIcon}
            ${searchButton}
            ${themeToggle}
            ${langToggle('')}
            <button id="auth-trigger" class="btn-auth-trigger" onclick="window.toggleAuthModal()">
                <span id="auth-status-text" data-t="${authLabelKey}">${authLabel}</span>
            </button>
        </div>

        <button type="button" class="mobile-menu-btn" onclick="window.toggleMobileMenu()" aria-label="Menu" aria-controls="mobile-drawer" aria-expanded="false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
        </button>
    </nav>

    <div class="mobile-drawer" id="mobile-drawer">
        ${navLinks}
        <div class="mobile-actions">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.82rem; font-weight:600; text-transform:uppercase; color:var(--color-text-sub);">Langue / Language</span>
                ${langToggle('-mob')}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.82rem; font-weight:600; text-transform:uppercase; color:var(--color-text-sub);">Thème / Theme</span>
                ${themeToggle}
            </div>
            <button type="button" class="btn-auth-trigger" onclick="window.toggleMobileMenu(false); window.openGlobalSearch && window.openGlobalSearch();"><span data-t="searchOpen">🔎 Rechercher une figurine</span></button>
            ${supportLink}
            <button type="button" class="btn-auth-trigger pwa-install" hidden onclick="window.installApp(); window.toggleMobileMenu();">
                <span data-t="installApp">📲 Installer l'appli</span>
            </button>
            <button id="auth-trigger-mob" class="btn-auth-trigger" onclick="window.toggleAuthModal(); window.toggleMobileMenu();">
                <span id="auth-status-text-mob" data-t="${authLabelKey}">${authLabel}</span>
            </button>
        </div>
    </div>`);
})();
