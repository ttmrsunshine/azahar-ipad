/**
 * iPad edition: keeps the games' own save data (and the virtual SD card /
 * system NAND, minus installed game content) between visits.
 *
 * The engine keeps its user directory in memory only, so in-game saves were
 * lost on every reload. This copies that directory into IndexedDB while a
 * game runs, when the tab is hidden and before going back to the home menu,
 * and writes it back into the emulator before a game starts.
 */
(function () {
    'use strict';

    const ROOT = '/home/web_user/.local/share/azahar-emu';
    const DB = 'azahar-ipad-userdata';
    const STORE = 'snapshot';
    const MAX_FILE = 32 * 1024 * 1024;   // installed game content is skipped
    const SKIP = /\/content\//i;

    function openDb() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(DB, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    async function dbGet() {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const r = db.transaction(STORE).objectStore(STORE).get('files');
            r.onsuccess = () => resolve(r.result || null);
            r.onerror = () => reject(r.error);
        });
    }
    async function dbPut(value) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put(value, 'files');
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    // Start reading right away, in parallel with the engine download.
    const loaded = dbGet().catch((e) => { console.warn('[iPad saves] read failed', e); return null; });
    let restored = false;
    let lastSignature = '';

    function getModule() { return window.AzaharUI?.getModule?.() || null; }

    function restoreInto(module, snapshot) {
        if (restored || !module || !snapshot?.files?.length) { restored = restored || !!module; return; }
        const FS = module.FS;
        let count = 0;
        for (const f of snapshot.files) {
            try {
                const dir = f.path.slice(0, f.path.lastIndexOf('/'));
                FS.mkdirTree(dir);
                FS.writeFile(f.path, f.data);
                count++;
            } catch (e) { console.warn('[iPad saves] restore', f.path, e); }
        }
        restored = true;
        window.AzaharUI?.log?.(`Spielstände wiederhergestellt (${count} Dateien).`);
    }

    async function restore() {
        const module = getModule();
        if (!module || restored) return;
        restoreInto(module, await loaded);
    }

    // The shader cache grows while playing; copying it every 30 s stalled the
    // game and used a lot of memory. It is only saved when leaving the page.
    const SHADERS = /\/shaders\//i;
    let lastShaderSnapshot = null;

    function collect(FS, withShaders) {
        const files = [];
        const walk = (dir) => {
            let names;
            try { names = FS.readdir(dir); } catch (_) { return; }
            for (const name of names) {
                if (name === '.' || name === '..') continue;
                const path = `${dir}/${name}`;
                let st;
                try { st = FS.stat(path); } catch (_) { continue; }
                if (FS.isDir(st.mode)) { walk(path); continue; }
                if (!FS.isFile(st.mode) || st.size > MAX_FILE || SKIP.test(path)) continue;
                if (!withShaders && SHADERS.test(path)) continue;
                try { files.push({path, data: FS.readFile(path), mtime: +st.mtime || 0, size: st.size}); } catch (_) {}
            }
        };
        walk(ROOT);
        return files;
    }

    let saving = null;
    async function snapshot(withShaders = false) {
        const module = getModule();
        if (!module || !restored) return false;
        if (saving) return saving;
        saving = (async () => {
            try {
                let files = collect(module.FS, withShaders);
                if (withShaders) lastShaderSnapshot = files.filter((f) => SHADERS.test(f.path));
                else if (lastShaderSnapshot) files = files.concat(lastShaderSnapshot);
                else {
                    // Keep the shader files that were restored at start.
                    const prev = await loaded;
                    files = files.concat((prev?.files || []).filter((f) => SHADERS.test(f.path)));
                }
                const signature = files.map((f) => `${f.path}:${f.size}:${f.mtime}`).join('|');
                if (signature === lastSignature) return true;
                await dbPut({savedAt: Date.now(), files});
                lastSignature = signature;
                return true;
            } catch (e) {
                console.warn('[iPad saves] snapshot failed', e);
                return false;
            } finally {
                saving = null;
            }
        })();
        return saving;
    }

    // Restore as soon as the engine exists, before a game is loaded.
    window.addEventListener('azahar-initialized', () => {
        loaded.then((snap) => restoreInto(getModule(), snap));
    });
    // Belt and braces: hold game loading until the restore has happened.
    function wrapLoader() {
        const ui = window.AzaharUI;
        if (!ui || ui.__ipadWrapped) return !!ui;
        const original = ui.loadRomBytes;
        ui.loadRomBytes = async function (...args) {
            if (!ui.isInitialized()) await ui.initializeEmulator();
            await restore();
            return original.apply(this, args);
        };
        ui.__ipadWrapped = true;
        return true;
    }
    if (!wrapLoader()) document.addEventListener('DOMContentLoaded', wrapLoader);

    // Game saves every 2 minutes (small); everything incl. shaders on leaving.
    setInterval(() => { if (window.AzaharUI?.isRunning?.()) void snapshot(false); }, 120000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void snapshot(true); });
    window.addEventListener('pagehide', () => { void snapshot(true); });

    window.IpadSaves = {snapshot, restore};
})();
