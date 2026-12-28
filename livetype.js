/**
 * Live typing: her reply is typed out like a person would type it. She pauses, starts a phrase and deletes it, fixes a typo,
 * and changes her mind about the emoji. It is only a show over the text that is already there or still streaming in:
 * no extra asks to the model, and the saved message is never touched. A tap on the bubble skips to the end.
 */

export const STYLES = {
    shy: { label: 'Shy', cps: 30, typo: 0.1, draft: 0.85, wait: 1.5, drafts: ['i just', 'um, so', 'maybe we', 'sorry, i', 'you could'], emoji: ['🥺', '👉👈', '😳', '🙈', '💗', '☁️'] },
    bratty: { label: 'Bratty', cps: 58, typo: 0.3, draft: 0.5, wait: 0.7, drafts: ['ugh, fine', 'no, wait', 'excuse me', 'whatever', 'make me'], emoji: ['🙄', '💅', '😏', '😝', '👑', '🔥'] },
    bubbly: { label: 'Bubbly', cps: 52, typo: 0.42, draft: 0.45, wait: 0.8, drafts: ['omg', 'wait wait', 'okay so like', 'hehe', 'babe'], emoji: ['💕', '🤭', '✨', '😋', '🎀', '🫶', '🍭'] },
    cool: { label: 'Cool', cps: 40, typo: 0.03, draft: 0.4, wait: 1.25, drafts: ['Perhaps', 'I suppose', 'No.', 'Listen'], emoji: ['😌', '🖤', '🥂', '🌙'] },
    easy: { label: 'Easygoing', cps: 44, typo: 0.2, draft: 0.4, wait: 1, drafts: ['well', 'i mean', 'so', 'okay'], emoji: ['😊', '💗', '😄', '✨', '🌸'] },
};
const MOOD_EMOJI = {
    happy: ['😊', '💕', '😄', '🥰', '✨', '🎉'], flirty: ['😘', '😏', '💋', '😉', '🔥', '💖'], smug: ['😏', '💅', '😌', '👑', '😼'], shy: ['🥺', '🙈', '☺️', '👉👈', '💗'], flustered: ['😳', '🙈', '💓', '🫣', '🥵'],
    sad: ['🥺', '💔', '😢', '🌧️'], angry: ['😤', '🙄', '💢', '😾'], surprised: ['😮', '👀', '😱', '❗'], curious: ['👀', '🤔', '🔎', '❓'], thinking: ['🤔', '💭', '🧐'], tired: ['😴', '🥱', '💤', '🛏️'],
};
/* what a sentence is about gives it a fitting emoji before her mood does */
const TOPICS = [
    [/\bkiss\w*|\blips\b/i, '💋'], [/\blove\b|\bheart\b/i, '💗'], [/\bgiggl\w*|\blaugh\w*|\bhehe|\bhaha/i, '🤭'], [/\bblush\w*/i, '☺️'], [/\bwink\w*/i, '😉'], [/\bhug\w*|\bcuddl\w*|\bhold me\b/i, '🤗'],
    [/\bcoffee\b|\btea\b/i, '☕'], [/\bbreakfast\b|\bpancake\w*/i, '🥞'], [/\bwine\b|\bdrinks?\b/i, '🍷'], [/\bcake\b|\bsweet\w*|\bcandy\b/i, '🍰'], [/\bpizza\b/i, '🍕'], [/\bhot\b|\bburn\w*/i, '🔥'],
    [/\bsleep\w*|\bbed\b|\bpillow\w*/i, '🛏️'], [/\bnight\b|\bmoon\b/i, '🌙'], [/\bmorning\b|\bsun\w*/i, '☀️'], [/\brain\w*/i, '🌧️'], [/\bmusic\b|\bsong\b|\bdanc\w*/i, '🎶'], [/\bphone\b|\btext(ed|ing)?\b/i, '📱'],
    [/\bmoney\b|\bpay\b|\bbuy\b/i, '💸'], [/\bshop\w*|\bdress\b/i, '🛍️'], [/\bheels?\b/i, '👠'], [/\bnails?\b/i, '💅'], [/\bbunn\w+/i, '🐰'], [/\bcats?\b|\bkitt\w+/i, '🐱'], [/\bgame\w*|\bplay\b/i, '🎮'], [/\bsecret\w*/i, '🤫'], [/\bpromis\w*/i, '🤞'],
];
const TRAITS = [
    ['shy', /\b(shy|timid|nervous|bashful|anxious|soft[- ]spoken|insecure|meek|flustered|blush\w*)\b/gi],
    ['bratty', /\b(brat\w*|sass\w*|bossy|smug|dominant|teas\w*|mean|sarcastic|spoiled|demanding|stubborn)\b/gi],
    ['bubbly', /\b(bubbly|bimbo\w*|giggl\w*|valley|cheer\w*|ditz\w*|airy|playful|excitable|energetic|silly|party)\b/gi],
    ['cool', /\b(cool|calm|precise|stoic|elegant|cold|serious|formal|composed|aloof|mature|professional)\b/gi],
];

