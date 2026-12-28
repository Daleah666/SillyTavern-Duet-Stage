/**
 * Where you two stand: one status, picked by you or guessed.
 *
 * Saved on the chat as chatMetadata.duet_scene.rel = { id, by: 'you' | 'ai', guess }.
 * A status you pick stays until you hand it back with "Guess for me", and she is told about it.
 * A guess is only shown to you. It is never added to her prompt.
 */

export const STATUSES = [
    { id: 'strangers', icon: '👋', label: 'Strangers', color: '#94a3b8', note: 'have only just met' },
    { id: 'friends', icon: '😊', label: 'Friends', color: '#7dd3fc', note: 'are friends' },
    { id: 'close', icon: '🫶', label: 'Close friends', color: '#86efac', note: 'are close friends' },
    { id: 'crush', icon: '😳', label: 'Crushing', color: '#fda4cf', note: 'have a crush on each other and have not said it' },
    { id: 'dating', icon: '💕', label: 'Dating', color: '#ff7cbf', note: 'are dating' },
    { id: 'love', icon: '❤️‍🔥', label: 'In love', color: '#fb7185', note: 'are deeply in love' },
    { id: 'married', icon: '💍', label: 'Married', color: '#f6c66d', note: 'are married' },
    { id: 'rivals', icon: '⚔️', label: 'Rivals', color: '#fb923c', note: 'are rivals' },
    { id: 'mixed', icon: '🌀', label: 'Complicated', color: '#c084fc', note: 'have a complicated thing going on' },
    { id: 'exes', icon: '💔', label: 'Exes', color: '#a5b4fc', note: 'used to be together and broke up' },
];

export const statusOf = (id) => STATUSES.find((s) => s.id === id) || null;

/* words in the AI's own answer. The first match wins, so the special ones come before the ladder */
const WORDS = [
    ['exes', /\b(ex(es)?|broke up|broken up|former lovers)\b/i],
    ['married', /\b(married|wife|husband|spouses?|newlyweds?)\b/i],
    ['rivals', /\b(rivals?|enem(y|ies)|nemes[ie]s|hostile)\b/i],
    ['mixed', /\b(complicated|on and off|situationship|messy)\b/i],
    ['love', /\b(in love|lovers|devoted|soulmates?)\b/i],
    ['dating', /\b(dating|sweethearts?|couple|girlfriend|boyfriend|partners)\b/i],
    ['crush', /\b(crush(ing|es)?|smitten|flirt\w*|teasing|tension)\b/i],
    ['close', /\b(close|best friends?|besties?|trusted)\b/i],
    ['friends', /\b(friend(s|ly)?|warm|buddies|pals)\b/i],
    ['strangers', /\b(strangers?|just met|acquaintances?)\b/i],
];

export function statusFromWords(text) {
    const t = String(text || '').trim();
    if (!t) return '';
    const exact = STATUSES.find((s) => s.label.toLowerCase() === t.toLowerCase().replace(/[.!"'*]+/g, '').trim());
    if (exact) return exact.id;
    return (WORDS.find(([, re]) => re.test(t)) || [''])[0];
}

/* Card Creator's bars, 0 to 100 */
export function statusFromBars(h) {
    if (!h) return '';
    const n = (k) => Math.max(0, Math.min(100, Number(h[k]) || 0));
    const v = (n('aff') + n('trust') + n('spark') + n('comfort')) / 4;
    if (v >= 88) return 'love';
    if (v >= 74) return 'dating';
    if (v >= 58 || (v >= 45 && n('spark') >= 65)) return 'crush';
    if (v >= 44) return 'close';
    if (v >= 20) return 'friends';
    return 'strangers';
}

/* What to show: { id, by, guess }. by is 'you', 'ai' or 'bars' */
export function relOf(notes, hearts) {
    const r = notes?.rel && typeof notes.rel === 'object' ? notes.rel : {};
    const ai = statusOf(r.guess) ? r.guess : statusFromWords(notes?.bond);
    const guess = ai || statusFromBars(hearts) || 'strangers';
    if (r.by === 'you' && statusOf(r.id)) return { id: r.id, by: 'you', guess };
    return { id: guess, by: ai ? 'ai' : 'bars', guess };
}

export function relPrompt(notes, her, you) {
    const r = notes?.rel;
    const s = r?.by === 'you' ? statusOf(r.id) : null;
    return s ? `[Relationship right now: ${her} and ${you} ${s.note}. ${her} acts like it.]` : '';
}

export function relHTML({ rel, open, esc }) {
    const s = statusOf(rel.id);
    const g = statusOf(rel.guess);
    const why = rel.by === 'you' ? '🔒 you picked' : '✨ my guess';
    const tile = (x) => `<button type="button" class="dv-rel-tile" data-act="rel-pick" data-rel="${x.id}" style="--s:${x.color}" aria-pressed="${x.id === rel.id}"><i aria-hidden="true">${x.icon}</i><b>${esc(x.label)}</b></button>`;
    return `<section class="dv-isec dv-rel" style="--s:${s.color}"><h4 data-g="💞">You two</h4>
<button type="button" class="dv-rel-now" data-act="rel-open" aria-expanded="${!!open}" aria-label="Relationship: ${esc(s.label)}. Tap to change"><i aria-hidden="true">${s.icon}</i><span><b>${esc(s.label)}</b><small>${why}</small></span><em>${open ? 'Close' : 'Change'}</em></button>
${rel.by === 'you' && g.id !== s.id ? `<p class="dv-rel-hint">✨ I'd guess ${g.icon} ${esc(g.label)} <button type="button" data-act="rel-pick" data-rel="${g.id}">Use it</button></p>` : ''}
${open ? `<div class="dv-rel-grid">${STATUSES.map(tile).join('')}</div>${rel.by === 'you' ? '<button type="button" class="dv-rel-auto" data-act="rel-auto">✨ Guess for me</button>' : ''}` : ''}</section>`;
}
