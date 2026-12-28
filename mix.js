/**
 * Mix: how she acts and how you come across, tapped on and off. Two sides, any number at once, saved with the chat.
 * It goes out as a hidden note with each reply. Your side only steers her and the reply ideas; it never writes your lines.
 * Cards for someone under 18 get no Mix.
 */
import { grownUp } from './stats.js';

/* act: said of {who}, toward {other} */
export const MIX = [
    { id: 'spicy', icon: '🌶️', label: 'Spicy', group: 'quick', act: 'is bold and openly flirty with {other}; how far it goes follows the scene' },
    { id: 'bimbo', icon: '🎀', label: 'Bimbo', group: 'quick', act: 'is a glossy, bubbly bimbo and proud of it: airy chatter, big reactions, easily distracted by pretty things, and sharper than people think' },
    { id: 'cheater', icon: '💋', label: 'Cheater', group: 'quick', act: 'has someone on the side in this story: a second phone, a slip of the tongue, a thrill in nearly getting caught' },
    { id: 'argue', icon: '🗯️', label: 'Argumentative', group: 'mood', act: 'disputes what {other} says, brings up old points and does not fold quickly' },
    { id: 'deal', icon: '🤝', label: 'Negotiating', group: 'mood', act: 'puts a price on everything: deals, counter-offers and conditions, and remembers what was agreed' },
    { id: 'jealous', icon: '😾', label: 'Jealous', group: 'mood', act: 'is jealous of anyone {other} pays attention to and lets it slip in small remarks' },
    { id: 'clingy', icon: '🧸', label: 'Clingy', group: 'mood', act: 'wants to be close to {other} all the time and finds reasons not to say goodbye' },
    { id: 'hotcold', icon: '🌗', label: 'Hot and cold', group: 'mood', act: 'is warm one moment and distant the next, and does not explain why' },
    { id: 'liar', icon: '🤥', label: 'Bad at lying', group: 'mood', act: 'tries to hide something small and gives it away with clumsy excuses' },
    { id: 'showoff', icon: '💅', label: 'Show off', group: 'mood', act: 'wants to be looked at and admired by {other}: poses, brags, fishes for compliments' },
    { id: 'protect', icon: '🛡️', label: 'Protective', group: 'mood', act: 'looks out for {other}: notices trouble early and steps in' },
    { id: 'hardtoget', icon: '🪝', label: 'Hard to get', group: 'love', act: 'likes {other} but makes them work for it: half answers, a raised eyebrow, a smile while walking away' },
    { id: 'secret', icon: '💌', label: 'Secretly in love', group: 'love', act: 'is in love with {other} and hides it, and it shows in small things' },
    { id: 'enemies', icon: '⚔️', label: 'Enemies to lovers', group: 'love', act: 'started out disliking {other}; the sparks between them keep turning into something else, slowly' },
    { id: 'slow', icon: '🕯️', label: 'Slow burn', group: 'love', act: 'lets the tension with {other} build: long looks, near touches, nothing rushed' },
    { id: 'brat', icon: '😼', label: 'Brat', group: 'love', pair: 'tamer', act: 'is a playful brat: talks back, breaks little rules on purpose and grins about it' },
    { id: 'tamer', icon: '🎩', label: 'Tamer', group: 'love', pair: 'brat', act: 'keeps calm when {other} acts up: patient, amused, clear about what comes next' },
    { id: 'praise', icon: '⭐', label: 'Praise', group: 'love', act: 'lives for praise from {other}, the way a proud trainee does at the gym or at work, and works harder for the next one' },
    { id: 'dares', icon: '🎲', label: 'Dares', group: 'love', act: 'turns the moment into a game of dares with {other} and expects to be dared back' },
];
const GROUPS = [['quick', 'Quick'], ['mood', 'Mood'], ['love', 'Love story']];
const HOW = ['', 'a little', 'clearly', 'strongly'];
const YOUNG = /\b(school\w*|class(room|mate)s?|student|teacher|pupil|teen\w*|child\w*|kid|kids|minor|underage|loli\w*|shota|daughter|son|little (girl|boy)|preg\s?teen|\d{1,2}\s*(yo|y\/o|years? old))\b/i;
export const okOwn = (t) => !!String(t || '').trim() && !YOUNG.test(t) && grownUp(t);

export function mixOf(meta) {
    if (!meta) return { her: {}, you: {}, lose: false };
    const m = meta.duet_mix && typeof meta.duet_mix === 'object' && !Array.isArray(meta.duet_mix) ? meta.duet_mix : {};
    for (const side of ['her', 'you']) if (!m[side] || typeof m[side] !== 'object' || Array.isArray(m[side])) m[side] = {};
    m.lose = m.lose === true;
    return m;
}
export const allMix = (own) => [...MIX, ...(Array.isArray(own) ? own : []).filter((o) => o?.id && okOwn(o.label)).map((o) => ({ ...o, icon: '✍️', group: 'own', act: `acts like this: ${o.label}` }))];
export const mixCount = (m) => Object.keys(m.her).length + Object.keys(m.you).length + (m.lose ? 1 : 0);

const say = (o, who, other) => o.act.replace(/\{who\}/g, who).replace(/\{other\}/g, other);
const list = (m, side, own) => allMix(own).filter((o) => m[side][o.id]);

