/** Moods, idea buttons, and how pictures get sorted. No network, no screen. */

/** id, emoji, name, SillyTavern's mood words that belong to it, and words to look for in file names. */
export const MOODS = [
    ['happy', '😊', 'Happy', ['joy', 'amusement', 'excitement', 'optimism', 'pride', 'approval'], /happy|smil|laugh|giggl|cheer|danc|party|wave|waving|wink|celebrat|hello|arms up|\bspin\b|twirl/],
    ['love', '💕', 'Loving', ['love', 'caring', 'admiration', 'gratitude'], /love|kiss|heart|hug|cuddl|sweet|date/],
    ['flirty', '🔥', 'Flirty', ['desire', 'flirt', 'sultry', 'tease'], /flirt|sultry|tease|lip ?bite|glam|hair flip|hips|squeeze|tongue|trance|hand behind/],
    ['shy', '😳', 'Shy', ['embarrassment', 'nervousness'], /shy|blush|nervous|fluster/],
    ['curious', '🤔', 'Curious', ['curiosity', 'confusion', 'realization'], /curio|think|confus|look around|ponder/],
    ['wow', '😮', 'Surprised', ['surprise'], /surpris|shock|gasp|wow/],
    ['sad', '😢', 'Sad', ['sadness', 'grief', 'disappointment', 'remorse'], /\bsad|\bcry|\btear|sorry|pout/],
    ['mad', '😠', 'Mad', ['anger', 'annoyance', 'disapproval', 'disgust'], /angry|\bmad\b|annoy|grump|eye ?roll|point/],
    ['scared', '😨', 'Scared', ['fear'], /fear|scare|afraid|hide/],
    ['calm', '😌', 'Calm', ['neutral', 'relief'], /neutral|calm|walk|stretch|\bsit\b|phone|idle|breath|sleep|cozy|relax|coffee|\btea\b|sway|loop|still|stand|kneel|looking back/],
];
export const OTHER = ['other', '✨', 'Not sorted'];
export const moodInfo = (id) => MOODS.find((m) => m[0] === id) || OTHER;

const BY_LABEL = new Map(MOODS.flatMap(([id, , , labels]) => labels.map((l) => [l, id])));
/** The mood words SillyTavern itself switches between. The rest above are extras. */
export const ST_MOODS = ['admiration', 'amusement', 'anger', 'annoyance', 'approval', 'caring', 'confusion', 'curiosity', 'desire', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'excitement', 'fear', 'gratitude', 'grief', 'joy', 'love', 'nervousness', 'optimism', 'pride', 'realization', 'relief', 'remorse', 'sadness', 'surprise', 'neutral'];

/** Same rule as SillyTavern: the mood is the file name up to the first dash or dot. */
export const labelOf = (name) => (/^(.+?)(?:[-.].*)?$/.exec(name.replace(/\.[^.]+$/, ''))?.[1] || '').toLowerCase();

/** Every mood one file could be filed under. */
export function moodsOf(file) {
    if (file.kind === 'characters') {
        const id = BY_LABEL.get(labelOf(file.name));
        if (id) return [id];
    }
    const words = file.name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const first = words.split(' ').map((w) => BY_LABEL.get(w)).find(Boolean);
    if (first) return [first];
    const hit = MOODS.find((m) => m[4].test(words));
    return hit ? [hit[0]] : [];
}

/**
 * Many files in, one card per different picture out. Copies of a picture under several mood
 * names become one card with all its moods. A mood she picked herself always wins.
 */
