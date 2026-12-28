/**
 * Her stats, in plain words. 0 to 100 is everyday. The ones with 🔥 go on to 200: overdrive, where that feeling leads the whole chat.
 * Teammate or rival goes from -100 to 100. Each stat changes one thing you can notice, and no two change the same thing.
 *
 * The first six follow Card Creator's bars and what its scoring says about each reply; its own numbers are only read. The rest are
 * scored in the scene notes ask that already runs after her reply, so there is no extra ask. Saved per character in vn.stats.
 *
 * now: what you would notice, low to high. say: a line at low, middle, high (and overdrive). act: what the AI is told.
 */
const ALL = [
    { k: 'aff', icon: '💗', name: 'Sweet on you', was: 'Affection', group: 'you', color: '#ff7cbf', start: 35, fire: true, love: true, is: 'how warm she talks to you',
        now: ['She keeps her distance.', 'She is polite, not warm yet.', 'She is fond of you.', "She's looking for excuses to be near you.", 'She adores you and shows it.'], hot: "She can't stop telling you how much she likes you.",
        say: ['Oh. It\'s you.', 'Hey, good to see you.', 'I missed you. Sit closer.', 'You, you, you. Is there anything else today?'],
        act: ['is cool toward {you}: short, polite, no pet names', '', 'is warm and caring with {you}: pet names, remembers small things about them', 'cannot stop showing how much she adores {you}; every topic comes back to how lovely they are'],
        up: 'being kind and interested in her', down: 'being cold or brushing her off' },
    { k: 'trust', icon: '🤝', name: 'Opens up', was: 'Trust', group: 'you', color: '#7dd3fc', start: 40, is: 'how much she tells you',
        now: ['She keeps things to herself.', 'She picks her words with care.', 'She is starting to tell you real things.', "She'd tell you a secret if you asked.", 'She tells you everything.'],
        say: ['I\'d rather not say.', 'Okay, but don\'t laugh.', 'I\'ve never told anyone this.'],
        act: ['is guarded: dodges personal questions and keeps secrets', '', 'opens up: volunteers secrets, worries and memories without being asked'],
        up: 'keeping your word and listening', down: 'lying, breaking a promise, pushing' },
    { k: 'spark', icon: '✨', name: 'Flirty', was: 'Spark', group: 'you', color: '#c084fc', start: 25, fire: true, love: true, is: 'how much she teases you',
        now: ['No teasing at all.', 'A small smile now and then.', 'She teases you a little.', 'She turns everything you say into a tease.', 'She flirts with every line.'], hot: 'Every single word is a tease. She will not let one line pass.',
        say: ['Sounds nice.', 'Is that a compliment? Careful.', 'Say that again, slower.', 'Oh, you walked right into that one. Again.'],
        act: ['does not flirt or tease', '', 'teases and flirts: playful comebacks, double meanings, dares', 'turns every single thing into a tease and cannot answer anything straight'],
        up: 'flirting she enjoys', down: 'killing the mood' },
    { k: 'comfort', icon: '☁️', name: 'Cozy', was: 'Comfort', group: 'you', color: '#86efac', start: 40, is: 'how much she is herself with you',
        now: ['She is stiff and careful.', 'She is still a bit shy.', 'She is at ease with you.', 'She says silly things without thinking twice.', 'She is completely herself.'],
        say: ['Um. Is this okay?', 'You can stay a while.', 'I\'m stealing your hoodie. No talking.'],
        act: ['is stiff and self-conscious: careful wording, half-finished sentences, awkward pauses', '', 'is completely at ease: silly, unfiltered, happy with small talk and silence'],
        up: 'soft, easy moments and patience', down: 'awkward or tense moments' },
    { k: 'energy', icon: '⚡', name: 'Energy', was: 'Energy', group: 'mood', color: '#fde047', start: 70, is: 'how lively her lines are',
        now: ['She is worn out. Short, slow lines.', 'She is tired and soft.', 'She is awake and calm.', 'She is lively and chatty.', "She can't sit still."],
        say: ['Mm. Five more minutes.', 'I\'m up for something easy.', 'Get up, we\'re going out!'],
        act: ['is worn out: short, slow, sleepy lines and little movement', '', 'is full of energy: quick lines, new ideas, always moving'],
        up: 'rest, fun and good news. She also recovers while you are away', down: 'long scenes, stress, late nights' },
    { k: 'heat', icon: '🌶️', name: 'Turned on', was: '', group: 'mood', color: '#fb7185', start: 10, fire: true, love: true, is: 'how hard it is for her to focus around you',
        now: ['Her head is clear.', 'Her eyes stay on you a second too long.', 'She is a little flushed.', 'She keeps losing her train of thought.', 'She can barely follow the conversation.'], hot: 'She can think of nothing but you.',
        say: ['What were we talking about? Oh, right.', 'Is it warm in here?', 'Sorry, what? I was looking at your hands.', 'I didn\'t hear a word of that. Come here.'],
        act: ['has a clear head', '', 'is distracted by wanting {you}: loses her thread, stares, notices closeness and touch. How far it goes follows the scene', 'can think of nothing but wanting {you}; every topic slides back to it. How far it goes follows the scene'],
        up: 'closeness, tension, a good tease', down: 'cooling off, a change of subject' },
    { k: 'jeal', icon: '😾', name: 'Jealous', was: 'Jealousy', group: 'mood', color: '#fbbf24', start: 5, fire: true, love: true, is: 'how she takes it when you mention someone else',
        now: ['Other people do not bother her.', 'She notices, and lets it go.', 'She asks who that was.', 'She wants to know who just texted you.', 'She makes sharp little remarks about anyone near you.'], hot: 'She sees a rival behind everything you say.',
        say: ['Have fun with them!', 'Who\'s that, then?', 'Cute. Does she know about me?', 'You smiled at your phone. Who is it?'],
        act: ['', '', 'is jealous: asks about anyone {you} mentions, with pointed little remarks', 'suspects a rival in everything {you} says and wants to hear that she comes first before anything else'],
        up: 'giving someone else your attention', down: 'reassuring her' },
    { k: 'team', icon: '⚔️', name: 'Teammate or rival', was: '', group: 'two', color: '#a5b4fc', start: 20, min: -100, is: 'whether she works with you or against you',
        now: ['She wants to beat you, and she says so.', 'She keeps score.', 'She goes her own way.', 'She helps when you ask.', "She's on your side in everything."],
        say: ['One nil. Keep up.', 'Fine, we can split it.', 'You and me against all of them.'],
        act: ['treats {you} as her rival: competes, keeps score, enjoys small wins over them', '', 'is on {you}\'s side: says "we", plans together, backs them up in front of others'],
        up: 'helping her, sharing the win', down: 'beating her, showing her up, breaking a deal' },
    { k: 'spell', icon: '🌀', name: 'Under your spell', was: '', group: 'two', color: '#e879f9', start: 30, fire: true, love: true, is: 'how easily you talk her into things',
        now: ['She argues with every idea you have.', 'She wants a good reason first.', 'You can talk her into small things.', 'She says yes before you finish asking.', 'Your idea is her favorite idea.'], hot: 'She hangs on every word and asks what you would like next.',
        say: ['No. Next idea.', 'Convince me.', 'Yes! Wait, what are we doing?', 'Tell me what we\'re doing next. Please?'],
        act: ['is hard to persuade: disagrees, wants reasons, makes her own plans', '', 'is easy for {you} to talk into things and enjoys it: agrees fast, tries their ideas with a smile', 'loves being led by {you}: hangs on their every word, asks what they would like next and is proud to go along'],
        up: 'confidence, good ideas, praise', down: 'being pushy or wrong' },
    { k: 'loyal', icon: '🛡️', name: 'Loyal', was: '', group: 'two', color: '#5eead4', start: 50, love: true, is: 'what she does when someone else flirts with her',
        now: ['She flirts right back at them.', 'She enjoys the attention.', 'She smiles and changes the subject.', "She'd turn them down and tell you about it.", 'Nobody else gets a second look.'],
        say: ['He was cute, okay?', 'It was only a drink.', 'I told him I\'m taken.'],
        act: ['enjoys attention from other people and flirts back at them', '', 'turns other people down without a second thought and tells {you} about it'],
        up: 'being there for her, making it official', down: 'neglecting her, cheating, long silences' },
    { k: 'torn', icon: '💔', name: 'Torn', was: '', group: 'two', color: '#f472b6', start: 0, fire: true, love: true, is: 'how much she is pulled between you and someone else',
        now: ['There is nobody else on her mind.', 'A name crosses her mind now and then.', 'She compares, and feels bad about it.', 'She goes quiet when a certain name comes up.', 'She wants you both, and it hurts.'], hot: 'Choosing between you two is all she can think about.',
        say: ['Who? No, nobody.', 'It\'s nothing. Really.', 'Can we not talk about him?', 'If I had to pick right now, I couldn\'t.'],
        act: ['', '', 'is pulled between {you} and someone else in the story: goes quiet or changes the subject when that name comes up', 'can think of nothing but the choice between {you} and the other one; she keeps almost saying it out loud'],
        up: 'a rival in the story, an old flame', down: 'a clear choice, honest talk' },
];
export const STATS = ALL;
const BY = new Map(ALL.map((s) => [s.k, s]));
export const statBy = (k) => BY.get(k);
const HEARTS = ['aff', 'trust', 'spark', 'comfort', 'jeal', 'energy'];
const SCORED = ['aff', 'trust', 'spark', 'comfort', 'jeal'];      /* what Card Creator's own scoring moves both ways */
const GROUPS = [['you', 'How she is with you'], ['mood', 'Her mood'], ['two', 'You two and the world']];

