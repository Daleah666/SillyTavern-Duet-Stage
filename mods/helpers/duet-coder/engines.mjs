/** Finds and drives the two coding engines: your own Claude Code, and OpenCode for Featherless models. */
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { randomBytes } from 'node:crypto';

const win = process.platform === 'win32';
// OpenCode and its own notes stay in plugins\duet-coder, outside the folder that updates itself.
const HERE = path.join(process.cwd(), 'plugins', 'duet-coder');
const real = (p) => { try { return fs.statSync(p).isFile() ? p : ''; } catch { return ''; } };
const onPath = (names) => { for (const d of String(process.env.PATH || process.env.Path || '').split(path.delimiter)) for (const n of names) { const p = d && real(path.join(d.replace(/^"|"$/g, ''), n)); if (p) return p; } return ''; };
const newest = (dir, tail) => { try { return fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((v) => real(path.join(dir, v, tail))).find(Boolean) || ''; } catch { return ''; } };

export function findClaude() {
    if (process.env.DUET_CODER_CLAUDE) return process.env.DUET_CODER_CLAUDE;
    const home = os.homedir();
    if (!win) return onPath(['claude']) || real(path.join(home, '.local/bin/claude'));
    const roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return real(path.join(home, '.local', 'bin', 'claude.exe')) || onPath(['claude.exe'])
        || real(path.join(roaming, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'))
        || newest(path.join(roaming, 'Claude', 'claude-code'), 'claude.exe');
}

export function findOpenCode() {
    if (process.env.DUET_CODER_OPENCODE) return process.env.DUET_CODER_OPENCODE;
    const mods = path.join(HERE, 'engine', 'node_modules');
    if (!win) return real(path.join(mods, 'opencode-ai', 'bin', 'opencode.exe'));
    return real(path.join(mods, 'opencode-ai', 'bin', 'opencode.exe')) || real(path.join(mods, `opencode-windows-${os.arch()}`, 'bin', 'opencode.exe')) || real(path.join(mods, 'opencode-windows-x64-baseline', 'bin', 'opencode.exe'));
}

const TEST = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.DUET_CODER_TEST_URL || '') ? process.env.DUET_CODER_TEST_URL : '';

const ask = (file, args, timeout = 20000) => new Promise((done) => {
    execFile(file, args, { timeout, windowsHide: true, env: cleanEnv(), maxBuffer: 1 << 20 }, (err, out) => done({ ok: !err, out: String(out || '') }));
});

/** The child never sees an Anthropic key, so Claude Code uses the sign-in on this PC. */
function cleanEnv(extra = {}) {
    const env = { ...process.env, ...extra };
    for (const k of Object.keys(env)) if (/^(ANTHROPIC_|CLAUDE_CODE_|CLAUDECODE$|FEATHERLESS)|(_KEY|_TOKEN|_SECRET|_PASSWORD)$/i.test(k)) delete env[k];
    if (TEST) Object.assign(env, { ANTHROPIC_BASE_URL: TEST, ANTHROPIC_API_KEY: 'test-only' });
    return { ...env, ...extra };
}

let claudeSeen = null;
export async function claudeStatus(fresh = false) {
    if (claudeSeen && !fresh && Date.now() - claudeSeen.at < 60_000) return claudeSeen.v;
    const file = findClaude();
    let v = { found: false, signedIn: false };
    if (file) {
        const s = await ask(file, ['auth', 'status']);
        let j = {}; try { j = JSON.parse(s.out); } catch { /* old version */ }
        v = { found: true, signedIn: !!j.loggedIn || !!TEST, plan: j.subscriptionType || '', method: j.authMethod || '' };
    }
    claudeSeen = { at: Date.now(), v };
    return v;
}

export function openClaudeSignIn() {
    const file = findClaude();
    if (!file || !win) return false;
    spawn('cmd.exe', ['/c', 'start', 'Sign in to Claude', file, 'auth', 'login'], { detached: true, stdio: 'ignore', env: cleanEnv() }).unref();
    claudeSeen = null;
    return true;
}

export function killTree(child) {
    if (!child || child.exitCode !== null) return;
    if (win) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
    else { const hit = (sig) => { try { process.kill(-child.pid, sig); } catch { /* gone */ } }; hit('SIGTERM'); setTimeout(() => hit('SIGKILL'), 2000).unref(); }
}

const HOUSE = (job) => [
    'You are the coding helper inside SillyTavern on the user\'s own PC.',
    `Work only inside this folder: ${job.folder}`,
    job.mode === 'talk' ? 'This is a talk-only job: read files if useful, explain and plan, change nothing, run nothing.'
        : 'Work on your own until the job is done: write a short to-do list, make the files, run them, read any errors, fix them, and run again until it works. Prefer things that open with a double-click or in a browser.',
    job.mode === 'talk' ? '' : `It is done only when this is true and you have checked it with a command that could have failed: ${job.done || 'it runs from start to finish with no errors, and a small test of the main thing it does passes'}`,
    job.mode === 'talk' ? '' : 'Keep PLAN.md in the folder up to date: done, next, decisions, dead ends. If it is already there, read it first and carry on from it.',
    job.mode === 'talk' ? '' : 'Do only what was asked. If the same error comes back twice, stop repeating the fix: find out which fact you are missing, or stop and say what is stuck.',
    'Build on well-known existing libraries or patterns rather than from scratch. Never delete pictures, videos or models; copy, then edit the copy.',
    'The user skims. Finish with at most five short plain lines: what works, how to open it, and anything you could not check. Never claim something works if you did not run it.',
].filter(Boolean).join('\n');

const short = (s, n = 400) => { const t = String(s ?? '').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const rel = (job, p) => (p ? path.relative(job.folder, path.resolve(job.folder, p)) || '.' : '');

/** Claude Code, unchanged, with the sign-in that is already on this PC. */
export function runClaude(job, hub) {
    const hook = { type: 'http', url: `${hub.base}/gate/${job.token}`, timeout: 86400, onFailure: 'block' };
    const settings = JSON.stringify({ hooks: { PreToolUse: [{ hooks: [hook] }] }, includeCoAuthoredBy: false });
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'default', '--permission-prompts', 'none',
        '--setting-sources', 'user', '--settings', settings, '--strict-mcp-config', '--no-chrome', '--disallowedTools', 'AskUserQuestion', '--append-system-prompt', HOUSE(job)];
    if (job.resume) args.push('--resume', job.resume);
    const child = spawn(findClaude(), args, { cwd: job.folder, env: cleanEnv(), windowsHide: true, detached: !win, stdio: ['pipe', 'pipe', 'pipe'] });
    job.child = child;
    child.stdin.on('error', () => {});
    child.stdin.end(job.task);
    let err = '';
    child.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
        let m; try { m = JSON.parse(line); } catch { return; }
        if (m.session_id) job.session = m.session_id;
        if (m.type === 'assistant' && !m.parent_tool_use_id) {
            for (const b of m.message?.content || []) {
                if (b.type === 'text' && b.text?.trim()) job.say('talk', { text: b.text });
                if (b.type === 'tool_use') stepFromClaude(job, b);
            }
            const u = m.message?.usage;
            if (u) { job.tokens.in += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); job.tokens.out += u.output_tokens || 0; }
        }
        if (m.type === 'user') for (const b of Array.isArray(m.message?.content) ? m.message.content : []) {
            if (b.type === 'tool_result') { const t = Array.isArray(b.content) ? b.content.map((x) => x.text || '').join('\n') : b.content; job.finishStep(b.tool_use_id, !b.is_error, t); }
        }
        if (m.type === 'result') { job.result = { ok: !m.is_error, text: m.result || '' }; }
    });
    child.on('error', (e) => job.end(false, `Claude Code would not start (${e.code || 'error'}).`));
    child.on('close', () => {
        if (job.result) return job.end(job.result.ok, job.result.ok ? '' : short(job.result.text, 300));
        job.end(false, /log ?in|auth/i.test(err) ? 'Claude Code is not signed in on this PC yet.' : `Claude Code stopped early. ${short(err, 240)}`);
    });
}

