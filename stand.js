/**
 * How she stands on the stage: one steady picture, room to step aside, and a place you can drag her to.
 *
 * - showPicture() keeps the picture that is already up when nothing changed, and cross-fades when it did.
 *   Before 0.7.0 every SillyTavern event rebuilt the <img>, so her clip restarted and the size jumped.
 * - tidyPick() steps past pictures with a solid box behind them. The files are only read, never changed.
 * - place() measures the open panels and moves her into the free part of the stage.
 */

const FADE = 260;
const BOX_KEY = 'duet-stage:boxed';
const boxed = new Map();
try { Object.entries(JSON.parse(localStorage.getItem(BOX_KEY) || '{}')).forEach(([k, v]) => boxed.set(k, !!v)); } catch { /* private window */ }

const bare = (url) => String(url || '').split('?')[0];

/* true when all four corners are filled in, so the picture would show as a square on the stage */
export async function isBoxed(url) {
    const key = bare(url);
    if (!key) return false;
    if (boxed.has(key)) return boxed.get(key);
    const answer = await new Promise((done) => {
        const img = new Image();
        img.onload = () => {
            try {
                const c = document.createElement('canvas');
                c.width = c.height = 24;
                const g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(img, 0, 0, 24, 24);
                const d = g.getImageData(0, 0, 24, 24).data;
                done([0, 23, 23 * 24, 24 * 24 - 1].every((i) => d[i * 4 + 3] > 200));
            } catch { done(null); }
        };
        img.onerror = () => done(null);
        img.src = url;
    });
    if (answer === null) return false;
    boxed.set(key, answer);
    try { localStorage.setItem(BOX_KEY, JSON.stringify(Object.fromEntries([...boxed].slice(-1500)))); } catch { /* full or private */ }
    return answer;
}

/* The same mood without a box behind her: the plain file for the mood first, then its other stills and clips. '' when there is none. */
export async function tidyPick(url, list) {
    if (!(await isBoxed(url))) return url;
    const me = list.find((s) => bare(s.path) === bare(url));
    const label = String(me?.label || '').toLowerCase();
    if (!label) return '';
    const stem = (p) => decodeURIComponent(bare(p).split('/').pop()).replace(/\.[^.]+$/, '').toLowerCase();
    const same = list.filter((s) => String(s.label).toLowerCase() === label && bare(s.path) !== bare(url))
        .sort((a, b) => (stem(a.path) === label ? 0 : 1) - (stem(b.path) === label ? 0 : 1));
    for (const s of same) if (!(await isBoxed(s.path))) return s.path;
    return '';
}

function standOf(fig) {
    let stand = fig.querySelector(':scope > .dv-stand');
    if (!stand) {
        stand = document.createElement('div');
        stand.className = 'dv-stand';
        fig.prepend(stand);
    }
    return stand;
}

/* Put a picture on a figure. The same picture stays untouched, so a clip keeps playing. */
export function showPicture(fig, { url, name, sprite, idle, fallback, gone }) {
    const stand = standOf(fig);
    let cap = fig.querySelector(':scope > figcaption');
    if (!cap) { cap = document.createElement('figcaption'); fig.append(cap); }
    if (cap.textContent !== name) cap.textContent = name;
    const want = bare(url);
    const flags = () => {
        fig.classList.toggle('is-sprite', !!sprite);
        fig.classList.toggle('is-idle', !!idle);
        fig.classList.toggle('is-empty', !url);
    };
    if (fig.dataset.pic === want) { flags(); return; }
    fig.dataset.pic = want;
    const old = [...stand.querySelectorAll('img')];
    const drop = () => old.forEach((img) => {
        img.classList.add('is-leaving');
        setTimeout(() => img.remove(), FADE);
    });
    if (!url) { drop(); flags(); return; }
    const img = document.createElement('img');
    img.alt = name;
    img.draggable = false;
    img.className = 'is-coming';
    img.dataset.sprite = sprite ? '1' : '';
    const arrive = () => {
        if (fig.dataset.pic !== want) return;      /* a newer picture was asked for while this one loaded */
        flags();
        drop();
        stand.append(img);
        /* the new picture picks up the sway where the old one is, so the change never jumps */
        try {
            const from = old[old.length - 1]?.getAnimations?.().find((a) => a.animationName);
            const to = img.getAnimations?.().find((a) => a.animationName);
            if (from && to && from.animationName === to.animationName) to.currentTime = from.currentTime;
        } catch { /* no sway running */ }
        requestAnimationFrame(() => requestAnimationFrame(() => img.classList.remove('is-coming')));
    };
    img.addEventListener('load', arrive, { once: true });
    img.addEventListener('error', () => {
        if (fig.dataset.pic !== want) return;
        if (gone) { delete fig.dataset.pic; gone(); return; }
        if (fallback && bare(fallback) !== want) showPicture(fig, { url: fallback, name, sprite: false, idle: false, fallback: '' });
        else { fig.classList.add('is-empty'); drop(); }
    }, { once: true });
    img.src = url;
}

