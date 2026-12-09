/**
 * iPad edition: diagnostics report to copy and send.
 * Collects device, browser, renderer, CPU/JIT, frame budget, a 10-second
 * performance sample, settings and the recent log as plain text.
 */
(function () {
    'use strict';

    const samples = [];
    // Sample the page's FPS line once a second while a game runs.
    setInterval(() => {
        const ui = window.AzaharUI;
        if (!ui?.isRunning?.()) return;
        const text = (document.getElementById('fps')?.textContent || '').trim();
        const num = (re) => { const m = re.exec(text); return m ? parseFloat(m[1]) : null; };
        if (window.AzaharUI?.isPlaying && !window.AzaharUI.isPlaying()) return;
        if (!document.getElementById('ipad-menu')?.hidden) return;
        samples.push({
            t: Math.round(performance.now() / 1000),
            game: num(/([\d.]+)\s*game\s*FPS/i) ?? num(/([\d.]+)\s*FPS/i),
            display: num(/([\d.]+)\s*display\s*FPS/i),
            speed: num(/([\d.]+)%\s*speed/i),
            cpu: window.AzaharUI?.getCpuClock?.()?.percent ?? null,
        });
        if (samples.length > 120) samples.shift();
    }, 1000);

    // Never create a WebGL context here: Safari allows only a few per page and
    // drops the oldest one, which is the game's (the game froze and crashed
    // when the diagnostics were opened). Read the name from the engine's log.
    function gpuName() {
        try {
            const log = String(window.AzaharUI?.getLog?.() || '');
            const m = /WebGL2 adapter: ([^\n]+)/.exec(log) || /WebGL renderer: ([^\n]+)/.exec(log);
            return m ? m[1].trim() : 'unbekannt';
        } catch (_) { return 'unbekannt'; }
    }

    function stats(list, key) {
        const v = list.map((s) => s[key]).filter((x) => typeof x === 'number');
        if (!v.length) return 'keine Daten';
        const avg = v.reduce((a, b) => a + b, 0) / v.length;
        return `Ø ${avg.toFixed(1)} · min ${Math.min(...v).toFixed(1)} · max ${Math.max(...v).toFixed(1)} (${v.length} s)`;
    }

    function safe(fn) { try { return fn(); } catch (e) { return `Fehler: ${e.message}`; } }

    function report() {
        const ui = window.AzaharUI || {};
        const ls = {};
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (/^(azahar|ipad)/i.test(k)) ls[k] = (localStorage.getItem(k) || '').slice(0, 200);
            }
        } catch (_) {}
        const recent = samples.slice(-30);
        const log = safe(() => (ui.getLog?.() || document.getElementById('log')?.innerText || '')).toString();
        const lines = [
            '=== Azahar iPad Diagnose ===',
            `Zeit: ${new Date().toISOString()}`,
            `Version: ${window.AZ_IPAD_VERSION || '?'} · Seite: ${location.pathname}${location.search}`,
            `Gerät/Browser: ${navigator.userAgent}`,
            `Kerne (an Engine gemeldet): ${navigator.hardwareConcurrency || '?'} · RAM-Angabe: ${navigator.deviceMemory || '?'} GB · Bildschirm: ${screen.width}x${screen.height} @${devicePixelRatio}x`,
            `crossOriginIsolated (Threads): ${window.crossOriginIsolated}`,
            `GPU: ${gpuName()}`,
            `Renderer aktiv: ${safe(() => ui.getPlayableSource?.().renderer ?? '?')}`,
            `Spiel: ${safe(() => ui.getRomName?.() || '-')} · ID ${safe(() => ui.getProgramId?.() || '-')}`,
            `Läuft: ${safe(() => ui.isRunning?.())}`,
            `CPU-Takt: ${safe(() => JSON.stringify(ui.getCpuClock?.()))} · manuell: ${window.AZ_IPAD_CPU_CLOCK || 'Auto'}`,
            `CPU-JIT: ${safe(() => JSON.stringify(ui.getCpuJit?.()))}`,
            `Frame-Budget: ${safe(() => JSON.stringify(ui.getFrameBudget?.()))}`,
            `30-FPS-Modus: ${window.AZ_FRAME_DIVIDER === 2 ? 'an' : 'aus'} · Pixel-Cap: ${window.AZ_IPAD_PIXEL_CAP} · Grafik-Test: ${(() => { try { return localStorage.getItem('ipad-gfx') || 'hw'; } catch (_) { return '?'; } })()}`,
            `FPS-Zeile jetzt: ${(document.getElementById('fps')?.textContent || '').trim()}`,
            `Spiel-FPS (letzte 30 s): ${stats(recent, 'game')}`,
            `Tempo % (letzte 30 s): ${stats(recent, 'speed')}`,
            `Anzeige-FPS (letzte 30 s): ${stats(recent, 'display')}`,
            `Hänger (Sekunden unter 5 FPS, letzte 30 s): ${recent.filter((x) => typeof x.game === 'number' && x.game < 5).length}`,
            `Verlauf FPS (letzte 30 s): ${recent.map((x) => x.game ?? '-').join(' ')}`,
            `Einstellungen: ${JSON.stringify(ls)}`,
            `Engine-Config: ${safe(() => {
                const FS = ui.getModule?.()?.FS;
                if (!FS) return '-';
                const ini = FS.readFile('/home/web_user/.config/azahar-emu/sdl2-config.ini', {encoding: 'utf8'});
                return ini.split('\n').filter((l) => /^(shaders_accurate_mul|use_disk_shader_cache|disable_right_eye_render|render_3d|use_hw_shader|resolution_factor|volume|async_shader_compilation)\s*=/.test(l)).join(' · ');
            })}`,
            `Shader-Cache: ${safe(() => {
                const FS = ui.getModule?.()?.FS;
                if (!FS) return '-';
                const out = [];
                const walk = (d) => { for (const n of FS.readdir(d)) { if (n === '.' || n === '..') continue; const p = `${d}/${n}`; const st = FS.stat(p); if (FS.isDir(st.mode)) walk(p); else out.push(`${p.split('/').slice(-2).join('/')} ${st.size}B`); } };
                try { walk('/home/web_user/.local/share/azahar-emu/shaders'); } catch (_) { return 'kein Ordner'; }
                return out.join(', ') || 'leer';
            })}`,
            '--- Log (Ende) ---',
            log.split('\n').slice(-80).join('\n'),
        ];
        return lines.join('\n');
    }

    const panel = document.createElement('div');
    panel.id = 'ipad-diag';
    panel.className = 'ipad-menu';
    panel.hidden = true;
    panel.innerHTML = `
      <div class="ipad-menu-card ipad-diag-card">
        <div class="ipad-menu-head"><strong>Diagnose</strong><span class="ipad-fps">zum Senden</span></div>
        <p class="ipad-note">Am besten 30 Sekunden im Rennen spielen, dann hier öffnen und auf „Kopieren“ tippen. Den Text in den Chat einfügen.</p>
        <textarea id="ipad-diag-text" class="ipad-input ipad-diag-text" readonly></textarea>
        <div class="ipad-row">
          <button type="button" class="ipad-item" id="ipad-diag-copy">📋 Kopieren</button>
          <button type="button" class="ipad-item" id="ipad-diag-share">📤 Teilen</button>
        </div>
        <div class="ipad-row">
          <button type="button" class="ipad-item ipad-muted" id="ipad-diag-refresh">↻ Aktualisieren</button>
          <button type="button" class="ipad-item" id="ipad-diag-close">Schließen</button>
        </div>
      </div>`;
    document.body.appendChild(panel);
    const ta = panel.querySelector('#ipad-diag-text');
    const refresh = () => { ta.value = report(); };
    panel.querySelector('#ipad-diag-refresh').addEventListener('click', refresh);
    panel.querySelector('#ipad-diag-close').addEventListener('click', () => { panel.hidden = true; });
    panel.querySelector('#ipad-diag-copy').addEventListener('click', async (e) => {
        try { await navigator.clipboard.writeText(ta.value); e.target.textContent = '✔ Kopiert'; }
        catch (_) { ta.focus(); ta.select(); document.execCommand?.('copy'); e.target.textContent = '✔ Markiert'; }
        setTimeout(() => { e.target.textContent = '📋 Kopieren'; }, 1500);
    });
    panel.querySelector('#ipad-diag-share').addEventListener('click', async () => {
        if (navigator.share) { try { await navigator.share({text: ta.value}); } catch (_) {} }
        else panel.querySelector('#ipad-diag-copy').click();
    });

    // Keep the latest report, so it can be copied from the start screen even
    // after a crash or when the in-game menu cannot be reached.
    setInterval(() => {
        if (!window.AzaharUI?.isRunning?.()) return;
        try { localStorage.setItem('ipad-last-diag', report()); } catch (_) {}
    }, 10000);

    window.IpadDiag = {
        open() { refresh(); panel.hidden = false; },
        openLast() {
            let last = '';
            try { last = localStorage.getItem('ipad-last-diag') || ''; } catch (_) {}
            ta.value = last ? '(Letzte gespeicherte Diagnose aus dem Spiel)\n' + last : report();
            panel.hidden = false;
        },
        report,
    };
})();
