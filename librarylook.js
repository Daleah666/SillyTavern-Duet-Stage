/** The Library's colours: every sprite label belongs to one feeling, and each feeling has one colour everywhere. */

export const FEELINGS = [
    { id: 'happy', icon: '😄', label: 'Happy', color: '#fde047', words: ['joy', 'happy', 'amusement', 'excitement', 'optimism', 'pride', 'gratitude', 'admiration', 'approval', 'smug', 'excited'] },
    { id: 'flirty', icon: '😘', label: 'Flirty', color: '#ff7cbf', words: ['love', 'desire', 'flirt', 'flirty', 'sultry', 'self', 'hip', 'wink'] },
    { id: 'soft', icon: '🥰', label: 'Soft', color: '#86efac', words: ['caring', 'relief', 'soft', 'sleepy', 'tired'] },
    { id: 'shy', icon: '😳', label: 'Shy', color: '#fdba74', words: ['embarrassment', 'nervousness', 'shy', 'flustered', 'blush'] },
    { id: 'curious', icon: '🤔', label: 'Curious', color: '#7dd3fc', words: ['curiosity', 'curious', 'confusion', 'realization', 'surprise', 'surprised', 'thinking'] },
    { id: 'mad', icon: '😤', label: 'Mad', color: '#f87171', words: ['anger', 'angry', 'annoyance', 'disapproval', 'disgust'] },
    { id: 'sad', icon: '🥺', label: 'Sad', color: '#a5b4fc', words: ['sadness', 'sad', 'grief', 'disappointment', 'remorse', 'fear'] },
    { id: 'calm', icon: '😌', label: 'Calm', color: '#c4b5fd', words: ['neutral', 'idle', 'pose', 'normal', 'default'] },
];
const CALM = FEELINGS[FEELINGS.length - 1];

export function feelingOf(label) {
    const first = String(label || '').toLowerCase().split(/[-_ .]+/)[0];
    return FEELINGS.find((f) => f.words.includes(first)) || CALM;
}

const fileOf = (p) => { const f = String(p || '').split('?')[0].split('/').pop(); try { return decodeURIComponent(f); } catch { return f; } };
export const moves = (p) => /\.(gif|webp|apng)$/i.test(fileOf(p));

/* "amusement-pose-hair-twirl.png" reads "pose hair twirl" */
export function niceName(sprite) {
    const stem = fileOf(sprite.path).replace(/\.[^.]+$/, '');
    const parts = stem.split(/[-_]+/);
    return (parts.length > 1 ? parts.slice(1) : parts).join(' ');
}

export function shelfHTML({ list, filter, pin, editing, esc, base }) {
    const count = (id) => list.filter((s) => feelingOf(s.label).id === id).length;
    const clips = list.filter((s) => moves(s.path)).length;
    const chip = (id, icon, label, n, color) => `<button type="button" class="dv-feel" data-act="lib-filter" data-feel="${id}" style="--k:${color}" aria-pressed="${filter === id}"><i aria-hidden="true">${icon}</i>${label}<small>${n}</small></button>`;
    const chips = chip('all', '🌈', 'All', list.length, '#f6f8fb')
        + (clips ? chip('clips', '▶', 'Moving', clips, '#c9f07a') : '')
        + FEELINGS.filter((f) => count(f.id)).map((f) => chip(f.id, f.icon, f.label, count(f.id), f.color)).join('');
    const rank = new Map(FEELINGS.map((f, i) => [f.id, i]));
    const shown = list.filter((s) => filter === 'all' || (filter === 'clips' ? moves(s.path) : feelingOf(s.label).id === filter))
        .sort((a, b) => rank.get(feelingOf(a.label).id) - rank.get(feelingOf(b.label).id));
    const tiles = shown.map((s) => {
        const f = feelingOf(s.label);
        const path = String(s.path).split('?')[0];
        const on = pin === path;
        return `<figure class="dv-shelf${on ? ' is-on' : ''}" style="--k:${f.color}"><button type="button" data-act="lib-wear" data-path="${esc(path)}" aria-pressed="${on}" title="Show her like this"><img alt="" loading="lazy" src="${esc(s.path)}"><b>${esc(niceName(s))}</b></button>${moves(s.path) ? '<em>▶</em>' : ''}${editing ? `<button type="button" class="dv-del" data-act="delete-sprite" data-label="${esc(s.label)}" data-file="${esc(base(s.path))}">Delete</button>` : ''}</figure>`;
    }).join('');
    return `${pin ? '<button type="button" class="dv-follow" data-act="lib-follow">↺ Follow her mood again</button>' : '<p class="dv-note">👆 Tap one and she wears it.</p>'}
<div class="dv-feels">${chips}</div><div class="dv-shelves">${tiles || '<p class="dv-note">Nothing in this color yet.</p>'}</div>
<button type="button" class="dv-libedit" data-act="lib-edit" aria-pressed="${!!editing}">${editing ? 'Done' : '🗑 Delete some'}</button>`;
}