/* Cards for someone under 18 get none of the love stats */
export function grownUp(card) {
    const t = String(card || '');
    /* a rule against it, like "no underage characters", is not a sign of one */
    for (const m of t.matchAll(/\b(loli|lolita|shota|under-?age|pre-?teen|toddler|(middle|high)[- ]?school[- ]?(er|girl|boy|student))\b/gi)) if (!/\b(no|never|not|nobody|without|refuses?|avoid)\b[^.\n]{0,30}$/i.test(t.slice(Math.max(0, m.index - 40), m.index))) return false;
    for (const m of t.matchAll(/\bage[d]?\s*["']?\s*[:=(]?\s*["']?\s*(\d{1,2})\b(?!\s*[-+'%])/gi)) if (Number(m[1]) < 18 && !/(was|when|since|at|from|by)\s*$/i.test(t.slice(Math.max(0, m.index - 8), m.index))) return false;
    for (const m of t.matchAll(/\b(\d{1,2})\s*[- ]?(?:years?[- ]old|yrs?[- ]old|y\/?o)\b/gi)) if (Number(m[1]) < 18 && !/(was|when|since|at|from|by|as an?)\s*$/i.test(t.slice(Math.max(0, m.index - 6), m.index))) return false;
    return true;
}

export function statPrefs(p) {
    const s = p.stats && typeof p.stats === 'object' && !Array.isArray(p.stats) ? p.stats : {};
    p.stats = s;
    if (!Array.isArray(s.off)) s.off = [];
    if (!Array.isArray(s.calm)) s.calm = [];
    if (!s.of || typeof s.of !== 'object') s.of = {};
    return s;
}
export const shownStats = (s, adult = true) => ALL.filter((x) => !s.off.includes(x.k) && (adult || !x.love));
export const topOf = (s, k) => (BY.get(k).fire && !s.calm.includes(k) ? 200 : 100);
const lowOf = (k) => BY.get(k).min || 0;
const keep = (s, k, v) => Math.max(lowOf(k), Math.min(topOf(s, k), Math.round(Number(v) || 0)));

