/* ============================================================
   SHELL.JS — page unique « Android Auto » : écrans, barre du bas,
   lecteur média persistant, mini-guidage, fenêtre des raccourcis.
   Chargé en dernier (après main.js, justgo.js, media.js).
   ============================================================ */
(() => {
    const ECRANS = ['home', 'nav', 'media', 'maison'];
    const $ = (id) => document.getElementById(id);
    let courant = 'home';

    function allerA(nom) {
        if (!ECRANS.includes(nom)) nom = 'home';
        courant = nom;
        document.body.dataset.screen = nom;
        ECRANS.forEach((e) => {
            const on = e === nom, s = $('screen-' + e), t = document.querySelector(`.tab[data-tab="${e}"]`);
            s.classList.toggle('active', on);
            if (on) s.removeAttribute('inert'); else s.setAttribute('inert', '');
            if (t) { t.classList.toggle('active', on); if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); }
        });
        history.replaceState(null, '', '#' + nom);
        if (nom === 'nav' && typeof map !== 'undefined' && map) setTimeout(() => map.resize(), 50);
        syncDock(); majMini();
    }
    window.allerA = allerA;

    // Le lecteur (iframes radio / Spotify) ne bouge jamais dans le DOM : on déplace seulement son cadre,
    // pour que la musique continue d'un écran à l'autre.
    function syncDock() {
        const d = $('dock-media'); if (!d) return;
        const slot = courant === 'media' ? $('slot-media')
            : (courant === 'nav' && document.body.classList.contains('dock-open') ? $('slot-nav') : null);
        if (!slot) { d.style.visibility = 'hidden'; d.style.pointerEvents = 'none'; return; }
        const r = slot.getBoundingClientRect();
        Object.assign(d.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', visibility: 'visible', pointerEvents: 'auto' });
    }
    const ro = new ResizeObserver(syncDock);
    ['slot-nav', 'slot-media', 'stage'].forEach((id) => $(id) && ro.observe($(id)));
    window.addEventListener('resize', syncDock);

    // Mini-guidage : la prochaine manœuvre reste visible hors de l'écran Navigation
    function majMini() {
        const b = $('nav-banner'), m = $('mini-nav');
        const actif = !!b && !b.classList.contains('hidden');
        m.classList.toggle('hidden', !(actif && courant !== 'nav'));
        if (actif) {
            $('mini-arrow').textContent = $('nav-arrow').textContent;
            $('mini-dist').textContent = $('nav-dist').textContent;
            $('mini-text').textContent = $('nav-text').textContent;
        }
    }
    setInterval(majMini, 1000);
    $('mini-nav').addEventListener('click', () => allerA('nav'));

    // Boutons (barre du bas + tuiles d'accueil)
    document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => allerA(b.dataset.go)));
    document.querySelectorAll('[data-fav]').forEach((b) => b.addEventListener('click', () => {
        allerA('nav'); naviguerVersFavori(b.dataset.fav);
    }));
    ['domicile', 'travail'].forEach((t) => {
        const n = localStorage.getItem(`fav_${t}_name`), el = $('home-fav-' + t);
        if (n && el) el.textContent = n;
    });

    // Raccourcis : ouverts dans une fenêtre intégrée au site
    document.addEventListener('click', (e) => {
        const a = e.target.closest('#shortcuts-grid a, #multimedia-grid a');
        if (!a || a.getAttribute('href') === '#') return;
        e.preventDefault();
        $('viewer-title').textContent = (a.querySelector('span') || {}).textContent || a.hostname;
        $('viewer-open').href = a.href;
        $('viewer-frame').src = a.href;
        $('viewer').classList.remove('hidden');
    });
    $('viewer-close').addEventListener('click', () => { $('viewer-frame').src = 'about:blank'; $('viewer').classList.add('hidden'); });

    allerA(location.hash.slice(1) || 'home');
    window.addEventListener('hashchange', () => allerA(location.hash.slice(1)));
})();
