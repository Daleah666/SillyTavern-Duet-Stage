/**
 * Photo Booth, the SillyTavern server half.
 *
 * It exists for one reason: Comfy Cloud does not answer web pages directly, and the key
 * should not sit in a web page anyway. The key is read from SillyTavern's own secrets
 * store on this PC, used for the call, and never sent back to the page or written to a log.
 *
 * Nothing is submitted unless the page sends spend:true, which it only does from the
 * "Yes, use credits" button. A submit is never retried on its own.
 */
import { randomUUID, randomInt } from 'node:crypto';
import nodePath from 'node:path';
import { pathToFileURL } from 'node:url';
// This file rides along in Duet Stage's folder, so SillyTavern's own files are found from where SillyTavern runs.
const { readSecret } = await import(pathToFileURL(nodePath.join(process.cwd(), 'src', 'endpoints', 'secrets.js')).href);
import { FPS, CLIP_FRAMES, MODEL_SLOTS, buildClip, buildPicture, checkAvoid, checkIdea, clipSize, pickModels } from './recipes.mjs';
import { AlbumTrouble, album, away, awayFile, keepCard, note, putAway, putBack } from './album.mjs';
import { TICKET, readRuns, times, writeRun } from './runs.mjs';

export const info = {
    id: 'duet-photo-booth',
    name: 'Duet Photo Booth',
    description: 'Sends Photo Booth pictures and clips to your Comfy Cloud account.',
};

const VERSION = '1.2.0';
const SECRET = 'api_key_comfy_cloud';
const CLOUD = 'https://cloud.comfy.org';
// Tests can point this at a stand-in on the same PC, and nowhere else.
const STAND_IN = String(process.env.DUET_BOOTH_TEST_URL || '');
const BASE = /^http:\/\/127\.0\.0\.1:\d+$/.test(STAND_IN) ? STAND_IN : CLOUD;
const JOB_ID = /^[A-Za-z0-9_-]{6,80}$/;
const MAX_IMAGE = 20 * 1024 * 1024;
const DONE = new Set(['succeeded', 'failed', 'canceled', 'expired']);
// Comfy's own help page, Dec 2026: "0.266 credits per second" of GPU time
const CREDITS_A_SECOND = 0.266;
const LONGEST = 600;

class Trouble extends Error {
    constructor(code, message, status = 400) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

function getKey(request) {
    const key = String(readSecret(request.user.directories, SECRET) || '').trim();
    if (!key) throw new Trouble('no_key', 'No Comfy Cloud key saved yet.', 401);
    return key;
}

/** Plain words for what Comfy answered. The body is kept short and never holds the key. */
async function explain(res) {
    let body = null;
    try { body = await res.json(); } catch { /* not json */ }
    const err = body?.error && typeof body.error === 'object' ? body.error : { message: typeof body?.error === 'string' ? body.error : body?.message };
    const code = String(err?.code || '');
    const detail = String(err?.message || '').slice(0, 300);
    if (res.status === 401) return new Trouble('bad_key', 'Comfy didn\'t accept that key.', 401);
    if (res.status === 402 || code === 'insufficient_credits') return new Trouble('no_credits', 'Your Comfy account is out of credits.', 402);
    if (res.status === 403) return new Trouble('plan', 'This Comfy plan can\'t be used from an app. It needs a paid plan.', 403);
    if (res.status === 429 && (!code || /subscri|inactive|plan/i.test(code + detail))) return new Trouble('plan', 'Comfy says this account has no active paid plan.', 403);
    if (res.status === 429) return new Trouble('busy', 'Comfy is busy right now. Nothing was started.', 429);
    if (code === 'input_blocked' || code === 'content_blocked') return new Trouble('blocked', 'Comfy turned that picture down.', 422);
    if (code === 'idempotency_key_reuse') return new Trouble('sent_before', 'Comfy already has this one, so it wasn\'t sent again. Look at your Comfy Cloud history.', 409);
    if (res.status === 422) return new Trouble('recipe', `Comfy turned the recipe down${detail ? `: ${detail}` : '.'}`, 422);
    return new Trouble('comfy', `Comfy had a problem (${res.status})${detail ? `: ${detail}` : '.'}`, 502);
}

async function comfy(key, method, path, { body, headers, v1 = false, redirect = 'error', timeout = 60_000 } = {}) {
    let res;
    try {
        res = await fetch(BASE + path, {
            method,
            body,
            redirect,
            headers: { ...(v1 ? { 'X-API-Key': key } : { Authorization: `Bearer ${key}` }), ...headers },
            signal: AbortSignal.timeout(timeout),
        });
    } catch {
        throw new Trouble('offline', 'Couldn\'t reach Comfy Cloud. Check your internet and try again.', 502);
    }
    if (redirect === 'manual' && res.status >= 300 && res.status < 400) return res;
    if (!res.ok) throw Object.assign(await explain(res), { http: res.status });
    return res;
}

/**
 * Is the key good? Free. Comfy Cloud can't list jobs (it answers 501), so this looks up a job
 * that can't exist: "not found" means the key was let in, anything else is the real trouble.
 */
async function checkKey(key) {
    try {
        await comfy(key, 'GET', '/api/v2/jobs/00000000-0000-4000-8000-000000000000');
    } catch (error) {
        if (error.http !== 404) throw error;
    }
}

/* What models this account can see. Free to ask, kept for an hour. */
const cache = new Map();
async function modelLists(key) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 3_600_000) return hit.lists;
    const lists = {};
    try {
        const all = await (await comfy(key, 'GET', '/api/object_info', { v1: true })).json();
        for (const [node, field] of Object.values(MODEL_SLOTS)) {
            const spec = all?.[node]?.input?.required?.[field];
            const options = Array.isArray(spec?.[0]) ? spec[0] : spec?.[1]?.options;
            if (Array.isArray(options)) lists[`${node}.${field}`] = options.map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean);
        }
    } catch (error) {
        if (error.code === 'bad_key' || error.code === 'plan') throw error;
        return lists; // the template names still work without the list
    }
    cache.clear();
    cache.set(key, { at: Date.now(), lists });
    return lists;
}

