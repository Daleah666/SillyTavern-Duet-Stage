/**
 * Photo Booth's own list of runs, so nothing is ever paid for twice and the credit numbers are real ones.
 *
 * Every run the page asks for has a ticket. The ticket is written down before Comfy hears about it, and it is
 * also the key Comfy uses to spot a repeat. Asking again with the same ticket gives back the same run.
 */
import fs from 'node:fs';
import path from 'node:path';

const FILE = 'photo-booth-runs.json';
const KEEP = 300;
export const TICKET = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const fileOf = (dirs) => path.join(path.resolve(dirs.root), FILE);

export function readRuns(dirs) {
    try { const got = JSON.parse(fs.readFileSync(fileOf(dirs), 'utf8')); return Array.isArray(got?.runs) ? got.runs : []; } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error; // a list that can't be read must stop new runs, not forget the old ones
    }
}

/** Adds or changes one run. */
export function writeRun(dirs, run) {
    const runs = readRuns(dirs);
    const at = runs.findIndex((r) => (run.ticket && r.ticket === run.ticket) || (run.id && r.id === run.id));
    if (at < 0) runs.push({ at: Date.now(), ...run }); else runs[at] = { ...runs[at], ...run };
    const file = fileOf(dirs), temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ runs: runs.slice(-KEEP) }, null, 1));
    fs.renameSync(temp, file);
    return at < 0 ? runs[runs.length - 1] : runs[at];
}

/** The last few finished times, in seconds, by what was made. */
export function times(dirs) {
    const out = {};
    for (const r of readRuns(dirs)) if (r.status === 'succeeded' && r.seconds > 0) (out[`${r.kind}${r.kind === 'gif' ? `-${r.length || 'short'}` : ''}${r.avoid ? '-avoid' : ''}`] ??= []).push(r.seconds);
    for (const k of Object.keys(out)) out[k] = out[k].slice(-6);
    return out;
}
