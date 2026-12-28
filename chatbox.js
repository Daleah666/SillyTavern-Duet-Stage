/**
 * The chat box buttons Duet Staging has and this stage did not: her pictures, background, voice, look,
 * box size, tuck away, the info panel switch, the token meter and the idle pose. One small pop-up serves them all.
 * The voice picker and the way a line is split for reading come from the Duet Staging page.
 */

import { MOVES, PACES, bare, isMoving, loopPrefs } from './idle.js';
import { isVideo } from './moves.js';
import { AUTO_MIN, autoPrefs } from './working.js';

export const TOOL_ICONS = {
    brush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3-3z"/><path d="M9 11.8c-2.2 0-4 1.8-4 4 0 1.4-.6 2.5-2 3.2 1 .6 2.3 1 3.6 1 3 0 5.4-2.3 5.4-5.2z"/></svg>',
    photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="m21 15.5-4.6-4.6L7 20"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M5.5 8.5h1M5.5 11.5h1"/></svg>',
    mix: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v7M6 14v7M12 3v11M12 18v3M18 3v3M18 10v11"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="18" cy="8" r="2"/></svg>',
    idle: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.5" r="2.2"/><path d="M12 7.5v7M8.5 10.5 12 9l3.5 1.5M12 14.5l-2.5 6.5M12 14.5l2.5 6.5"/><path d="M4 21h16" opacity=".5"/></svg>',
};

import { STYLES } from './livetype.js';

/* ---------------- how much the next reply sends ---------------- */

const guess = (t) => Math.round(String(t || '').length / 3.8);

export function sizeOf(ctx, ch, memory) {
    const f = (k) => ch?.data?.[k] || ch?.[k] || '';
    const card = ['description', 'personality', 'scenario', 'mes_example', 'system_prompt', 'post_history_instructions'].reduce((n, k) => n + guess(f(k)), 0);
    const chat = (Array.isArray(ctx.chat) ? ctx.chat : []).filter((m) => m && !m.is_system).reduce((n, m) => n + (Number(m.extra?.token_count) || guess(m.mes)), 0);
    const mem = guess(memory);
    const limit = Math.max(0, Number(ctx.maxContext) || 0);
    const all = card + chat + mem;
    return { card, chat, mem, limit, total: limit ? Math.min(all, limit) : all, over: !!limit && all > limit, pct: limit ? Math.min(100, Math.round((all / limit) * 100)) : 0 };
}

export const short = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/* ---------------- voice ---------------- */

const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance === 'function';
const NICE = /natural|neural|premium|enhanced|online/i;
const SOFT = /female|aria|jenny|\bava\b|emma|sonia|libby|michelle|samantha|zira|susan|hazel|\bana\b/i;

export function rankVoices(list, lang) {
    const score = (v) => (NICE.test(v.name) ? 60 : 0) + (/google/i.test(v.name) ? 25 : 0) + (SOFT.test(v.name) ? 16 : 0) + (String(v.lang).toLowerCase().startsWith(lang) ? 40 : 0);
    return [...list].sort((a, b) => score(b) - score(a));
}

