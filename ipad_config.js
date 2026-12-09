/**
 * iPad edition: fixed engine settings (no settings for the user to change).
 * Written into the engine's config file before it starts.
 *
 * - shaders_accurate_mul = 0: the default (1) makes GPU shaders slower.
 * - disable_right_eye_render = 1, render_3d = 0: many games draw every frame
 *   twice (left and right eye) even with 3D off; skip the right eye.
 * - use_disk_shader_cache = 1: shaders are stored (and kept between visits by
 *   ipad_saves.js), so the next start compiles them up front instead of
 *   freezing mid-race.
 * - resolution_factor = 1, texture_filter = 0, no LLE audio, no audio
 *   stretching, volume 0: speed over quality, sound off.
 */
(function () {
    'use strict';
    const PATH = '/home/web_user/.config/azahar-emu/sdl2-config.ini';
    const WANT = {
        Core: { cpu_clock_percentage: null },
        Renderer: {
            shaders_accurate_mul: '0',
            use_disk_shader_cache: '1',
            async_shader_compilation: '1',
            disable_right_eye_render: '1',
            render_3d: '0',
            resolution_factor: '1',
            texture_filter: '0',
        },
        Audio: {
            enable_dsp_lle: '0',
            enable_dsp_lle_thread: '0',
            enable_audio_stretching: '0',
            volume: '0',
        },
    };

    function patchIni(text) {
        const lines = text ? text.split('\n') : [];
        const done = new Set();
        let section = '';
        const out = [];
        const flush = (sec) => {
            const want = WANT[sec];
            if (!want) return;
            for (const [k, v] of Object.entries(want)) {
                if (v !== null && !done.has(`${sec}.${k}`)) { out.push(`${k} = ${v}`); done.add(`${sec}.${k}`); }
            }
        };
        const seenSections = new Set();
        for (const line of lines) {
            const m = /^\s*\[([^\]]+)\]\s*$/.exec(line);
            if (m) { flush(section); section = m[1]; seenSections.add(section); out.push(line); continue; }
            const kv = /^\s*([A-Za-z0-9_\\]+)\s*=/.exec(line);
            const want = WANT[section];
            if (kv && want && kv[1] in want && want[kv[1]] !== null) {
                out.push(`${kv[1]} = ${want[kv[1]]}`);
                done.add(`${section}.${kv[1]}`);
                continue;
            }
            out.push(line);
        }
        flush(section);
        for (const sec of Object.keys(WANT)) {
            if (seenSections.has(sec)) continue;
            const entries = Object.entries(WANT[sec]).filter(([, v]) => v !== null);
            if (!entries.length) continue;
            out.push(`[${sec}]`);
            for (const [k, v] of entries) out.push(`${k} = ${v}`);
        }
        return out.join('\n');
    }

    window.AzaharPreInit = function (module) {
        const FS = module.FS;
        let text = '';
        try { text = FS.readFile(PATH, {encoding: 'utf8'}); } catch (_) {}
        FS.mkdirTree(PATH.slice(0, PATH.lastIndexOf('/')));
        FS.writeFile(PATH, patchIni(text));
        console.info('[iPad] engine config written');
    };
    window.IpadConfig = {patchIni};
})();
