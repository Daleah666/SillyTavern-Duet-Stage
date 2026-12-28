/**
 * Duet Coder, the SillyTavern server half.
 *
 * It runs a coding engine on this PC inside ONE project folder:
 *   - your own Claude Code, with the sign-in it already has, or
 *   - OpenCode with a Featherless model, paid from Featherless credits.
 *
 * What keeps it safe: a copy of the folder before every job, a card before commands,
 * nothing outside the folder, and a money stop on Featherless jobs. The Featherless key is
 * read from SillyTavern's own secrets, used here, and never given to the engine or the page.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import nodePath from 'node:path';
import { pathToFileURL } from 'node:url';
// This file rides along in Duet Stage's folder, so SillyTavern's own files are found from where SillyTavern runs.
const { readSecret } = await import(pathToFileURL(nodePath.join(process.cwd(), 'src', 'endpoints', 'secrets.js')).href);
import { decide, folderProblem, inside } from './rules.mjs';
import { offLimits } from './offlimits.mjs';
import { claudeStatus, findOpenCode, killTree, openClaudeSignIn, runClaude, runOpenCode } from './engines.mjs';

export const info = { id: 'duet-coder', name: 'Duet Coder', description: 'A coding helper that works in one project folder on this PC.' };

const VERSION = '1.0.1';
const TEST = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.DUET_CODER_TEST_URL || '') ? process.env.DUET_CODER_TEST_URL : '';
const FEATHERLESS = TEST || 'https://api.featherless.ai';
const ST_ROOT = process.cwd();
const ROOT = process.env.DUET_CODER_ROOT || path.join(os.homedir(), 'CoderProjects');
const BACKUPS = path.join(ROOT, '.backups');
const MAX_BYTES = 400 * 1024 * 1024, MAX_FILES = 20000;
const SKIP = new Set(['node_modules', '.venv', 'venv', '__pycache__']);

/** Prices are per million tokens, from Featherless's own list on Dec 28, 2026. The live list and each answer's own cost win over these. */
const MODELS = {
    k3: { id: 'moonshotai/Kimi-K3', name: 'Kimi K3', context: 262144, output: 32768, in: 3, out: 15, small: { upTo: 64000, in: 2, out: 10 } },
    k31: { id: 'moonshotai/Kimi-K3.1-Pro', name: 'Kimi K3.1 Pro', context: 262144, output: 32768, in: 2, out: 10 },
    flash: { id: 'zai-org/GLM-5.3-Flash', name: 'GLM 5.3 Flash', context: 262144, output: 32768, in: 0.15, out: 0.5 },
};
/** Kimi K3 is cheaper while the prompt plus the longest answer asked for stays within 64K (its page on featherless.ai). */
const rate = (m, tokens) => (m.small && tokens <= m.small.upTo ? m.small : m);
const CAPS = [0.25, 0.5, 1, 3];

const MAX_STEPS = 200;
const EDITS = new Set(['Write', 'Edit', 'MultiEdit', 'write', 'edit', 'apply_patch']);
// Looking around proves nothing, so these never count as a check.
const LOOKING = /^\s*(ls|dir|cat|type|pwd|cd|echo|mkdir|tree|head|tail|find|where|which|git\s+(status|log|diff|add|commit|init)|get-\w+|test-path)\b[^;&|]*$/i;
const RUNS = new Set(['Bash', 'PowerShell', 'Shell', 'bash', 'shell']);

const jobs = new Map();
let running = null;

class Trouble extends Error {}
const readKey = (req) => String(readSecret(req.user.directories, 'api_key_featherless') || '').trim();