export function sortFiles(files, { moods = {}, stars = [] } = {}) {
    const starred = new Set(stars);
    const cards = new Map();
    // a GIF made here also has an MP4 with the same name: one card, not two
    const stemOf = (f) => `${f.kind}/${f.folder}/${f.name.replace(/\.[^.]+$/, '')}`;
    const twins = new Map(files.filter((f) => /^booth_.*\.mp4$/i.test(f.name)).map((f) => [stemOf(f), f]));
    const gifs = new Set(files.filter((f) => /^booth_.*\.(gif|webp)$/i.test(f.name)).map(stemOf));
    for (const f of files) {
        if (twins.get(stemOf(f)) === f && gifs.has(stemOf(f))) continue;
        let c = cards.get(f.print);
        if (!c) cards.set(f.print, c = { print: f.print, url: f.url, name: f.name, video: f.video, moves: f.moves, at: f.at, files: [], mine: /^booth_/.test(f.name), count: {}, folders: new Set() });
        if (!c.files.includes(f.id)) c.files.push(f.id); // two characters can share one file
        const twin = /^booth_/.test(f.name) && twins.get(stemOf(f));
        if (twin) { if (!c.files.includes(twin.id)) c.files.push(twin.id); c.mp4 = twin.url; }
        c.folders.add(`${f.kind}/${f.folder}`);
        c.at = Math.max(c.at, f.at);
        for (const m of moodsOf(f)) c.count[m] = (c.count[m] || 0) + 1;
    }
    for (const c of cards.values()) {
        const found = MOODS.map((m) => m[0]).filter((m) => c.count[m]);
        c.own = Boolean(moods[c.print]);
        c.moods = c.own ? [moods[c.print]] : found;
        // the mood most of its copies carry comes first
        c.mood = c.own ? moods[c.print] : found.sort((a, b) => c.count[b] - c.count[a])[0] || 'other';
        c.star = starred.has(c.print);
    }
    return [...cards.values()].sort((a, b) => Number(b.star) - Number(a.star) || b.at - a.at || a.name.localeCompare(b.name));
}

const FACE = (what) => `Same outfit, same pose and same background, only the face changes: ${what}`;

