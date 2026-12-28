/**
 * Duet Coder, the window inside SillyTavern.
 * Pick a brain, pick a project, say what you want. It plans, writes the files, runs them,
 * reads the errors and fixes them, and asks before anything spicy.
 */
import { addModels, watchMenu } from './models.js';
import { watchCharacters } from './last.js';

const ctx = () => SillyTavern.getContext();
const API = '/api/plugins/duet-coder', KEEP = 'duet-coder';
const $id = (id) => document.getElementById(id);
const S = { status: null, down: '', job: '', after: 0, live: false, info: null, timer: 0, open: false };
let mem = {};
try { mem = JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { /* first time */ }
const remember = (bits) => { Object.assign(mem, bits); localStorage.setItem(KEEP, JSON.stringify(mem)); };

/** Small builder. Everything the helper says goes in as text, never as HTML. */
function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
        else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
}

async function api(method, url, body) {
    const r = await fetch(API + url, { method, headers: ctx().getRequestHeaders(), body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (r.ok && j) return j;
    if (r.status === 404 && !j) throw Object.assign(new Error('The helper is not running yet. Close SillyTavern\'s black window, open SillyTavern again, then press F5.'), { off: true });
    throw new Error(j?.error || 'Something went wrong. Try again.');
}
const oops = (e) => toastr.warning(String(e?.message || e), 'Coder');

/* ---------- brains ---------- */
const kilo = (n) => (n >= 1048576 ? `${Math.round(n / 1048576)}M` : `${Math.round(n / 1024)}K`);
const LOOK = { claude: ['🧡', 'your Claude plan'], k3: ['🌙', 'smartest'], k31: ['🌗', 'thinks first'], flash: ['⚡', 'cheapest'] };
function brains() {
    const st = S.status; if (!st) return [];
    const c = st.claude || {};
    const list = [{ key: 'claude', name: 'Claude', tag: LOOK.claude[1], ok: c.found && c.signedIn, sub: !c.found ? 'Claude Code is not on this PC' : !c.signedIn ? 'needs a sign-in' : 'no extra bill, uses your plan\'s limits' }];
    for (const m of st.models) list.push({ key: m.key, name: m.name, tag: LOOK[m.key]?.[1] || '', ok: st.featherless && st.opencode, sub: !st.opencode ? 'run 1 Install.bat again' : !st.featherless ? 'needs your Featherless key' : m.small ? `$${m.small.in} in, $${m.small.out} out per million, or $${m.in} and $${m.out} past 64K` : `$${m.in} in, $${m.out} out per million · ${kilo(m.context)} memory` });
    return list;
}
const picked = () => brains().find((b) => b.key === mem.brain) || brains().find((b) => b.ok) || brains()[0];

/* ---------- the window ---------- */
function build() {
    if ($id('dcoder')) return;
    const box = h('div', { id: 'dcoder', popover: 'manual', role: 'dialog', 'aria-label': 'Coder' },
        h('header', {}, h('b', { className: 'dcx-title' }, '🛠️ Coder'), h('span', { id: 'dcx-where', className: 'dcx-mut' }), h('button', { type: 'button', className: 'dcx-x', title: 'Close', 'aria-label': 'Close', on: { click: close } }, '✕')),
        h('div', { id: 'dcx-off', hidden: true }),
        h('div', { id: 'dcx-main' },
            h('section', { id: 'dcx-setup' },
                h('h4', {}, '1 · Brain'), h('div', { id: 'dcx-brains', role: 'radiogroup', 'aria-label': 'Brain' }),
                h('h4', {}, '2 · Project'), h('div', { id: 'dcx-folder' }),
                h('h4', {}, '3 · What should it do?'),
                h('div', { className: 'dcx-seg', id: 'dcx-mode', role: 'radiogroup', 'aria-label': 'Mode' }),
                h('textarea', { id: 'dcx-task', rows: 5, placeholder: 'Make a little dice game I can play in the browser, pink, with a roll button.', on: { input: (e) => remember({ draft: e.target.value }), keydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); } } } }),
                h('input', { id: 'dcx-done', type: 'text', className: 'dcx-in', placeholder: '🏁 It\'s done when… (optional)', maxLength: 1000 }),
                h('div', { id: 'dcx-cap' }),
                h('button', { id: 'dcx-go', type: 'button', className: 'dcx-big', on: { click: () => (S.live ? stop() : start()) } }, 'Start')),
            h('section', { id: 'dcx-run' },
                h('div', { id: 'dcx-bar' }), h('div', { id: 'dcx-todo' }), h('div', { id: 'dcx-feed', 'aria-live': 'polite' }), h('div', { id: 'dcx-end' }))));
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    document.body.append(box);
    $id('dcx-task').value = mem.draft || '';
    blank();
}