/* Her record, brought up to date with Card Creator: what its scoring moved, or a bar you set by hand there */
export function statsOf(s, avatar, hearts, now = Date.now()) {
    let r = s.of[avatar];
    if (!r || typeof r !== 'object') r = s.of[avatar] = { v: {}, base: {}, seen: 0, at: now, turn: '', moved: {} };
    for (const x of ALL) if (!Number.isFinite(r.v[x.k])) r.v[x.k] = Number.isFinite(Number(hearts?.[x.k])) && HEARTS.includes(x.k) && hearts?.[x.k] !== null ? Number(hearts[x.k]) : x.start;
    if (hearts) {
        const last = Array.isArray(hearts.log) ? hearts.log[0] : null;
        const news = last && Number(last.t) > r.seen && r.seen ? last.d || {} : null;
        if (last) r.seen = Math.max(r.seen, Number(last.t) || 0);
        else if (!r.seen) r.seen = 1;
        for (const k of HEARTS) {
            const h = Number(hearts[k]);
            if (!Number.isFinite(h)) continue;
            if (news) { if (k in news) { r.v[k] = keep(s, k, r.v[k] + Number(news[k])); r.moved[k] = Number(news[k]); } else if (SCORED.includes(k)) delete r.moved[k]; }
            else if (Number.isFinite(r.base[k]) && h !== r.base[k] && k !== 'energy') { r.v[k] = h; delete r.moved[k]; }
            r.base[k] = h;
        }
    }
    /* rest: five an hour while you are away, back up to where she starts */
    const hours = (now - (r.at || now)) / 3600000;
    if (hours >= 0.2) { if (r.v.energy < 70) r.v.energy = Math.min(70, Math.round(r.v.energy + hours * 5)); r.at = now; }
    return r;
}
export const valueOf = (s, r, k) => keep(s, k, r.v[k]);

