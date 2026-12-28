import { clearVideo, moveName, newVideos, signOf } from '../moves.js';
import { STATS, applyMoves, askFor, askLine, grownUp, nowOf, readMoves, statPrefs, statsHTML, statsOf, statsPrompt, valueOf } from '../stats.js';
import { MIX, flip, mixHTML, mixOf, mixPrompt, mixVoice, okOwn, surprise } from '../mix.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { freeSpans, planStand } from '../stand.js';
import { relOf, relPrompt, statusFromBars, statusFromWords } from '../bond.js';
import { foldersOf, folderPrefs, hex, makeFolder, takeOut, tidyIdeas, unfold } from '../castfolders.js';
import { boxPrefs, rankVoices, short, sizeOf, speechParts } from '../chatbox.js';
import { plainTopic, softenPrompt } from '../backstage.js';
import { dice, emojiFor, sprinkle, styleFor, tint, typoOf } from '../livetype.js';
import { autoPrefs, cameBack, makeAutoSend, workingOf } from '../working.js';
import { dwell, loopPrefs, makeIdle, mixFor, movesIn, nextClip } from '../idle.js';
import { choiceIdeas, cleanIdeas, isStuck } from '../ideas.js';
import { planYou } from '../stand.js';
import { planRoom } from '../windows.js';
import { NEWS } from '../whatsnew.js';
import { readFileSync } from 'node:fs';
import { feelingOf } from '../librarylook.js';

const inside = (p, [l, r]) => p.mid - p.size / 2 >= l - 1 && p.mid + p.size / 2 <= r + 1;

test('free space is what the panels leave', () => {
    assert.deepEqual(freeSpans(0, 1000, [[0, 300], [800, 1000]]), [[300, 800]]);
    assert.deepEqual(freeSpans(0, 100, [[0, 100]]), []);
});

test('on her wide window she stands beside the chat, and moves off an opened menu', () => {
    const base = { width: 2893, chat: [404, 1396], want: 805, x: null };
    const shut = planStand({ ...base, blocks: [[0, 300], [2593, 2893]] });
    const open = planStand({ ...base, blocks: [[0, 300], [2593, 2893], [2153, 2593]] });
    assert.ok(inside(shut, [1396, 2593]) && !shut.behind);
    assert.ok(inside(open, [1396, 2153]) && !open.behind);
    assert.ok(open.mid < shut.mid);
});

test('in a tight window the chat gives up width before she goes behind it', () => {
    const p = planStand({ width: 1551, blocks: [[0, 300], [1251, 1551]], chat: [350, 1060], want: 770, x: null });
    assert.ok(p.chatWidth < 710 && p.chatWidth >= 380);
    assert.ok(inside(p, [350 + p.chatWidth, 1251]) && !p.behind);
});

test('a spot she was dragged to holds, unless a panel covers it', () => {
    assert.equal(Math.round(planStand({ width: 2893, blocks: [[0, 300]], chat: [404, 1396], want: 600, x: 2000 }).mid), 2000);
    assert.ok(inside(planStand({ width: 2893, blocks: [[0, 300], [2153, 2893]], chat: [404, 1396], want: 600, x: 2500 }), [300, 2153]));
});

test('relationship: words, bars, and your pick wins', () => {
    assert.equal(statusFromWords('Close friends'), 'close');
    assert.equal(statusFromWords('Friendly orbit, quietly closer'), 'friends');
    assert.equal(statusFromWords('Sweethearts, still shy'), 'dating');
    assert.equal(statusFromWords(''), '');
    assert.equal(statusFromBars({ aff: 35, trust: 40, spark: 25, comfort: 40 }), 'friends');
    const mine = relOf({ rel: { id: 'married', by: 'you', guess: 'crush' } }, null);
    assert.deepEqual(mine, { id: 'married', by: 'you', guess: 'crush' });
    assert.match(relPrompt({ rel: { id: 'married', by: 'you' } }, 'Mira', 'Del'), /Mira and Del are married/);
    assert.equal(relPrompt({ rel: { guess: 'crush' } }, 'Mira', 'Del'), '');
});