const chip = (text, on, click, more = {}) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(!!on), className: `dcx-chip${on ? ' on' : ''}`, on: { click }, ...more }, text);

function paintSetup() {
    const off = $id('dcx-off'), main = $id('dcx-main');
    off.hidden = !S.down; main.hidden = !!S.down;
    if (S.down) { off.replaceChildren(h('div', { className: 'dcx-emo' }, '🔌'), h('p', {}, S.down), h('button', { type: 'button', className: 'dcx-chip on', on: { click: refresh } }, 'Check again')); return; }
    if (!S.status) return;
    const now = picked();
    $id('dcx-brains').replaceChildren(...brains().map((b) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(b === now || b.key === now.key), className: `dcx-brain${b.key === now.key ? ' on' : ''}${b.ok ? '' : ' no'}`, disabled: S.live, on: { click: () => { remember({ brain: b.key }); paintSetup(); } } },
        h('i', {}, LOOK[b.key]?.[0] || '🧠'), h('span', {}, h('b', {}, b.name), ' ', h('em', {}, b.tag), h('small', {}, b.sub)))));
    if (now.key === 'claude' && S.status.claude.found && !S.status.claude.signedIn) $id('dcx-brains').append(h('div', { className: 'dcx-row' }, h('button', { type: 'button', className: 'dcx-chip on', on: { click: signIn } }, 'Sign in to Claude'), h('button', { type: 'button', className: 'dcx-chip', on: { click: refresh } }, 'I signed in')));
    paintFolder();
    const mode = mem.mode === 'talk' ? 'talk' : 'build';
    $id('dcx-mode').replaceChildren(chip('🔨 Build it', mode === 'build', () => { remember({ mode: 'build' }); paintSetup(); }), chip('💬 Just talk', mode === 'talk', () => { remember({ mode: 'talk' }); paintSetup(); }));
    $id('dcx-done').hidden = mode === 'talk';
    const cap = Number(mem.cap) || 0.5;
    $id('dcx-cap').replaceChildren(...(now.key === 'claude' ? [] : [h('span', { className: 'dcx-mut' }, '🪙 Stop at '), ...S.status.caps.map((c) => chip(c < 1 ? `${c * 100}¢` : `$${c}`, c === cap, () => { remember({ cap: c }); paintSetup(); }))]));
    const go = $id('dcx-go');
    go.textContent = S.live ? '⏹ Stop' : mode === 'talk' ? 'Ask' : '✨ Start';
    go.classList.toggle('stop', S.live); go.disabled = !S.live && !now.ok;
}

