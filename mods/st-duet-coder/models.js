/**
 * The pink feather menu: adds Kimi K3 and GLM 5.3 Flash once, shows one tidy line about
 * the picked model (how much it reads, how long it can answer, what a message costs),
 * and hides the lines that only repeat its name.
 */
import { ruleRow } from './last.js';

const ctx = () => SillyTavern.getContext();
const KEEP = 'duet-coder-model-facts', DAY = 864e5;

const END = '<|close|>message<|sep|><|end_of_msg|>';
const plain = { last_output_sequence: '', wrap: false, macro: true, names_behavior: 'force', activation_regex: '', first_output_sequence: '', skip_examples: false, user_alignment_message: '', system_same_as_user: false, last_system_sequence: '', first_input_sequence: '', last_input_sequence: '', sequences_as_stop_strings: true };
/* From each model's own chat format (moonshotai/Kimi-K3 encoding_k3.py, zai-org/GLM-5.3-Flash chat_template.jinja), with thinking off so replies start right away. */
const FORMATS = [
    { ...plain, name: 'Kimi K3 RP', input_sequence: '<|open|>message role="user"<|sep|>', input_suffix: END, output_sequence: '<|open|>message role="assistant"<|sep|><|open|>response<|sep|>', output_suffix: `<|close|>response<|sep|>${END}`, system_sequence: '<|open|>message role="system"<|sep|>', system_suffix: END, stop_sequence: '<|close|>', story_string_prefix: '<|open|>message role="system"<|sep|>', story_string_suffix: END },
    { ...plain, name: 'GLM 5.3 RP', input_sequence: '<|user|>', input_suffix: '', output_sequence: '<|assistant|><think></think>', output_suffix: '', system_sequence: '<|system|>', system_suffix: '', stop_sequence: '<|user|>', story_string_prefix: '[gMASK]<sop><|system|>Reasoning Effort: Low<|system|>', story_string_suffix: '' },
];
const NEW = [
    { name: '🌙 Kimi K3 · smartest, costs the most · 32K', model: 'moonshotai/Kimi-K3', instruct: 'Kimi K3 RP', context: 'Moonshot AI' },
    { name: '⚡ GLM 5.3 Flash · quick and cheap · 32K', model: 'zai-org/GLM-5.3-Flash', instruct: 'GLM 5.3 RP', context: 'GLM-4', fixes: 'GLM flash 5.3' },
];

const profiles = () => ctx().extensionSettings?.connectionManager?.profiles || [];

export async function addModels() {
    const c = ctx(), mine = (c.extensionSettings['st-duet-coder'] ||= {});
    if (mine.modelsAdded) return;
    const all = c.extensionSettings?.connectionManager?.profiles;
    const like = all?.find((p) => p.api === 'featherless' && p['secret-id']) || all?.find((p) => p.api === 'featherless');
    if (!like) return;
    const pm = c.getPresetManager('instruct');
    for (const f of FORMATS) {
        if (pm.getAllPresets().includes(f.name)) continue;
        await pm.savePreset(f.name, f, { skipUpdate: true }); // the usual update would also switch the current chat to it
        pm.getPresetList().presets.push(f);
        pm.select?.append?.(new Option(f.name, f.name));
    }
    const sampler = c.getPresetManager('textgenerationwebui').getAllPresets().includes('Spicy RP 32K') ? 'Spicy RP 32K' : like.preset;
    for (const n of NEW) {
        const full = { ...like, mode: 'tc', exclude: [], name: n.name, model: n.model, instruct: n.instruct, 'instruct-state': 'true', context: n.context, preset: sampler, 'start-reply-with': '', 'stop-strings': '[]' };
        // An older entry had this name but loaded a different model. Same entry, right model.
        const wrong = n.fixes && all.find((p) => p.name === n.fixes && p.model !== n.model);
        if (wrong) {
            Object.assign(wrong, { ...full, id: wrong.id });
            const old = document.querySelector(`#connection_profiles option[value="${wrong.id}"]`);
            if (old) old.textContent = n.name;
            continue;
        }
        if (all.some((p) => p.model === n.model)) continue;
        const id = crypto.randomUUID();
        all.push({ ...full, id });
        document.querySelector('#connection_profiles')?.append(new Option(n.name, id));
    }
    mine.modelsAdded = true;
    c.saveSettingsDebounced();
}