test('folders are SillyTavern tags; unfolding keeps every character and tags that were already there', () => {
    const ctx = { characters: ['Mira A', 'Mira B', 'Mira C', 'Zed'].map((name, i) => ({ name, avatar: `${i}.png` })), tags: [{ id: 'old', name: 'Mira', folder_type: 'NONE', sort_order: 4 }], tagMap: { '0.png': ['old'] } };
    const p = folderPrefs({});
    assert.equal(tidyIdeas(ctx, p)[0].avatars.length, 3);
    const t = makeFolder(ctx, p, ['0.png', '1.png']);
    assert.equal(t.name, 'Mira 2');
    assert.equal(t.folder_type, 'CLOSED');
    assert.deepEqual(ctx.tagMap['0.png'], ['old', t.id]);
    assert.equal(foldersOf(ctx, p)[0].cover.avatar, '0.png');
    takeOut(ctx, p, '0.png', t.id);
    assert.equal(foldersOf(ctx, p)[0].cover.avatar, '1.png');
    unfold(ctx, p, t.id);
    assert.deepEqual(ctx.tagMap['0.png'], ['old']);
    assert.equal(ctx.tags.length, 1);
    assert.equal(ctx.characters.length, 4);
    assert.equal(hex('rgba(108, 32, 32, 1)'), '#6c2020');
});

test('every feeling has its colour', () => {
    assert.equal(feelingOf('desire').id, 'flirty');
    assert.equal(feelingOf('grief').id, 'sad');
    assert.equal(feelingOf('anything else').id, 'calm');
});

