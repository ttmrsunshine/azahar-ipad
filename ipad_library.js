/**
 * iPad edition: the game library behind the home menu.
 *
 * Games are copied once into the browser's private storage (OPFS, the same
 * "playables" store the engine uses, so a stored game starts through the
 * engine's own ?play= path). The copy runs in a worker with a sync access
 * handle, which Safari supports. Title and icon are read from the game's
 * SMDH (decrypted .3ds/.cci/.cxi/.cia).
 */
(function () {
    'use strict';

    const DIR = 'playables';

    async function sha256Hex(text) {
        const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    function urlFor(file) { return `local-file:${file.name}:${file.size}:${file.lastModified || 0}`; }

    async function dir() {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(DIR, {create: true});
    }

    // ---------- game info (title + icon) ----------
    async function bytesAt(file, offset, length) {
        return new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
    }
    const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
    const magic = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
    const align = (v, a) => Math.ceil(v / a) * a;

    async function smdhFromNcch(file, base) {
        const h = await bytesAt(file, base, 0x200);
        if (magic(h, 0x100) !== 'NCCH') return null;
        const exefsOff = base + u32(h, 0x1A0) * 0x200;
        if (!u32(h, 0x1A0)) return null;
        const eh = await bytesAt(file, exefsOff, 0x200);
        for (let i = 0; i < 10; i++) {
            const e = i * 16;
            let name = '';
            for (let k = 0; k < 8 && eh[e + k]; k++) name += String.fromCharCode(eh[e + k]);
            if (name === 'icon') {
                const smdh = await bytesAt(file, exefsOff + 0x200 + u32(eh, e + 8), 0x36C0);
                return magic(smdh, 0) === 'SMDH' ? smdh : null;
            }
        }
        return null;
    }

    async function findSmdh(file) {
        const head = await bytesAt(file, 0, 0x4000);
        if (magic(head, 0x100) === 'NCSD') return smdhFromNcch(file, u32(head, 0x120) * 0x200);
        if (magic(head, 0x100) === 'NCCH') return smdhFromNcch(file, 0);
        if (u32(head, 0) === 0x2020) { // CIA
            const cert = align(0x2020, 64);
            const ticket = align(cert + u32(head, 0x08), 64);
            const tmd = align(ticket + u32(head, 0x0C), 64);
            const content = align(tmd + u32(head, 0x10), 64);
            const fromNcch = await smdhFromNcch(file, content).catch(() => null);
            if (fromNcch) return fromNcch;
            const contentSize = Number(new DataView(head.buffer).getBigUint64(0x18, true));
            const meta = align(content + contentSize, 64);
            if (u32(head, 0x14)) {
                const smdh = await bytesAt(file, meta + 0x400, 0x36C0);
                if (magic(smdh, 0) === 'SMDH') return smdh;
            }
        }
        return null;
    }

    function smdhTitle(smdh) {
        const read = (lang) => {
            const o = 0x8 + lang * 0x200;
            let s = '';
            for (let i = 0; i < 0x80; i += 2) {
                const c = smdh[o + i] | (smdh[o + i + 1] << 8);
                if (!c) break;
                s += String.fromCharCode(c);
            }
            return s.trim();
        };
        for (const lang of [3, 1, 0, 2, 4, 5]) { const t = read(lang); if (t) return t; }
        return '';
    }

    function smdhIcon(smdh) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 48;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(48, 48);
        let p = 0x24C0;
        for (let ty = 0; ty < 48; ty += 8) {
            for (let tx = 0; tx < 48; tx += 8) {
                for (let k = 0; k < 64; k++) {
                    const x = tx + ((k & 1) | ((k >> 1) & 2) | ((k >> 2) & 4));
                    const y = ty + (((k >> 1) & 1) | ((k >> 2) & 2) | ((k >> 3) & 4));
                    const v = smdh[p] | (smdh[p + 1] << 8);
                    p += 2;
                    const o = (y * 48 + x) * 4;
                    img.data[o] = ((v >> 11) & 31) * 255 / 31;
                    img.data[o + 1] = ((v >> 5) & 63) * 255 / 63;
                    img.data[o + 2] = (v & 31) * 255 / 31;
                    img.data[o + 3] = 255;
                }
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas.toDataURL('image/png');
    }

    async function gameInfo(file) {
        const fallback = file.name.replace(/\.[^.]+$/, '').replace(/\s*\((?:[^)]*)\)\s*/g, ' ').replace(/\s+decrypted\s*$/i, '').trim();
        try {
            const smdh = await findSmdh(file);
            if (smdh) return {title: smdhTitle(smdh) || fallback, icon: smdhIcon(smdh)};
        } catch (e) { console.warn('[iPad library] could not read game info', e); }
        return {title: fallback, icon: ''};
    }

    // ---------- import worker ----------
    const WORKER = `
      onmessage = async (ev) => {
        const {file, romName, metaName, meta} = ev.data;
        let rom, dir;
        try {
          const root = await navigator.storage.getDirectory();
          dir = await root.getDirectoryHandle('${DIR}', {create: true});
          rom = await (await dir.getFileHandle(romName, {create: true})).createSyncAccessHandle();
          rom.truncate(0);
          const CHUNK = 8 << 20;
          for (let off = 0; off < file.size; off += CHUNK) {
            const buf = new Uint8Array(await file.slice(off, off + CHUNK).arrayBuffer());
            if (rom.write(buf, {at: off}) !== buf.length) throw new Error('Speicher voll?');
            postMessage({progress: Math.min(1, (off + buf.length) / file.size)});
          }
          rom.flush(); rom.close(); rom = null;
          const m = await (await dir.getFileHandle(metaName, {create: true})).createSyncAccessHandle();
          const text = new TextEncoder().encode(JSON.stringify(meta));
          m.truncate(0); m.write(text, {at: 0}); m.flush(); m.close();
          postMessage({done: true});
        } catch (e) {
          try { rom && rom.close(); } catch (_) {}
          try { dir && await dir.removeEntry(romName); } catch (_) {}
          postMessage({error: String(e && e.message || e)});
        }
      };`;
    let workerUrl = null;

    async function importFile(file, onProgress) {
        if (!navigator.storage?.getDirectory) throw new Error('Dieser Browser kann keine Spiele dauerhaft speichern.');
        try { await navigator.storage.persist?.(); } catch (_) {}
        const est = await navigator.storage.estimate?.().catch(() => null);
        if (est && est.quota && est.quota - est.usage < file.size + 64 * 1024 * 1024) {
            throw new Error(`Nicht genug Speicher frei (${(file.size / 1073741824).toFixed(2)} GB nötig).`);
        }
        const url = urlFor(file);
        const key = await sha256Hex(url);
        const info = await gameInfo(file);
        const meta = {url, name: file.name, title: info.title, icon: info.icon, addedAt: Date.now()};
        workerUrl ||= URL.createObjectURL(new Blob([WORKER], {type: 'text/javascript'}));
        await new Promise((resolve, reject) => {
            const w = new Worker(workerUrl);
            w.onmessage = (ev) => {
                const m = ev.data;
                if (m.progress !== undefined) onProgress?.(m.progress);
                else if (m.done) { w.terminate(); resolve(); }
                else if (m.error) { w.terminate(); reject(new Error(m.error)); }
            };
            w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'Import fehlgeschlagen')); };
            w.postMessage({file, romName: `${key}.rom`, metaName: `${key}.json`, meta});
        });
        return meta;
    }

    // Names in the folder. Safari versions differ in which directory
    // iterators they offer, so try each.
    async function names(d) {
        const out = [];
        if (d.keys) { try { for await (const n of d.keys()) out.push(n); return out; } catch (_) { out.length = 0; } }
        if (d.entries) { try { for await (const [n] of d.entries()) out.push(n); return out; } catch (_) { out.length = 0; } }
        if (d.values) { for await (const h of d.values()) out.push(h.name); }
        return out;
    }

    async function list() {
        const d = await dir();
        const out = [];
        for (const name of await names(d)) {
            if (!name.endsWith('.json')) continue;
            try {
                const meta = JSON.parse(await (await (await d.getFileHandle(name)).getFile()).text());
                const rom = await (await d.getFileHandle(name.slice(0, -5) + '.rom')).getFile();
                out.push({...meta, size: rom.size, key: name.slice(0, -5)});
            } catch (_) { /* incomplete entry */ }
        }
        out.sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name));
        return out;
    }

    async function remove(key) {
        const d = await dir();
        await d.removeEntry(`${key}.json`).catch(() => {});
        await d.removeEntry(`${key}.rom`).catch(() => {});
    }

    async function usage() {
        const est = await navigator.storage.estimate?.().catch(() => null);
        return est || null;
    }

    window.IpadLibrary = {importFile, list, remove, usage};
})();