/** Idea buttons, in little groups so only a few show at once. [emoji, name, words, mood for a face] */
export const IDEAS = {
    gif: [
        ['💃', 'Moves', [
            ['💇', 'Hair flip', 'The character sweeps one hand through their hair and flips it over the shoulder, the hair swings and settles softly'],
            ['💋', 'Blow a kiss', 'The character brings a hand to their lips, blows a kiss toward the viewer and smiles'],
            ['😉', 'Wink', 'The character tilts their head, gives one playful wink and a small smile'],
            ['😂', 'Laugh', 'The character laughs out loud, eyes closing for a moment, shoulders shaking a little, then smiles at the viewer'],
            ['🌀', 'Spin', 'The character turns around once on the spot, hair swinging, and faces the viewer again'],
            ['💃', 'Little dance', 'The character does a small happy dance, stepping from side to side with relaxed arms'],
            ['👋', 'Wave', 'The character smiles, lifts one hand and waves hello, then lowers it again'],
            ['🚶', 'Walk', 'The character walks in place toward the viewer at a calm pace, small natural steps, clear alternating legs, arms swinging gently'],
            ['🙆', 'Stretch', 'The character reaches both arms up high, stretches tall with a content sigh and relaxes again'],
            ['🪑', 'Sit down', 'The character sits down on a simple stool, rests their hands on their knees, looks at the viewer, then stands up again'],
            ['📱', 'On her phone', 'The character holds a phone, types on it with both thumbs, smiles at the screen and looks up at the viewer'],
        ]],
        ['👋', 'Hello', [
            ['🫶', 'Heart hands', 'The character makes a heart shape with both hands and smiles'],
            ['🙋', 'Over here', 'The character waves one arm high, as if calling a friend over, then relaxes'],
            ['🫡', 'Salute', 'The character gives a quick cheeky salute, then drops the hand and grins'],
            ['👀', 'Look around', 'The character looks to one side, then to the other side, then back at the viewer'],
        ]],
        ['🎭', 'Moods', [
            ['🥰', 'Melting', 'The character holds both hands to their cheeks and smiles, looking in love'],
            ['😳', 'Blushing', 'The character blushes, looks away shyly, then peeks back at the viewer'],
            ['😮', 'Gasp', 'The character gasps with surprise, a hand coming up near the mouth, eyes wide'],
            ['🙄', 'Eye roll', 'The character rolls their eyes with a small sigh and a playful smirk'],
            ['😠', 'Grumpy', 'The character frowns, crosses their arms and huffs, then keeps glaring'],
            ['🥺', 'Pout', 'The character pouts with big sad eyes and looks down for a moment'],
            ['😨', 'Spooked', 'The character flinches, looks nervously to each side and holds still'],
            ['🤔', 'Thinking', 'The character taps a finger on their chin, looks up and thinks'],
        ]],
        ['🎉', 'Fun', [
            ['🎉', 'Yay', 'The character cheers with both fists up, bouncing happily once or twice'],
            ['👏', 'Clap', 'The character claps their hands happily, smiling at the viewer'],
            ['🎧', 'Vibing', 'The character nods along to music with closed eyes and a small smile'],
            ['✌️', 'Peace sign', 'The character holds up a peace sign next to their face and smiles'],
        ]],
        ['😌', 'Calm', [
            ['🌬️', 'Just breathing', 'The character stands calmly, breathes, blinks and sways very slightly, hair moving a little'],
            ['💨', 'Soft wind', 'A soft breeze moves the character\'s hair and clothes while they look at the viewer'],
            ['🥱', 'Sleepy', 'The character yawns behind one hand, blinks slowly and smiles sleepily'],
            ['💬', 'Talking', 'The character talks to the viewer in a friendly way, with small natural hand gestures'],
            ['👂', 'Listening', 'The character listens closely, nods slowly and smiles a little'],
        ]],
    ],
    picture: [
        ['📍', 'Places', [
            ['🌃', 'Neon city', 'Standing on a neon city street at night in a stylish jacket, colorful lights behind'],
            ['☕', 'Coffee date', 'Sitting at a cozy cafe table holding a warm cup, smiling at the viewer'],
            ['🎮', 'Gamer cave', 'Sitting in a gaming chair in a pink LED room with monitors, wearing an oversized hoodie and a headset'],
            ['🌴', 'Sunny beach', 'Standing on a sunny beach in a light summer dress and a big sun hat'],
            ['🛋️', 'Cozy night in', 'Curled up on a sofa in a soft sweater and blanket, warm lamp light'],
            ['🌸', 'Flower garden', 'Walking in a blooming flower garden in a pretty dress, golden hour light'],
            ['🌧️', 'Rainy window', 'Sitting by a rainy window in a warm cardigan, soft gray light'],
            ['🚀', 'Space ship', 'Standing on a space ship bridge in a sleek space suit, stars outside the window'],
        ]],
        ['🎭', 'Moods', [
            ['😊', 'Happy', FACE('a big happy smile'), 'joy'],
            ['🥰', 'In love', FACE('soft loving eyes and a warm smile'), 'love'],
            ['😏', 'Flirty', FACE('a playful smirk with one eyebrow up'), 'desire'],
            ['😳', 'Shy', FACE('blushing and looking a little away'), 'embarrassment'],
            ['😮', 'Surprised', FACE('wide eyes and an open mouth, surprised'), 'surprise'],
            ['🤔', 'Curious', FACE('one eyebrow up, curious'), 'curiosity'],
            ['😢', 'Sad', FACE('sad eyes and a small frown'), 'sadness'],
            ['😠', 'Mad', FACE('frowning, angry'), 'anger'],
            ['😨', 'Scared', FACE('worried and scared'), 'fear'],
            ['😌', 'Calm', FACE('relaxed and calm'), 'neutral'],
        ]],
        ['👗', 'Outfits', [
            ['👑', 'Fancy gown', 'Wearing an elegant long evening gown in a grand ballroom with chandeliers'],
            ['🎤', 'On stage', 'Singing on a concert stage in a sparkly outfit with spotlights'],
            ['🧥', 'Street style', 'Wearing a big puffer jacket, jeans and sneakers on a city sidewalk'],
            ['🖤', 'Goth glam', 'Wearing a long black lace dress and silver jewelry in a candle lit room'],
            ['💼', 'Boss mode', 'Wearing a sharp tailored suit in a glass office high above the city'],
            ['🧙', 'Fantasy mage', 'Wearing a flowing wizard robe with glowing runes in an old library'],
            ['🤠', 'Cowgirl', 'Wearing a cowboy hat, denim jacket and boots by a wooden fence at sunset'],
            ['🏃', 'Workout', 'Wearing a tracksuit in a bright gym, holding a water bottle'],
        ]],
        ['🎉', 'Holidays', [
            ['🎆', 'New Year', 'Celebrating New Year in a sparkly party dress, fireworks behind'],
            ['💝', 'Valentine', 'Holding a big box of chocolates in a red dress, paper hearts all around'],
            ['🎃', 'Halloween', 'Wearing a witch hat and a long cape next to glowing pumpkins'],
            ['🎄', 'Christmas', 'Wearing a cozy Christmas sweater next to a glowing tree with presents'],
            ['🎂', 'Birthday', 'Holding a birthday cake with candles, balloons and confetti around'],
            ['🏳️‍⚧️', 'Pride', 'At a sunny pride parade holding a blue, pink and white flag, smiling'],
        ]],
    ],
};