/** GPU time, which is what Comfy charges for. */
function secondsOf(job, start, end) {
    const ms = Number(job?.metrics?.execution_ms) || (start && end ? end - start : 0);
    return ms > 0 ? Math.round(ms / 100) / 10 : null;
}

function tidyJob(job) {
    const outputs = (Array.isArray(job?.outputs) ? job.outputs : []).map((o, index) => ({
        index,
        name: String(o.name || ''),
        type: String(o.type || ''),
        content_type: String(o.content_type || ''),
        size: Number(o.size_bytes) || 0,
    }));
    const start = Date.parse(job?.started_at || '');
    const end = Date.parse(job?.completed_at || '');
    return {
        id: job?.id,
        status: job?.status,
        queue: job?.queue_position ?? null,
        progress: Number(job?.progress?.value) || 0,
        node: String(job?.progress?.current_node_class || '').slice(0, 80),
        step: Number(job?.progress?.step) || 0,
        steps: Number(job?.progress?.steps) || 0,
        started: start || null,
        seconds: secondsOf(job, start, end),
        error: job?.error ? String(job.error.message || job.error.code || 'It failed.').slice(0, 300) : '',
        outputs,
    };
}

function sniff(buf) {
    if (buf.length > 12 && buf.readUInt32BE(0) === 0x89504e47) return 'png';
    if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8) return 'jpeg';
    if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
    return '';
}

async function make(request) {
    const { kind, image, idea, avoid, length, loop, width, height, spend, ticket, most } = request.body || {};
    if (spend !== true) throw new Trouble('ask_first', 'Press the credits button first.', 400);
    if (kind !== 'picture' && kind !== 'gif') throw new Trouble('kind', 'Pick a picture or a GIF.');
    const words = String(idea || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!words) throw new Trouble('idea', 'Pick an idea first.');
    const no = checkIdea(words);
    if (no) throw new Trouble(no, no === 'young' ? 'Photo Booth only draws grown-ups, with no school themes.' : 'Photo Booth keeps clothes on. Try "glam" or "flirty look".');
    const not = kind === 'gif' ? String(avoid || '').replace(/\s+/g, ' ').trim().slice(0, 600) : '';
    if (checkAvoid(not)) throw new Trouble('avoid', 'She stays grown-up and dressed, so clothes and "adult" can\'t go in the avoid box.');
    if (!TICKET.test(String(ticket || ''))) throw new Trouble('old_page', 'Press F5 first, this page is from before the update.', 409);
    const limit = Math.min(LONGEST, Math.max(20, Number(most) || 0));
    const dirs = request.user.directories;
    const before = readRuns(dirs).find((r) => r.ticket === ticket);
    if (before?.id) return tidyJob(await (await comfy(getKey(request), 'GET', `/api/v2/jobs/${before.id}`)).json());
    const other = [...watching.values()].find((w) => w.root === dirs.root);
    if (other) throw new Trouble('one_at_a_time', 'One is still running. The next one waits for it.', 409);
    const bytes = Buffer.from(String(image || ''), 'base64');
    const format = sniff(bytes);
    if (!format || bytes.length > MAX_IMAGE) throw new Trouble('image', 'That picture can\'t be used. Pick a PNG, JPG or WEBP.');

    const key = getKey(request);
    const { models, missing } = pickModels(await modelLists(key), kind);
    if (missing.length) throw new Trouble('models', `Comfy Cloud no longer lists ${missing[0]}. Nothing was started.`, 422);

    const form = new FormData();
    const name = `photo-booth-${randomUUID()}.${format === 'jpeg' ? 'jpg' : format}`;
    // Comfy wants these fields before the file itself
    form.append('content_type', `image/${format}`);
    form.append('file_path', name);
    form.append('expires_in', '604800');
    form.append('file', new Blob([bytes], { type: `image/${format}` }), name);
    const uploaded = await (await comfy(key, 'POST', '/api/v2/assets', { body: form, timeout: 120_000 })).json();

    const seed = randomInt(1, 2 ** 47);
    const workflow = kind === 'picture'
        ? buildPicture({ models, image: uploaded, idea: words, seed })
        : buildClip({ models, image: uploaded, idea: words, seed, ...clipSize(width, height), frames: CLIP_FRAMES[length] || CLIP_FRAMES.short, loop: loop !== false, avoid: not });

    const run = { ticket, kind, length: kind === 'gif' ? (CLIP_FRAMES[length] ? length : 'short') : undefined, avoid: Boolean(not) || undefined, status: 'sending' };
    writeRun(dirs, run); // on paper before Comfy hears about it

    let job;
    try {
        job = await (await comfy(key, 'POST', '/api/v2/jobs', {
            headers: { 'Content-Type': 'application/json', 'Idempotency-Key': ticket },
            body: JSON.stringify({ workflow }),
        })).json();
    } catch (error) {
        // no answer is not the same as "not started", so don't invite a second paid press
        if (error.code === 'offline') throw new Trouble('unsure', 'Comfy didn\'t answer. Press Continue in a moment: if it did start, it won\'t be paid for twice.', 502);
        throw error;
    }
    console.log(`[Photo Booth] sent one ${kind} to Comfy Cloud, job ${job.id}`);
    writeRun(dirs, { ...run, id: job.id, status: job.status || 'queued', most: limit });
    watch(dirs, key, job.id, limit);
    return tidyJob(job);
}