test('reading aloud skips actions, tags and mood marks, and cuts long lines', () => {
    assert.deepEqual(speechParts('[happy] Hi *waves* there! <b>You</b> came.'), ['Hi there! You came.']);
    assert.deepEqual(speechParts('*waves*'), []);
    assert.ok(speechParts('This is one sentence. '.repeat(40)).every((x) => x.length <= 200));
    assert.equal(rankVoices([{ name: 'Robot', lang: 'de' }, { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' }], 'en')[0].lang, 'en-US');
});

test('the token meter counts card, chat and memory, and caps at the limit', () => {
    const ctx = { maxContext: 100, chat: [{ mes: 'x'.repeat(380) }, { mes: 'hidden', is_system: true }] };
    const s = sizeOf(ctx, { description: 'y'.repeat(38) }, '');
    assert.deepEqual([s.card, s.chat, s.total, s.over, s.pct], [10, 100, 100, true, 100]);
    assert.equal(short(3712), '3.7k');
    assert.equal(sizeOf({}, null, '').pct, 0);
});

test('chat box settings heal themselves', () => {
    const b = boxPrefs({ box: { bubbles: 'nope', bgA: 9, voice: { rate: 'x' } } });
    assert.deepEqual([b.bubbles, b.bgA, b.voice.rate, b.voice.auto, b.glow], ['glass', 1, 1, false, true]);
});

test('you get a side only when you, the chat and she all fit', () => {
    assert.ok(planYou({ from: 300, to: 2814, chat: 980, height: 840 }) > 250);
    assert.equal(planYou({ from: 360, to: 1366, chat: 600, height: 768 }), 0);
});

test('docks make room: the pill never sits over a ✕, and a dock waits when the drawer has no room', () => {
    const wide = planRoom({ width: 2814, dockL: 300, notes: 300, dockR: 831, panel: 0, drawer: true });
    assert.deepEqual([wide.left, wide.beside, wide.right, wide.wait], [600, true, 831, false]);
    assert.ok(wide.pill >= 831 + 448);
    const small = planRoom({ width: 1600, dockL: 300, notes: 300, dockR: 831, panel: 0, drawer: true });
    assert.deepEqual([small.left, small.right, small.wait], [300, 0, true]);
});

test("What's new starts with the version in the manifest", () => {
    assert.equal(NEWS[0].v, JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url))).version);
});

const BST = `<bst_inject_block>
[Relationship State - internal guidance]
Do not reference these stats, numbers, or this tracker in your visible reply.

<BST_STAT_SEMANTICS>
- affection: emotional warmth
- calm_down: Late-evening wind-down meter. Default 78. Sleepy talk.
</BST_STAT_SEMANTICS>
<BST_REACT_RULES>
- Track Calm 0-100. Default ~78.
</BST_REACT_RULES>
<BST_TRACKER_STATE>
- Mira: affection=56; trust=12; calm_down=92; mood=Playful; lastThought="I wonder; is it late?"
- Sol: affection=88; mood=Quiet
</BST_TRACKER_STATE>
</bst_inject_block>`;
const HEART = `[MIRA RIGHT NOW]
Relationship with Del: Friendly (affection 35, trust 40, spark 90, comfort 40, jealousy 5, energy 70, all 0-100).
Mood: neutral 5/10, temper warm.
On her mind: tea
Let this shape her tone and what she allows quietly. Never recite the numbers. Low trust = guarded; high spark = flirtier; high jealousy = pointed little remarks; low energy = slower, softer.
[END RIGHT NOW]`;

test('trackers reach the model as feelings, never as numbers or meters', () => {
    const p = softenPrompt(`Before 42.\n${BST}\nMiddle\n${HEART}\nAfter 7.`);
    assert.ok(p.startsWith('Before 42.') && p.endsWith('After 7.') && p.includes('Middle'));
    const inside = p.slice(10, -8);
    assert.doesNotMatch(inside, /\d|bst_|tracker|affection|Track /i);
    assert.match(inside, /Mira, in a playful mood: is fond of them; is guarded[^;]*; on her mind overwhelmingly: Late-evening wind-down/);
    assert.match(inside, /I wonder; is it late\?/);
    assert.match(inside, /Sol, in a quiet mood: adores them/);
    assert.match(inside, /Friendly\. She is polite, not warm yet;.*is very flirty/);
    assert.match(inside, /On her mind: tea/);
    assert.ok(softenPrompt(BST).length < BST.length + 200);
    assert.equal(softenPrompt('nothing to do 95%'), 'nothing to do 95%');
    assert.equal(plainTopic('own_thing', ''), 'own thing');
});

test('her card decides how she types; the emoji for a line is always the same one', () => {
    assert.equal(styleFor('A shy, timid girl who blushes.', ''), 'shy');
    assert.equal(styleFor('A bubbly bunny who giggles', ''), 'bubbly');
    assert.equal(styleFor('A shy girl', 'cool'), 'cool');
    assert.equal(styleFor('', ''), 'easy');
    assert.equal(emojiFor('Hello there', 'happy', 'bubbly'), emojiFor('Hello there', 'happy', 'bubbly'));
    assert.equal(emojiFor('Hello 💕', 'happy', 'bubbly'), '');
    const r = dice('x');
    for (const w of ['breakfast', 'today', 'little']) { const t = typoOf(w, r); assert.ok(t && t !== w && t[0] === w[0]); }
    assert.equal(typoOf('it', r), '');
});

test('her loop: every moving clip, never the same one twice in a row, calm ones after a heavy line', () => {
    const clips = ['/c/neutral-a-idle.gif', '/c/neutral-b-idle.webp?t=1', '/c/joy-happy-breath.gif', '/c/desire-flirty-cycle.gif', '/c/joy-wave.png'];
    const moodOf = (p) => (/neutral/.test(p) ? 'neutral' : /joy/.test(p) ? 'happy' : 'flirty');
    const mix = mixFor(clips, { feeling: 'happy', moodOf, out: ['/c/desire-flirty-cycle.gif'] });
    assert.deepEqual([...new Set(mix)].sort(), [clips[2], clips[0], clips[1]].sort());
    assert.ok(mixFor(clips, { feeling: 'sad', moodOf }).every((c) => /neutral/.test(c)));
    let last = [];
    const seen = new Set();
    for (let i = 0; i < 200; i++) { const n = nextClip(mix, last); assert.notEqual(n, last.at(-1)); seen.add(n); last = [...last, n].slice(-3); }
    assert.equal(seen.size, 3);
    assert.equal(nextClip(['/c/one.gif'], ['/c/one.gif']), '/c/one.gif');
    assert.equal(nextClip([], []), '');
    assert.ok(dwell('normal', { rnd: () => 0 }) >= 20000 && dwell('quick', { alone: true, rnd: () => 0 }) >= 6000);
});

test('a feeling takes over for a moment, waits for its name, and then she rests again', () => {
    let t = 0;
    const me = makeIdle({ now: () => t, rnd: () => 0 });
    me.meet('bambi.png');
    me.feel({ count: 3, look: '|neutral', stay: 0 });
    assert.equal(me.phase(), 'rest');
    const mix = ['/a.gif', '/b.gif', '/c.gif'];
    const a = me.clip(mix, 20000);
    t = 5000; assert.equal(me.clip(mix, 20000), a, 'the clip holds until its time is up');
    t = 21000; assert.ok(me.due()); assert.notEqual(me.clip(mix, 20000), a);
    me.feel({ count: 4, look: '|neutral', stay: 0 }); assert.equal(me.phase(), 'rest', 'a new line waits for its feeling');
    t = 22000; me.feel({ count: 4, look: '|joy', stay: 14 }); assert.equal(me.phase(), 'feel');
    t = 30000; me.hold(); t = 40000; assert.equal(me.phase(), 'feel', 'while she types it stays');
    t = 45000; me.tick(); assert.equal(me.phase(), 'rest');
    me.feel({ count: 5, look: '|joy', stay: 14 }); assert.equal(me.phase(), 'rest');
    t = 48500; me.tick(); assert.equal(me.phase(), 'feel', 'the same feeling again shows after a short wait');
    me.touch('/tap.gif', 5000); assert.equal(me.phase(), 'act');
    t = 54000; me.tick(); assert.equal(me.phase(), 'feel');
    const now = me.current(); me.drop(now); assert.notEqual(me.clip(mix, 20000), now, 'a missing file is skipped');
    assert.deepEqual(loopPrefs({ loop: { pace: 'x', stay: 900 } }), { on: true, pace: 'normal', stay: 60, move: 'sway', out: {} });
});

test('reply ideas: no stuck lines, no repeats, only for her newest line', () => {
    for (const t of ['Give lala lala la lala la lala la lala', "Who's lala lala lala lala lala lala", 'I feel laLALA', 'ILALALA', 'so so so so good']) assert.ok(isStuck(t), t);
    for (const t of ["Who's the real man in your phone right now?", 'Am I your favorite little zero today?', 'Tell me more about it, and tell me slowly.', 'No, no. Come here.', 'Ha ha, very funny']) assert.ok(!isStuck(t), t);
    assert.deepEqual(cleanIdeas(['`Hi there.`', 'hi there', 'A. "Come closer."', 'Already said it'], { said: ['Already said it!'] }), ['Hi there.', 'Come closer.']);
    const ctx = { extensionSettings: { sillytavern_choices: { enabled: true } }, chat: [{ mes: 'a' }, { is_user: true, mes: 'b' }, { mes: 'c' }], chatMetadata: { st_choices: { 0: ['old one'], 2: ['new one'] } } };
    assert.deepEqual(choiceIdeas(ctx), ['new one']);
    ctx.chat.push({ is_user: true, mes: 'd' });
    assert.deepEqual(choiceIdeas(ctx), []);
});

test('only pictures that really move count as idles, and a still expression is short', () => {
    const file = (head, at20 = 0) => { const b = new Uint8Array(64); [...head].forEach((c, i) => { b[i] = c.charCodeAt(0); }); if (at20) b[20] = at20; return b; };
    assert.equal(movesIn(file('GIF89a')), true);
    assert.equal(movesIn(file('RIFF\0\0\0\0WEBPVP8X', 0x12)), true);
    assert.equal(movesIn(file('RIFF\0\0\0\0WEBPVP8X', 0x10)), false);
    assert.equal(movesIn(file('RIFF\0\0\0\0WEBPVP8 ')), false);
    assert.equal(movesIn(file('\x89PNG....IHDR')), false);
    assert.equal(movesIn(file('<svg')), null);
    let t = 0;
    const me = makeIdle({ now: () => t, rnd: () => 0 });
    me.meet('b.png'); me.feel({ count: 1, look: '|anger', stay: 14 });
    me.brief(4500); t = 3000; me.brief(4500); me.hold(); t = 5000; me.tick();
    assert.equal(me.phase(), 'rest');
    me.feel({ count: 2, look: '|joy', stay: 14 }); t = 15000; assert.equal(me.phase(), 'feel');
});

test('her moves: plain names, twins counted once, see-through videos only, and an honest sign', () => {
    const feel = new Set(['joy', 'desire']);
    assert.equal(moveName('/c/b/desire-come-here-idle.gif', feel), 'Come here');
    assert.equal(moveName('/user/images/Hypno/hypno-kiss.webm', feel, 'Hypno'), 'Kiss');
    assert.equal(moveName('/c/b/neutral-idle.webp', feel), 'Neutral');
    assert.deepEqual(newVideos(['arms-up.webm', 'hand-behind-head.webm', 'loop.webm'], ['joy-arms-up-idle.webp', 'neutral-idle.webp']), ['hand-behind-head.webm', 'loop.webm']);
    assert.equal(clearVideo(new Uint8Array([1, 0x53, 0xC0, 0x81, 1, 9])), true);
    assert.equal(clearVideo(new Uint8Array([1, 0x53, 0xC0, 0x81, 0, 9])), false);
    const base = { moves: 5, loops: true, name: 'Kiss' };
    assert.deepEqual(signOf({ ...base, pic: '/a.webm', calm: true }), ['moving', '🟢 Moving · Kiss · calm']);
    assert.equal(signOf({ ...base, pic: '', pinned: true })[0], 'held');
    assert.equal(signOf({ ...base, pic: '', loops: false })[0], 'held');
    assert.equal(signOf({ ...base, pic: '', moves: 0 })[0], 'none');
    assert.equal(signOf({ ...base, pic: '' })[0], 'feel');
});

const esc = (t) => String(t);
const fresh = () => statPrefs({});

test('eleven stats: plain words at every level, and no two change the same thing', () => {
    assert.equal(STATS.length, 11);
    assert.equal(new Set(STATS.map((x) => x.is)).size, 11);
    for (const x of STATS) {
        assert.equal(x.now.length, 5);
        assert.equal(x.say.length, x.fire ? 4 : 3);
        for (const v of [x.min || 0, 30, 50, 70, 100, ...(x.fire ? [150] : [])]) assert.ok(nowOf(x.k, v), `${x.k} ${v}`);
    }
    const acts = STATS.flatMap((x) => x.act).filter(Boolean);
    assert.equal(new Set(acts).size, acts.length);
    const s = fresh();
    const r = statsOf(s, 'b.png', null);
    r.v.spark = 160; r.v.team = -80;
    const html = statsHTML(s, r, { open: 'spark', esc });
    assert.match(html, /Low.*Middle.*High.*Overdrive.*Goes up.*Goes down/s);
    assert.match(html, /is-over/);
    assert.match(statsHTML(s, r, { setting: true, esc }), /min="-100" max="100"/);
});

test('stats follow Card Creator, go past 100, and never write to it', () => {
    const s = fresh();
    const h = { aff: 98, trust: 50, spark: 20, comfort: 40, jeal: 5, energy: 60, log: [{ t: 10, d: { aff: 2 } }] };
    const copy = JSON.stringify(h);
    let r = statsOf(s, 'b.png', h, 1000);
    assert.equal(r.v.aff, 98, 'an old score is not counted again');
    assert.equal(JSON.stringify(h), copy);
    h.aff = 100; h.energy = 59; h.log.unshift({ t: 20, d: { aff: 5 } });
    r = statsOf(s, 'b.png', h, 1000);
    assert.equal(r.v.aff, 103); assert.equal(r.v.energy, 60, 'its energy only falls, ours is scored');
    r = statsOf(s, 'b.png', h, 1000);
    assert.equal(r.v.aff, 103, 'the same score counts once');
    h.aff = 30; r = statsOf(s, 'b.png', h, 1000);
    assert.equal(r.v.aff, 30, 'a bar set by hand there is followed');
    r.v.aff = 150; s.calm.push('aff');
    assert.equal(valueOf(s, r, 'aff'), 100, 'overdrive off');
    r.v.energy = 20; r = statsOf(s, 'b.png', h, 1000 + 4 * 3600000);
    assert.equal(r.v.energy, 40, 'she rests');
});

test('one ask scores the rest, once for each reply', () => {
    const s = fresh();
    assert.deepEqual(askFor(s, true, true), ['energy', 'heat', 'team', 'spell', 'loyal', 'torn']);
    assert.equal(askFor(s, true, false).length, 11);
    s.off.push('torn');
    const keys = askFor(s, true, true);
    assert.ok(!keys.includes('torn'));
    assert.match(askLine(keys, 'Del', 'Bambi'), /Feelings: energy 0, heat 0/);
    assert.equal(askLine([], 'a', 'b'), '');
    const moves = readMoves('Scene: x\n**Feelings:** energy -1, heat: +9, team=2, torn 5, junk 3', keys);
    assert.deepEqual(moves, { energy: -1, heat: 5, team: 2 });
    const r = statsOf(s, 'b.png', null);
    r.v.spark = 120;
    assert.equal(applyMoves(s, r, moves, 'chat|4'), true);
    assert.equal(r.v.heat, 15); assert.equal(r.v.spark, 118, 'overdrive cools by itself');
    assert.equal(applyMoves(s, r, moves, 'chat|4'), false);
    assert.equal(r.v.heat, 15);
});

test('she gets sentences, no numbers, and one feeling at most takes over', () => {
    const s = fresh();
    const r = statsOf(s, 'b.png', null);
    Object.assign(r.v, { aff: 90, spark: 130, jeal: 180, trust: 10 });
    const p = statsPrompt(s, r, { her: 'Bambi', you: 'Del' });
    assert.equal((p.match(/takes over/g) || []).length, 1);
    assert.match(p, /suspects a rival in everything Del says/);
    assert.match(p, /pet names/); assert.match(p, /guarded/);
    assert.ok(!/\d|\{you\}|spark|affection/i.test(p), p);
    s.calm.push('jeal', 'spark');
    assert.ok(!/takes over/.test(statsPrompt(s, r, { her: 'Bambi', you: 'Del' })));
});

test('cards for someone under 18 get no love stats and no Mix', () => {
    for (const t of ['Age: 16, shy', 'a 15-year-old girl', 'high school girl', 'aged 12']) assert.equal(grownUp(t), false, t);
    for (const t of ['Age: 20', 'valley-girl (age 24, 5\'10")', 'met him when she was 16 years old, now 25', 'a campus party girl, 21', 'an 18-year-old', 'Rules: no underage characters.', '']) assert.equal(grownUp(t), true, t);
    const s = fresh();
    const r = statsOf(s, 'k.png', null);
    const html = statsHTML(s, r, { adult: false, esc });
    assert.ok(!/Flirty|Turned on|Under your spell/.test(html));
    assert.match(mixHTML(mixOf({}), { side: 'her', her: 'K', adult: false, own: [], esc }), /stays off/);
});

test('Mix: two sides, a safe note, surprises and your own tags', () => {
    const m = mixOf({});
    assert.equal(mixPrompt(m, { her: 'Bambi', you: 'Del' }), '');
    flip(m, 'her', 'jealous'); flip(m, 'you', 'argue'); m.lose = true;
    const p = mixPrompt(m, { her: 'Bambi', you: 'Del' });
    assert.match(p, /Bambi clearly is jealous of anyone Del/);
    assert.match(p, /Del clearly disputes what Bambi says/);
    assert.match(p, /Never write Del's words, actions or choices/);
    assert.match(p, /Luck is against Del/);
    assert.match(p, /Everyone in this story is an adult/);
    assert.match(p, /says stop/);
    assert.match(mixVoice(m, { her: 'Bambi', you: 'Del' }), /disputes what Bambi says/);
    flip(m, 'her', 'jealous'); assert.deepEqual(m.her, {});
    for (let i = 0; i < 40; i++) { const g = surprise(m); assert.ok(g.length >= 2 && g.length <= 3); }
    assert.equal(okOwn('always talks about shoes'), true);
    for (const t of ['a schoolgirl', 'my student', 'she is 15 years old', 'teen idol']) assert.equal(okOwn(t), false, t);
    assert.ok(MIX.every((o) => !/school|student|teacher|race/i.test(`${o.label} ${o.act}`)));
});

test('emoji and color are added around her words, never in tags, code or the words themselves', () => {
    const line = '<p><em>She leans in and smiles at you.</em> Come here and kiss me before the coffee gets cold, please. I have waited sooo long for this. <code>a. b. c.</code> NEVER leave.</p>';
    const out = sprinkle(line, { mood: 'flirty', style: 'bubbly', amount: 'lots' });
    assert.equal(out.replace(/<span class="dv-emo-in"[^>]*>[^<]*<\/span>/g, ''), line);
    assert.equal(sprinkle(line, { mood: 'flirty', amount: 'none' }), line);
    assert.equal(out, sprinkle(line, { mood: 'flirty', style: 'bubbly', amount: 'lots' }));
    const t = tint('<p title="LOUD">I waited sooo long &hellip; NEVER leave. <pre>ABC</pre></p>');
    assert.equal((t.match(/dv-lean/g) || []).length, 2);
    assert.match(t, /title="LOUD"/);
    /* text that is still coming in keeps the emoji it already has */
    const full = 'Come here and kiss me before the coffee gets cold, please. I have been waiting all morning for this one moment. Tell me everything about your long day, love. ';
    const whole = sprinkle(full, { mood: 'happy', style: 'bubbly' });
    for (let i = 60; i < full.length; i += 13) { const part = sprinkle(full.slice(0, i), { mood: 'happy', style: 'bubbly' }); const keep = part.lastIndexOf('</span>'); if (keep > 0) assert.ok(whole.startsWith(part.slice(0, keep))); }
});

test('the working sign follows the real state', () => {
    assert.equal(workingOf({}), null);
    assert.equal(workingOf({ main: true, name: 'Bambi' })[0], 'thinking');
    assert.equal(workingOf({ main: true, text: true })[0], 'typing');
    assert.equal(workingOf({ quiet: true, what: 'Reading the scene' })[1], 'Reading the scene');
    assert.equal(workingOf({ fail: { type: 'normal' }, quiet: true })[0], 'failed');
    assert.equal(workingOf({ fail: { type: 'normal' }, main: true })[0], 'thinking');
    const you = { is_user: true, mes: 'hi' };
    const her = (mes, swipe_id = 0) => ({ mes, swipe_id });
    assert.equal(cameBack({ n: 1, text: 'a' }, [her('a'), you], 'normal'), false);
    assert.equal(cameBack({ n: 1, text: 'a' }, [her('a'), you, her('b')], 'normal'), true);
    assert.equal(cameBack({ n: 1, text: 'a' }, [her('a')], 'continue'), false);
    assert.equal(cameBack({ n: 1, text: '...', sid: 2 }, [her('old', 1)], 'swipe'), false);
    assert.equal(cameBack({ n: 1, text: '...', sid: 2 }, [her('new', 2)], 'swipe'), true);
    assert.equal(cameBack({ n: 1, text: 'a' }, [you], 'impersonate'), true);
});

test('auto-send: off by default, one time, and never while you are busy elsewhere', () => {
    assert.deepEqual(autoPrefs(), { on: false, secs: 60, asked: false });
    let t = 0;
    const a = makeAutoSend({ now: () => t });
    const f = (o) => a.look({ on: true, secs: 60, text: 'hello', busy: false, hidden: false, listening: false, ...o });
    assert.equal(f(), null, 'text nobody typed just now stays');
    a.poke(true); t = 55000; assert.equal(f(), 5);
    a.poke(); assert.equal(f(), 60);
    t += 50000; assert.equal(f({ hidden: true }), null); assert.equal(f(), 60, 'back from another tab: the wait starts again');
    t += 50000; assert.equal(f({ busy: true }), null); assert.equal(f(), 60);
    t += 60000; assert.equal(f({ text: '/go Bambi' }), null, 'commands are never sent by themselves');
    assert.equal(f(), 0); assert.equal(f(), null, 'only once');
    a.poke(true); a.cancel(); t += 99000; assert.equal(f(), null);
    a.poke(true); assert.equal(f({ text: ' ' }), null); t += 99000; assert.equal(f(), null);
});