const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function hop(fig) {
    if (!quiet()) standOf(fig).animate([{ translate: '0 0' }, { translate: '0 -14px' }, { translate: '0 0' }, { translate: '0 -4px' }, { translate: '0 0' }], { duration: 460, easing: 'ease-out' });
}
export function fidget(fig) {
    if (!quiet()) standOf(fig).animate([{ rotate: '0deg' }, { rotate: '-1.6deg' }, { rotate: '1.1deg' }, { rotate: '0deg' }], { duration: 760, easing: 'ease-in-out' });
}

/* ---------------- where she stands ---------------- */

/* anything that can cover the stage. Panels from the other extensions she uses are named here; missing ones are skipped */
const PANELS = ['#duet-game', '#sheld', '#duet-drawer', '#duet-side-panel', '#duet-lib-panel', '#ssp-info', '#stcc-dock-right', '#stcc-dock-left',
    '#left-nav-panel', '#right-nav-panel', '.drawer-content.openDrawer', '#duet-imagegen-panel', '#com69-side-hud-left', '#com69-side-hud-right'];
/* these are open all the time, so they make room but do not count as "a menu opened" */
const STEADY = new Set(['#duet-game', '#sheld', '#stcc-dock-right', '#stcc-dock-left', '#ssp-info', '#com69-side-hud-left', '#com69-side-hud-right']);
const HER_MIN = 300;
const CHAT_MIN = 400;

/* Free stretches of [from, to] once the panels are taken out */
export function freeSpans(from, to, blocks) {
    let spans = [[from, to]];
    for (const [a, b] of blocks) {
        spans = spans.flatMap(([l, r]) => {
            if (b <= l || a >= r) return [[l, r]];
            const out = [];
            if (a > l) out.push([l, a]);
            if (b < r) out.push([b, r]);
            return out;
        });
    }
    return spans.filter(([l, r]) => r - l > 1);
}

/* Where she goes. Everything is in stage pixels.
   chat: [left, right]; want: her full width; x: the middle you dragged her to, or null */
export function planStand({ width, blocks, chat, want, x }) {
    const spans = freeSpans(0, width, blocks);
    if (!spans.length) return { mid: width / 2, size: want, chatWidth: null, behind: true };
    if (x !== null && x !== undefined) {
        /* her own spot, pushed out of any panel that covers it */
        const home = spans.slice().sort((p, q) => gap(p, x) - gap(q, x) || (q[1] - q[0]) - (p[1] - p[0]))[0];
        const size = Math.min(want, Math.max(HER_MIN * 0.7, home[1] - home[0]));
        const mid = Math.min(home[1] - size / 2, Math.max(home[0] + size / 2, x));
        return { mid, size, chatWidth: null, behind: mid + size / 4 > chat[0] && mid - size / 4 < chat[1] };
    }
    const open = freeSpans(0, width, [...blocks, chat]).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]) || q[0] - p[0]);
    const best = open[0];
    if (best && best[1] - best[0] >= HER_MIN) {
        const size = Math.min(want, best[1] - best[0]);
        const slack = best[1] - best[0] - size;
        /* beside the chat, not lost at the far edge of a very wide window */
        const near = best[0] >= chat[1] ? best[0] + Math.min(slack, slack * 0.4) : best[1] - size - Math.min(slack, slack * 0.4);
        return { mid: near + size / 2, size, chatWidth: null, behind: false };
    }
    /* tight: the chat gives up some width before she goes behind it */
    const lane = spans.find(([l, r]) => chat[0] >= l - 1 && chat[0] < r) || spans.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
    const room = lane[1] - Math.max(lane[0], chat[0]);
    if (room >= CHAT_MIN + HER_MIN * 0.7 + 16) {
        const size = Math.min(want, Math.max(HER_MIN * 0.7, Math.min(room * 0.42, room - CHAT_MIN - 16)));
        return { mid: lane[1] - size / 2, size, chatWidth: room - size - 16, behind: false };
    }
    const size = Math.min(want, Math.max(HER_MIN * 0.7, room * 0.7));
    return { mid: lane[1] - size / 2, size, chatWidth: Math.max(260, room), behind: true };
}
const gap = ([l, r], x) => (x < l ? l - x : x > r ? x - r : 0);

