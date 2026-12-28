/**
 * Her idle loop. Between messages she plays her moving idle clips, one after another; a feeling (a new line, a tap)
 * takes over for a moment and then she goes back to the loop by herself. The timing follows Duet Staging's idle rotation.
 * No file is made, changed or deleted here: it only decides which of her own pictures shows, and when.
 */

export const MOVES = { sway: 'Sway', breathe: 'Breathe', bouncy: 'Bouncy', float: 'Float', still: 'Still' };
export const PACES = { slow: ['Slow', 45], normal: ['Normal', 24], quick: ['Quick', 13] };
const MOVING = /\.(gif|webp|apng|avif)$/i;
/* after a heavy line she keeps to her calm clips */
const HEAVY = new Set(['sad', 'angry', 'scared', 'worried', 'disgusted', 'hurt', 'tired', 'grief', 'fear', 'anger', 'sadness', 'remorse', 'disappointment', 'nervousness', 'annoyance', 'disapproval', 'disgust']);
const FACE_WAIT = 3000;

export const bare = (url) => String(url || '').split('?')[0];
export const isMoving = (path) => MOVING.test(bare(path));

export function loopPrefs(b) {
    const l = b.loop && typeof b.loop === 'object' ? b.loop : {};
    b.loop = {
        on: l.on !== false,
        pace: PACES[l.pace] ? l.pace : 'normal',
        stay: Math.min(60, Math.max(4, Number(l.stay) || 14)),
        move: MOVES[l.move] ? l.move : 'sway',
        out: l.out && typeof l.out === 'object' && !Array.isArray(l.out) ? l.out : {},
    };
    return b.loop;
}

/* Her loop: every moving clip she has, calm ones and ones that fit her last feeling twice as often. Heavy feeling: calm ones only, when she has any */
export function mixFor(clips, { feeling = '', moodOf = () => '', out = [] } = {}) {
    const left = clips.filter((c) => isMoving(c) && !out.includes(bare(c)));
    const calm = left.filter((c) => { const m = moodOf(c); return !m || m === 'neutral'; });
    if (HEAVY.has(feeling) && calm.length) return calm;
    const near = feeling && feeling !== 'neutral' ? left.filter((c) => moodOf(c) === feeling) : [];
    return [...left, ...calm, ...near];
}

export function nextClip(mix, last = [], rnd = Math.random) {
    if (!mix.length) return '';
    const kinds = new Set(mix.map(bare)).size;
    /* never the one that just played, and with enough clips not the one before it either */
    const skip = last.slice(-Math.min(2, kinds - 1)).map(bare);
    const pool = kinds > 1 ? mix.filter((c) => !skip.includes(bare(c))) : mix;
    return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
}

export function dwell(pace, { alone = false, rnd = Math.random } = {}) {
    const s = (PACES[pace] || PACES.normal)[1];
    return Math.round(Math.max(8, s * (alone ? 0.6 : 1)) * 1000 * (0.85 + rnd() * 0.3));
}

/* What she is doing now: 'act' (you tapped her), 'feel' (her line's expression) or 'rest' (the loop) */
export function makeIdle({ now = () => Date.now(), rnd = Math.random } = {}) {
    let who = '';
    let lines = -1;
    let face = null;
    let feelTill = 0;
    let waitTill = 0;
    let act = null;
    let cur = '';
    let next = 0;
    let past = [];
    let stays = 0;
    /* pictures that would not load; tried again after ten minutes */
    const bad = new Map();
    const isBad = (path) => now() - (bad.get(bare(path)) ?? -Infinity) < 600000;
    const me = {
        meet(avatar) {
            if (avatar === who) return;
            who = avatar; lines = -1; face = null; feelTill = 0; waitTill = 0; act = null; cur = ''; next = 0; past = [];
        },
        /* Her newest line and its feeling. SillyTavern names the feeling a moment after the line lands, so a new line waits for it */
        feel({ count, look, sure, stay }) {
            const first = lines === -1;
            const fresh = count !== lines;
            lines = count;
            stays = stay;
            if (look !== face || first || (fresh && sure)) { face = look; waitTill = 0; feelTill = now() + stay * 1000; act = null; }
            else if (fresh) waitTill = now() + FACE_WAIT;
        },
        tick() {
            if (waitTill && now() >= waitTill) { waitTill = 0; feelTill = now() + stays * 1000; }
            if (act && now() >= act.till) act = null;
        },
        hold() { if (now() < feelTill) feelTill = now() + stays * 1000; },
        touch(path, ms) { act = { path, till: now() + ms }; },
        phase: () => (act && now() < act.till ? 'act' : now() < feelTill ? 'feel' : 'rest'),
        actPath: () => act?.path || '',
        due: () => !!cur && now() >= next,
        current: () => cur,
        /* the clip to show while resting; a new one only when its time is up or it is no longer hers */
        clip(mix, wait) {
            const good = mix.filter((c) => !isBad(c));
            const held = good.find((c) => bare(c) === bare(cur));
            if (held && now() < next) return held;
            cur = nextClip(good, past, rnd);
            if (cur) { past = [...past, cur].slice(-3); next = now() + wait; }
            return cur;
        },
        drop(path) { bad.set(bare(path), now()); if (bare(cur) === bare(path)) { cur = ''; next = 0; } if (act && bare(act.path) === bare(path)) act = null; },
        isBad,
    };
    return me;
}
