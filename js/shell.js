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


    // Animation d'ouverture : jouée une fois par ouverture, juste après la connexion. Un toucher la passe.
    let introJouee = false;
    function jouerIntro() {
        if (introJouee) return;
        introJouee = true;
        const el = document.createElement('div');
        el.id = 'intro';
        el.innerHTML = '<img class="logo" src="https://cdn-icons-png.flaticon.com/512/3202/3202003.png" alt="">' +
            '<div class="titre">Justin<small>Model 3 Highland</small></div>' +
            '<div class="barre"><i></i></div>' +
            '<div class="modules"><div class="mod"><span>🧭</span>GPS</div><div class="mod"><span>🎵</span>Média</div><div class="mod"><span>🏡</span>Maison</div><div class="mod"><span>🌤️</span>Météo</div></div>';
        document.body.appendChild(el);
        const mods = el.querySelectorAll('.mod'), timers = [];
        const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const fermer = () => {
            timers.forEach(clearTimeout);
            el.classList.add('fin');
            setTimeout(() => el.remove(), 600);
        };
        el.addEventListener('click', fermer);
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('go')));
        mods.forEach((m, i) => timers.push(setTimeout(() => m.classList.add('on'), (reduit ? 0 : 600 + i * 450))));
        timers.push(setTimeout(fermer, reduit ? 400 : 2700));
    }
    const verrou = $('site-lock-screen');
    if (!verrou && typeof isAdmin !== 'undefined' && isAdmin) jouerIntro();
    else new MutationObserver((muts, obs) => {
        if (!document.getElementById('site-lock-screen') && typeof isAdmin !== 'undefined' && isAdmin) { obs.disconnect(); jouerIntro(); }
    }).observe(document.body, { childList: true });

    allerA(location.hash.slice(1) || 'home');
    window.addEventListener('hashchange', () => allerA(location.hash.slice(1)));
})();