/* ---------- one job ---------- */
class Job {
    constructor(init) {
        Object.assign(this, { id: randomBytes(8).toString('hex'), token: randomBytes(24).toString('hex'), news: [], cards: new Map(), steps: new Map(), tasks: [], spent: 0, sameError: new Map(), lastRun: null, tokens: { in: 0, out: 0 }, over: false, started: Date.now(), touched: Date.now(), ...init });
    }
    add(kind, data) { this.touched = Date.now(); this.news.push({ n: this.news.length + 1, kind, ...data }); }
    say(kind, data) { this.add(kind, data); }
    step(id, tool, what) { const old = this.steps.get(id); if (old && old.what === what) return; this.steps.set(id, { tool, what }); this.add('step', { id, tool, what }); if (this.steps.size > MAX_STEPS) this.end(false, `It took ${MAX_STEPS} steps without finishing, so I stopped it. Try a smaller ask.`); }
    finishStep(id, ok, out) { const s = this.steps.get(id); if (!s || s.done) return; s.done = true; const t = String(out ?? '').trim().replace(/^(The user rejected permission to use this specific tool call with the following feedback: |PreToolUse:\w+ hook error: )/, ''); this.add('done', { id, ok, out: t.length > 1500 ? `${t.slice(0, 700)}\n…\n${t.slice(-700)}` : t });
        if (EDITS.has(s.tool) && ok && this.lastRun) this.lastRun.stale = true;
        if (!RUNS.has(s.tool) || LOOKING.test(s.what || '') || /said no to this step|off limits|talk-only/.test(t)) return;
        // The proof is the command's own result, never what the helper says about it.
        this.lastRun = { ok, what: s.what };
        if (ok) { for (const k of this.sameError.keys()) if (k.startsWith(`${s.what}|`)) this.sameError.delete(k); return; }
        const key = `${s.what}|${t.replace(/\d+/g, '#').slice(-400)}`; const n = (this.sameError.get(key) || 0) + 1; this.sameError.set(key, n);
        if (n >= 3) this.end(false, 'It hit the same error three times, so I stopped it before it burned more. Tell it what it is missing, then carry on.');
    }
    todo(list) { this.add('todo', { list: list.slice(0, 30) }); }
    taskTool(name, i) {
        if (name === 'TaskCreate') this.tasks.push({ text: i.subject || i.description || '', state: 'pending' });
        else { const t = this.tasks[Number(i.taskId) - 1]; if (t) { if (i.status) t.state = i.status; if (i.subject) t.text = i.subject; } }
        this.todo(this.tasks);
    }
    end(ok, why = '') {
        if (this.over) return;
        this.over = true; this.ok = ok && !this.stopped;
        for (const c of this.cards.values()) c.answer('no');
        const said = this.stopped ? 'You stopped it.' : why === 'cap' || this.capped ? `It hit your $${this.cap} limit, so I stopped it.` : why;
        this.add('end', { ok: this.ok, why: said, proof: this.mode === 'talk' ? '' : !this.lastRun ? 'never' : this.lastRun.ok && this.lastRun.stale ? 'stale' : this.lastRun.ok ? 'passed' : 'failed', proofWhat: this.lastRun?.what || '' });
        killTree(this.child);
        if (running === this) running = null;
        setTimeout(() => jobs.delete(this.id), 6 * 3600e3).unref();
    }
}

/* ---------- the gate: every step the engine wants to take ---------- */
async function gate(job, step) {
    if (job.over) return { ok: false, why: 'This job is over.' };
    const [answer, why] = decide(job, step);
    if (answer === 'allow') return { ok: true };
    if (answer === 'deny') { job.add('blocked', { what: step.command || step.paths?.[0] || step.tool, why }); return { ok: false, why }; }
    const id = randomBytes(6).toString('hex');
    const said = await new Promise((answer2) => {
        job.cards.set(id, { answer: answer2 });
        job.add('card', { id, why, tool: step.tool, what: String(step.command || step.url || step.paths?.[0] || step.tool).slice(0, 2000) });
    });
    job.cards.delete(id);
    if (said === 'job') job.auto = true;
    if (!job.over) job.add('answered', { id, said });
    return said === 'no' ? { ok: false, why: 'The user said no to this step. Do not try it another way. Carry on without it or finish.' } : { ok: true };
}

/* ---------- backstage: a private door on this PC for the engine ---------- */
const readBody = (req, max = 40 * 1024 * 1024) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { no(new Error('too big')); req.destroy(); } else parts.push(d); }); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no); });
const hub = { base: '', gate };
let hubServer = null;