/* her card decides how she types, unless you picked a style */
export function styleFor(card, picked) {
    if (STYLES[picked]) return picked;
    let best = 'easy';
    let top = 0;
    for (const [id, re] of TRAITS) { const n = (String(card || '').match(re) || []).length; if (n > top) { top = n; best = id; } }
    return best;
}

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export function dice(seed) { let a = hash(seed); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const hasEmoji = (s) => /\p{Extended_Pictographic}/u.test(s);
/* the emoji she settles on: always the same for the same line. '' when her line already has one, or this one does without */
export function emojiFor(text, mood, style) {
    const t = String(text || '');
    if (!t.trim() || hasEmoji(t.slice(-60))) return '';
    const r = dice(`${t}|emoji`);
    if (r() > (style === 'cool' ? 0.5 : style === 'easy' ? 0.8 : 0.95)) return '';
    const pool = MOOD_EMOJI[mood] || STYLES[style]?.emoji || STYLES.easy.emoji;
    return pool[Math.floor(r() * pool.length)];
}

/* Runs fn over the words of a finished line, never inside its tags or a code block */
function overText(html, fn) {
    let skip = 0;
    return String(html).split(/(<[^>]+>)/).map((part) => {
        if (part.startsWith('<')) {
            if (/^<(pre|code|style|script|button|a)\b/i.test(part)) skip += 1;
            else if (/^<\/(pre|code|style|script|button|a)\b/i.test(part)) skip = Math.max(0, skip - 1);
            return part;
        }
        return skip || !part ? part : fn(part);
    }).join('');
}

const AMOUNT = { some: [0.3, 2, 90], lots: [0.72, 6, 45] };
/* Emoji between her sentences. Display only: the saved line never holds them. The same sentence always gets the same one, so they
   stay put while the text is still coming in, and only a finished sentence with more after it gets one */
export function sprinkle(html, { mood = '', style = 'easy', amount = 'lots' } = {}) {
    const [odds, most, gap] = AMOUNT[amount] || [0, 0, 0];
    if (!most) return html;
    let used = 0;
    let far = 0;
    let past = '';
    return overText(html, (part) => part.replace(/[^.!?…]*[.!?…]+["”'’]?(?=\s+\S)|[^.!?…]+|[.!?…]+/g, (bit) => {
        far += bit.length;
        if (!/[.!?…]["”'’]?$/.test(bit) || used >= most || far < gap || hasEmoji(bit)) return bit;
        const r = dice(`${bit.trim()}|mid`);
        if (r() > odds * (style === 'cool' ? 0.6 : 1)) return bit;
        const about = TOPICS.find(([re]) => re.test(bit))?.[1];
        const pool = (MOOD_EMOJI[mood] || STYLES[style]?.emoji || STYLES.easy.emoji).filter((e) => e !== past);
        past = about && about !== past ? about : pool[Math.floor(r() * pool.length)];
        used += 1;
        far = 0;
        return `${bit}<span class="dv-emo-in" aria-hidden="true"> ${past}</span>`;
    }));
}

/* words she leans on, like "sooo" and "NEVER", take her color */
export function tint(html) {
    return overText(html, (part) => part.replace(/(?<![\p{L}&#;])(?:\p{Lu}{3,}|\p{L}*(\p{L})\1{2,}\p{L}*)(?![\p{L};])/gu, (w) => `<span class="dv-lean">${w}</span>`));
}

const EMOJI = /^\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/u;
const leadEmoji = (t) => t.match(EMOJI)?.[0] || '';

export function typoOf(word, r) {
    if (!/^[\p{L}]{5,}$/u.test(word)) return '';
    const i = 1 + Math.floor(r() * (word.length - 3));
    return word[i] === word[i + 1] ? word.slice(0, i) + word.slice(i + 1) : word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);
}

const SHOW = 240;       // she types like a person for this many letters, then the rest flows
const GAGS = 3;

/* env: { settings() -> {speed}, onStep(), onDone() } */
export function makeTypist(env) {
    let s = null;       // the line being typed
    let timer = 0;
    let nodes = [];
    let body = null;
    let caret = null;

    const total = () => nodes.reduce((n, x) => n + x.full.length, 0);
    const plain = () => nodes.map((x) => x.full).join('');

    function read(el) {
        body = el;
        nodes = [];
        let n = 0;
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) { const node = walk.currentNode; nodes.push({ node, full: node.nodeValue, from: n }); n += node.nodeValue.length; }
        caret = document.createElement('span');
        caret.className = 'dv-caret';
        caret.innerHTML = '<span></span><i></i>';
        caret.setAttribute('aria-hidden', 'true');
        for (const e of el.querySelectorAll('*')) {
            const first = nodes.find((x) => e.contains(x.node)) || nodes.find((x) => e.compareDocumentPosition(x.node) & Node.DOCUMENT_POSITION_FOLLOWING);
            e._dvFrom = first ? first.from : n;
        }
    }

    function draw() {
        if (!body) return;
        let last = null;
        for (const x of nodes) {
            const show = x.full.slice(0, Math.max(0, s.n - x.from));
            if (x.node.nodeValue !== show) x.node.nodeValue = show;
            if (show || !last) last = x;
        }
        for (const e of body.querySelectorAll('*')) if (e._dvFrom !== undefined) e.classList.toggle('dv-yet', e._dvFrom >= s.n && !(s.n === 0 && last && e.contains(last.node)));
        caret.firstChild.textContent = s.draft;
        if (last) last.node.after(caret); else body.append(caret);
        env.onStep?.();
    }

    function whole() {
        for (const x of nodes) x.node.nodeValue = x.full;
        body?.querySelectorAll('.dv-yet').forEach((e) => e.classList.remove('dv-yet'));
        caret?.remove();
        body?.closest('.dv-turn')?.classList.remove('is-typing');
        nodes = [];
        body = null;
    }

    function finish() {
        clearTimeout(timer);
        if (!s) return;
        s = null;
        whole();
        env.onDone?.();
    }

    /* one small act; returns how long until the next one, in ms at normal speed */
    function step() {
        const style = STYLES[s.style];
        const key = 1000 / style.cps;
        if (s.todo.length) {
            const [what, arg] = s.todo.shift();
            if (what === 'add') { s.draft += arg; return key * (0.7 + s.r() * 0.7); }
            if (what === 'del') { s.draft = [...s.draft].slice(0, -1).join(''); return 34; }
            return arg;
        }
        const text = plain();
        if (s.n >= text.length) {
            if (!s.ended) return 60;
            if (s.emoji && !s.said) {
                s.said = true;
                const other = STYLES[s.style].emoji.find((e) => e !== s.emoji);
                s.todo = [['wait', 320 * style.wait], ...(other && s.r() < 0.6 ? [['add', ` ${other}`], ['wait', 520 * style.wait], ...[...` ${other}`].map(() => ['del']), ['wait', 180]] : []), ['add', ` ${s.emoji}`], ['wait', 380]];
                return 0;
            }
            return -1;
        }
        /* past the show, the rest flows: fast enough to catch up in about a second and a half */
        const done = s.n - s.from;
        if (done > SHOW) { s.n += Math.max(6, Math.ceil((text.length - s.n) / 45)); if (/[\uDC00-\uDFFF]/.test(text[s.n] || '')) s.n += 1; return 33; }
        const pic = leadEmoji(text.slice(s.n, s.n + 14));
        if (pic) {
            /* she tries one emoji, takes it back and picks another */
            const other = STYLES[s.style].emoji.find((e) => e !== pic);
            if (other && s.swapAt !== s.n && s.r() < 0.5) {
                s.swapAt = s.n;
                s.todo = [['add', other], ['wait', 440 * style.wait], ...[...other].map(() => ['del']), ['wait', 160]];
                return 0;
            }
            s.n += pic.length;
            return 240 * style.wait;
        }
        const wordAt = (s.n === 0 || /\s|["“*(]/.test(text[s.n - 1])) && /[\p{L}]/u.test(text[s.n]);
        if (wordAt && s.gags < GAGS && s.n >= s.next) {
            const word = text.slice(s.n).match(/^[\p{L}'’]+/u)?.[0] || '';
            const closed = s.ended || s.n + word.length < text.length;
            const starts = s.n === s.from || /[.!?…"“]\s*$/.test(text.slice(Math.max(0, s.n - 3), s.n));
            const type = (t) => [...t].map((c) => ['add', c]);
            const back = (t) => [...t].map(() => ['del']);
            if (starts && s.r() < style.draft) {
                const t = style.drafts[Math.floor(s.r() * style.drafts.length)];
                s.gags += 1; s.next = s.n + 40;
                s.todo = [...type(t), ['wait', 480 * style.wait], ...back(t), ['wait', 260 * style.wait]];
                return 0;
            }
            const slip = closed && s.r() < style.typo ? typoOf(word, s.r) : '';
            if (slip) {
                s.gags += 1; s.next = s.n + 34;
                s.todo = [...type(slip), ['wait', 300], ...back(slip), ['wait', 90]];
                return 0;
            }
        }
        const c = text[s.n];
        s.n += text.codePointAt(s.n) > 0xFFFF ? 2 : 1;
        if (/[.!?…]/.test(c) && /\s/.test(text[s.n] || ' ')) return 300 * style.wait;
        if (c === '\n') return 200 * style.wait;
        if (c === ',') return 130 * style.wait;
        return key * (0.55 + s.r() * 0.9);
    }

    function tick() {
        if (!s) return;
        if (document.hidden) { finish(); return; }
        const speed = Math.min(3, Math.max(0.5, Number(env.settings().speed) || 1));
        let wait = 0;
        /* very short waits are run together so a slow computer keeps up */
        for (let i = 0; i < 40 && wait < 16; i++) { const w = step(); if (w < 0) { finish(); return; } wait += w / speed; }
        draw();
        timer = setTimeout(tick, wait);
    }

    return {
        get live() { return !!s; },
        begin(el, { from = 0, style = 'easy', seed = '', emoji = '' }) {
            finish();
            s = { n: from, from, style, r: dice(seed), draft: '', todo: [['wait', 160]], gags: 0, next: 0, ended: false, emoji, said: false, swapAt: -1 };
            this.attach(el);
            clearTimeout(timer);
            timer = setTimeout(tick, 60);
        },
        /* the bubble was drawn again (streaming): carry on at the same letter */
        attach(el, emoji) {
            if (!s || !el) return;
            read(el);
            el.closest('.dv-turn')?.classList.add('is-typing');
            if (emoji !== undefined) s.emoji = emoji;
            s.n = Math.min(s.n, total());
            draw();
        },
        end() { if (s) s.ended = true; },
        finish,
    };
}
