/**
 * iPad edition: simple shell over the Azahar Web page.
 * Start screen with one button -> pick a game -> it loads, starts and goes
 * fullscreen by itself. A small menu offers save, sound, pause and exit.
 * The full settings page stays reachable through "Erweitert".
 */
(function () {
    'use strict';

    const SIMPLE_KEY = 'ipad-simple-mode';
    // Deploy version (the Pages workflow stamps ?v=<commit> on this script).
    const VERSION = (() => {
        try { return new URL(document.currentScript.src).searchParams.get('v') || 'lokal'; } catch (_) { return '?'; }
    })();
    window.AZ_IPAD_VERSION = VERSION;
    const $ = (id) => document.getElementById(id);
    const romInput = $('rom-file');
    const btnLoad = $('btn-load');
    const statusEl = $('status');
    const progressEl = $('progress');
    const fpsEl = $('fps');
    if (!romInput || !btnLoad) return;

    // One layout only: the simple view is always on (no advanced page).
    const simple = true;

    // Graphics variant test: which drawing path is fastest differs per device.
    const GFX_KEY = 'ipad-gfx';
    const GFX = {
        cpuvert: {label: 'CPU-Vertices (Standard)', param: ['hwShader', '0']},
        hw: {label: 'Hardware-Shader', param: null},
        software: {label: 'Software (ohne Grafikkarte)', param: ['renderer', 'software']},
    };
    // Default: CPU vertices. Measured on iPad 9: the game runs at ~77 % speed on
    // average but freezes whenever a new 3D scene appears, because Safari has to
    // compile new GPU vertex shaders. With CPU vertices far fewer shaders are
    // compiled, and the CPU has headroom (it runs at a reduced clock).
    // Fixed for every device: no graphics setting for the user.
    const gfx = 'cpuvert';
    try { localStorage.removeItem(GFX_KEY); } catch (_) {}
    (function enforceGfx() {
        const u = new URL(location.href);
        if (u.searchParams.has('webgl2-fallback')) return;
        let changed = false;
        for (const k of ['hwShader', 'renderer']) {
            const want = GFX[gfx].param && GFX[gfx].param[0] === k ? GFX[gfx].param[1] : null;
            if (u.searchParams.get(k) !== want) {
                if (want === null) u.searchParams.delete(k); else u.searchParams.set(k, want);
                changed = true;
            }
        }
        if (changed) location.replace(u.toString());
    })();

    // Second preset: full Retina drawing costs a lot in Safari; reset it once.
    try {
        if (localStorage.getItem('ipad-low-preset-2') !== '1') {
            localStorage.setItem('ipad-low-preset-2', '1');
            localStorage.setItem('ipad-sharp', '0');
        }
    } catch (_) {}

    // "Low" preset chosen for the user (fps/speed over quality), applied once.
    try {
        if (localStorage.getItem('ipad-low-preset') !== '1') {
            localStorage.setItem('ipad-low-preset', '1');
            localStorage.setItem('ipad-cap30', '1');
            localStorage.setItem('ipad-sharp', '0');
            const a = JSON.parse(localStorage.getItem('azahar.audioSettings') || '{}');
            a.stretching = false;
            localStorage.setItem('azahar.audioSettings', JSON.stringify(a));
        }
        window.AzaharAudio?.setStretching?.(false);
    } catch (_) {}

    // Safe defaults chosen automatically: native resolution, no fast-forward,
    // automatic renderer and CPU mode (the engine measures this device itself).
    try {
        localStorage.setItem('azahar-resolution-scale', '1');
        localStorage.setItem('azahar-fast-forward', '1');
        if (!localStorage.getItem('azahar-cpu-mode')) localStorage.setItem('azahar-cpu-mode', 'auto');
    } catch (_) {}

    // Sharpness vs. battery: "sparsam" draws 1 pixel per CSS pixel instead of
    // the iPad's 2x Retina resolution (4x fewer pixels per frame for the GPU).
    const SHARP_KEY = 'ipad-sharp';
    const sharp = false;
    window.AZ_IPAD_PIXEL_CAP = sharp ? 0 : 0.5;

    // 30 FPS mode (default on): the emulator runs on every second refresh with a
    // longer work slice; see azahar_scheduler.js.
    const CAP_KEY = 'ipad-cap30';
    const cap30 = true;
    window.AZ_FRAME_DIVIDER = cap30 ? 2 : 1;

    const shell = document.createElement('div');
    shell.id = 'ipad-shell';
    shell.innerHTML = `
      <div id="ipad-start" class="ipad-start">
        <div class="ipad-card" id="ipad-home">
          <div class="ipad-logo"><span>3DS</span></div>
          <h1>Spiel starten</h1>
          <p class="ipad-sub">Wähle deine eigene, entschlüsselte Spieldatei (.3ds, .cci, .cxi oder .cia). Spielstände im Spiel bleiben gespeichert.</p>
          <label for="rom-file" class="ipad-primary">Spiel öffnen</label>
          <div class="ipad-version">Version ${VERSION}</div>
          <div class="ipad-home-foot">
            <button type="button" class="ipad-link" id="ipad-diag-open">Letzte Diagnose kopieren</button>
          </div>
        </div>
        <div class="ipad-card" id="ipad-loading" hidden>
          <div class="ipad-logo" id="ipad-load-icon"><span>3DS</span></div>
          <h1 id="ipad-load-title">Spiel wird geladen</h1>
          <div class="ipad-status" id="ipad-status">Emulator wird vorbereitet …</div>
          <div class="ipad-bar" id="ipad-bar" hidden><div></div></div>
          <button type="button" class="ipad-link" id="ipad-cancel">Zurück zum Home-Menü</button>
        </div>
      </div>
      <div id="ipad-fps-live" class="ipad-fps-live" hidden></div>
      <button type="button" id="ipad-menu-btn" class="ipad-menu-btn" aria-label="Menü" hidden>
        <span></span><span></span><span></span>
      </button>
      <div id="ipad-menu" class="ipad-menu" hidden>
        <div class="ipad-menu-card">
          <div class="ipad-menu-head">
            <strong id="ipad-title">Spiel</strong>
            <span id="ipad-fps" class="ipad-fps">– FPS</span>
          </div>
          <button type="button" class="ipad-item" id="ipad-resume">▶ Weiterspielen</button>
          <button type="button" class="ipad-item" id="ipad-save">💾 Schnellspeichern</button>
          <button type="button" class="ipad-item" id="ipad-load">📥 Schnellspeicherung laden</button>
          <button type="button" class="ipad-item" id="ipad-mp">👥 Mit Freund spielen (WLAN)</button>
          <button type="button" class="ipad-item" id="ipad-other">📂 Anderes Spiel</button>
          <button type="button" class="ipad-item" id="ipad-diag2">🩺 Diagnose (zum Senden)</button>
          <p class="ipad-note" id="ipad-note">Das Spiel ist pausiert, solange dieses Menü offen ist.</p>
        </div>
      </div>
      <div id="ipad-mp-panel" class="ipad-menu" hidden>
        <div class="ipad-menu-card">
          <div class="ipad-menu-head"><strong>Mit Freund spielen</strong><span class="ipad-fps" id="ipad-mp-status">Nicht verbunden</span></div>
          <p class="ipad-note">Beide brauchen ihr eigenes Spiel und diese Seite offen, am besten im selben WLAN. Danach im Spiel „Lokales Spiel / Local Play“ wählen.</p>
          <input id="ipad-mp-name" class="ipad-input" maxlength="10" placeholder="Dein Name" autocomplete="nickname">
          <div class="ipad-section">🌍 Spieler finden</div>
          <div class="ipad-row">
            <button type="button" class="ipad-item" id="ipad-pub-host">🙋 Mich verfügbar machen</button>
            <button type="button" class="ipad-item" id="ipad-pub-find">🔎 Spieler suchen</button>
          </div>
          <ul id="ipad-pub-list" class="ipad-list"></ul>
          <button type="button" class="ipad-item ipad-muted" id="ipad-pub-stop" hidden>Nicht mehr verfügbar / Suche stoppen</button>
          <p class="ipad-note" id="ipad-pub-note">Andere sehen deinen Namen und dein Spiel. Gespielt wird direkt zwischen euch.</p>
          <div class="ipad-section">🔑 Mit Code verbinden</div>
          <div class="ipad-row">
            <button type="button" class="ipad-item" id="ipad-mp-host">📨 Ich lade ein</button>
            <button type="button" class="ipad-item" id="ipad-mp-join">📥 Ich trete bei</button>
          </div>
          <div id="ipad-mp-step" hidden>
            <p class="ipad-note" id="ipad-mp-hint"></p>
            <div class="ipad-row" id="ipad-mp-out-row" hidden>
              <button type="button" class="ipad-item" id="ipad-mp-share">📤 Code senden</button>
              <button type="button" class="ipad-item" id="ipad-mp-copy">📋 Kopieren</button>
            </div>
            <textarea id="ipad-mp-in" class="ipad-input" rows="3" placeholder="Code vom Freund hier einfügen"></textarea>
            <button type="button" class="ipad-item" id="ipad-mp-accept">✅ Code verwenden</button>
          </div>
          <div class="ipad-row">
            <button type="button" class="ipad-item ipad-muted" id="ipad-mp-leave">Trennen</button>
            <button type="button" class="ipad-item" id="ipad-mp-close">Zurück zum Spiel</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(shell);

    const start = $('ipad-start');
    const statusOut = $('ipad-status');
    const bar = $('ipad-bar');
    const menuBtn = $('ipad-menu-btn');
    const menu = $('ipad-menu');

    function applyMode() {
        document.documentElement.classList.add('ipad-simple');
        document.documentElement.classList.remove('ipad-booting');
        if (!gameShown) start.hidden = false;
        else menuBtn.hidden = false;
    }

    // Mirror the page's status and progress onto the start screen.
    let importing = false;
    function mirror() {
        if (importing) return;
        if (statusEl) {
            let text = statusEl.textContent || '';
            if (/Emulator ready|Choose a ROM/i.test(text)) text = 'Emulator bereit …';
            else if (/Starting a fresh emulator session/i.test(text)) text = 'Spiel wird gestartet …';
            else if (/Loading cached/i.test(text)) text = 'Spiel wird aus dem Speicher geladen …';
            else if (/Copying ROM into browser storage/i.test(text)) text = 'Spiel wird in den Browser-Speicher kopiert … (nur beim ersten Mal)';
            else if (/Booting game|Loading|Mount|ROM ready/i.test(text)) text = 'Spiel wird geladen …';
            statusOut.textContent = text;
            statusOut.classList.toggle('is-error', statusEl.classList.contains('error'));
        }
        if (progressEl) {
            bar.hidden = progressEl.hidden;
            const fill = bar.firstElementChild;
            if (progressEl.hasAttribute('value')) {
                fill.style.width = `${Math.max(2, Math.min(100, progressEl.value))}%`;
                fill.classList.remove('indeterminate');
            } else {
                fill.style.width = '35%';
                fill.classList.add('indeterminate');
            }
        }
    }
    if (statusEl) new MutationObserver(mirror).observe(statusEl, {childList: true, characterData: true, subtree: true, attributes: true});
    if (progressEl) new MutationObserver(mirror).observe(progressEl, {attributes: true});
    mirror();

    // ---------- Home menu ----------
    const home = $('ipad-home');
    const loading = $('ipad-loading');

    function showLoading(title, icon) {
        home.hidden = true;
        loading.hidden = false;
        $('ipad-load-title').textContent = title || 'Spiel wird geladen';
        const ic = $('ipad-load-icon');
        ic.innerHTML = icon ? `<img src="${icon}" alt="">` : '<span>3DS</span>';
        ic.classList.toggle('has-img', !!icon);
    }

    const pendingPlay = new URLSearchParams(location.search).get('play');
    if (pendingPlay) {
        showLoading('Spiel wird geladen', '');
        window.IpadLibrary?.list().then((games) => {
            const g = games.find((x) => x.url === pendingPlay);
            if (g) { showLoading(g.title || g.name, g.icon); $('ipad-title').textContent = g.title || g.name; }
        }).catch(() => {});
    }

    // Picking a file starts the game as soon as the emulator can take it.
    let autoStartTimer = 0;
    romInput.addEventListener('change', () => {
        if (!romInput.files || !romInput.files[0]) return;
        $('ipad-title').textContent = romInput.files[0].name.replace(/\.[^.]+$/, '');
        showLoading($('ipad-title').textContent, '');
        statusOut.textContent = 'Spiel wird vorbereitet …';
        clearInterval(autoStartTimer);
        const startedAt = Date.now();
        autoStartTimer = setInterval(() => {
            if (!btnLoad.disabled) {
                clearInterval(autoStartTimer);
                btnLoad.click();
            } else if (Date.now() - startedAt > 120000) {
                clearInterval(autoStartTimer);
            }
        }, 200);
    });

    // Once the game runs: hide the start screen and fill the display.
    let gameShown = false;
    setInterval(() => {
        const ui = window.AzaharUI;
        if (!ui) return;
        if (!gameShown && ui.isRunning && ui.isRunning()) {
            gameShown = true;
            if (simple) {
                start.hidden = true;
                menuBtn.hidden = false;
                window.AzaharFullscreen?.enter();
            }
        }
        const live = $('ipad-fps-live');
        const text = (fpsEl?.textContent || '').trim();
        const m = /([\d.]+)\s*(?:game\s*)?FPS/i.exec(text) || /([\d.]+)/.exec(text);
        live.hidden = !(simple && gameShown && menu.hidden && m);
        const sp = /([\d.]+)%\s*speed/i.exec(text);
        const cpuP = window.AZ_IPAD_CPU_CLOCK;
        const disp = /([\d.]+)\s*display\s*FPS/i.exec(text);
        if (m) live.textContent = (disp ? `Bild ${Math.round(parseFloat(disp[1]))} FPS` : `${Math.round(parseFloat(m[1]))} FPS`)
            + (sp ? ` · Tempo ${Math.round(parseFloat(sp[1]))} %` : '');
    }, 300);

    // Menu: pauses the game while open (saves battery, nothing is missed).
    let pausedByMenu = false;
    function openMenu() {
        const ui = window.AzaharUI;
        if (fpsEl) $('ipad-fps').textContent = (fpsEl.textContent || '').trim() || '– FPS';
        if (ui?.isRunning?.()) { ui.stopRunning?.(); pausedByMenu = true; }
        menu.hidden = false;
    }
    function closeMenu() {
        menu.hidden = true;
        if (pausedByMenu) { pausedByMenu = false; window.AzaharUI?.startRunning?.(); }
    }
    // React on touch-down: a 'click' can be delayed or lost while the game keeps
    // the page busy.
    menuBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (menu.hidden) openMenu(); });
    $('ipad-resume').addEventListener('click', closeMenu);
    menu.addEventListener('click', (e) => { if (e.target === menu) closeMenu(); });

    $('ipad-save').addEventListener('click', () => {
        const btn = $('btn-save-state');
        const note = $('ipad-note');
        if (btn && !btn.disabled) {
            btn.click();
            note.textContent = 'Gespeichert. Laden mit „Schnellspeicherung laden“.';
        } else {
            note.textContent = 'Speichern geht gerade nicht (Spiel noch nicht bereit oder Browser-Speicher nicht verfügbar).';
        }
    });

    $('ipad-load').addEventListener('click', () => {
        const id = window.AzaharUI?.getProgramId?.();
        const entries = [...document.querySelectorAll('#save-state-list .save-entry')]
            .filter((e) => !id || e.dataset.programId === id);
        const btn = entries[0]?.querySelector('button[data-action="load"]');
        if (btn) { btn.click(); $('ipad-note').textContent = 'Spielstand geladen.'; closeMenu(); }
        else $('ipad-note').textContent = 'Für dieses Spiel gibt es noch keine Schnellspeicherung.';
    });

    // Sound is always off (fixed setting).
    function forceMute() {
        try { window.AzaharAudio?.setMuted?.(true); } catch (_) {}
        window.AZ_IPAD_CPU_CLOCK = 0;
    }
    forceMute();
    setTimeout(forceMute, 3000);

    async function goHome() {
        $('ipad-note').textContent = 'Spielstand wird gesichert …';
        try { await window.IpadSaves?.snapshot(true); } catch (_) {}
        const u = new URL(location.href);
        u.searchParams.delete('play');
        location.assign(u.toString());
    }
    $('ipad-other').addEventListener('click', goHome);
    $('ipad-diag-open').addEventListener('click', () => window.IpadDiag?.openLast());
    $('ipad-diag2').addEventListener('click', () => { closeMenu(); window.IpadDiag?.open(); });
    $('ipad-cancel').addEventListener('click', goHome);

    // ---- Multiplayer over WLAN (wraps the engine's Local Play card) ----
    const mpPanel = $('ipad-mp-panel');
    const lpName = $('local-play-name'), lpOut = $('local-play-code-out'), lpIn = $('local-play-code-in');
    const lpStatus = $('local-play-status');
    let mpRole = '';
    function lpStatusText() {
        const t = (lpStatus?.textContent || '').trim();
        if (!t || /^Not linked/i.test(t)) return 'Nicht verbunden';
        if (/link|connected|peer|joined/i.test(t)) return t.length > 40 ? 'Verbunden' : t;
        return t.length > 40 ? t.slice(0, 40) + '…' : t;
    }
    function mpRefresh() {
        $('ipad-mp-status').textContent = lpStatusText();
        const code = (lpOut?.value || '').trim();
        $('ipad-mp-out-row').hidden = !code;
        if (mpRole === 'host') {
            $('ipad-mp-hint').textContent = code
                ? '1. Schick deinem Freund diesen Code (AirDrop/Nachricht). 2. Füge unten seinen Antwort-Code ein.'
                : 'Einladung wird erstellt …';
        } else if (mpRole === 'join') {
            $('ipad-mp-hint').textContent = code
                ? 'Schick diesen Antwort-Code zurück an deinen Freund. Er fügt ihn bei sich ein.'
                : 'Füge die Einladung deines Freundes unten ein und tippe auf „Code verwenden“.';
        }
    }
    let mpTimer = 0;
    $('ipad-mp').addEventListener('click', () => {
        closeMenu();
        if (lpName && !$('ipad-mp-name').value) $('ipad-mp-name').value = lpName.value || '';
        mpPanel.hidden = false;
        mpRefresh();
        pubRender();
        clearInterval(mpTimer);
        mpTimer = setInterval(mpRefresh, 500);
    });
    function closeMp() { mpPanel.hidden = true; clearInterval(mpTimer); }
    $('ipad-mp-close').addEventListener('click', closeMp);
    $('ipad-mp-name').addEventListener('input', () => {
        if (!lpName) return;
        lpName.value = $('ipad-mp-name').value;
        lpName.dispatchEvent(new Event('input', {bubbles: true}));
        lpName.dispatchEvent(new Event('change', {bubbles: true}));
    });
    $('ipad-mp-host').addEventListener('click', () => {
        mpRole = 'host';
        $('ipad-mp-step').hidden = false;
        $('btn-local-play-invite')?.click();
        mpRefresh();
    });
    $('ipad-mp-join').addEventListener('click', () => {
        mpRole = 'join';
        $('ipad-mp-step').hidden = false;
        if (lpOut) lpOut.value = '';
        mpRefresh();
    });
    $('ipad-mp-accept').addEventListener('click', () => {
        const code = $('ipad-mp-in').value.trim();
        if (!code || !lpIn) return;
        lpIn.value = code;
        lpIn.dispatchEvent(new Event('input', {bubbles: true}));
        $('btn-local-play-accept')?.click();
        $('ipad-mp-in').value = '';
        setTimeout(mpRefresh, 300);
    });
    $('ipad-mp-copy').addEventListener('click', async () => {
        const code = lpOut?.value || '';
        try { await navigator.clipboard.writeText(code); $('ipad-mp-copy').textContent = '✔ Kopiert'; }
        catch (_) { $('btn-local-play-copy')?.click(); }
        setTimeout(() => { $('ipad-mp-copy').textContent = '📋 Kopieren'; }, 1500);
    });
    $('ipad-mp-share').addEventListener('click', async () => {
        const code = lpOut?.value || '';
        if (navigator.share) {
            try { await navigator.share({text: code}); return; } catch (_) { return; }
        }
        $('ipad-mp-copy').click();
    });
    // Public player list (the engine's lobby finder over public WebTorrent trackers).
    const pubList = $('ipad-pub-list');
    function pubRender() {
        const lob = window.AzaharLobbies;
        if (!lob) return;
        const st = lob.status();
        $('ipad-pub-stop').hidden = !st.role;
        const up = st.trackers.filter((t) => t.open).length;
        let note = 'Andere sehen deinen Namen und dein Spiel. Gespielt wird direkt zwischen euch.';
        if (st.role && !up) note = 'Verbinde mit der Spielerliste …';
        else if (st.role === 'host') note = `Du bist verfügbar als „${st.lobbyName || 'Spieler'}“. Wenn jemand beitritt, im Spiel „Lokales Spiel“ öffnen.`;
        else if (st.role === 'browse') note = st.lobbies.length ? 'Tippe auf „Beitreten“.' : 'Suche nach Spielern …';
        $('ipad-pub-note').textContent = note;
        const own = window.AzaharNetplay?.titleId?.();
        pubList.replaceChildren(...st.lobbies.map((l) => {
            const li = document.createElement('li');
            const same = !own || l.title === own;
            const label = document.createElement('span');
            label.textContent = `${l.name} · ${l.players}/${l.max}${same ? '' : ' · anderes Spiel'}`;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ipad-join';
            b.textContent = 'Beitreten';
            b.disabled = l.players >= l.max;
            b.addEventListener('click', () => { lob.join(l.host); $('ipad-pub-note').textContent = `Trete ${l.name} bei …`; });
            li.append(label, b);
            return li;
        }));
    }
    function lobbyName() {
        const n = ($('ipad-mp-name').value || '').trim();
        return n || 'iPad-Spieler';
    }
    $('ipad-pub-host').addEventListener('click', async () => {
        try { await window.AzaharLobbies?.host(lobbyName()); } catch (e) { $('ipad-pub-note').textContent = e.message || String(e); }
        pubRender();
    });
    $('ipad-pub-find').addEventListener('click', async () => {
        try { await window.AzaharLobbies?.browse(); } catch (e) { $('ipad-pub-note').textContent = e.message || String(e); }
        pubRender();
    });
    $('ipad-pub-stop').addEventListener('click', () => { window.AzaharLobbies?.stop(); pubRender(); });
    window.AzaharLobbies?.addEventListener?.('change', pubRender);
    window.AzaharLobbies?.addEventListener?.('joined', ({detail}) => {
        $('ipad-pub-note').textContent = `Verbunden mit ${detail.name}. Im Spiel „Lokales Spiel“ öffnen.`;
    });

    $('ipad-mp-leave').addEventListener('click', () => {
        $('btn-local-play-leave')?.click();
        mpRole = '';
        $('ipad-mp-step').hidden = true;
        setTimeout(mpRefresh, 300);
    });

    // Battery: stop emulating while the tab is in the background.
    let pausedByHide = false;
    document.addEventListener('visibilitychange', () => {
        const ui = window.AzaharUI;
        if (!ui) return;
        if (document.hidden) {
            if (ui.isRunning?.()) { ui.stopRunning?.(); pausedByHide = true; }
        } else if (pausedByHide) {
            pausedByHide = false;
            if (menu.hidden) ui.startRunning?.();
            else pausedByMenu = true;
        }
    });

    applyMode();
})();
