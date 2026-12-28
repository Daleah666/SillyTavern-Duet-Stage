/**
 * The mechanics stay backstage.
 * BetterSimTracker and Card Creator each put a note with raw numbers into the prompt and ask the model not to recite them.
 * It does anyway ("my meter is at ninety-five"). Neither has a setting for words, only for on and off, so this rewrites the
 * finished prompt just before it goes out: numbers become feelings, and meter names and rules are left out.
 * The trackers keep their own numbers; nothing of theirs is changed.
 */

const LEVEL = [[20, 0], [40, 1], [60, 2], [80, 3], [Infinity, 4]];
const at = (v) => LEVEL.find(([top]) => Number(v) <= top)[1];

/* what each number means for how she acts, from low to high */
const FEEL = {
    affection: ['is cool toward them', 'is polite, not warm yet', 'is fond of them', 'is warm and openly caring', 'adores them and shows it'],
    trust: ['is guarded and keeps things to herself', 'is careful about what she shares', 'is starting to open up', 'trusts them and shares freely', 'trusts them completely'],
    desire: ['feels no pull toward them', 'notices them now and then', 'feels some attraction and flirts a little', 'is clearly attracted and flirts', 'can hardly keep her mind off them'],
    connection: ['keeps talk on the surface', 'is getting to know them', 'feels at ease with them', 'feels close and in tune with them', 'feels they know each other by heart'],
    spark: ['feels no spark', 'feels a small spark', 'is a little flirty', 'is flirty', 'is very flirty'],
    comfort: ['is tense around them', 'is a bit stiff', 'is at ease', 'is relaxed and cozy', 'is completely herself around them'],
    jealousy: ['', '', 'gets a little jealous', 'is jealous and makes pointed remarks', 'is very jealous and lets it show'],
    energy: ['is worn out, slow and soft', 'is low on energy', '', 'is lively', 'is buzzing with energy'],
    relationship: ['does not see them as hers yet', 'is still working out what they are to each other', 'likes where the two of them are going', 'sees them as close', 'is devoted to the bond'],
    horny: ['', 'is a little warm', 'is flushed and distracted', 'is turned on and it colors her teasing', 'is very turned on and struggles to focus'],
};
const HOW = ['hardly', 'a little', 'quite', 'strongly', 'overwhelmingly'];

/* a custom stat has only its own description to go by: its first clause, without the tracker talk */
export function plainTopic(label, desc) {
    const s = String(desc || '').split(/[.;\n]/)[0].replace(/\([^)]*\)/g, ' ').replace(/\b(meters?|stats?|scores?|scaled?|tracker|plot|depth|level)\b/gi, ' ').replace(/\d+\s*(?:[-–/]\s*\d+)?%?/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim().replace(/[\s,/:—-]+$/, '');
    return (s || String(label || '').replace(/_/g, ' ')).slice(0, 110);
}

export function feelingOf(key, value, desc) {
    const k = String(key).toLowerCase();
    const i = at(value);
    if (FEEL[k]) return FEEL[k][i];
    const topic = plainTopic(key, desc);
    return topic ? `on her mind ${HOW[i]}: ${topic}` : '';
}

const RULE = 'How she feels only shows in what she says and does. In the story nobody knows of any meter, stat, score, number, percentage, level, stage name, rule, dice, button or tool behind it, so she never names one, even if an earlier line did.';

/* the stage sends her feelings itself (stats.js), so Card Creator's own list of them is left out */
let own = false;
export const ownStats = (on) => { own = !!on; };

function softTracker(block) {
    const desc = {};
    for (const m of (block.match(/<BST_STAT_SEMANTICS>([\s\S]*?)<\/BST_STAT_SEMANTICS>/i)?.[1] || '').matchAll(/^\s*-\s*([\w-]+)\s*:\s*(.+)$/gm)) desc[m[1]] = m[2];
    const state = block.match(/<BST_TRACKER_STATE>([\s\S]*?)<\/BST_TRACKER_STATE>/i)?.[1] || '';
    const out = [];
    for (const line of state.split('\n')) {
        const m = line.match(/^\s*-\s*([^:]+):\s*(.+)$/);
        if (!m) continue;
        const bits = [];
        let mood = '';
        let thought = '';
        for (const p of m[2].matchAll(/([\w-]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)(?:;|$)/g)) {
            const v = p[2].trim().replace(/^"|"$/g, '');
            if (/^mood$/i.test(p[1])) mood = v;
            else if (/thought/i.test(p[1])) thought = v;
            else if (/^-?\d+(\.\d+)?%?$/.test(v)) { const f = feelingOf(p[1], parseFloat(v), desc[p[1]]); if (f) bits.push(f); }
        }
        if (mood || thought || bits.length) out.push(`${m[1].trim()}${mood ? `, in a ${mood.toLowerCase()} mood` : ''}: ${bits.join('; ')}.${thought ? ` Private thought, not said out loud: ${thought}` : ''}`);
    }
    return out.length ? `[How they feel right now]\n${out.join('\n')}\n${RULE}` : `[${RULE}]`;
}

function softHeart(block) {
    return block
        .replace(/\s*\((affection\s+-?\d[^)]*)\)/i, (_, list) => {
            if (own) return '';
            const f = [...list.matchAll(/([a-z]+)\s+(-?\d+)/gi)].map((m) => feelingOf(m[1], m[2], '')).filter((x) => x && !/^on her mind/.test(x));
            return f.length ? `. She ${f.join('; ')}` : '';
        })
        .replace(/\b(\w+)\s+(\d+)\/10\b/g, (_, mood, n) => `${n >= 8 ? 'very ' : n <= 3 ? 'slightly ' : ''}${mood}`)
        .replace(/\s*Never recite the numbers\./i, '')
        .replace(/Low trust = guarded; high spark = flirtier; high jealousy = pointed little remarks; low energy = slower, softer\./i, RULE);
}

/* the whole finished prompt, or one message of it */
export function softenPrompt(text) {
    if (typeof text !== 'string' || !/<bst_inject_block>|RIGHT NOW\]/i.test(text)) return text;
    return text
        .replace(/<bst_inject_block>[\s\S]*?<\/bst_inject_block>/gi, softTracker)
        .replace(/\[[^\[\]\n]{1,80} RIGHT NOW\]\n[\s\S]*?\[END RIGHT NOW\]/g, softHeart);
}

export function bootBackstage(ctx, on) {
    const types = ctx.eventTypes || ctx.event_types || {};
    const last = types.GENERATE_AFTER_COMBINE_PROMPTS;   // text completion: one string
    const chat = types.CHAT_COMPLETION_PROMPT_READY;     // chat completion: a list of messages
    const safe = (fn) => (data) => { try { if (on()) fn(data); } catch (e) { console.warn('[st-duet-stage] backstage', e); } };
    if (last) ctx.eventSource.on(last, safe((d) => { if (d) d.prompt = softenPrompt(d.prompt); }));
    if (chat) ctx.eventSource.on(chat, safe((d) => {
        for (const m of d?.chat || []) {
            if (typeof m?.content === 'string') m.content = softenPrompt(m.content);
            else if (Array.isArray(m?.content)) for (const p of m.content) if (typeof p?.text === 'string') p.text = softenPrompt(p.text);
        }
    }));
}