/* tags, links, code and *actions* are not read out; long lines are cut at sentence ends, because browsers stop on very long ones */
export function speechParts(text, actions) {
    let s = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/^\s*\[[^\]]{1,24}\]\s*/, '');
    if (!actions) s = s.replace(/\*[^*]+\*/g, ' ');
    s = s.replace(/[*_#>`~]+/g, ' ').replace(/["“”]+/g, ' ').replace(/\s+/g, ' ').trim();
    const out = [];
    for (const bit of s.match(/[^.!?…]+[.!?…]*\s*/g) || []) {
        if (!/[\p{L}\p{N}]/u.test(bit)) continue;
        if (out.length && out[out.length - 1].length + bit.length < 180) out[out.length - 1] += bit;
        else out.push(bit);
    }
    return out.map((x) => x.trim());
}

const voices = () => (canSpeak() ? rankVoices(speechSynthesis.getVoices() || [], (navigator.language || 'en').slice(0, 2).toLowerCase()) : []);

export function sayLine(text, v) {
    if (!canSpeak()) return false;
    speechSynthesis.cancel();
    const parts = speechParts(text, v.actions);
    const voice = voices().find((x) => x.name === v.name) || voices()[0];
    for (const p of parts) {
        const u = new SpeechSynthesisUtterance(p);
        if (voice) { u.voice = voice; u.lang = voice.lang; }
        u.rate = v.rate;
        speechSynthesis.speak(u);
    }
    return parts.length > 0;
}

export const hush = () => { if (canSpeak()) speechSynthesis.cancel(); };

/* ---------------- settings ---------------- */

export function boxPrefs(s) {
    if (!s.box || typeof s.box !== 'object') s.box = {};
    const b = s.box;
    for (const k of ['tools', 'short', 'tucked', 'noInfo']) b[k] = b[k] === true;
    if (!['glass', 'solid', 'clear'].includes(b.bubbles)) b.bubbles = 'glass';
    if (typeof b.glow !== 'boolean') b.glow = true;
    if (!b.voice || typeof b.voice !== 'object') b.voice = {};
    b.voice = { name: String(b.voice.name || ''), auto: b.voice.auto === true, actions: b.voice.actions === true, rate: Math.min(1.6, Math.max(0.6, Number(b.voice.rate) || 1)) };
    if (typeof b.bg !== 'string') b.bg = '';
    b.bgA = Math.min(1, Math.max(0.1, Number(b.bgA) || 0.42));
    if (!b.typing || typeof b.typing !== 'object') b.typing = {};
    b.typing = { on: b.typing.on !== false, speed: Math.min(3, Math.max(0.5, Number(b.typing.speed) || 1)), style: String(b.typing.style || ''), emoji: ['none', 'some', 'lots'].includes(b.typing.emoji) ? b.typing.emoji : 'lots', color: b.typing.color !== false };
    b.autosend = autoPrefs(b.autosend);
    if (!Array.isArray(b.mixOwn)) b.mixOwn = [];
    if (!b.idle || typeof b.idle !== 'object') b.idle = {};
    loopPrefs(b);
    return b;
}

/* ---------------- the pop-up ---------------- */

const pressed = (on) => `aria-pressed="${!!on}"`;

export function popHTML(kind, { box, textScale, size, esc, bgs, idles, idle, out = [], now = '', sign = '', thumb, mix = '' }) {
    const head = (t) => `<header><b>${t}</b><button type="button" data-act="pop-close" aria-label="Close">✕</button></header>`;
    if (kind === 'voice') {
        if (!canSpeak()) return `${head('♪ Voice')}<p class="dv-note">This browser has no voices to read with.</p>`;
        const list = voices().slice(0, 30);
        return `${head('♪ Voice')}<div class="dv-poprow"><button type="button" class="primary" data-act="voice-say">▶ Read the last line</button><button type="button" data-act="voice-stop">■ Stop</button></div>
<label class="check"><input type="checkbox" data-box="auto" ${box.voice.auto ? 'checked' : ''}> Read every new line</label>
<label class="check"><input type="checkbox" data-box="actions" ${box.voice.actions ? 'checked' : ''}> Read the *actions* too</label>
<label>Voice<select data-box="voice">${list.map((v, i) => `<option value="${esc(v.name)}" ${box.voice.name === v.name || (!box.voice.name && i === 0) ? 'selected' : ''}>${esc(v.name.replace(/^(Microsoft|Google) /, ''))}</option>`).join('') || '<option value="">Default</option>'}</select></label>
<label>Speed<input type="range" data-box="rate" min="0.6" max="1.6" step="0.05" value="${box.voice.rate}"></label>`;
    }
    if (kind === 'look') {
        return `${head('✦ Look')}<label>Text size<input type="range" data-box="text" min="0.7" max="1.75" step="0.05" value="${textScale}"></label>
<div class="dv-seg" role="group" aria-label="Bubbles">${[['glass', 'Glass'], ['solid', 'Solid'], ['clear', 'Clear']].map(([k, l]) => `<button type="button" data-act="look-bubbles" data-k="${k}" ${pressed(box.bubbles === k)}>${l}</button>`).join('')}</div>
<label class="check"><input type="checkbox" data-box="glow" ${box.glow ? 'checked' : ''}> Pink glow around her</label>
<label class="check"><input type="checkbox" data-box="typeOn" ${box.typing.on ? 'checked' : ''}> ⌨️ She types live: pauses, deletes, fixes typos</label>
<label>Typing speed<input type="range" data-box="typeSpeed" min="0.5" max="3" step="0.25" value="${box.typing.speed}"></label>
<label>She types<select data-box="typeStyle"><option value="">From her card</option>${Object.entries(STYLES).map(([k, v]) => `<option value="${k}" ${box.typing.style === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
<p class="dv-lbl">Emoji in their lines</p><div class="dv-seg" role="group" aria-label="Emoji in their lines">${[['none', 'None'], ['some', 'A few'], ['lots', 'Lots']].map(([k, l]) => `<button type="button" data-act="look-emoji" data-k="${k}" ${pressed(box.typing.emoji === k)}>${l}</button>`).join('')}</div>
<label class="check"><input type="checkbox" data-box="typeColor" ${box.typing.color ? 'checked' : ''}> 🎨 Actions, thoughts and big words in their own color</label>`;
    }
    if (kind === 'mix') return `${head('🎛️ Mix')}${mix}`;
    if (kind === 'send') {
        const a = box.autosend;
        return `${head('⏱️ Send by itself')}<label class="check"><input type="checkbox" data-box="autoSend" ${a.on ? 'checked' : ''}> Send my text when I leave it alone</label>
<label>Wait<input type="range" data-box="autoSecs" min="${AUTO_MIN}" max="180" step="10" value="${a.secs}"><b id="duet-auto-secs">${a.secs} s</b></label>
<p class="dv-note">You see a countdown for the last 10 seconds and can cancel. Any key, click or word you say starts the wait again. Each message uses your credits.</p>`;
    }
    if (kind === 'bg') {
        const tiles = bgs === null ? '<p class="dv-note">Getting your backgrounds…</p>' : bgs.map((f) => `<button type="button" class="dv-pic wide" data-act="bg-pick" data-file="${esc(f)}" ${pressed(box.bg === f)} title="${esc(f)}"><img alt="" loading="lazy" src="${esc(thumb(f))}"></button>`).join('') || '<p class="dv-note">SillyTavern has no backgrounds yet.</p>';
        return `${head('Background')}${box.bg ? `<label>Brightness<input type="range" data-box="bgA" min="0.1" max="1" step="0.05" value="${box.bgA}"></label>` : ''}<div class="dv-pics"><button type="button" class="dv-pic wide" data-act="bg-pick" data-file="" ${pressed(!box.bg)}><b>None</b></button>${tiles}</div>`;
    }
    if (kind === 'idle') {
        const l = box.loop;
        const seg = (act, now, all, name) => `<div class="dv-seg" role="group" aria-label="${name}">${all.map(([k, t]) => `<button type="button" data-act="${act}" data-k="${k}" ${pressed(now === k)}>${t}</button>`).join('')}</div>`;
        const tiles = idles === null ? '<p class="dv-note">Getting her moves…</p>' : idles.map((s) => {
            const p = bare(s.path);
            const off = out.includes(p);
            const moves = isMoving(p);
            const film = isVideo(p) ? `<video muted loop autoplay playsinline preload="metadata" src="${esc(s.path)}"></video>` : `<img alt="" loading="lazy" src="${esc(s.path)}">`;
            const mix = l.on && moves ? `<button type="button" class="dv-mix" data-act="loop-out" data-path="${esc(p)}" ${pressed(!off)} aria-label="${off ? 'Put this move back in her loop' : 'Leave this move out of her loop'}" data-duet-tip="${off ? 'Put it back in her loop' : 'In her loop. Tap to leave it out'}">${off ? '＋' : '✓'}</button>` : '';
            const keep = `<button type="button" class="dv-mix is-keep" data-act="idle-pick" data-path="${idle === p ? '' : esc(p)}" ${pressed(idle === p)} aria-label="${idle === p ? 'Stop keeping this one' : 'Keep only this one'}" data-duet-tip="${idle === p ? 'She keeps this one. Tap to let her change' : 'Keep only this one between feelings'}">📌</button>`;
            return `<div class="dv-picwrap${off ? ' is-out' : ''}"><button type="button" class="dv-pic" data-act="move-play" data-path="${esc(p)}" ${pressed(now === p)} data-duet-tip="Play it on stage now">${film}</button>${keep}${mix}<p class="dv-picname">${esc(s.name || '')}</p></div>`;
        }).join('') || '<p class="dv-note">She has no pictures to pick from yet.</p>';
        return `${head('🎬 Her moves')}<p class="dv-now">${esc(sign || '')}</p>
<p class="dv-note">Tap one to play it on stage now. ✓ is in her loop, 📌 keeps only that one.</p>
<div class="dv-pics">${tiles}</div>
<label class="check"><input type="checkbox" data-box="loopOn" ${l.on ? 'checked' : ''}> 🔁 Moving clips are her default loop</label>
${l.on ? `<p class="dv-lbl">Next clip</p>${seg('loop-pace', l.pace, Object.entries(PACES).map(([k, v]) => [k, v[0]]), 'How often she changes clip')}
<label>A feeling stays<input type="range" data-box="loopStay" min="4" max="60" step="2" value="${l.stay}"></label>` : ''}
<p class="dv-lbl">Extra movement</p>${seg('loop-move', l.move, Object.entries(MOVES), 'Extra movement')}`;
    }
    if (kind === 'size') {
        const line = (icon, l, n, c) => `<div class="dv-size" style="--k:${c}"><span>${icon} ${l}</span><b>${short(n)}</b><i><s style="width:${size.total ? Math.min(100, Math.round((n / Math.max(size.limit, size.total)) * 100)) : 0}%"></s></i></div>`;
        return `${head('What the next reply reads')}<p class="dv-note">About ${short(size.total)}${size.limit ? ` of ${short(size.limit)} tokens (${size.pct}%)` : ' tokens'}. It's an estimate.</p>${line('🪪', 'Her card', size.card, '#ff7cbf')}${line('💬', 'This chat', size.chat, '#7dd3fc')}${line('🧠', 'Memory', size.mem, '#c4b5fd')}${size.over ? '<p class="dv-note">Full: she no longer sees your oldest lines.</p>' : ''}`;
    }
    return '';
}