function paintFolder() {
    const all = S.status.projects, el = $id('dcx-folder');
    if (S.adding) {
        const isPath = S.adding === 'path';
        const input = h('input', { type: 'text', className: 'dcx-in', placeholder: isPath ? 'C:\\Users\\you\\my project' : 'dice game', 'aria-label': isPath ? 'Folder path' : 'Project name', on: { keydown: (e) => { if (e.key === 'Enter') save(); } } });
        const save = async () => {
            const v = input.value.trim().replace(/^"|"$/g, ''); if (!v) return;
            try {
                if (isPath) remember({ folder: v }); else { const p = await api('POST', '/project', { name: v }); remember({ folder: p.path }); S.status.projects.unshift(p); }
                S.adding = ''; paintFolder();
            } catch (e) { oops(e); }
        };
        el.replaceChildren(h('div', { className: 'dcx-row' }, input, h('button', { type: 'button', className: 'dcx-chip on', on: { click: save } }, isPath ? 'Use it' : 'Make it'), h('button', { type: 'button', className: 'dcx-chip', on: { click: () => { S.adding = ''; paintFolder(); } } }, 'Back')));
        input.focus();
        return;
    }
    if (!mem.folder && all[0]) mem.folder = all[0].path;
    const known = all.some((p) => p.path === mem.folder);
    const sel = h('select', { className: 'dcx-in', 'aria-label': 'Project', disabled: S.live, on: { change: () => { if (sel.value === '+' || sel.value === '/') { S.adding = sel.value === '+' ? 'new' : 'path'; paintFolder(); } else remember({ folder: sel.value }); } } },
        !mem.folder && h('option', { value: '' }, 'Pick a project…'),
        ...all.map((p) => h('option', { value: p.path }, `📁 ${p.name}`)),
        mem.folder && !known && h('option', { value: mem.folder }, `📂 ${mem.folder}`),
        h('option', { value: '+' }, '➕ New project…'), h('option', { value: '/' }, '📂 A folder I already have…'));
    sel.value = mem.folder || '';
    el.replaceChildren(sel, h('small', { className: 'dcx-mut' }, '🔒 It only works in here, and copies it first.'));
}

/* ---------- the live side ---------- */
function blank() {
    $id('dcx-todo').replaceChildren(); $id('dcx-end').replaceChildren(); $id('dcx-bar').replaceChildren();
    $id('dcx-feed').replaceChildren(h('div', { className: 'dcx-hello' }, h('div', { className: 'dcx-emo' }, '👩‍💻'), h('p', {}, 'Tell it what to make and watch it work here.'), h('p', { className: 'dcx-mut' }, 'It plans, writes, runs it, reads the errors, and fixes them. You get a card before commands, installs or deletes.')));
}
const ICON = { Write: '📝', Edit: '✏️', MultiEdit: '✏️', write: '📝', edit: '✏️', apply_patch: '✏️', Read: '👀', read: '👀', Glob: '🔎', Grep: '🔎', glob: '🔎', grep: '🔎', list: '🔎', Bash: '▶️', PowerShell: '▶️', bash: '▶️', shell: '▶️', WebFetch: '🌐', WebSearch: '🌐', webfetch: '🌐', websearch: '🌐' };
const WORD = { '📝': 'Write', '✏️': 'Change', '👀': 'Read', '🔎': 'Search', '▶️': 'Run', '🌐': 'Look up' };
const short = (what) => { const f = S.info?.folder || ''; const t = String(what || ''); return (f && t.startsWith(f) ? t.slice(f.length + 1) : t) || ''; };
const WHY = { run: ['Can I run this?', 'It runs on your PC, in this project.'], spicy: ['Spicy one. Okay?', 'It can delete, install, go online or change settings.'], web: ['Can I look this up?', 'It opens a web page.'] };

function row(cls, ...kids) { const el = h('div', { className: `dcx-line ${cls}` }, ...kids); $id('dcx-feed').append(el); return el; }