const shown = (el) => {
    if (!el || el.hidden) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return null;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 80 ? r : null;
};

let api = null;
let sig = '';
let drag = null;

function home() {
    const s = api.prefs();
    if (!s.stand || typeof s.stand !== 'object') s.stand = {};
    const st = s.stand;
    if (typeof st.x !== 'number' || !Number.isFinite(st.x)) st.x = null;
    st.size = Math.min(1.4, Math.max(0.5, Number(st.size) || 1));
    st.flip = !!st.flip;
    return st;
}

/* You stand left of the chat when the window has room for you, the chat and her. 0 when it does not */
export function planYou({ from, to, chat, height }) {
    const w = Math.round(Math.min(340, Math.max(200, height * 0.36)));
    return to - from - chat - w - 90 >= 420 ? w : 0;
}

function youRoom(box, blocks, scene) {
    let w = 0;
    if (api.you?.()) {
        const comp = document.getElementById('duet-composer');
        const from = blocks.filter(([a]) => a < box.width * 0.2).reduce((m, [, b]) => Math.max(m, b), 0);
        const to = blocks.filter(([a]) => a > box.width * 0.4).reduce((m, [a]) => Math.min(m, a), box.width);
        const held = comp?.style.width;
        if (held) comp.style.removeProperty('width');
        w = planYou({ from, to, chat: comp?.offsetWidth || 720, height: box.height });
        if (held) comp.style.setProperty('width', held, 'important');
    }
    scene.classList.toggle('is-you', w > 0);
    if (w) scene.style.setProperty('--you-w', `${w}px`);
    return w;
}

function release(fig) {
    for (const p of ['left', 'right', 'width', 'height']) fig.style.removeProperty(p);
    for (const id of ['duet-log', 'duet-composer', 'duet-under']) document.getElementById(id)?.style.removeProperty('width');
    fig.classList.remove('is-placed', 'is-behind', 'is-turned');
    document.getElementById('duet-scene')?.classList.remove('is-you');
    sig = '';
}

export function place(force) {
    const fig = document.getElementById('duet-fig-r');
    const scene = document.getElementById('duet-scene');
    if (!api || !fig || !scene) return;
    const box = scene.getBoundingClientRect();
    if (!api.on() || box.width < 700 || window.innerWidth <= 820) { if (fig.classList.contains('is-placed')) release(fig); return; }
    const blocks = [];
    let menu = false;
    const seen = new Set();
    for (const sel of PANELS) {
        for (const el of document.querySelectorAll(sel)) {
            if (seen.has(el)) continue;
            const r = shown(el);
            if (!r) continue;
            const a = r.left - box.left;
            const b = r.right - box.left;
            const tall = Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top);
            if (tall < box.height * 0.3 || b <= 4 || a >= box.width - 4) continue;
            seen.add(el);
            blocks.push([Math.round(a), Math.round(b)]);
            if (!STEADY.has(sel)) menu = true;
        }
    }
    const st = home();
    const you = youRoom(box, blocks, scene);
    const log = document.getElementById('duet-log');
    const composer = document.getElementById('duet-composer');
    const nowSig = JSON.stringify([Math.round(box.width), Math.round(box.height), blocks, st.x, st.size, st.flip, menu, you, fig.dataset.pic || '']);
    if (!force && nowSig === sig) return;
    sig = nowSig;
    /* measure the chat at its own width first */
    for (const el of [log, composer, document.getElementById('duet-under')]) el?.style.removeProperty('width');
    const c = shown(composer) || shown(log);
    const chat = c ? [c.left - box.left, c.right - box.left + 12] : [0, 0];
    if (you) blocks.push([0, Math.round(chat[0])]);
    const tall = box.height * 0.95 * st.size;
    const want = Math.min(tall, box.width * 0.6);
    const plan = planStand({ width: box.width, blocks, chat, want, x: st.x === null ? null : st.x * box.width });
    const set = (k, v) => fig.style.setProperty(k, v, 'important');
    set('left', `${Math.round(plan.mid - plan.size / 2)}px`);
    set('right', 'auto');
    set('width', `${Math.round(plan.size)}px`);
    set('height', `${Math.round(Math.min(tall, box.height * 1.15))}px`);
    if (plan.chatWidth && c && plan.chatWidth < c.width) {
        for (const el of [log, composer, document.getElementById('duet-under')]) el?.style.setProperty('width', `${Math.round(plan.chatWidth)}px`, 'important');
    }
    fig.classList.add('is-placed');
    fig.classList.toggle('is-behind', plan.behind);
    fig.classList.toggle('is-turned', st.flip !== (menu && api.turns()));
}

