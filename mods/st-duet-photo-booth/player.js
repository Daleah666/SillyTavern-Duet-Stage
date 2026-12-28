/**
 * Light previews. Every tile shows a small still. Only the clips on screen play, a few at a
 * time, and they let go of their memory as soon as they scroll away.
 */
const SMALL = 280;
const MOST = 8;
const WORKERS = 3;
const DB = 'duet-photo-booth';

let dbp;
function db() {
    dbp ??= new Promise((resolve) => {
        try {
            const r = indexedDB.open(DB, 1);
            r.onupgradeneeded = () => r.result.createObjectStore('small');
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => resolve(null);
        } catch { resolve(null); }
    });
    return dbp;
}
async function kept(key, blob) {
    const d = await db();
    if (!d) return null;
    return new Promise((resolve) => {
        try {
            const store = d.transaction('small', blob ? 'readwrite' : 'readonly').objectStore('small');
            const r = blob ? store.put(blob, key) : store.get(key);
            r.onsuccess = () => resolve(r.result ?? null);
            r.onerror = () => resolve(null);
        } catch { resolve(null); }
    });
}

const urls = new Map(); // print -> small picture, for this page
const making = new Map();

function shrink(source, w, h) {
    const s = Math.min(1, SMALL / Math.min(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
}

async function stillOf(item) {
    if (item.video) {
        const v = document.createElement('video');
        v.muted = true; v.preload = 'auto'; v.src = item.url;
        try {
            await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 15000); });
            return await shrink(v, v.videoWidth, v.videoHeight);
        } finally { v.removeAttribute('src'); v.load(); }
    }
    const blob = await fetch(item.url).then((r) => { if (!r.ok) throw new Error('gone'); return r.blob(); });
    const bmp = await createImageBitmap(blob); // first frame of a GIF
    try { return await shrink(bmp, bmp.width, bmp.height); } finally { bmp.close(); }
}

function small(item) {
    if (urls.has(item.print)) return Promise.resolve(urls.get(item.print));
    if (!making.has(item.print)) {
        making.set(item.print, (async () => {
            let blob = await kept(item.print);
            if (!blob) { blob = await stillOf(item); if (blob) kept(item.print, blob); }
            const url = URL.createObjectURL(blob);
            urls.set(item.print, url);
            return url;
        })().finally(() => making.delete(item.print)));
    }
    return making.get(item.print);
}

export function createPlayer(root, find) {
    const onScreen = new Set();
    const waiting = new Set();
    let busy = 0, timer = 0, on = true, awake = true, hovered = null;

    const work = () => {
        while (busy < WORKERS && waiting.size) {
            // newest first: that's where she is looking now
            const el = [...waiting].at(-1);
            waiting.delete(el);
            const item = el.isConnected && find(el);
            if (!item) continue;
            busy++;
            small(item).then((url) => { const img = el.querySelector('img.s'); if (img) img.src = url; el.classList.add('in'); })
                .catch(() => el.classList.add('gone'))
                .finally(() => { busy--; work(); });
        }
    };

    const near = new IntersectionObserver((entries) => {
        for (const e of entries) {
            if (e.isIntersecting && !e.target.classList.contains('in')) waiting.add(e.target); else waiting.delete(e.target);
        }
        work();
    }, { root, rootMargin: '300px 0px' });

    const seen = new IntersectionObserver((entries) => {
        for (const e of entries) { if (e.isIntersecting) onScreen.add(e.target); else { onScreen.delete(e.target); stop(e.target); } }
        soon();
    }, { root, threshold: 0.4 });

    function start(el) {
        if (el.querySelector('.live')) return;
        const item = find(el);
        if (!item) return;
        const live = document.createElement(item.video ? 'video' : 'img');
        live.className = 'live';
        live.setAttribute('aria-hidden', 'true');
        if (item.video) { live.muted = true; live.loop = true; live.playsInline = true; live.disablePictureInPicture = true; live.onplaying = () => live.classList.add('ok'); } else live.onload = () => live.classList.add('ok');
        live.src = item.url;
        el.append(live);
        if (item.video) live.play().catch(() => {});
    }
    function stop(el) {
        const live = el.querySelector('.live');
        if (!live) return;
        if (live.tagName === 'VIDEO') { live.pause(); live.removeAttribute('src'); live.load(); }
        live.remove();
    }
    // while she scrolls this runs at most every 120 ms, and never waits for her to stop
    function soon() { timer ||= setTimeout(() => { timer = 0; choose(); }, 120); }
    function choose() {
        const all = [...onScreen].filter((el) => { if (el.isConnected) return true; onScreen.delete(el); return false; });
        const box = (root || document.documentElement).getBoundingClientRect();
        const mid = box.top + box.height / 2;
        const far = (el) => { const r = el.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - mid) + (el === hovered ? -1e6 : 0); };
        const go = on && awake && !document.hidden ? new Set(all.filter((el) => el.dataset.moves).sort((a, b) => far(a) - far(b)).slice(0, MOST)) : new Set();
        for (const el of all) if (!go.has(el)) stop(el);
        // two at a time, so starting them never stops the scroll
        const fresh = [...go].filter((el) => !el.querySelector('.live'));
        fresh.slice(0, 2).forEach(start);
        if (fresh.length > 2) soon();
    }
    root.addEventListener('scroll', soon, { passive: true });
    root.addEventListener('pointerover', (ev) => { const el = ev.target.closest?.('[data-p]'); if (el && el !== hovered) { hovered = el; soon(); } });
    document.addEventListener('visibilitychange', soon);

    return {
        /** Call after the tiles were drawn again. */
        refresh() {
            for (const el of [...onScreen]) if (!el.isConnected) onScreen.delete(el);
            near.disconnect(); seen.disconnect(); waiting.clear();
            for (const el of root.querySelectorAll('[data-p]')) {
                const item = find(el);
                const ready = item && urls.get(item.print);
                if (ready) { el.querySelector('img.s').src = ready; el.classList.add('in'); }
                near.observe(el);
                if (el.dataset.moves) seen.observe(el);
            }
            soon();
        },
        play(yes) { on = yes; soon(); },
        awake(yes) { awake = yes; if (!yes) { waiting.clear(); choose(); } else soon(); },
        playing: () => root.querySelectorAll('.live').length,
    };
}