/* ---------- facts about a model, from Featherless's public list ---------- */
let facts = {};
try { facts = JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { /* first time */ }
const asking = new Set();
const told = [];
export const onFacts = (fn) => told.push(fn);
export async function factsFor(id) {
    if (!id) return;
    const f = facts[id];
    if ((f && Date.now() - f.at < DAY) || asking.has(id)) return;
    asking.add(id);
    try {
        const r = await fetch(`https://api.featherless.ai/v1/models?per_page=50&q=${encodeURIComponent(id.split('/').pop())}`);
        const m = (await r.json()).data?.find((x) => x.id === id);
        facts[id] = { at: Date.now(), reads: m?.context_length || 0, out: m?.max_completion_tokens || 0, priceIn: m?.pricing?.input ?? null, priceOut: m?.pricing?.output ?? null, gone: !m };
        localStorage.setItem(KEEP, JSON.stringify(facts));
        draw(); told.forEach((fn) => fn());
    } catch { /* offline: show what the preset says */ } finally { setTimeout(() => asking.delete(id), 30000); }
}
const k = (n) => (n >= 1048576 ? `${+(n / 1048576).toFixed(1)}M` : n >= 1024 ? `${Math.round(n / 1024)}K` : String(n));
const money = (n) => (n >= 0.995 ? `$${n.toFixed(2)}` : n >= 0.01 ? `${Math.round(n * 100)}¢` : n >= 0.001 ? `${(n * 100).toFixed(1)}¢` : 'under 0.1¢');

/* Kimi K3 costs less while the prompt plus the reply stays within 64K. The public list only gives the higher price. */
const SMALL = { 'moonshotai/Kimi-K3': { upTo: 64000, priceIn: 2, priceOut: 10 } };

/** What this chat really uses: the preset's own sizes, not the model's biggest number. */
function sizes(p) {
    const pm = ctx().getPresetManager('textgenerationwebui');
    const s = (pm?.getAllPresets().includes(p.preset) && pm.getCompletionPresetByName(p.preset)) || {};
    return { reads: Number(s.max_length) || 0, out: Number(s.genamt) || 0 };
}

const readsOf = (p) => { const s = sizes(p), f = facts[p.model] || {}; return s.reads && f.reads ? Math.min(s.reads, f.reads) : s.reads || f.reads || 0; };
/** What one message costs with this connection's memory full. Nothing if the price isn't known yet. */
export function costOf(p) {
    const f = facts[p.model], reads = readsOf(p), out = sizes(p).out || 500;
    if (!f || f.priceIn == null || !reads) return null;
    const small = SMALL[p.model], r = small && reads + out <= small.upTo ? small : f;
    const value = (reads * r.priceIn + out * r.priceOut) / 1e6;
    return { value, text: money(value) };
}

/* ---------- the menu ---------- */
let watching = null, drawing = false;
export const clean = (t) => t.replace(/^featherless\s+\S+\//i, '').replace(/\s+-\s+Default$/i, '').replace(/ · \S+ current$/i, '').replace(/^Anubis-70B-v1\.2$/, '🐺 Anubis 70B');
const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

function rowsFor(p) {
    const f = facts[p.model] || {}, s = sizes(p);
    factsFor(p.model);
    if (f.gone) return [['⚠️', 'Not on Featherless right now', '', '']];
    const reads = readsOf(p), cost = costOf(p);
    const rows = [];
    if (reads) rows.push(['📖', 'Remembers', `${k(reads)} tokens`, f.reads > reads ? `it can do ${k(f.reads)}` : '']);
    if (s.out || f.out) rows.push(['💬', 'Longest reply', `${k(s.out || f.out)} tokens`, s.out && f.out > s.out ? `it can do ${k(f.out)}` : '']);
    if (cost) rows.push(['🪙', `With all ${k(reads)} full`, `about ${cost.text} a message`, 'a short chat costs much less']);
    return rows;
}

export function draw() {
    const box = document.getElementById('fq-panel');
    if (!box || drawing) return;
    const pick = [...box.querySelectorAll('select')].find((s) => !s.closest('.fq-char') && !s.classList.contains('dcl-rule'));
    if (!pick) return;
    drawing = true;
    try {
        for (const o of pick.options) setText(o, clean(o.textContent));
        const p = profiles().find((x) => x.id === pick.value);
        const name = pick.selectedOptions[0]?.textContent.trim() || '';
        const says = box.querySelector('.fq-status-text'), hint = box.querySelector('.fq-hint'), memo = box.querySelector('.fq-memory');
        // The name shows once, in the picker. These lines come back when they say something different.
        if (says) {
            if (says.textContent !== 'Connected') says.dataset.dcFull = says.textContent;
            const [, dot, rest] = /^(Connected · )?(.*)$/s.exec(says.dataset.dcFull || says.textContent);
            setText(says, name && dot && clean(rest) === name ? 'Connected' : (dot || '') + clean(rest));
        }
        const memoName = clean(memo?.querySelector('b')?.textContent.trim() || '');
        memo?.classList.toggle('dc-same', !!memoName && memoName === name);
        hint?.classList.toggle('dc-same', !!p && hint.textContent.trim() === p.model);
        let card = box.querySelector('.dc-facts');
        if (!p) return void card?.remove();
        if (!card) { card = document.createElement('div'); card.className = 'dc-facts'; }
        if (pick.nextElementSibling !== card) pick.after(card);
        const sig = JSON.stringify(rowsFor(p));
        if (card.dataset.sig !== sig) {
            card.dataset.sig = sig;
            card.replaceChildren(...JSON.parse(sig).map(([icon, label, value, more]) => {
                const row = document.createElement('div');
                for (const [tag, text] of [['i', icon], ['span', label], ['b', value], ['small', more]]) if (text) { const e = document.createElement(tag); e.textContent = text; row.append(e); }
                return row;
            }));
        }
        if (card.title !== p.model) card.title = p.model;
        if (!box.querySelector('.dcl-row')) card.after(ruleRow());
    } finally { drawing = false; }
}

export function watchMenu(tries = 0) {
    const box = document.getElementById('fq-panel');
    if (!box) { if (tries < 40) setTimeout(watchMenu, 1500, tries + 1); return; }
    if (watching) return;
    let soon = 0;
    watching = new MutationObserver(() => { cancelAnimationFrame(soon); soon = requestAnimationFrame(draw); });
    watching.observe(box, { childList: true, subtree: true, characterData: true });
    box.addEventListener('change', () => setTimeout(draw, 0));
    draw();
}