function bar(fig) {
    if (fig.querySelector('.dv-standbar')) return;
    const el = document.createElement('div');
    el.className = 'dv-standbar';
    el.setAttribute('role', 'toolbar');
    el.setAttribute('aria-label', 'Move her');
    el.innerHTML = `<span aria-hidden="true">✋ drag me</span>
<button type="button" data-stand="flip" aria-label="Flip her" title="Flip">⇄</button>
<button type="button" data-stand="small" aria-label="Smaller" title="Smaller">−</button>
<button type="button" data-stand="big" aria-label="Bigger" title="Bigger">+</button>
<button type="button" data-stand="home" aria-label="Put her back" title="Put her back">↺</button>`;
    fig.append(el);
    el.addEventListener('click', (ev) => {
        const what = ev.target.closest('[data-stand]')?.dataset.stand;
        if (!what) return;
        const st = home();
        if (what === 'flip') st.flip = !st.flip;
        if (what === 'small') st.size = Math.max(0.5, st.size - 0.1);
        if (what === 'big') st.size = Math.min(1.4, st.size + 0.1);
        if (what === 'home') Object.assign(st, { x: null, size: 1, flip: false });
        api.save();
        place(true);
    });
}

export function bootStand(hooks) {
    api = hooks;
    const fig = document.getElementById('duet-fig-r');
    const scene = document.getElementById('duet-scene');
    if (!fig || !scene || fig.dataset.stand) return;
    fig.dataset.stand = '1';
    bar(fig);
    standOf(fig).addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || !fig.classList.contains('is-placed')) return;
        const box = scene.getBoundingClientRect();
        const f = fig.getBoundingClientRect();
        drag = { id: ev.pointerId, off: ev.clientX - (f.left + f.width / 2), box, from: ev.clientX, moved: false };
        try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch { /* a synthetic event */ }
        ev.preventDefault();
    });
    standOf(fig).addEventListener('pointermove', (ev) => {
        if (!drag || drag.id !== ev.pointerId) return;
        if (!drag.moved && Math.abs(ev.clientX - drag.from) < 5) return;
        drag.moved = true;
        fig.classList.add('is-dragging');
        home().x = Math.min(1, Math.max(0, (ev.clientX - drag.off - drag.box.left) / drag.box.width));
        place(true);
    });
    const done = (ev) => {
        if (!drag || drag.id !== ev.pointerId) return;
        if (drag.moved) api.save();
        else if (ev.type === 'pointerup') api.tap?.();
        drag = null;
        fig.classList.remove('is-dragging');
    };
    standOf(fig).addEventListener('pointerup', done);
    standOf(fig).addEventListener('pointercancel', done);
    /* panels from other extensions open without telling anyone, so a light look a few times a second catches them all */
    document.addEventListener('click', () => { setTimeout(place, 30); setTimeout(place, 320); }, true);
    window.addEventListener('resize', () => place());
    setInterval(() => { if (!document.hidden) place(); }, 450);
    place(true);
}