/* The PC keeps an eye on a run even when the page is closed: it notes the real time, and stops it at the promised limit. */
const watching = new Map();
function watch(dirs, key, id, limit) {
    if (watching.has(id)) return;
    const w = { root: dirs.root, stop: false };
    watching.set(id, w);
    (async () => {
        let misses = 0;
        while (!w.stop && misses < 60) {
            await new Promise((r) => { w.timer = setTimeout(r, misses ? 10_000 : 2500); w.timer.unref?.(); });
            try {
                const job = tidyJob(await (await comfy(key, 'GET', `/api/v2/jobs/${id}`)).json());
                misses = 0;
                if (ended(dirs, job)) return;
                if (!w.over && job.started && Date.now() - job.started > (limit - 4) * 1000) {
                    w.over = true;
                    writeRun(dirs, { id, over: true });
                    await comfy(key, 'POST', `/api/v2/jobs/${id}/cancel`);
                }
            } catch { misses++; }
        }
    })().finally(() => watching.delete(id));
}
/** Writes down how a run ended. True when it is over. */
function ended(dirs, job) {
    if (!DONE.has(job.status)) return false;
    const old = readRuns(dirs).find((r) => r.id === job.id);
    if (old && old.status !== job.status) writeRun(dirs, { id: job.id, status: job.status, seconds: job.seconds });
    return true;
}