function show(e) {
    const feed = $id('dcx-feed');
    if (e.kind === 'backup') row('soft', `💾 Copied ${e.files} file${e.files === 1 ? '' : 's'} first, so you can undo.`);
    else if (e.kind === 'talk') { const last = feed.lastElementChild; if (e.id && last?.dataset.talk === e.id) last.textContent = e.text; else { const el = row('talk', e.text); if (e.id) el.dataset.talk = e.id; } }
    else if (e.kind === 'todo') $id('dcx-todo').replaceChildren(...e.list.map((t) => { const s = /complet|done/.test(t.state) ? 'done' : /progress/.test(t.state) ? 'now' : ''; return h('div', { className: `dcx-do ${s}` }, s === 'done' ? '💖 ' : s === 'now' ? '✨ ' : '○ ', t.text); }));
    else if (e.kind === 'step') { const i = ICON[e.tool] || '🔧'; const el = row('step', h('i', {}, i), h('span', {}, `${WORD[i] || e.tool} `, h('code', {}, short(e.what))), h('u', {}, '…')); el.dataset.step = e.id; }
    else if (e.kind === 'done') {
        const el = [...feed.querySelectorAll('[data-step]')].findLast((x) => x.dataset.step === e.id); if (!el) return;
        const skipped = !e.ok && /said no to this step|Stay inside the project|off limits|talk-only/.test(e.out);
        el.classList.add(e.ok ? 'ok' : skipped ? 'soft' : 'bad'); el.querySelector('u').textContent = e.ok ? '✓' : skipped ? 'skipped' : 'error';
        if (e.out && !skipped && (!e.ok || el.querySelector('i').textContent === '▶️')) el.append(h('details', { open: !e.ok }, h('summary', {}, e.ok ? 'What it printed' : 'The error'), h('pre', {}, e.out)));
    } else if (e.kind === 'card') {
        const [ask, sub] = WHY[e.why] || WHY.spicy;
        const say = (said) => async () => { el.querySelectorAll('button').forEach((b) => { b.disabled = true; }); try { await api('POST', '/answer', { id: S.job, card: e.id, said }); } catch (x) { oops(x); } };
        const el = row(`card ${e.why === 'run' ? '' : 'hot'}`, h('b', {}, `${e.why === 'spicy' ? '🌶️' : e.why === 'web' ? '🌐' : '🙋‍♀️'} ${ask}`), h('pre', {}, short(e.what)), h('small', {}, sub),
            h('div', { className: 'dcx-row' }, h('button', { type: 'button', className: 'dcx-chip on', on: { click: say('once') } }, 'Yes'), e.why === 'run' && h('button', { type: 'button', className: 'dcx-chip', title: 'Spicy ones still ask', on: { click: say('job') } }, 'Yes to all runs'), h('button', { type: 'button', className: 'dcx-chip', on: { click: say('no') } }, 'No')));
        el.dataset.card = e.id;
        if (!S.open || document.hidden) toastr.info('The coder needs a yes or no.', 'Coder', { onclick: open, timeOut: 0, extendedTimeOut: 0 });
    } else if (e.kind === 'answered') { const el = [...feed.querySelectorAll('[data-card]')].find((x) => x.dataset.card === e.id); el?.querySelector('.dcx-row')?.replaceWith(h('small', {}, e.said === 'no' ? '🙅‍♀️ You said no' : e.said === 'job' ? '✓ Yes to all runs' : '✓ Yes')); el?.classList.add('gone'); }
    else if (e.kind === 'blocked') row('bad soft', '🛑 Blocked: ', h('code', {}, short(e.what)), h('small', {}, e.why));
    else if (e.kind === 'note') row('soft', `💭 ${e.text}`);
    else if (e.kind === 'end') finish(e);
}

