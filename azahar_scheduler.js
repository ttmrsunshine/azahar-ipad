// Keep UI and benchmark scheduling identical. Alternative task sources let CPU
// traces distinguish refresh waits from GPU backpressure. RAF remains the default:
// uninterrupted posted tasks lengthened Mario slices without improving guest speed.
(function () {
    'use strict';
    const requested = new URLSearchParams(location.search).get('scheduler');
    const mode = requested === 'message' || requested === 'timer' ? requested : 'raf';
    const channel = new MessageChannel();
    const pending = new Map();
    let nextHandle = 1;
    const rafChains = new Map();
    channel.port1.onmessage = event => {
        const callback = pending.get(event.data);
        pending.delete(event.data);
        callback?.(performance.now());
    };
    window.AzaharScheduler = {
        mode,
        request(callback) {
            // iPad edition: window.AZ_FRAME_DIVIDER = 2 runs the emulator on every
            // second display refresh (30 Hz on a 60 Hz screen). Each run then gets
            // about twice the work budget, the page presents half as many frames
            // (less GPU work and battery), and per-callback overhead is halved.
            const divider = Math.max(1, Math.floor(Number(window.AZ_FRAME_DIVIDER) || 1));
            if (mode === 'raf' && divider > 1) {
                const handle = nextHandle++;
                let left = divider;
                const step = time => {
                    if (!rafChains.has(handle)) return;
                    if (--left > 0) { rafChains.set(handle, requestAnimationFrame(step)); return; }
                    rafChains.delete(handle);
                    callback(time);
                };
                rafChains.set(handle, requestAnimationFrame(step));
                return -handle;
            }
            if (mode === 'raf') return requestAnimationFrame(callback);
            if (mode === 'timer') return setTimeout(() => callback(performance.now()), 0);
            const handle = nextHandle++;
            pending.set(handle, callback);
            channel.port2.postMessage(handle);
            return handle;
        },
        cancel(handle) {
            if (mode === 'raf' && handle < 0) {
                const raf = rafChains.get(-handle);
                if (raf !== undefined) cancelAnimationFrame(raf);
                rafChains.delete(-handle);
                return;
            }
            if (mode === 'raf') cancelAnimationFrame(handle);
            else if (mode === 'timer') clearTimeout(handle);
            else pending.delete(handle);
        },
    };
})();
