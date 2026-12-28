/**
 * Photo Booth's album, the server half. It never deletes a picture and never writes over one.
 *
 * "Put away" moves files out of the picture folders into "Photo Booth put away", next to them,
 * and writes down where each one came from, so "Put back" can undo it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const MEDIA = /\.(png|jpe?g|webp|gif|apng|avif|mp4|webm|mov)$/i;
const VIDEO = /\.(mp4|webm|mov)$/i;
const AWAY = 'Photo Booth put away';
const EDGE = 64 * 1024;

export class AlbumTrouble extends Error {
    constructor(message, status = 400) { super(message); this.code = 'album'; this.status = status; }
}

// SillyTavern can hand out folders relative to where it was started
const roots = (dirs) => ({ characters: path.resolve(dirs.characters), images: path.resolve(dirs.userImages) });
const awayRoot = (dirs) => path.join(path.resolve(dirs.root), AWAY);
const listFile = (dirs) => path.join(awayRoot(dirs), 'put-back-list.json');
const notesFile = (dirs) => path.join(dirs.root, 'photo-booth-album.json');

/** "characters/Folder/file.png" to a real path, or nothing when it points anywhere else. */
function locate(dirs, rel) {
    const parts = String(rel || '').split('/');
    const root = roots(dirs)[parts[0]];
    if (parts.length !== 3 || !root) return null;
    const [, folder, file] = parts;
    for (const p of [folder, file]) if (!p || p === '.' || p === '..' || /[\\/:*?"<>|\0]/.test(p)) return null;
    if (!MEDIA.test(file)) return null;
    return { full: path.join(root, folder, file), folder, file, kind: parts[0] };
}

function isPlainFile(full) {
    try { return fs.lstatSync(full).isFile() && !fs.lstatSync(path.dirname(full)).isSymbolicLink(); } catch { return false; }
}

const exists = (full) => { try { fs.lstatSync(full); return true; } catch { return false; } };

function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(data, null, 1));
    fs.renameSync(temp, file);
}