/** Runs from before this list existed, so the very first estimate already uses real times. Free to ask. */
async function past(request) {
    const dirs = request.user.directories;
    const got = await (await comfy(getKey(request), 'GET', '/api/jobs?limit=50&sort_order=desc', { v1: true })).json();
    let added = 0;
    for (const j of [...(Array.isArray(got?.jobs) ? got.jobs : [])].reverse()) {
        const what = /photo_booth[^"]*?(clip|picture)|(clip|picture)_\d+_?\.(?:webp|png|mp4)/i.exec(JSON.stringify(j.preview_output || ''));
        const seconds = (Number(j.execution_end_time) - Number(j.execution_start_time)) / 1000;
        if (j.status !== 'completed' || !what || !(seconds > 0) || !JOB_ID.test(j.id) || readRuns(dirs).some((r) => r.id === j.id)) continue;
        writeRun(dirs, { id: j.id, at: (Number(j.create_time) || 0) * 1000, kind: /clip/i.test(what[0]) ? 'gif' : 'picture', length: /clip/i.test(what[0]) ? 'short' : undefined, status: 'succeeded', seconds: Math.round(seconds * 10) / 10 });
        added++;
    }
    return { added, times: times(dirs) };
}

async function output(request) {
    const { id, index } = request.params;
    if (!JOB_ID.test(id) || !/^\d{1,2}$/.test(index)) throw new Trouble('job', 'Unknown picture.');
    const key = getKey(request);
    const job = await (await comfy(key, 'GET', `/api/v2/jobs/${id}`)).json();
    const file = job?.outputs?.[Number(index)];
    if (!file?.id) throw new Trouble('job', 'That picture isn\'t there any more.', 404);
    // The key goes to Comfy only. The storage link it hands back is fetched without it.
    let res = await comfy(key, 'GET', `/api/v2/assets/${encodeURIComponent(file.id)}/content`, { redirect: 'manual', timeout: 180_000 });
    if (res.status >= 300) {
        const link = new URL(res.headers.get('location') || '', BASE);
        if (link.protocol !== 'https:' && BASE === CLOUD) throw new Trouble('comfy', 'Comfy gave a link that isn\'t safe to open.', 502);
        res = await fetch(link, { signal: AbortSignal.timeout(180_000) });
        if (!res.ok) throw new Trouble('comfy', 'Couldn\'t download it. Try again in a moment.', 502);
    }
    return { type: String(file.content_type || 'application/octet-stream'), data: Buffer.from(await res.arrayBuffer()) };
}

const handle = (fn) => async (request, response) => {
    try {
        response.send(await fn(request));
    } catch (error) {
        const known = error instanceof Trouble || error instanceof AlbumTrouble;
        if (!known) console.error('[Photo Booth]', error?.name, error?.message);
        response.status(error.status || 500).send({ code: error.code || 'oops', message: known ? error.message : 'Something broke inside Photo Booth.' });
    }
};

export async function init(router) {
    router.post('/hello', handle(async (request) => {
        const base = { version: VERSION, fps: FPS, rate: CREDITS_A_SECOND, times: times(request.user.directories), key: false, ready: false, code: 'no_key', message: '' };
        let key;
        try { key = getKey(request); } catch { return base; }
        try {
            await checkKey(key);
            return { ...base, key: true, ready: true, code: '' };
        } catch (error) {
            return { ...base, key: true, code: error.code || 'oops', message: error.message };
        }
    }));
    // free look at whether everything a run needs is there, without starting one
    router.post('/check', handle(async (request) => {
        const key = getKey(request);
        await checkKey(key);
        const lists = await modelLists(key);
        return { lists: Object.keys(lists).length, picture: pickModels(lists, 'picture').missing, gif: pickModels(lists, 'gif').missing };
    }));
    router.post('/make', handle(make));
    router.post('/past', handle(past));
    router.post('/job', handle(async (request) => {
        const id = String(request.body?.id || '');
        if (!JOB_ID.test(id)) throw new Trouble('job', 'Unknown job.');
        const key = getKey(request);
        const job = tidyJob(await (await comfy(key, 'GET', `/api/v2/jobs/${id}`)).json());
        const run = readRuns(request.user.directories).find((r) => r.id === id);
        // after a restart nobody was watching the limit any more
        if (!ended(request.user.directories, job) && run?.most) watch(request.user.directories, key, id, run.most);
        return { ...job, over: Boolean(run?.over) };
    }));
    router.post('/cancel', handle(async (request) => {
        const id = String(request.body?.id || '');
        if (!JOB_ID.test(id)) throw new Trouble('job', 'Unknown job.');
        return tidyJob(await (await comfy(getKey(request), 'POST', `/api/v2/jobs/${id}/cancel`)).json());
    }));
    const dirs = (request) => request.user.directories;
    router.post('/album', handle((request) => album(dirs(request), request.body)));
    router.post('/note', handle((request) => note(dirs(request), request.body || {})));
    router.post('/away', handle((request) => away(dirs(request))));
    router.post('/put-away', handle((request) => putAway(dirs(request), request.body?.ids)));
    router.post('/put-back', handle((request) => putBack(dirs(request), request.body?.items)));
    router.post('/keep-card', handle((request) => keepCard(dirs(request), request.body?.avatar)));
    router.get('/away-file', (request, response) => {
        try {
            response.set('X-Content-Type-Options', 'nosniff');
            response.sendFile(awayFile(dirs(request), request.query.f), { dotfiles: 'allow' });
        } catch (error) { response.status(error.status || 500).send({ code: 'album' }); }
    });
    router.get('/output/:id/:index', async (request, response) => {
        try {
            const file = await output(request);
            response.set('Content-Type', /^(image|video)\//.test(file.type) ? file.type : 'application/octet-stream');
            response.set('X-Content-Type-Options', 'nosniff');
            response.send(file.data);
        } catch (error) {
            response.status(error.status || 500).send({ code: error.code || 'oops', message: error instanceof Trouble ? error.message : 'Couldn\'t download it.' });
        }
    });
    console.log('[Photo Booth] ready');
}

export async function exit() {
    cache.clear();
    for (const w of watching.values()) { w.stop = true; clearTimeout(w.timer); }
}