/** The nearest "Moods" button for a mood word. */
export const faceFor = (label) => {
    const list = IDEAS.picture.find((g) => g[1] === 'Moods')[2];
    const group = BY_LABEL.get(label);
    return list.find((i) => i[3] === label) || list.find((i) => BY_LABEL.get(i[3]) === group) || null;
};

/**
 * Who has which pictures, with characters who share one library under one roof.
 * It compares the pictures themselves, not the names. people: [{ avatar, name }].
 */
export function libraries(files, people) {
    const stem = (a) => String(a).replace(/\.[^.]+$/, '');
    const homes = new Map(); // folder path -> prints
    for (const f of files) { const k = `${f.kind}/${f.folder}`; if (!homes.has(k)) homes.set(k, new Set()); homes.get(k).add(f.print); }
    const taken = new Set();
    const take = (k) => (homes.has(k) ? (taken.add(k), [k]) : []);
    const owners = people.map((p) => ({ id: p.avatar, name: p.name, mood: take(`characters/${stem(p.avatar)}`), rest: take(`images/${p.name}`) }));
    // folders nobody's card points at still show, under their own name or their namesake
    for (const k of homes.keys()) {
        if (taken.has(k)) continue;
        const [kind, name] = [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)];
        const same = owners.find((o) => o.name === name || stem(o.id) === name || o.id === `folder:${name}`);
        const slot = kind === 'characters' ? 'mood' : 'rest';
        if (same && !same[slot].length) same[slot].push(k); else owners.push({ id: same ? `folder:${k}` : `folder:${name}`, name, mood: [], rest: [], [slot]: [k] });
    }
    // two with one name: say which is which
    for (const o of owners) if (owners.some((x) => x !== o && x.name === o.name)) o.tag = stem(o.id).replace(/^folder:(.*\/)?/, '');
    const all = owners.filter((o) => o.mood.length || o.rest.length).map((o) => ({ ...o, folders: [...o.mood, ...o.rest], core: homes.get(o.mood[0]) }));
    const alike = (a, b) => {
        if (a.rest.some((k) => b.rest.includes(k))) return true;
        if (!a.core || !b.core) return false;
        const both = [...a.core].filter((x) => b.core.has(x)).length;
        return both / (a.core.size + b.core.size - both) >= 0.8;
    };
    const groups = [];
    for (const o of all) {
        const g = groups.find((x) => x.who.some((y) => alike(y, o)));
        if (g) g.who.push(o); else groups.push({ who: [o] });
    }
    const many = (folders) => new Set(folders.flatMap((k) => [...homes.get(k)])).size;
    return groups.map(({ who }) => {
        who.sort((a, b) => a.name.localeCompare(b.name));
        const words = who.map((w) => w.name.split(' '));
        let shared = [];
        for (let i = 0; i < words[0].length && words.every((w) => w[i] === words[0][i]); i++) shared.push(words[0][i]);
        const folders = [...new Set(who.flatMap((w) => w.folders))];
        return {
            id: `lib:${who[0].id}`, name: who.length === 1 ? who[0].name : shared.join(' ') || `${who[0].name} and ${who.length - 1} more`, folders, count: many(folders),
            files: new Set(files.filter((f) => folders.includes(`${f.kind}/${f.folder}`)).map((f) => f.id)).size,
            who: who.map((w) => ({ id: w.id, name: w.tag && w.tag !== w.name ? `${w.name} (${w.tag})` : w.name, folders: w.folders, count: many(w.folders) })),
        };
    }).sort((a, b) => b.who.length - a.who.length || a.name.localeCompare(b.name));
}
