/**
 * Each character remembers the last model that really answered as them.
 * When you open someone whose last model isn't the one that's on, a small card asks which to use.
 * Nothing is sent and nothing switches by itself, unless you tick "Do this every time".
 * It only remembers which saved connection it was. Keys stay where SillyTavern keeps them.
 */
import { clean, costOf, factsFor, onFacts } from './models.js';

const ctx = () => SillyTavern.getContext();
const mine = () => { const m = (ctx().extensionSettings['st-duet-coder'] ||= {}); m.last ||= {}; return m; };
const conn = () => ctx().extensionSettings?.connectionManager || {};
const all = () => conn().profiles || [];
const now = () => all().find((p) => p.id === conn().selectedProfile);
const nice = (p) => clean(p.name);
const REAL = new Set(['normal', 'swipe', 'regenerate', 'continue', 'append', 'appendFinal']);
const skipped = new Set();
let card = null, timer = 0;

/** Who is open: a character by their file name (it stays the same when you rename them), or a group. */
function who() {
    const c = ctx();
    if (c.groupId) { const g = c.groups?.find((x) => x.id === c.groupId); return { key: `group:${c.groupId}`, name: g?.name || 'this group' }; }
    const ch = c.characterId === undefined ? null : c.characters?.[c.characterId];
    return ch ? { key: ch.avatar, name: ch.name } : null;
}

function answered(id, type) {
    if (type && !REAL.has(type)) return; // greetings and add-ons don't count
    const w = who(), m = ctx().chat?.[id], p = now();
    if (!w || !p || !m || m.is_user || m.is_system) return;
    if (m.extra?.model && p.model && m.extra.model !== p.model) return; // someone changed it while the reply was coming
    const old = mine().last[w.key];
    if (old?.id === p.id) return;
    mine().last[w.key] = { id: p.id, at: Date.now() };
    ctx().saveSettingsDebounced();
}

/** The connection used last: what we noted, or else the model written on their newest reply in this chat. */
function lastFor(key) {
    const noted = all().find((p) => p.id === mine().last[key]?.id);
    if (noted) return noted;
    const model = ctx().chat?.findLast((m) => !m.is_user && !m.is_system && m.extra?.model)?.extra.model;
    if (!model || now()?.model === model) return null;
    return all().find((p) => p.model === model) || null;
}

function use(p) {
    const pick = document.getElementById('connection_profiles');
    if (!pick || ![...pick.options].some((o) => o.value === p.id)) { toastr.warning('That connection is gone from your list.', 'Model'); return false; }
    pick.value = p.id;
    pick.dispatchEvent(new Event('change', { bubbles: true })); // the same as picking it in SillyTavern's own list
    return true;
}

export function hide() { clearTimeout(timer); if (card) { card.remove(); card = null; } }

function opened() {
    hide();
    const w = who(); if (!w) return;
    timer = setTimeout(() => {
        const here = who(), last = here && lastFor(here.key), cur = now();
        if (!here || here.key !== w.key || !last || !cur || last.id === cur.id) return;
        if (last.model === cur.model && last.preset === cur.preset) return;
        const rule = mine().onOpen || 'ask';
        if (rule === 'stay') return;
        if (rule === 'last') { if (use(last)) toastr.info(`${nice(last)}${priceWord(last)}. Tap to change this.`, `Back to ${here.name}'s last model`, { onclick: () => ask(here, last, cur, true) }); return; }
        if (!skipped.has(`${here.key}|${last.id}|${cur.id}`)) ask(here, last, cur);
    }, 700);
}
const priceWord = (p) => { const c = costOf(p); return c ? `, up to about ${c.text} a message` : ''; };

function ask(w, last, cur, revisit = false) {
    hide();
    const el = (tag, cls, text, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; e.append(...kids); return e; };
    const every = el('input'); every.type = 'checkbox'; every.checked = revisit;
    const choice = (p, label, other, rule, act) => {
        const b = el('button', 'dcl-pick', '', el('small', '', label), el('b', '', nice(p)), el('em'));
        b.type = 'button';
        b.price = () => { const c = costOf(p), o = costOf(other), dear = c && o && c.value > o.value * 1.5; b.classList.toggle('dear', !!dear); b.lastChild.textContent = c ? `${dear ? '💸 pricier, ' : ''}up to about ${c.text} a message` : ''; };
        b.price();
        b.addEventListener('click', () => {
            const s = mine(), want = every.checked ? rule : 'ask';
            if ((s.onOpen || 'ask') !== want) { s.onOpen = want; ctx().saveSettingsDebounced(); document.querySelectorAll('.dcl-rule').forEach((x) => { x.value = want; }); }
            hide(); act();
        });
        return b;
    };
    const a = choice(last, 'Used last time', cur, 'last', () => { if (now()?.id !== last.id) use(last); });
    const b = choice(cur, revisit ? 'The other one' : 'On right now', last, 'stay', () => { skipped.add(`${w.key}|${last.id}|${cur.id}`); if (now()?.id !== cur.id) use(cur); });
    const shut = el('button', 'dcl-x', '✕'); shut.type = 'button'; shut.title = 'Not now'; shut.setAttribute('aria-label', 'Not now');
    shut.addEventListener('click', () => { skipped.add(`${w.key}|${last.id}|${cur.id}`); hide(); });
    card = el('div', '', '', shut, el('p', '', `Which model for ${w.name}?`), el('div', 'dcl-two', '', a, b), el('label', '', '', every, ' Do this every time'));
    card.id = 'dc-last'; card.setAttribute('popover', 'manual'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Which model?');
    card.prices = () => { a.price(); b.price(); };
    document.body.append(card); card.showPopover();
    factsFor(last.model); factsFor(cur.model);
}

/** The line in the pink menu where the "every time" choice can be changed back. */
export function ruleRow() {
    const row = document.createElement('label'); row.className = 'dcl-row';
    const s = document.createElement('select'); s.className = 'dcl-rule';
    for (const [v, t] of [['ask', 'Ask me'], ['last', 'Go back to it'], ['stay', 'Keep this one']]) s.append(new Option(t, v));
    s.value = mine().onOpen || 'ask';
    s.addEventListener('change', (e) => { e.stopPropagation(); mine().onOpen = s.value; ctx().saveSettingsDebounced(); });
    row.append('💞 If a character used another model last ', s);
    return row;
}

export function watchCharacters() {
    const c = ctx(), T = c.eventTypes;
    c.eventSource.on(T.MESSAGE_RECEIVED, answered);
    c.eventSource.on(T.CHAT_CHANGED, opened);
    c.eventSource.on(T.CONNECTION_PROFILE_LOADED, hide);
    c.eventSource.on(T.GENERATION_STARTED, (type, _o, dry) => { if (!dry && type !== 'quiet') hide(); });
    onFacts(() => card?.prices());
}
