/**
 * The folders Coder must never touch, written down on this PC only.
 *
 * They are in SillyTavern\plugins\duet-coder\off-limits.txt, one whole folder path on each line.
 * Lines that start with # are notes. That folder is outside the part that updates itself, so no update
 * can change the list. The list is read again before every step. When it is missing, empty, unreadable or
 * has a line that is not a whole path, Coder does nothing at all and says why.
 */
import fs from 'node:fs';
import path from 'node:path';

const win = process.platform === 'win32';
const FILE = path.join(process.cwd(), 'plugins', 'duet-coder', 'off-limits.txt');
const LOCKED = 'Coder is locked, so nothing ran.';

/** Trims what a command can hide a path behind: quotes, escapes, doubled and mixed slashes. */
const plain = (t) => String(t ?? '').replace(/\\(?=[ '"])/g, '').replace(/["'`^]/g, '').replace(/[\\/]+/g, '/').toLowerCase();
const real = (p) => { let at = path.resolve(p), rest = ''; for (;;) { try { return path.join(fs.realpathSync.native(at), rest); } catch { const up = path.dirname(at); if (up === at) return path.resolve(p); rest = path.join(path.basename(at), rest); at = up; } } };
const flat = (p) => { const r = path.resolve(p).replace(/[\\/]+$/, '').replace(/\\/g, '/'); return win ? r.toLowerCase() : r; };
const within = (child, parent) => child === parent || child.startsWith(parent.endsWith('/') ? parent : `${parent}/`);

/** { ok, why, touches(path), holds(folder), named(text) } */
export function offLimits(file = FILE) {
    const locked = (why) => ({ ok: false, why: `${LOCKED} ${why} Ask Claude to put it back.`, touches: () => true, holds: () => true, named: () => true });
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return locked(e?.code === 'ENOENT' ? 'The list of folders it must never touch is missing.' : 'The list of folders it must never touch can\'t be read.'); }
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim().replace(/^"(.*)"$/, '$1')).filter((l) => l && !l.startsWith('#'));
    if (!lines.length) return locked('The list of folders it must never touch is empty.');
    const whole = win ? (l) => /^[a-z]:[\\/]+[^\\/]/i.test(l) || /^[\\/]{2}[^\\/]+[\\/]+[^\\/]/.test(l) : (l) => /^\/+[^/]/.test(l);
    if (lines.some((l) => l.includes('\uFFFD') || l.includes('\0') || !whole(l))) return locked('The list of folders it must never touch has a line that is not a whole folder path.');
    const spots = [...new Set(lines.flatMap((l) => [flat(l), flat(real(l))]))];
    // A command can name a folder from halfway, so its last two names count, and its own name when that is long enough to be special.
    const words = [...new Set(spots.flatMap((s) => { const parts = plain(s).split('/').filter(Boolean); return [plain(s), parts.slice(-2).join('/'), parts.at(-1).length >= 8 ? parts.at(-1) : ''].filter(Boolean); }))];
    const both = (p) => [flat(p), flat(real(p))];
    return {
        ok: true, why: '',
        touches: (p) => both(p).some((x) => spots.some((s) => within(x, s))),
        holds: (p) => both(p).some((x) => spots.some((s) => within(s, x))),
        named: (t) => { const x = plain(t); return words.some((w) => x.includes(w)); },
    };
}