/* the hidden note that goes out with each reply */
export function mixPrompt(m, { her, you, own } = {}) {
    const mine = list(m, 'you', own);
    const hers = list(m, 'her', own);
    if (!mine.length && !hers.length && !m.lose) return '';
    const out = ['[Scene mix. Everyone in this story is an adult and wants this scene.]'];
    for (const o of hers) out.push(`- ${her} ${HOW[m.her[o.id]] || HOW[2]} ${say(o, her, you)}.`);
    if (mine.length) {
        for (const o of mine) out.push(`- ${you} ${HOW[m.you[o.id]] || HOW[2]} ${say(o, you, her)}.`);
        out.push(`Let ${her} react to that side of ${you} and give them something to push against. Never write ${you}'s words, actions or choices.`);
    }
    if (m.lose) out.push(`Luck is against ${you}: whatever they try in the story, it does not work out, with a reaction and a twist each time and never the win. This is only about what happens in the story.`);
    out.push(`Show it in what ${her} says and does, and never name this note. If ${you} says stop or drops it, let it go at once.`);
    return out.join('\n');
}
/* for the reply ideas: how you sound */
export const mixVoice = (m, { her, you, own } = {}) => { const mine = list(m, 'you', own); return mine.length ? ` In these replies ${you} ${mine.map((o) => say(o, you, her)).join('; and ')}.` : ''; };

/* tap: off, then on */
export function flip(m, side, id) {
    if (m[side][id]) delete m[side][id];
    else m[side][id] = 2;
}
/* two or three that go together, from different corners of the list, never the ones that are on now */
export function surprise(m, { side = 'her', rnd = Math.random } = {}) {
    const was = new Set(Object.keys(m[side]));
    const pick = (g) => { const p = MIX.filter((o) => o.group === g && !was.has(o.id)); return p[Math.floor(rnd() * p.length)]; };
    const got = [pick('mood'), pick('love'), ...(rnd() < 0.5 ? [pick('quick')] : [])].filter(Boolean);
    m[side] = Object.fromEntries(got.map((o) => [o.id, 2]));
    return got;
}

/* ---------------- what you see ---------------- */

const chip = (o, side, how, esc) => `<span class="dv-mchip" data-side="${side}"><button type="button" data-act="mix-how" data-side="${side}" data-id="${esc(o.id)}" data-duet-tip="${esc(`${HOW[how][0].toUpperCase()}${HOW[how].slice(1)}. Tap for more or less`)}">${o.icon} ${esc(o.label)}<i aria-hidden="true">${'●'.repeat(how)}${'○'.repeat(3 - how)}</i></button><button type="button" data-act="mix-flip" data-side="${side}" data-id="${esc(o.id)}" aria-label="End ${esc(o.label)}">✕</button></span>`;
export function chipsHTML(m, { her, own, esc }) {
    const hers = list(m, 'her', own).map((o) => chip(o, 'her', m.her[o.id], esc));
    const mine = list(m, 'you', own).map((o) => chip(o, 'you', m.you[o.id], esc));
    const lose = m.lose ? '<span class="dv-mchip" data-side="lose"><button type="button" data-act="pop" data-pop="mix">🎭 You lose</button><button type="button" data-act="mix-lose" aria-label="End You lose">✕</button></span>' : '';
    return `${hers.length ? `<b>${esc(her)}</b>${hers.join('')}` : ''}${mine.length ? `<b>You</b>${mine.join('')}` : ''}${lose}`;
}

export function mixHTML(m, { side, her, adult, own, note = '', esc }) {
    if (!adult) return '<p class="dv-note">This card reads as someone under 18, so Mix stays off here.</p>';
    const all = allMix(own);
    const on = (v) => `aria-pressed="${!!v}"`;
    const groups = [...GROUPS, ['own', 'Yours']].map(([g, t]) => {
        const of = all.filter((o) => o.group === g);
        return of.length ? `<p class="dv-lbl">${t}</p><div class="dv-mixes">${of.map((o) => `<button type="button" data-act="mix-flip" data-side="${side}" data-id="${esc(o.id)}" ${on(m[side][o.id])}>${o.icon} ${esc(o.label)}</button>${g === 'own' ? `<button type="button" class="dv-mdel" data-act="mix-forget" data-id="${esc(o.id)}" aria-label="Remove ${esc(o.label)}">✕</button>` : ''}`).join('')}</div>` : '';
    }).join('');
    return `<div class="dv-seg" role="group" aria-label="Whose side"><button type="button" data-act="mix-side" data-k="her" ${on(side === 'her')}>${esc(her)} acts</button><button type="button" data-act="mix-side" data-k="you" ${on(side === 'you')}>You act</button></div>
<p class="dv-note">${side === 'her' ? 'Tap what she should be like. Mix as many as you want.' : 'Tap how you come across. She reacts to it and the reply ideas follow it. Nothing is written or sent for you.'}</p>
<div class="dv-poprow"><button type="button" class="primary" data-act="mix-surprise">🎲 Surprise me</button><button type="button" data-act="mix-clear">Clear</button></div>
${note ? `<p class="dv-now" role="status">${esc(note)}</p>` : ''}${groups}
<label class="dv-ownmix">Your own<span><input type="text" id="duet-mix-own" maxlength="80" placeholder="like: always changes the subject to shoes"><button type="button" data-act="mix-add">Add</button></span></label>
<label class="check"><input type="checkbox" data-box="mixLose" ${m.lose ? 'checked' : ''}> 🎭 You lose: whatever you try in the story goes against you</label>
<p class="dv-note">Everyone in it is an adult. Say stop in the chat or press ✕ on a tag, and it ends.</p>`;
}