async function openHub() {
    if (hubServer) return;
    hubServer = http.createServer(async (req, res) => {
        const m = /^\/(gate|brain)\/([a-f0-9]{48})(\/.*)?$/.exec(req.url || '');
        const job = m && [...jobs.values()].find((j) => j.token === m[2]);
        const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
        try {
            if (!job || job.over || req.method !== 'POST' || req.headers.origin) return send(404, { error: { message: 'gone' } });
            const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
            if (m[1] === 'gate') {
                const i = body.tool_input || {};
                const a = await gate(job, { tool: body.tool_name, command: i.command, url: i.url || i.query, text: JSON.stringify([i.content, i.new_string, i.new_source, i.edits, i.prompt].filter(Boolean)), paths: [i.file_path, i.notebook_path, i.path, ...absolutePattern(i.pattern, body.tool_name)] });
                return send(200, { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: a.ok ? 'allow' : 'deny', permissionDecisionReason: a.why || 'Allowed in Duet Coder' } });
            }
            if (m[3] !== '/v1/chat/completions') return send(404, { error: { message: 'not here' } });
            return await think(job, body, res, send);
        } catch (e) { if (!res.headersSent) send(500, { error: { message: 'Duet Coder had a problem.' } }); else res.end(); }
    });
    await new Promise((ok, no) => { hubServer.once('error', no); hubServer.listen(0, '127.0.0.1', ok); });
    hubServer.unref();
    hubServer.requestTimeout = 0; hubServer.headersTimeout = 60000;
    hub.base = `http://127.0.0.1:${hubServer.address().port}`;
}
const absolutePattern = (p, tool) => (tool === 'Glob' && p && (path.isAbsolute(p) || /^[a-z]:|\.\./i.test(p)) ? [p.split(/[*?[{]/)[0]] : []);

/** Passes one thought to Featherless, counts what it cost, and stops at the limit. */
async function think(job, body, res, send) {
    if (body.model !== job.model.id) return send(400, { error: { message: 'wrong model for this job' } });
    if (job.spent >= job.cap) { job.capped = true; setImmediate(() => job.end(false, 'cap')); return send(402, { error: { message: 'spending limit reached' } }); }
    // Never let one answer cost more than what is left.
    const sent = Math.ceil(JSON.stringify([body.messages, body.tools]).length / 3.5), small = job.model.small;
    let want = Math.min(Number(body.max_tokens || body.max_completion_tokens) || job.model.output, job.model.output);
    if (small && sent + 8192 <= small.upTo) want = Math.min(want, small.upTo - sent); // stay on the cheaper rate while there is room
    const price = rate(job.model, sent + want);
    const left = job.cap - job.spent - sent * price.in / 1e6;
    if (left <= 0) { job.capped = true; setImmediate(() => job.end(false, 'cap')); return send(402, { error: { message: 'spending limit reached' } }); }
    const roomy = Math.max(1024, Math.floor((left / price.out) * 1e6));
    body.max_tokens = Math.min(want, roomy); delete body.max_completion_tokens;
    if (body.stream) body.stream_options = { ...body.stream_options, include_usage: true };
    const stop = new AbortController(); res.on('close', () => stop.abort());
    let up;
    for (let go = 0; ; go++) {
        up = await fetch(`${FEATHERLESS}/v1/chat/completions`, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${job.key}` }, body: JSON.stringify(body) });
        if (up.ok || ![429, 503].includes(up.status) || go > 3 || job.over) break;
        if (go === 0) job.add('note', { text: 'Featherless is busy. Trying again.' });
        await new Promise((r) => setTimeout(r, 2500 * (go + 1)));
    }
    if (!up.ok) {
        const t = await up.text(); let msg = ''; try { const j = JSON.parse(t); msg = j.error?.message || j.message || ''; } catch { /* page */ }
        const plain = up.status === 401 ? 'Featherless did not accept the saved key.' : up.status === 402 ? 'Featherless says there are no credits left.' : up.status === 403 ? 'Your Featherless plan does not allow this model or this kind of use.' : `Featherless had a problem (${up.status}). ${msg.slice(0, 200)}`;
        return send(up.status === 429 || up.status >= 500 ? 400 : up.status, { error: { message: plain } });
    }
    let usage = null;
    const look = (line) => { if (line.startsWith('data:')) { try { const u = JSON.parse(line.slice(5)).usage; if (u) usage = u; } catch { /* [DONE] */ } } };
    if (body.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        const dec = new TextDecoder(); let buf = '', chars = 0;
        try {
            for await (const chunk of up.body) { res.write(chunk); chars += chunk.length; buf += dec.decode(chunk, { stream: true }); const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(look); }
            look(buf);
        } finally { bill(job, usage, body, chars); }
        return res.end();
    }
    const j = await up.json(); bill(job, j.usage, body, 0); return send(200, j);
}
function bill(job, u, body, chars) {
    const est = { prompt_tokens: Math.ceil(JSON.stringify(body.messages || []).length / 3.5), completion_tokens: Math.ceil(chars / 40) };
    const x = u || est, tin = Number(x.prompt_tokens) || 0, tout = Number(x.completion_tokens) || 0;
    const price = rate(job.model, tin + (Number(body.max_tokens) || tout));
    const cost = Number(x.cost) > 0 ? Number(x.cost) : (tin * price.in + tout * price.out) / 1e6;
    job.spent += cost; job.tokens.in += tin; job.tokens.out += tout;
}

/* ---------- folders and copies ---------- */
async function measure(dir) {
    let bytes = 0, files = 0; const q = [dir];
    while (q.length) for (const e of await fsp.readdir(q[0], { withFileTypes: true }).finally(() => q.shift())) {
        const p = path.join(e.parentPath || e.path, e.name);
        if (e.isSymbolicLink()) continue;
        if (e.isDirectory()) { if (!SKIP.has(e.name)) q.push(p); } else { files++; bytes += (await fsp.stat(p).catch(() => ({ size: 0 }))).size; }
        if (bytes > MAX_BYTES || files > MAX_FILES) return { bytes, files, big: true };
    }
    return { bytes, files, big: false };
}
const copyOpts = { recursive: true, errorOnExist: false, force: true, preserveTimestamps: true };
async function snapshot(folder, tag) {
    const at = path.join(BACKUPS, path.basename(folder).replace(/[^\w.-]+/g, '_'), `${new Date().toISOString().replace(/[:.]/g, '-')}-${tag}`);
    await fsp.mkdir(at, { recursive: true });
    for (const e of await fsp.readdir(folder, { withFileTypes: true })) if (!SKIP.has(e.name) && !e.isSymbolicLink()) await fsp.cp(path.join(folder, e.name), path.join(at, e.name), { ...copyOpts, filter: (s) => !SKIP.has(path.basename(s)) });
    return at;
}
/** Puts the folder back how it was. What the job made is kept in the backups folder, never thrown away. */
async function undo(job) {
    const bad = folderProblem(job.folder, { stRoot: ST_ROOT, home: os.homedir() }); if (bad) throw new Trouble(bad);
    if (!job.backup) throw new Trouble('There is no copy to go back to.');
    const keep = await snapshot(job.folder, 'before-undo');
    for (const e of await fsp.readdir(job.folder, { withFileTypes: true })) if (!SKIP.has(e.name) && !e.isSymbolicLink()) await fsp.rm(path.join(job.folder, e.name), { recursive: true, force: true });
    await fsp.cp(job.backup, job.folder, copyOpts);
    job.undone = true;
    return keep;
}
async function listProjects() {
    await fsp.mkdir(ROOT, { recursive: true });
    const all = await fsp.readdir(ROOT, { withFileTypes: true });
    const out = [];
    for (const e of all) if (e.isDirectory() && !e.name.startsWith('.')) out.push({ name: e.name, path: path.join(ROOT, e.name), at: (await fsp.stat(path.join(ROOT, e.name))).mtimeMs });
    return out.sort((a, b) => b.at - a.at);
}

/* ---------- the page's side ---------- */
export async function init(router) {
    const on = (method, url, fn) => router[method](url, async (req, res) => {
        try { res.json(await fn(req) ?? {}); } catch (e) {
            if (!(e instanceof Trouble)) console.error('[Duet Coder]', e?.message);
            res.status(e instanceof Trouble ? 400 : 500).json({ error: e instanceof Trouble ? e.message : 'Something went wrong. SillyTavern\'s black window has the details.' });
        }
    });
    const get = (id) => { const j = jobs.get(String(id)); if (!j) throw new Trouble('That job is gone. Start a new one.'); return j; };

    on('get', '/status', async (req) => ({
        version: VERSION, locked: offLimits().why, root: ROOT, projects: await listProjects(), claude: await claudeStatus('fresh' in req.query), opencode: !!findOpenCode(), featherless: !!readKey(req),
        models: Object.entries(MODELS).map(([key, m]) => ({ key, name: m.name, id: m.id, context: m.context, output: m.output, in: m.in, out: m.out, small: m.small })), caps: CAPS, running: running?.id || '',
    }));
    on('post', '/signin', async () => ({ opened: openClaudeSignIn() }));
    on('post', '/project', async (req) => {
        const name = String(req.body?.name || '').trim().replace(/[^\w .-]+/g, '').replace(/^\.+|[. ]+$/g, '').slice(0, 60);
        if (!name || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) throw new Trouble('Give it a simple name, like dice game.');
        const p = path.join(ROOT, name); await fsp.mkdir(p, { recursive: true });
        return { name, path: p };
    });
    on('post', '/start', async (req) => {
        const b = req.body || {};
        if (running && !running.over) throw new Trouble('One job at a time. Stop the other one first.');
        const task = String(b.task || '').trim();
        if (!task) throw new Trouble('Tell it what to make first.');
        if (task.length > 60000) throw new Trouble('That is too long. Try a shorter ask.');
        const folder = path.resolve(String(b.folder || ''));
        const bad = folderProblem(String(b.folder || ''), { stRoot: ST_ROOT, home: os.homedir() }) || (inside(folder, BACKUPS) || path.resolve(ROOT) === folder ? 'Pick one project, not the whole pile.' : '');
        if (bad) throw new Trouble(bad);
        const realFolder = await fsp.realpath(folder).catch(() => { throw new Trouble('That folder does not exist.'); });
        const bad2 = folderProblem(realFolder, { stRoot: ST_ROOT, home: os.homedir() }); if (bad2) throw new Trouble(bad2);
        if (!(await fsp.stat(realFolder)).isDirectory()) throw new Trouble('That is a file. Pick a folder.');
        const brain = b.brain === 'claude' ? 'claude' : Object.hasOwn(MODELS, b.brain) ? b.brain : '';
        if (!brain) throw new Trouble('Pick a brain first.');
        const init = { folder: realFolder, task, brain, done: String(b.done || '').trim().slice(0, 1000), mode: b.mode === 'talk' ? 'talk' : 'build', auto: b.auto === true, resume: /^[\w-]{8,80}$/.test(b.resume || '') ? b.resume : '' };
        if (brain === 'claude') {
            const c = await claudeStatus(true);
            if (!c.found) throw new Trouble('Claude Code is not on this PC yet.');
            if (!c.signedIn) throw new Trouble('Claude Code needs a sign-in first. Press Sign in.');
        } else {
            if (!findOpenCode()) throw new Trouble('OpenCode is missing. Run 1 Install.bat again.');
            init.key = readKey(req); if (!init.key) throw new Trouble('Save your Featherless key in SillyTavern first.');
            init.model = MODELS[brain]; init.cap = CAPS.includes(Number(b.cap)) ? Number(b.cap) : 0.5;
        }
        const job = new Job(init);
        running = job;
        try {
            if (job.mode === 'build') {
                const size = await measure(realFolder);
                if (size.big) throw new Trouble('That folder is too big to copy first (over 400 MB or 20,000 files). Pick a smaller one.');
                job.backup = await snapshot(realFolder, 'before'); job.add('backup', { files: size.files });
            }
            await openHub();
        } catch (e) { running = null; throw e; }
        jobs.set(job.id, job);
        if (brain === 'claude') runClaude(job, hub); else runOpenCode(job, hub).catch((e) => job.end(false, String(e?.message || e).slice(0, 300)));
        return { id: job.id };
    });
    on('get', '/job', async (req) => {
        const j = get(req.query.id);
        return { news: j.news.slice(Number(req.query.after) || 0), over: j.over, ok: j.ok, spent: j.spent, cap: j.cap || 0, tokens: j.tokens, auto: j.auto, session: j.session || '', brain: j.brain, folder: j.folder, mode: j.mode, task: j.task, canUndo: !!j.backup && j.over && !j.undone };
    });
    on('post', '/answer', async (req) => { const j = get(req.body?.id); const c = j.cards.get(req.body?.card); if (!c) throw new Trouble('That card is already answered.'); c.answer(['once', 'job'].includes(req.body.said) ? req.body.said : 'no'); });
    on('post', '/stop', async (req) => { const j = get(req.body?.id); j.stopped = true; j.end(false); });
    on('post', '/undo', async (req) => { const j = get(req.body?.id); if (!j.over) throw new Trouble('Stop the job first.'); if (j.undone) throw new Trouble('Already undone.'); return { kept: await undo(j) }; });
    console.log(`[Duet Coder] ready, projects live in ${ROOT}`);
}

export async function exit() { if (running) running.end(false, 'SillyTavern closed.'); hubServer?.close(); }
