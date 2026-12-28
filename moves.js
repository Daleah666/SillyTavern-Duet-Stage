/**
 * Her moves: names for her moving clips, the video loops in her SillyTavern gallery, and the sign on the stage that says
 * whether she is moving. Files are only read.
 */
import { bare, isMoving } from './idle.js';

const FILLER = /^(idle|idol|loop|cycle|breath|breathing|anim|animated|video|clip|kneeling|classroom)$/;
const VIDEO = /\.(webm|mp4|m4v)$/i;
export const isVideo = (path) => VIDEO.test(bare(path));
export const stemOf = (path) => { let s = bare(path).split('/').pop() || ''; try { s = decodeURIComponent(s); } catch { /* as it is */ } return s.replace(/\.[^.]+$/, '').toLowerCase(); };
const wordsOf = (path) => stemOf(path).split(/[-_ .]+/).filter(Boolean);

/* "desire-come-here-idle.gif" is "Come here"; feelings: SillyTavern's own names, which only sort the file */
export function moveName(path, feelings = new Set(), who = '') {
    const own = new Set(String(who).toLowerCase().split(/\s+/));
    const all = wordsOf(path);
    const rest = all.filter((w, i) => !FILLER.test(w) && !own.has(w) && !(i === 0 && all.length > 1 && (feelings.has(w) || w === 'neutral')));
    const text = (rest.length ? rest : all.filter((w) => !FILLER.test(w)).slice(0, 1)).join(' ') || 'Idle';
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/* Videos that add something: no clip she already has shares a word with them. feel() makes joy and happy the same word */
export function newVideos(videos, clips, { feel = (w) => w, who = '' } = {}) {
    const own = new Set(String(who).toLowerCase().split(/\s+/));
    const key = (p) => new Set(wordsOf(p).filter((w) => !FILLER.test(w) && !own.has(w) && w !== 'neutral').map((w) => feel(w.replace(/\d+$/, ''))));
    const have = clips.map(key);
    return videos.filter((v) => { const k = key(v); return !have.some((h) => [...k].some((w) => h.has(w))); });
}

/* a WebM says in its first bytes whether it has a see-through background. Without one she would stand in a box */
export function clearVideo(bytes) {
    for (let i = 0; i + 3 < bytes.length; i++) if (bytes[i] === 0x53 && bytes[i + 1] === 0xC0 && (bytes[i + 2] & 0x80) && bytes[i + 3] === 1) return true;
    return false;
}

const shelf = new Map();
let folders = null;
/* The see-through videos in this character's gallery folder. SillyTavern makes a folder when it is asked for one that is not there, so ask which exist first */
export async function galleryVideos(names, headers) {
    const key = names.join('|');
    const kept = shelf.get(key);
    if (kept && Date.now() - kept.at < 300000) return kept.list;
    const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }); return r.ok ? r.json() : []; };
    const list = [];
    try {
        folders = folders || await post('/api/images/folders', {});
        const folder = names.find((n) => Array.isArray(folders) && folders.includes(n));
        const files = folder ? await post('/api/images/list', { folder, type: 7 }) : [];
        for (const f of (Array.isArray(files) ? files : []).filter((x) => VIDEO.test(String(x)))) {
            const path = `/user/images/${encodeURIComponent(folder)}/${encodeURIComponent(f)}`;
            const head = await fetch(path, { headers: { Range: 'bytes=0-4095' } });
            if (head.ok && clearVideo(new Uint8Array(await head.arrayBuffer()).slice(0, 4096))) list.push(path);
        }
    } catch (e) { console.warn('[st-duet-stage] gallery videos', e); }
    shelf.set(key, { at: Date.now(), list });
    return list;
}

/* the sign under her: [state, words]. A tap opens Her moves, or puts right what holds her still */
export function signOf({ pic, moves, pinned, loops, calm, noMotion, name }) {
    if (pinned && !isMoving(pic)) return ['held', '📌 Wearing one picture. Tap to let her move'];
    if (isMoving(pic)) return ['moving', `🟢 Moving · ${name}${calm ? ' · calm' : ''}`];
    if (!moves) return ['none', '🖼️ No moving clips yet, so she sways'];
    if (!loops) return ['held', '⏸️ Loops are off. Tap to turn them on'];
    if (noMotion) return ['held', '⏸️ Windows has animations turned off'];
    return ['feel', '💗 A quick look, then she moves again'];
}
