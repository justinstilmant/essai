/* ============================================================
   EXTRAS.JS — mode conduite, alerte de vitesse, jour/nuit auto, veille,
   derniers trajets, météo à destination, parking, alertes + boutons Home Assistant.
   Chargé en dernier (après shell.js).
   ============================================================ */
(() => {
    const $ = (id) => document.getElementById(id);
    const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
    const vitesse = () => (typeof pos !== 'undefined' && pos) ? pos.speed : 0;
    const dire = (t) => { try { if (typeof parler === 'function') parler(t); } catch (e) {} };
    function toast(msg) {
        const t = document.createElement('div');
        t.className = 'fixed left-1/2 -translate-x-1/2 bottom-28 z-[95] px-5 py-3 rounded-2xl bg-gray-900/95 text-white text-sm shadow-2xl';
        t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
    }

    /* ---------- 1. Mode conduite (saisie bloquée en roulant) ---------- */
    let enRoute = false, lent = 0;
    const note = document.createElement('div');
    note.id = 'drive-note';
    note.innerHTML = '<span>🚗 Saisie bloquée en roulant</span><button id="drive-pass" type="button">Je suis passager</button>';
    $('search-wrap') && $('search-wrap').appendChild(note);
    $('drive-pass') && $('drive-pass').addEventListener('click', () => document.body.classList.toggle('passager'));
    setInterval(() => {
        const v = vitesse();
        if (v > 8) { enRoute = true; lent = 0; } else if (enRoute && ++lent >= 10) { enRoute = false; document.body.classList.remove('passager'); }
        document.body.classList.toggle('driving', enRoute);
        const bloque = enRoute && !document.body.classList.contains('passager');
        const inp = $('search-input'); if (inp) inp.readOnly = bloque;
        const hs = $('home-search'); if (hs) hs.readOnly = bloque;
    }, 1000);

    /* ---------- 2. Alerte de vitesse ---------- */
    let dernierAvert = 0;
    setInterval(() => {
        const sg = $('speed-limit-sign'), sp = $('speedometer'); if (!sg || !sp) return;
        const lim = parseInt(($('speed-limit-value') || {}).textContent, 10);
        const visible = getComputedStyle(sg).display !== 'none';
        const over = visible && lim > 0 && Math.round(vitesse()) > lim + 3;
        sp.classList.toggle('over', over);
        if (over && Date.now() - dernierAvert > 60000) { dernierAvert = Date.now(); dire(`Attention, vitesse limitée à ${lim}`); }
    }, 1000);

    /* ---------- 3. Jour / nuit automatique ---------- */
    function nuit(lat, lon, d) {
        const rad = Math.PI / 180, N = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
        const dec = 23.44 * Math.sin(rad * 360 / 365 * (N - 81)), B = rad * 360 / 364 * (N - 81);
        const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
        const c = -Math.tan(lat * rad) * Math.tan(dec * rad); if (c >= 1) return true; if (c <= -1) return false;
        const H = Math.acos(c) / rad, midi = 720 - 4 * lon - eot, m = d.getUTCHours() * 60 + d.getUTCMinutes();
        return m < midi - 4 * H || m > midi + 4 * H;
    }
    const auto = () => localStorage.getItem('theme_auto') !== 'off';
    function majAuto() {
        const b = $('theme-auto'); if (b) b.classList.toggle('ring-2', auto()), b.classList.toggle('ring-blue-500', auto());
        if (!auto()) return;
        const p = (typeof pos !== 'undefined' && pos) ? [pos.lat, pos.lon] : [51.21, 3.22];
        document.documentElement.classList.toggle('dark', nuit(p[0], p[1], new Date()));
        if (typeof majIconeTheme === 'function') majIconeTheme();
    }
    window.basculerAutoTheme = () => { localStorage.setItem('theme_auto', auto() ? 'off' : 'on'); majAuto(); toast(auto() ? 'Jour/nuit automatique activé' : 'Jour/nuit automatique désactivé'); };
    const origToggle = window.toggleDarkMode;
    window.toggleDarkMode = () => { localStorage.setItem('theme_auto', 'off'); origToggle(); majAuto(); };
    (typeof headerReady !== 'undefined' ? headerReady : Promise.resolve()).then(majAuto);
    majAuto(); setInterval(majAuto, 60000);

    /* ---------- 4. Écran toujours allumé ---------- */
    async function veille() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') await navigator.wakeLock.request('screen'); } catch (e) {} }
    document.addEventListener('visibilitychange', veille);
    ['click', 'touchstart'].forEach((ev) => addEventListener(ev, veille, { once: true }));
    veille();

    /* ---------- 5. Derniers trajets + météo à destination ---------- */
    function dessinerRecents() {
        const box = $('recents'); if (!box) return;
        const l = get('trajets_recents', []);
        box.innerHTML = l.length ? '<div class="col-span-2 font-bold text-sm">Derniers trajets</div>' : '';
        l.forEach((t) => {
            const b = document.createElement('button');
            b.className = 'tile col-span-2 flex items-center gap-3 rounded-2xl px-4 py-3 text-left';
            b.innerHTML = '<span class="text-xl">🕘</span><span class="truncate"></span>';
            b.lastChild.textContent = t.nom;
            b.addEventListener('click', () => { allerA('nav'); naviguerVers(t.nom, t.lat, t.lon); });
            box.appendChild(b);
        });
    }
    const colG = document.querySelector('#screen-home .grid > div');
    if (colG) { const r = document.createElement('div'); r.id = 'recents'; r.className = 'col-span-2 grid grid-cols-2 gap-3'; colG.appendChild(r); dessinerRecents(); }
    async function meteoDest(nom, lat, lon) {
        try {
            const r = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m,weather_code`)).json();
            const c = r.current; let chip = $('meteo-dest');
            if (!chip) { chip = document.createElement('div'); chip.id = 'meteo-dest'; chip.className = 'absolute left-4 bottom-36 z-10 max-w-xs rounded-2xl bg-gray-900/90 text-white text-sm px-4 py-2 shadow-2xl'; $('nav-map').appendChild(chip); }
            const em = typeof getWeatherEmoji === 'function' ? getWeatherEmoji(c.weather_code) : '🌤️';
            const gel = c.temperature_2m <= 2;
            chip.textContent = `${em} ${nom.slice(0, 28)} : ${Math.round(c.temperature_2m)}°C · pluie ${c.precipitation} mm · vent ${Math.round(c.wind_speed_10m)} km/h` + (gel ? ' · ⚠️ risque de verglas' : '');
            chip.classList.remove('hidden');
            if (gel) dire('Attention, risque de verglas à destination');
        } catch (e) { console.warn('Météo destination', e); }
    }
    const nvOrig = window.naviguerVers;
    window.naviguerVers = function (nom, lat, lon, recalcul) {
        if (!recalcul) {
            const l = get('trajets_recents', []).filter((t) => t.nom !== nom); l.unshift({ nom, lat, lon });
            localStorage.setItem('trajets_recents', JSON.stringify(l.slice(0, 4))); dessinerRecents(); meteoDest(nom, lat, lon);
        }
        return nvOrig.apply(this, arguments);
    };

    /* ---------- 6. Parking : 🅿️ enregistre, 🚶 y retourne ---------- */
    const rail = $('rail-items');
    if (rail) {
        const mk = (txt, titre, fn) => { const b = document.createElement('button'); b.className = 'rbtn'; b.textContent = txt; b.title = titre; b.addEventListener('click', fn); rail.appendChild(b); };
        mk('🅿️', 'Enregistrer où je suis garé', () => {
            if (typeof pos === 'undefined' || !pos) return toast('Position GPS pas encore disponible');
            localStorage.setItem('parking', JSON.stringify({ lat: pos.lat, lon: pos.lon })); toast('Position de la voiture enregistrée');
        });
        mk('🚶', 'Retourner à la voiture', () => {
            const p = get('parking', null); if (!p) return toast("Aucune position enregistrée : touche d'abord 🅿️");
            naviguerVers('Ma voiture', p.lat, p.lon);
        });
    }

    /* ---------- 7. Home Assistant : alertes + boutons rapides ---------- */
    const baseHA = () => { try { return new URL(localStorage.getItem('ha_url')).origin; } catch (e) { return ''; } };
    const jeton = () => localStorage.getItem('ha_api_token') || '';
    const lignes = (k) => (localStorage.getItem(k) || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => s.split('|').map((x) => x.trim()));
    const barre = document.createElement('button');
    barre.id = 'alert-bar'; barre.className = 'hidden absolute top-0 left-0 right-0 z-30 bg-red-600 text-white font-bold text-center py-3';
    barre.addEventListener('click', () => allerA('maison')); $('stage').appendChild(barre);
    let deja = new Set();
    async function surveiller() {
        const base = baseHA(), tok = jeton(); if (!base || !tok) return;
        const actifs = [];
        for (const [id, label, etat] of lignes('ha_alerts')) {
            try {
                const r = await fetch(`${base}/api/states/${id}`, { headers: { Authorization: 'Bearer ' + tok } });
                if (r.ok && (await r.json()).state === (etat || 'on')) actifs.push(label || id);
            } catch (e) { /* HA injoignable : on réessaie au prochain tour */ }
        }
        barre.classList.toggle('hidden', !actifs.length);
        barre.textContent = actifs.length ? '⚠️ ' + actifs.join(' · ') : '';
        actifs.filter((a) => !deja.has(a)).forEach((a) => dire(a)); deja = new Set(actifs);
    }
    function boutonsRapides() {
        const box = $('quick-ha') || (() => { const d = document.createElement('div'); d.id = 'quick-ha'; d.className = 'col-span-2 grid grid-cols-2 gap-3'; if (colG) colG.appendChild(d); return d; })();
        box.innerHTML = '';
        lignes('ha_quick').forEach(([id, label, icone]) => {
            const b = document.createElement('button'); b.className = 'tile rounded-2xl px-4 py-4 text-left flex items-center gap-3';
            b.innerHTML = '<span class="text-2xl"></span><span class="font-bold"></span>';
            b.children[0].textContent = icone || '🔘'; b.children[1].textContent = label || id; let armé = false;
            b.addEventListener('click', async () => {
                if (!armé) { armé = true; b.children[1].textContent = 'Confirmer ?'; setTimeout(() => { armé = false; b.children[1].textContent = label || id; }, 3000); return; }
                armé = false; b.children[1].textContent = label || id;
                const dom = id.split('.')[0], svc = { cover: 'toggle', switch: 'toggle', light: 'toggle', input_boolean: 'toggle', script: 'turn_on', button: 'press', scene: 'turn_on' }[dom];
                if (!svc) return toast('Type non géré : ' + dom);
                try {
                    const r = await fetch(`${baseHA()}/api/services/${dom}/${svc}`, { method: 'POST', headers: { Authorization: 'Bearer ' + jeton(), 'Content-Type': 'application/json' }, body: JSON.stringify({ entity_id: id }) });
                    toast(r.ok ? '✔ ' + (label || id) : 'Refusé par Home Assistant (' + r.status + ')');
                } catch (e) { toast('Home Assistant injoignable (CORS ou réseau)'); }
            });
            box.appendChild(b);
        });
    }
    function reglagesHA() {
        const m = document.createElement('div'); m.className = 'fixed inset-0 z-[96] bg-black/60 flex items-center justify-center p-4';
        m.innerHTML = `<div class="bg-white dark:bg-gray-900 rounded-2xl p-5 w-full max-w-xl flex flex-col gap-3 text-sm">
          <b class="text-base">🔔 Alertes et boutons Home Assistant</b>
          <label>Jeton d'accès longue durée<input id="x-tok" type="text" style="-webkit-text-security:disc" autocomplete="off" data-lpignore="true" class="w-full rounded-lg px-3 py-2 mt-1"></label>
          <label>Alertes (une par ligne) : entité | texte | état qui déclenche<textarea id="x-al" rows="3" class="w-full rounded-lg px-3 py-2 mt-1" placeholder="cover.garage | Garage ouvert | open"></textarea></label>
          <label>Boutons rapides : entité | texte | icône<textarea id="x-qk" rows="3" class="w-full rounded-lg px-3 py-2 mt-1" placeholder="cover.garage | Garage | 🚗"></textarea></label>
          <p class="text-xs" style="color:var(--muted)">Home Assistant doit autoriser ce site (cors_allowed_origins dans configuration.yaml).</p>
          <div class="flex gap-2"><button id="x-ok" class="flex-1 bg-blue-600 text-white rounded-lg py-2 font-semibold">Enregistrer</button><button id="x-no" class="flex-1 bg-gray-200 rounded-lg py-2">Annuler</button></div></div>`;
        document.body.appendChild(m);
        $('x-tok').value = jeton(); $('x-al').value = localStorage.getItem('ha_alerts') || ''; $('x-qk').value = localStorage.getItem('ha_quick') || '';
        $('x-no').onclick = () => m.remove();
        $('x-ok').onclick = () => { localStorage.setItem('ha_api_token', $('x-tok').value.trim()); localStorage.setItem('ha_alerts', $('x-al').value); localStorage.setItem('ha_quick', $('x-qk').value); m.remove(); boutonsRapides(); surveiller(); };
    }
    const cfg = $('btn-ha-config');
    if (cfg) { const b = document.createElement('button'); b.className = 'rbtn'; b.textContent = '🔔'; b.title = 'Alertes et boutons rapides'; b.addEventListener('click', reglagesHA); cfg.after(b); }
    boutonsRapides(); surveiller(); setInterval(surveiller, 30000);

    /* ---------- 8. Accueil : recherche, voiture garée ---------- */
    const hs = $('home-search');
    function lancerRecherche() {
        const v = hs.value.trim();
        if (!v || (document.body.classList.contains('driving') && !document.body.classList.contains('passager'))) return;
        $('search-input').value = v; hs.value = ''; cacherHome(); allerA('nav'); rechercherDestination();
    }
    const hbox = $('home-suggest'); let ht = null;
    function cacherHome() { if (hbox) { hbox.classList.add('hidden'); hbox.innerHTML = ''; } }
    if (hs && hbox) {
        hs.addEventListener('input', () => {
            clearTimeout(ht);
            const q = hs.value.trim();
            if (q.length < 3) { cacherHome(); return; }
            ht = setTimeout(async () => {
                await chercherSuggestions(q);              // même service que la carte (propositions Mapbox)
                if (hs.value.trim() !== q) return;
                hbox.innerHTML = '';
                suggestions.forEach((x, i) => {
                    const b = document.createElement('button');
                    b.type = 'button'; b.dataset.i = i; b.textContent = '📍 ' + x.label;
                    b.className = 'w-full text-left px-5 py-3 text-base truncate border-b last:border-0'; b.style.borderColor = 'var(--line)';
                    hbox.appendChild(b);
                });
                hbox.classList.toggle('hidden', !suggestions.length);
            }, 250);
        });
        hbox.addEventListener('click', (ev) => {
            const b = ev.target.closest('[data-i]'); if (!b) return;
            choisirSuggestion(suggestions[+b.dataset.i]); hs.value = ''; cacherHome(); allerA('nav');
        });
        hs.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cacherHome(); });
        document.addEventListener('click', (ev) => { if (!ev.target.closest('#home-search-wrap')) cacherHome(); });
    }
    if (hs) { $('home-search-go').addEventListener('click', lancerRecherche); hs.addEventListener('keydown', (e) => { if (e.key === 'Enter') lancerRecherche(); }); }
    const majParking = () => { const el = $('home-parking'); if (el) el.textContent = get('parking', null) ? 'Position enregistrée : toucher pour y retourner' : 'Touche 🅿️ sur la carte pour l’enregistrer'; };
    majParking(); document.addEventListener('click', () => setTimeout(majParking, 300));
    const tp = document.querySelector('[data-parking]');
    if (tp) tp.addEventListener('click', () => { const p = get('parking', null); if (!p) return toast("Aucune position enregistrée : va sur la carte et touche 🅿️"); allerA('nav'); naviguerVers('Ma voiture', p.lat, p.lon); });
    /* ---------- 9. Lecteur sur la carte : boutons Réduire / Rouvrir ---------- */
    const basculerLecteur = () => { const b = document.querySelector('button[title="Afficher/masquer radio et Spotify"]'); if (b) b.click(); };
    const dock = $('dock-media');
    if (dock) {
        const r = document.createElement('button');
        r.id = 'dock-reduire'; r.type = 'button'; r.textContent = '▾ Réduire'; r.addEventListener('click', basculerLecteur); dock.appendChild(r);
    }
    const nm = $('nav-map');
    if (nm) {
        const o = document.createElement('button');
        o.id = 'dock-rouvrir'; o.type = 'button'; o.textContent = '▴ 🎵 Radio'; o.addEventListener('click', basculerLecteur); nm.appendChild(o);
    }
    /* ---------- 10. Widget Agenda (via un script Google Apps Script) ---------- */
    const al = $('agenda-list'), ap = $('agenda-setup');
    // Valeurs par défaut écrites dans le code : plus rien à régler dans le navigateur de la voiture.
    // (Ce qui est saisi dans ⚙️ reste prioritaire.)
    const AGENDA_URL_DEFAUT = 'https://script.google.com/macros/s/AKfycbzRJim8BDmmKRpR9QP2R5qST0e4acfnPPTsvdDi2LWPdDp3WYOB8JkYd7L_TUnZCm5Y/exec';
    const AGENDA_TOKEN_DEFAUT = '1Severine!!!';   // mot de passe du script Google (doit être identique à TOKEN dans le script)
    const aUrl = () => localStorage.getItem('agenda_url') || AGENDA_URL_DEFAUT;
    const aTok = () => localStorage.getItem('agenda_token') || AGENDA_TOKEN_DEFAUT;
    const heure = (d) => d.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
    function jourLabel(d) {
        const a = new Date(); a.setHours(0, 0, 0, 0);
        const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - a) / 864e5);
        return diff === 0 ? "Aujourd'hui" : diff === 1 ? 'Demain' : d.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' });
    }
    function ligneAgenda(x) {
        const d = new Date(x.debut), row = document.createElement('button');
        row.type = 'button'; row.className = 'w-full text-left flex gap-3 px-5 py-2 items-stretch';
        const bar = document.createElement('span'); bar.className = 'w-1.5 rounded'; bar.style.background = x.couleur || '#3b82f6';
        const t = document.createElement('span'); t.className = 'flex flex-col min-w-0';
        const h = document.createElement('span'); h.className = 'text-xs'; h.style.color = 'var(--muted)';
        h.textContent = x.journee ? 'Toute la journée' : heure(d) + ' – ' + heure(new Date(x.fin));
        const ti = document.createElement('span'); ti.className = 'font-semibold truncate'; ti.textContent = x.titre || '(sans titre)';
        t.append(h, ti);
        if (x.lieu) { const l = document.createElement('span'); l.className = 'text-xs truncate'; l.style.color = 'var(--muted)'; l.textContent = '📍 ' + x.lieu; t.appendChild(l);
            row.addEventListener('click', () => { $('search-input').value = x.lieu; allerA('nav'); rechercherDestination(); }); }
        row.append(bar, t); return row;
    }
    async function majAgenda() {
        if (!aUrl()) { al.classList.add('hidden'); ap.classList.remove('hidden'); return; }
        ap.classList.add('hidden'); al.classList.remove('hidden');
        try {
            const r = await fetch(aUrl() + (aUrl().includes('?') ? '&' : '?') + 't=' + encodeURIComponent(aTok()) + '&jours=7');
            const rep = await r.json();
            if (rep.erreur) { al.innerHTML = '<p class="p-5 text-sm">Mot de passe refusé : il doit être identique à celui écrit dans le script (⚙️).</p>'; return; }
            const liste = (Array.isArray(rep) ? rep : (rep.evenements || [])).filter((x) => x.journee || new Date(x.fin) > new Date());
            al.innerHTML = '';
            if (!liste.length) {
                const p = document.createElement('p'); p.className = 'p-5 text-sm'; p.style.color = 'var(--muted)';
                p.textContent = 'Rien de prévu dans les 7 prochains jours.' + (rep.agendas ? ' Agendas lus : ' + (rep.agendas.join(', ') || 'aucun') + '.' : ' (Mets à jour le script pour voir quels agendas sont lus.)');
                al.innerHTML = ''; al.appendChild(p); return;
            }
            let jour = '';
            liste.forEach((x) => {
                const lab = jourLabel(new Date(x.debut));
                if (lab !== jour) { jour = lab; const h = document.createElement('div'); h.className = 'px-5 pt-4 pb-1 text-sm font-bold capitalize'; h.style.color = 'var(--muted)'; h.textContent = lab; al.appendChild(h); }
                al.appendChild(ligneAgenda(x));
            });
        } catch (err) { al.innerHTML = '<p class="p-5 text-sm">Agenda injoignable : vérifie l’adresse et le mot de passe dans ⚙️.</p>'; }
    }
    if (al && ap) {
        $('agenda-reglage').addEventListener('click', () => { $('agenda-input').value = aUrl(); $('agenda-token').value = aTok(); al.classList.add('hidden'); ap.classList.remove('hidden'); });
        $('agenda-cancel').addEventListener('click', majAgenda);
        $('agenda-refresh').addEventListener('click', majAgenda);
        $('agenda-save').addEventListener('click', () => { localStorage.setItem('agenda_url', $('agenda-input').value.trim()); localStorage.setItem('agenda_token', $('agenda-token').value.trim()); majAgenda(); });
        majAgenda(); setInterval(majAgenda, 10 * 60 * 1000);
    }
    /* ---------- 11. Radar de pluie (RainViewer, sans clé) ---------- */
    const pluieActive = () => localStorage.getItem('gps_pluie') !== 'off';
    const credit = document.createElement('a');
    credit.href = 'https://www.rainviewer.com'; credit.target = '_blank'; credit.rel = 'noopener noreferrer';
    credit.textContent = 'Radar : RainViewer'; credit.className = 'absolute right-1 bottom-0 z-10 text-[10px] px-1 rounded bg-black/50 text-white';
    if ($('nav-map')) $('nav-map').appendChild(credit);
    let btnPluie = null;
    function appliquerPluie() {
        const on = pluieActive();
        if (map.getLayer('pluie')) map.setLayoutProperty('pluie', 'visibility', on ? 'visible' : 'none');
        credit.style.display = on ? '' : 'none';
        if (btnPluie) btnPluie.style.opacity = on ? 1 : 0.5;
    }
    async function majPluie() {
        try {
            const j = await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json();
            const f = j.radar.past[j.radar.past.length - 1];                 // image radar la plus récente
            const u = `${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`;
            if (map.getSource('pluie')) map.getSource('pluie').setTiles([u]);
            else {
                map.addSource('pluie', { type: 'raster', tiles: [u], tileSize: 256, maxzoom: 7 });
                map.addLayer({ id: 'pluie', type: 'raster', source: 'pluie', paint: { 'raster-opacity': 0.7 } }, map.getLayer('alt-line') ? 'alt-line' : undefined);
            }
            appliquerPluie();
        } catch (err) { console.warn('Radar de pluie', err); }
    }
    if (rail) {
        btnPluie = document.createElement('button'); btnPluie.className = 'rbtn'; btnPluie.textContent = '🌧️'; btnPluie.title = 'Radar de pluie';
        btnPluie.addEventListener('click', () => { localStorage.setItem('gps_pluie', pluieActive() ? 'off' : 'on'); appliquerPluie(); });
        rail.appendChild(btnPluie);
    }
    const attPluie = setInterval(() => {
        if (typeof map !== 'undefined' && map && map.isStyleLoaded() && map.getLayer('alt-line')) { clearInterval(attPluie); majPluie(); setInterval(majPluie, 5 * 60 * 1000); }
    }, 1000);
})();