const PROOF = { passed: ['good', '✅ It ran its check and it passed'], failed: ['bad', '⚠️ Its last check failed, so don\'t trust it yet'], never: ['meh', '👀 It never ran it, so nothing is proven'], stale: ['meh', '👀 It changed files after the last check'] };
function finish(e) {
    const end = $id('dcx-end'), p = PROOF[e.proof];
    feedOff();
    end.replaceChildren(h('b', {}, e.ok ? '🎀 Finished' : '⏸️ Stopped'), ' ', e.why && h('p', {}, e.why),
        p && h('span', { className: `dcx-proof ${p[0]}`, title: e.proofWhat || '' }, p[1]),
        h('div', { className: 'dcx-row' },
            h('button', { type: 'button', className: 'dcx-chip on', on: { click: () => { remember({ resume: S.info?.session ? { id: S.info.session, folder: S.info.folder, brain: S.info.brain } : null }); $id('dcx-task').value = ''; $id('dcx-task').placeholder = 'What next? It remembers this job.'; $id('dcx-task').focus(); } } }, '💬 Keep going'),
            h('button', { id: 'dcx-undo', type: 'button', className: 'dcx-chip', hidden: true, on: { click: undo } }, '↩️ Undo this job')));
    S.finished = true;
}
const feedOff = () => $id('dcx-feed').querySelectorAll('.card:not(.gone)').forEach((x) => { x.classList.add('gone'); x.querySelector('.dcx-row')?.remove(); });

function bar() {
    const i = S.info; if (!i) return;
    const b = brains().find((x) => x.key === i.brain);
    $id('dcx-bar').replaceChildren(h('span', { className: `dcx-dot${S.live ? ' on' : ''}` }), h('b', {}, `${LOOK[i.brain]?.[0] || ''} ${b?.name || ''}`), h('span', { className: 'dcx-mut' }, i.folder.split(/[\\/]/).pop()),
        i.cap ? h('span', { className: 'dcx-money' }, h('progress', { max: i.cap, value: Math.min(i.spent, i.cap) }), `$${i.spent.toFixed(i.spent < 0.1 ? 3 : 2)} of $${i.cap < 1 ? i.cap.toFixed(2) : i.cap}`) : h('span', { className: 'dcx-mut' }, S.live ? 'working…' : ''));
    $id('dcx-where').textContent = S.live ? 'working…' : '';
}

/* ---------- running ---------- */
async function start() {
    const task = $id('dcx-task').value.trim(), now = picked();
    if (S.live || !now) return;
    if (!task) { $id('dcx-task').focus(); return oops('Tell it what to make first.'); }
    if (!mem.folder) { S.adding = 'new'; paintFolder(); return oops('Name your project first.'); }
    const r = mem.resume, same = r && r.folder === mem.folder && r.brain === now.key;
    $id('dcx-go').disabled = true;
    try {
        const { id } = await api('POST', '/start', { brain: now.key, folder: mem.folder, task, done: $id('dcx-done').value, mode: mem.mode, cap: Number(mem.cap) || 0.5, resume: same ? r.id : '' });
        remember({ resume: null, draft: '' });
        $id('dcx-task').value = '';
        follow(id, task);
    } catch (e) { oops(e); if (/sign-in/.test(e.message)) refresh(); }
    paintSetup();
}
function follow(id, task) {
    S.job = id; S.after = 0; S.live = true; S.finished = false; S.info = null;
    remember({ job: id });
    $id('dcx-feed').replaceChildren(); $id('dcx-todo').replaceChildren(); $id('dcx-end').replaceChildren();
    if (task) row('me', task);
    clearTimeout(S.timer); poll(id);
}
async function poll(id) {
    if (S.job !== id) return;
    try {
        const j = await api('GET', `/job?id=${id}&after=${S.after}`);
        if (S.job !== id) return;
        S.info = j; S.miss = 0;
        if (!$id('dcx-feed').childElementCount) row('me', j.task);
        const main = $id('dcx-feed'), low = main.scrollHeight - main.scrollTop - main.clientHeight < 80;
        S.live = !j.over;
        for (const e of j.news) { S.after = e.n; show(e); }
        if (low && j.news.length) main.scrollTop = main.scrollHeight;
        bar(); nudge();
        if (j.over) { const u = $id('dcx-undo'); if (u) u.hidden = !j.canUndo; paintSetup(); if (!S.open) toastr.success('The coder is done.', 'Coder', { onclick: open }); return; }
    } catch (e) {
        S.miss = (S.miss || 0) + 1;
        if (S.miss > 5 || /gone/.test(e.message)) { S.live = false; remember({ job: '' }); row('soft', '💭 I lost track of that job. SillyTavern may have restarted.'); paintSetup(); return; }
    }
    S.timer = setTimeout(poll, S.open ? 700 : 2000, id);
}
async function stop() { try { await api('POST', '/stop', { id: S.job }); } catch (e) { oops(e); } }
async function undo() {
    const btn = $id('dcx-undo'); btn.disabled = true;
    try { await api('POST', '/undo', { id: S.job }); btn.replaceWith(h('small', { className: 'dcx-mut' }, '↩️ Put back how it was. The helper\'s version is kept in CoderProjects\\.backups.')); } catch (e) { btn.disabled = false; oops(e); }
}
async function signIn() { try { const r = await api('POST', '/signin'); toastr.info(r.opened ? 'A window opened on your PC. Sign in there, then press I signed in.' : 'Open Claude Code on your PC and sign in there.', 'Coder'); } catch (e) { oops(e); } }
async function refresh() {
    try { S.status = await api('GET', '/status?fresh=1'); S.down = S.status.locked || ''; } catch (e) { S.down = e.message; }
    paintSetup();
    if (!S.down && !S.job && (S.status.running || mem.job)) follow(S.status.running || mem.job);
}