/* what this reply's scene notes ask should score: everything Card Creator does not already judge */
export const askFor = (s, adult, scoring) => shownStats(s, adult).map((x) => x.k).filter((k) => !(scoring && SCORED.includes(k)));
export function askLine(keys, you, her) {
    if (!keys.length) return '';
    const mean = keys.map((k) => `${k}: ${BY.get(k).is}`).join('; ');
    return `\nFeelings: ${keys.map((k) => `${k} 0`).join(', ')}\nIn the Feelings line, put how the last exchange moved each one for ${her}: a whole number from -5 to 5. Most stay 0. Here "she" is ${her} and "you" is ${you}. ${mean}.`;
}
export function readMoves(raw, keys) {
    const line = String(raw || '').match(/^[\s*_#>-]*feelings[\s*_]*[:：]\s*(.+)$/im)?.[1] || '';
    const out = {};
    for (const m of line.matchAll(/([a-z]+)\s*[:=]?\s*([+-]?\d{1,2})\b/gi)) {
        const k = m[1].toLowerCase();
        if (keys.includes(k) && !(k in out)) out[k] = Math.max(-5, Math.min(5, Number(m[2])));
    }
    return out;
}
export function applyMoves(s, r, moves, turn, now = Date.now()) {
    if (r.turn === turn) return false;      /* one reply counts once, also after a swipe or "Read the scene now" */
    r.turn = turn;
    r.at = now;
    for (const [k, d] of Object.entries(moves)) { r.v[k] = keep(s, k, r.v[k] + d); if (d) r.moved[k] = d; else delete r.moved[k]; }
    /* overdrive cools down by itself when nothing feeds it */
    for (const x of ALL) if (x.fire && r.v[x.k] > 100 && !(r.moved[x.k] > 0)) r.v[x.k] = Math.max(100, r.v[x.k] - 2);
    return true;
}

const step = (x, v) => { const n = x.min ? (v + 100) / 2 : v; return n <= 20 ? 0 : n <= 40 ? 1 : n <= 60 ? 2 : n <= 80 ? 3 : 4; };
export const nowOf = (k, v) => { const x = BY.get(k); return !x ? '' : v > 100 ? x.hot : x.now[step(x, v)]; };

export const NO_NUMBERS = 'How she feels only shows in what she says and does. In the story nobody knows of any meter, stat, score, level, rule or tool behind it, so she never names one, even if an earlier line did.';
/* what she is told: only the feelings that stand out, and at most one that takes over */
export function statsPrompt(s, r, { her = 'She', you = 'you', adult = true } = {}) {
    const lines = [];
    let lead = null;
    for (const x of shownStats(s, adult)) {
        const v = valueOf(s, r, x.k);
        if (v > 100 && (!lead || v > lead.v)) lead = { x, v };
    }
    for (const x of shownStats(s, adult)) {
        const v = valueOf(s, r, x.k);
        const n = step(x, v);
        const act = x === lead?.x ? '' : x.act[v > 100 || n >= 3 ? 2 : n <= 1 ? 0 : 1];
        if (act) lines.push(`- ${her} ${act}.`);
    }
    if (!lines.length && !lead) return '';
    const top = lead ? `\nWhat takes over right now: ${her} ${lead.x.act[3]}. This leads the scene until it cools down. If ${you} says stop or really wants another topic, ${her} lets it go at once.` : '';
    return `[How ${her} feels right now]\n${lines.join('\n')}${top}\n${NO_NUMBERS}`.replace(/\{you\}/g, you);
}

/* ---------------- what you see ---------------- */

function barHTML(x, v) {
    if (x.min) { const w = Math.abs(v) / 2; return `<i class="two"><s style="left:${v < 0 ? 50 - w : 50}%;width:${w}%"></s></i>`; }
    return `<i><s style="width:${Math.min(100, v)}%"></s>${v > 100 ? `<u style="width:${v - 100}%"></u>` : ''}</i>`;
}

export function statHTML(s, r, x, { open, esc }) {
    const v = valueOf(s, r, x.k);
    const over = v > 100;
    const at = over ? 3 : step(x, v) <= 1 ? 0 : step(x, v) === 2 ? 1 : 2;
    const fire = x.fire && topOf(s, x.k) === 200;
    const names = x.min ? ['Rival', 'In between', 'Teammate'] : ['Low', 'Middle', 'High'];
    const rows = [...names, ...(fire ? ['🔥 Overdrive'] : [])].map((t, i) => `<li${i === at ? ' class="is-now"' : ''}${i === 3 ? ' data-hot' : ''}><b>${t}${i === at ? ' · now' : ''}</b> ${esc(i === 3 ? x.hot : x.now[[0, 2, 4][i]])}<q>${esc(x.say[i])}</q></li>`).join('');
    const d = r.moved[x.k];
    const more = open ? `<div class="dv-mean"><p>This is ${esc(x.is)}.${x.was && x.was !== x.name ? ` It was called ${esc(x.was)}.` : ''}</p><ul>${rows}</ul><p><b>⬆ Goes up</b> ${esc(x.up)}</p><p><b>⬇ Goes down</b> ${esc(x.down)}</p></div>` : '';
    return `<div class="dv-meter${open ? ' is-open' : ''}${over ? ' is-over' : ''}" data-bar="${x.k}" data-value="${v}" style="--m:${x.color}"><button type="button" data-act="meter" data-k="${x.k}" aria-expanded="${!!open}"><span>${x.icon} ${esc(x.name)}${over ? ' <em>🔥 Overdrive</em>' : ''}<small>${esc(nowOf(x.k, v))}</small></span><b aria-hidden="true">${d ? `<u data-d="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}</u>` : ''}${open ? '▴' : '▾'}</b></button>${barHTML(x, v)}${more}</div>`;
}

export function statsHTML(s, r, { open = '', setting = false, adult = true, scoring = true, stage = '', esc }) {
    if (setting) {
        const rows = ALL.filter((x) => adult || !x.love).map((x) => {
            const on = !s.off.includes(x.k);
            const v = valueOf(s, r, x.k);
            return `<div class="dv-setstat${on ? '' : ' is-off'}" style="--m:${x.color}"><label class="check"><input type="checkbox" data-stat-on="${x.k}" ${on ? 'checked' : ''}> ${x.icon} ${esc(x.name)}</label>${on ? `<input type="range" data-stat="${x.k}" min="${x.min || 0}" max="${topOf(s, x.k)}" value="${v}" aria-label="${esc(x.name)}"><small data-now="${x.k}">${esc(nowOf(x.k, v))}</small>${x.fire ? `<label class="check"><input type="checkbox" data-stat-hot="${x.k}" ${s.calm.includes(x.k) ? '' : 'checked'}> 🔥 Can go into overdrive</label>` : ''}` : ''}</div>`;
        }).join('');
        return `<p class="dv-note">Slide one to set it. A tick shows the stat and lets her act on it.</p>${rows}<button type="button" class="dv-fill" data-act="stats-set">✓ Done</button>`;
    }
    const list = shownStats(s, adult);
    const groups = GROUPS.map(([g, t]) => { const of = list.filter((x) => x.group === g); return of.length ? `<p class="dv-lbl">${t}</p>${of.map((x) => statHTML(s, r, x, { open: open === x.k, esc })).join('')}` : ''; }).join('');
    const note = `${scoring ? 'These move a little after each reply.' : 'These move when you set them.'}${stage ? ` The first four make you two "${stage}".` : ''} Tap one for more.`;
    return `<p class="dv-note">${esc(note)}</p>${groups}<button type="button" class="dv-fill" data-act="stats-set">🎚 Set the stats</button>`;
}
