import test from 'node:test';
import assert from 'node:assert/strict';
import { freeSpans, planStand } from '../stand.js';
import { relOf, relPrompt, statusFromBars, statusFromWords } from '../bond.js';
import { foldersOf, folderPrefs, hex, makeFolder, takeOut, tidyIdeas, unfold } from '../castfolders.js';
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