function open() {
    build(); S.open = true;
    const el = $id('dcoder'); if (!el.matches(':popover-open')) el.showPopover();
    refresh(); nudge();
}
function close() { S.open = false; const el = $id('dcoder'); if (el?.matches(':popover-open')) el.hidePopover(); nudge(); }
const nudge = () => $id('dcx-nav')?.classList.toggle('dcx-busy', S.live && !S.open);

/* ---------- ways in ---------- */
function addWaysIn() {
    const nav = document.querySelector('#duet-nav .dv-nav');
    if (nav && !$id('dcx-nav')) {
        const btn = h('button', { type: 'button', id: 'dcx-nav', 'data-duet-tip': 'A helper that writes code for you', on: { click: (ev) => { ev.stopPropagation(); open(); } } });
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5M13.5 5l-3 14"/></svg><span class="lbl">Coder</span>';
        const near = $id('dpb-nav') || nav.querySelector('[data-nav="library"]');
        if (near) near.after(btn); else nav.append(btn);
        nudge();
    }
    const wand = $id('extensionsMenu');
    if (wand && !$id('dcx-wand')) {
        const item = h('div', { id: 'dcx-wand', className: 'list-group-item flex-container flexGap5 interactable', tabIndex: 0, on: { click: open } });
        item.innerHTML = '<div class="fa-solid fa-code extensionsMenuExtensionButton"></div><span>Coder</span>';
        wand.append(item);
    }
    if (!addWaysIn.panel && window.DuetStage?.registerPanel) addWaysIn.panel = window.DuetStage.registerPanel('coder', open, '🛠️ Coder') || true;
}

function boot() {
    build(); addWaysIn(); watchMenu(); watchCharacters();
    setInterval(addWaysIn, 2500); // Duet Stage redraws its menu now and then
    addModels().then(() => watchMenu()).catch((e) => console.warn('[Duet Coder] models', e));
    const c = ctx();
    try {
        const { SlashCommandParser: P, SlashCommand: C } = c;
        P.addCommandObject(C.fromProps({ name: 'code', callback: (_, text) => { open(); if (String(text || '').trim()) { $id('dcx-task').value = String(text).trim(); remember({ draft: String(text).trim() }); } return ''; }, helpString: 'Opens the Coder. Add words to fill in the ask: /code make a dice game' }));
    } catch (e) { console.warn('[Duet Coder] /code', e); }
}
const c0 = ctx();
c0.eventSource.once(c0.eventTypes?.APP_READY || 'app_ready', boot);
if (document.getElementById('extensionsMenu') && !document.getElementById('preloader')) boot();