function stepFromClaude(job, b) {
    const i = b.input || {};
    if (b.name === 'TodoWrite') return job.todo((i.todos || []).map((t) => ({ text: t.content, state: t.status })));
    if (b.name === 'TaskCreate' || b.name === 'TaskUpdate') return job.taskTool(b.name, i);
    if (['ToolSearch', 'TaskList', 'TaskGet'].includes(b.name)) return;
    job.step(b.id, b.name, i.command ? short(i.command, 600) : rel(job, i.file_path || i.path || i.notebook_path) || short(i.pattern || i.query || i.url || i.description, 200));
}

const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** OpenCode, for Kimi K3 and friends. The Featherless key stays in hub, OpenCode only gets a pass for this one job. */
export async function runOpenCode(job, hub) {
    const port = await freePort();
    const pass = randomBytes(18).toString('hex');
    const m = job.model;
    const config = {
        autoupdate: false, share: 'disabled', enabled_providers: ['duet'], model: `duet/${m.id}`, small_model: `duet/${m.id}`,
        provider: { duet: { npm: '@ai-sdk/openai-compatible', name: 'Featherless', options: { baseURL: `${hub.base}/brain/${job.token}/v1`, apiKey: 'kept-by-sillytavern' }, models: { [m.id]: { name: m.name, limit: { context: m.context, output: m.output }, tool_call: true, reasoning: true } } } },
        permission: { '*': 'ask', question: 'deny' },
    };
    const env = cleanEnv({
        OPENCODE_SERVER_PASSWORD: pass, OPENCODE_CONFIG_CONTENT: JSON.stringify(config), OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_DISABLE_AUTOUPDATE: '1',
        OPENCODE_DISABLE_MODELS_FETCH: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_LSP_DOWNLOAD: '1', OPENCODE_DISABLE_DEFAULT_PLUGINS: '1', NO_PROXY: '127.0.0.1,localhost',
        XDG_CONFIG_HOME: path.join(HERE, 'state', 'config'), XDG_DATA_HOME: path.join(HERE, 'state', 'data'), XDG_STATE_HOME: path.join(HERE, 'state', 'state'), XDG_CACHE_HOME: path.join(HERE, 'state', 'cache'),
    });
    const child = spawn(findOpenCode(), ['serve', '--hostname', '127.0.0.1', '--port', String(port)], { cwd: job.folder, env, windowsHide: true, detached: !win, stdio: ['ignore', 'pipe', 'pipe'] });
    job.child = child;
    let log = '';
    child.stdout.on('data', (d) => { log = (log + d).slice(-3000); });
    child.stderr.on('data', (d) => { log = (log + d).slice(-3000); });
    child.on('error', (e) => job.end(false, `OpenCode would not start (${e.code || 'error'}).`));
    child.on('close', () => job.end(false, `OpenCode stopped early. ${short(log, 240)}`));

    const auth = `Basic ${Buffer.from(`opencode:${pass}`).toString('base64')}`;
    const call = async (method, url, body, wait) => {
        const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: wait ? AbortSignal.timeout(wait) : undefined });
        if (!r.ok) throw new Error(`OpenCode said ${r.status}: ${short(await r.text().catch(() => ''), 200)}`);
        return r.status === 204 ? null : r.json().catch(() => null);
    };
    for (let i = 0; ; i++) {
        if (job.over) return;
        try { await call('GET', '/global/health', null, 3000); break; } catch (e) { if (i > 120) return job.end(false, 'OpenCode took too long to wake up.'); await new Promise((r) => setTimeout(r, 250)); }
    }
    const stream = await fetch(`http://127.0.0.1:${port}/event`, { headers: { Authorization: auth } });
    let sid = job.resume;
    if (sid) sid = await call('GET', `/session/${sid}`).then((s) => s.id, () => '');
    if (!sid) sid = (await call('POST', '/session', { title: short(job.task, 60) })).id;
    job.session = sid;
    const family = new Set([sid]);
    const mine = new Set(); const texts = new Map(); const seen = new Set();
    let started = false, trouble = '';
    const flush = () => { for (const [id, t] of texts) if (!seen.has(id) && t.trim()) { seen.add(id); job.say('talk', { text: t }); } };

    const onEvent = async (e) => {
        const p = e.properties || {};
        if (e.type === 'session.created' && p.info?.parentID && family.has(p.info.parentID)) family.add(p.info.id);
        const from = p.sessionID || p.info?.sessionID || p.part?.sessionID;
        if (from && !family.has(from)) return;
        if (e.type === 'permission.asked') {
            const meta = p.metadata || {};
            const files = [meta.filepath, meta.filePath, meta.path, ...(p.permission === 'bash' || p.permission === 'task' || p.permission === 'webfetch' || p.permission === 'websearch' || p.permission === 'doom_loop' || p.permission === 'skill' ? [] : p.permission === 'glob' || p.permission === 'grep' ? [] : p.patterns || [])];
            const a = await hub.gate(job, { tool: p.permission, text: [meta.diff, meta.content, ...(p.patterns || [])].filter(Boolean).join('\n'), command: meta.command || (p.permission === 'bash' ? (p.patterns || []).join(' && ') : ''), paths: files, url: meta.url || (p.permission === 'webfetch' ? p.patterns?.[0] : '') });
            return call('POST', `/permission/${p.id}/reply`, a.ok ? { reply: 'once' } : { reply: 'reject', message: a.why }).catch(() => {});
        }
        if (from !== sid) return;
        if (e.type === 'message.updated' && p.info?.role === 'assistant') {
            mine.add(p.info.id);
            if (p.info.error && p.info.error.name !== 'MessageAbortedError') trouble = short(p.info.error.data?.message || p.info.error.name, 300);
        }
        if (e.type === 'message.part.updated') {
            const part = p.part;
            if (part.type === 'text' && mine.has(part.messageID) && !part.synthetic) { texts.set(part.id, part.text || ''); if (part.time?.end) flush(); }
            if (part.type === 'tool') {
                flush();
                const s = part.state, i = s.input || {};
                if (part.tool !== 'todowrite' && s.status !== 'pending') job.step(part.callID, part.tool, i.command ? short(i.command, 600) : rel(job, i.filePath || i.path) || short(i.pattern || i.query || i.url || i.description, 200));
                if (s.status === 'completed') job.finishStep(part.callID, !(s.metadata?.exit > 0), s.output);
                if (s.status === 'error') job.finishStep(part.callID, false, s.error);
            }
        }
        if (e.type === 'todo.updated') job.todo((p.todos || []).map((t) => ({ text: t.content, state: t.status })));
        if (e.type === 'session.error') trouble = short(p.error?.data?.message || p.error?.name || 'something went wrong', 300);
        if (e.type === 'session.status' && p.status?.type === 'busy') started = true;
        if (e.type === 'session.idle' && started) { flush(); job.end(!trouble && !job.capped, job.capped ? 'cap' : trouble); }
    };
    (async () => {
        const dec = new TextDecoder(); let buf = '';
        try {
            for await (const chunk of stream.body) {
                buf += dec.decode(chunk, { stream: true });
                for (let k; (k = buf.indexOf('\n\n')) >= 0;) {
                    const data = buf.slice(0, k).split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('\n'); buf = buf.slice(k + 2);
                    let e; try { e = JSON.parse(data); } catch { continue; }
                    // A card can wait for hours, so it must not hold up the other news.
                    if (e.type === 'permission.asked') onEvent(e).catch(() => {}); else await onEvent(e).catch(() => {});
                }
            }
        } catch { /* closed at the end of the job */ }
    })();
    await call('POST', `/session/${sid}/prompt_async`, { agent: 'build', model: { providerID: 'duet', modelID: m.id }, system: HOUSE(job), parts: [{ type: 'text', text: job.task }] });
}