function readJson(file, empty) {
    if (!exists(file)) return empty;
    // a broken list must stop the work, not start a fresh one over it
    try { return { ...empty, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { throw new AlbumTrouble(`"${path.basename(file)}" can't be read, so nothing was changed.`, 500); }
}

/* ---------- looking ---------- */

const seen = new Map(); // full path -> { size, at, print, moves }

/** A quick fingerprint (size plus both ends of the file), so the same picture shows once. */
async function look(full, stat) {
    const old = seen.get(full);
    if (old && old.size === stat.size && old.at === stat.mtimeMs) return old;
    const file = await fs.promises.open(full, 'r');
    try {
        const head = Buffer.alloc(Math.min(EDGE, stat.size));
        await file.read(head, 0, head.length, 0);
        const tail = Buffer.alloc(Math.min(EDGE, Math.max(0, stat.size - head.length)));
        if (tail.length) await file.read(tail, 0, tail.length, stat.size - tail.length);
        const print = createHash('sha1').update(String(stat.size)).update(head).update(tail).digest('hex').slice(0, 20);
        const moves = VIDEO.test(full) || /\.gif$/i.test(full)
            || (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 12, 16) === 'VP8X' && (head[20] & 2) !== 0)
            || (head.length > 8 && head.readUInt32BE(0) === 0x89504e47 && head.includes('acTL'));
        const now = { size: stat.size, at: stat.mtimeMs, print, moves };
        seen.set(full, now);
        return now;
    } finally { await file.close(); }
}

const urlOf = (kind, folder, file) => `${kind === 'characters' ? '/characters' : '/user/images'}/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;

/** The folder a link points at, when that is another folder right beside it. Characters can share one that way. */
function realFolder(root, folder) {
    const full = path.join(root, folder);
    if (path.dirname(full) !== root) return '';
    try {
        const real = fs.realpathSync(full);
        return path.dirname(real) === fs.realpathSync(root) ? path.basename(real) : '';
    } catch { return ''; }
}

async function listFolder(dirs, kind, folder) {
    const root = roots(dirs)[kind];
    const home = realFolder(root, folder);
    if (!home) return [];
    const dir = path.join(root, home);
    let names;
    try { names = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && MEDIA.test(e.name)).map((e) => e.name); } catch { return []; }
    const out = [];
    const next = names.values();
    await Promise.all(Array.from({ length: 12 }, async () => {
        for (const name of next) {
            try {
                const full = path.join(dir, name);
                const l = await look(full, await fs.promises.stat(full));
                out.push({ id: `${kind}/${home}/${name}`, url: urlOf(kind, folder, name), folder, name, kind, video: VIDEO.test(name), moves: l.moves, print: l.print, at: Math.round(l.at) });
            } catch { /* gone or locked right now */ }
        }
    }));
    return out;
}

/** Everything in the asked folders, or in all of them. */
export async function album(dirs, body) {
    const found = [];
    for (const kind of ['characters', 'images']) {
        let folders = body?.[kind];
        if (body?.all) {
            try { folders = fs.readdirSync(roots(dirs)[kind], { withFileTypes: true }).filter((e) => (e.isDirectory() || e.isSymbolicLink()) && !/^[_.]/.test(e.name)).map((e) => e.name); } catch { folders = []; }
        }
        for (const folder of (Array.isArray(folders) ? folders : []).slice(0, 500)) if (typeof folder === 'string' && folder) found.push(...await listFolder(dirs, kind, folder));
    }
    const notes = readJson(notesFile(dirs), { moods: {}, stars: [], ideas: [] });
    return { files: found, ...notes, away: readJson(listFile(dirs), { items: [] }).items.length };
}

/* ---------- her own sorting ---------- */

export function note(dirs, { print, mood, star, idea, dropIdea, nameIdea }) {
    const file = notesFile(dirs);
    const notes = readJson(file, { moods: {}, stars: [], ideas: [] });
    if (/^[0-9a-f]{20}$/.test(String(print || ''))) {
        if (typeof mood === 'string' && /^[a-z]{0,20}$/.test(mood)) { if (mood) notes.moods[print] = mood; else delete notes.moods[print]; }
        if (typeof star === 'boolean') notes.stars = [...notes.stars.filter((x) => x !== print), ...(star ? [print] : [])];
    }
    if (idea && typeof idea === 'object') {
        const words = String(idea.words || '').trim().slice(0, 600);
        const kind = idea.kind === 'picture' ? 'picture' : 'gif';
        const plain = words.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').trim() || words;
        const old = notes.ideas.find((x) => x.words === words && x.kind === kind);
        const label = String(idea.label || '').trim() || old?.label || plain;
        const avoid = kind === 'gif' ? String(idea.avoid || '').trim().slice(0, 600) : '';
        if (words) notes.ideas = [...notes.ideas.filter((x) => x !== old), { kind, emoji: String(idea.emoji || '⭐').slice(0, 8), label: label.slice(0, 28), words, ...(avoid ? { avoid } : {}) }].slice(-40);
    }
    if (dropIdea && typeof dropIdea === 'object') notes.ideas = notes.ideas.filter((x) => x.words !== dropIdea.words || x.kind !== dropIdea.kind);
    if (nameIdea && typeof nameIdea === 'object') {
        const label = String(nameIdea.label || '').trim().slice(0, 28);
        const it = notes.ideas.find((x) => x.words === nameIdea.words && x.kind === nameIdea.kind);
        if (it && label) it.label = label;
    }
    writeJson(file, notes);
    return notes;
}

/* ---------- moving, never deleting ---------- */

const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.');

function saveList(dirs, list) {
    writeJson(listFile(dirs), list);
    const lines = list.items.map((i) => `${i.now}\r\n    came from: ${i.from}`);
    fs.writeFileSync(path.join(awayRoot(dirs), 'READ ME - where they came from.txt'), [
        'Photo Booth moved these here. Nothing was deleted.',
        'To put them back: SillyTavern, Photo Booth, Album, "Put away".', '', ...lines, ''].join('\r\n'));
}

export function putAway(dirs, ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 2000) throw new AlbumTrouble('Pick some pictures first.');
    const spots = [...new Set(ids.map(String))].map((id) => ({ id, spot: locate(dirs, id) }));
    const bad = spots.find((s) => !s.spot || !isPlainFile(s.spot.full));
    if (bad) throw new AlbumTrouble('One of those pictures isn\'t there any more. Nothing was moved.');
    const list = readJson(listFile(dirs), { items: [] });
    const batch = stamp();
    const plan = spots.map(({ id, spot }) => ({ id, spot, now: `${batch}/${spot.kind}/${spot.folder}/${spot.file}` }));
    if (plan.some((p) => exists(path.join(awayRoot(dirs), p.now)))) throw new AlbumTrouble('Wait a second and try again. Nothing was moved.');
    // write the way home first, then move
    const before = list.items;
    list.items = [...before, ...plan.map((p) => ({ from: p.id, now: p.now, batch }))];
    saveList(dirs, list);
    const stuck = [];
    for (const p of plan) {
        const to = path.join(awayRoot(dirs), p.now);
        try { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(p.spot.full, to); } catch { stuck.push(p.id); }
    }
    if (stuck.length) { list.items = list.items.filter((i) => i.batch !== batch || !stuck.includes(i.from)); saveList(dirs, list); }
    return { moved: plan.length - stuck.length, stuck, batch };
}

export function away(dirs) {
    return { items: readJson(listFile(dirs), { items: [] }).items.map((i) => ({ ...i, video: VIDEO.test(i.now), there: isPlainFile(path.join(awayRoot(dirs), i.now)) })), folder: awayRoot(dirs) };
}

export function putBack(dirs, nows) {
    const list = readJson(listFile(dirs), { items: [] });
    const want = new Set((Array.isArray(nows) ? nows : []).map(String));
    const done = [], stuck = [];
    for (const item of list.items.filter((i) => want.has(i.now))) {
        const home = locate(dirs, item.from);
        const here = path.join(awayRoot(dirs), item.now);
        if (home && isPlainFile(home.full) && !exists(here)) { done.push(item.now); continue; } // it never left
        // never on top of a picture that took its place
        if (!home || !isPlainFile(here) || exists(home.full)) { stuck.push(item.now); continue; }
        try { fs.mkdirSync(path.dirname(home.full), { recursive: true }); fs.renameSync(here, home.full); done.push(item.now); } catch { stuck.push(item.now); }
    }
    list.items = list.items.filter((i) => !done.includes(i.now));
    if (done.length) saveList(dirs, list);
    return { back: done.length, stuck };
}

/** One put-away picture, only if it is on the list. */
export function awayFile(dirs, now) {
    const item = readJson(listFile(dirs), { items: [] }).items.find((i) => i.now === String(now));
    const full = item && path.join(awayRoot(dirs), item.now);
    if (!full || !isPlainFile(full)) throw new AlbumTrouble('That picture isn\'t there.', 404);
    return full;
}

/** A copy of a character's card before its cover changes. */
export function keepCard(dirs, avatar) {
    const name = String(avatar || '');
    const full = path.join(dirs.characters, name);
    if (!/\.png$/i.test(name) || /[\\/:*?"<>|\0]/.test(name) || !isPlainFile(full)) throw new AlbumTrouble('That character isn\'t there.', 404);
    const to = path.join(awayRoot(dirs), 'old covers', `${stamp()} ${name}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(full, to, fs.constants.COPYFILE_EXCL);
    if (fs.statSync(to).size !== fs.statSync(full).size) throw new AlbumTrouble('Couldn\'t keep a copy, so the cover stays as it is.', 500);
    return { kept: path.basename(to) };
}
