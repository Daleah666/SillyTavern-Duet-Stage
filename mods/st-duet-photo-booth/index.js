/**
 * Duet Photo Booth: one place to make a picture or a small looping GIF of the girl
 * you are talking to, on your own Comfy Cloud account.
 *
 * Her files are only ever read. Every result is saved as a new file in
 * SillyTavern's own gallery folder for that character (user/images/<name>).
 * Credits are only used after the "Yes, use credits" button, for exactly the runs it names.
 */
import { PLUM, standOn } from './clean.js';
import { rework, webpToGif } from './frames.js';
import { IDEAS, MOODS, faceFor, moodsOf, sortFiles } from './moods.js';
import { costOf, createQueue } from './queue.js';
import { createAlbum } from './album.js';

const API = '/api/plugins/duet-photo-booth';
const SECRET = 'api_key_comfy_cloud';
const JOBS = 'duet-photo-booth-jobs';
const PREFIX = 'booth';

const AVOID = 'blurry, extra fingers, extra arms, warped hands, warped glasses, changing face, flickering, text, watermark';

let queue = null;
let album = null;
const S = {
    open: false, who: null, refs: [], ref: null, kind: 'gif', group: 0, idea: 0, own: '', name: '', avoidOn: false, avoid: AVOID, length: 'short', loop: true, girl: '',
    asking: null, adding: false, working: '', cloud: { key: false, ready: false, code: 'loading', message: '' },
    made: [], show: null, note: '', moreRefs: false, view: 'make', cards: [], notes: { moods: {}, stars: [], ideas: [] }, sorted: false,
};

const ctx = () => SillyTavern.getContext();
const $id = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
const toast = (kind, text) => { try { window.toastr?.[kind]?.(text, 'Photo Booth'); } catch { /* no toasts */ } };

async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify(body || {}) });
    let data = null;
    try { data = await res.json(); } catch { /* empty answer */ }
    if (!res.ok) throw Object.assign(new Error(data?.message || data?.error || `Error ${res.status}`), { code: data?.code || String(res.status) });
    return data;
}

/* ---------- who ---------- */

/** The girl picked in step 1, or the one whose chat is open. */
const chosen = () => (S.girl && (ctx().characters || []).find((c) => c.avatar === S.girl)) || currentCharacter();

function currentCharacter() {
    const c = ctx();
    const all = c.characters || [];
    if (c.groupId) {
        const last = [...(c.chat || [])].reverse().find((m) => m && !m.is_user && !m.is_system);
        return all.find((x) => x.avatar === last?.original_avatar) || all.find((x) => x.name === last?.name) || null;
    }
    return c.characterId == null ? null : all[c.characterId] || null;
}

const stem = (file) => String(file || '').replace(/\.[^.]+$/, '');

const labelFrom = (name) => { const t = String(name).replace(/\.[^.]+$/, '').replace(/^booth_/, '').replace(/_\d{10,}$/, '').replace(/-(cutout|clean)$/, '').replace(/[-_]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : 'Photo Booth'; };
const showOf = (m) => ({ url: m.url, mp4: m.mp4, kind: m.gif ? 'gif' : 'picture', moves: Boolean(m.gif), who: S.who, label: m.label || labelFrom(decodeURIComponent(m.url.split('/').pop())), seeThrough: /-cutout_\d+\./.test(m.url) });

async function loadWho() {
    const ch = chosen();
    const changed = ch?.avatar !== S.who?.avatar;
    S.who = ch ? { name: ch.name, avatar: ch.avatar } : null;
    if (!ch) { S.refs = []; S.ref = null; S.made = []; return; }
    if (changed) { S.ref = null; S.show = null; S.moreRefs = false; }
    const refs = [{ url: `/characters/${encodeURIComponent(ch.avatar)}`, label: 'Main picture' }];
    let got = null;
    try { got = await post(`${API}/album`, { characters: [stem(ch.avatar)], images: [ch.name] }); } catch { /* an older helper, or none */ }
    if (S.who?.avatar !== ch.avatar) return;
    S.sorted = Boolean(got);
    if (got) {
        S.notes = { moods: got.moods, stars: got.stars, ideas: got.ideas };
        S.cards = sortFiles(got.files, S.notes);
        S.made = S.cards.filter((c) => c.mine).sort((a, b) => b.at - a.at).slice(0, 24).map((c) => ({ url: c.url, mp4: c.mp4, gif: c.moves, print: c.print, video: c.video, moves: c.moves }));
        // one tile per different picture, and not the ones already on the "Made here" shelf
        for (const c of S.cards.filter((x) => !x.moves && !x.mine)) refs.push({ url: c.url, label: c.name, print: c.print, mood: c.mood });
        const order = (r) => (r.mood ? MOODS.findIndex((m) => m[0] === r.mood) + 1 || 99 : 0);
        refs.sort((a, b) => order(a) - order(b));
    } else {
        const [sprites, made] = await Promise.all([
            fetch(`/api/sprites/get?name=${encodeURIComponent(stem(ch.avatar))}`).then((r) => (r.ok ? r.json() : [])).catch(() => []),
            post('/api/images/list', { folder: ch.name, sortField: 'date', sortOrder: 'desc', type: 1 }).catch(() => []),
        ]);
        if (S.who?.avatar !== ch.avatar) return;
        const base = `/user/images/${encodeURIComponent(ch.name)}/`;
        S.cards = [];
        S.made = (made || []).filter((f) => String(f).startsWith(`${PREFIX}_`)).slice(0, 24).map((f) => ({ url: base + encodeURIComponent(f), gif: /\.gif$/i.test(f) }));
        for (const s of (sprites || []).filter((x) => /\.(png|jpe?g|webp)(\?|$)/i.test(x.path))) refs.push({ url: s.path, label: s.label });
    }
    S.refs = refs;
    if (!S.ref) S.ref = refs[0];
}

/* ---------- pictures in and out (always copies) ---------- */

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('That picture wouldn\'t open. Pick another one.'));
        img.src = url;
    });
}

/** Her picture on a plain dark backdrop, as a new image. See-through edges confuse the models, and pale ones leave specks. */
async function copyForComfy(url, kind) {
    const img = await loadImage(url);
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    const ratio = Math.min(1.9, Math.max(0.5, w0 / h0));
    const side = kind === 'gif' ? 960 : 1280;
    const width = ratio >= 1 ? side : Math.round(side * ratio);
    const height = ratio >= 1 ? Math.round(side / ratio) : side;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext('2d');
    g.fillStyle = `rgb(${PLUM})`; g.fillRect(0, 0, width, height);
    const s = Math.min(width / w0, height / h0);
    g.imageSmoothingQuality = 'high';
    const own = document.createElement('canvas');
    own.width = Math.round(w0 * s); own.height = Math.round(h0 * s);
    const o = own.getContext('2d', { willReadFrequently: true });
    o.imageSmoothingQuality = 'high';
    o.drawImage(img, 0, 0, own.width, own.height);
    const pixels = o.getImageData(0, 0, own.width, own.height);
    if (standOn(pixels.data, own.width, own.height)) o.putImageData(pixels, 0, 0);
    g.drawImage(own, Math.round((width - own.width) / 2), height - own.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.94));
    const small = document.createElement('canvas');
    small.width = 64; small.height = 64;
    small.getContext('2d').drawImage(canvas, 0, 0, Math.min(width, height), Math.min(width, height), 0, 0, 64, 64);
    return { data: await toBase64(blob), width, height, thumb: small.toDataURL('image/jpeg', 0.7) };
}

function toBase64(blob) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] || '');
        r.onerror = () => reject(new Error('Couldn\'t read the picture.'));
        r.readAsDataURL(blob);
    });
}

async function saveNew(blob, who, format, tag, at = Date.now()) {
    const slug = String(tag || 'picture').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'picture';
    const filename = `${PREFIX}_${slug}_${at}`;
    const { path } = await post('/api/images/upload', { image: await toBase64(blob), ch_name: who.name, filename, format });
    return '/' + String(path).replace(/\\/g, '/').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
}

/* ---------- the queue ---------- */

const MINE = -1;
const mine = () => S.notes.ideas.filter((x) => x.kind === S.kind);
function ideaNow() {
    if (S.group === MINE) {
        const words = S.own.trim(), kept = mine().find((x) => x.words === words);
        return { label: S.name.trim() || kept?.label || 'My idea', emoji: kept?.emoji || '✏️', words, avoid: S.kind === 'gif' && S.avoidOn ? S.avoid.trim() : '' };
    }
    const [emoji, label, words, mood] = IDEAS[S.kind][S.group][2][S.idea];
    return { emoji, label, words, mood };
}

const planNow = () => costOf({ kind: S.kind, length: S.length, avoid: ideaNow().avoid }, S.cloud);

/** Puts what is picked now at the end of the line. Costs nothing yet. */
async function addNow() {
    if (S.adding || !S.who || !S.ref) return '';
    S.adding = true; S.note = '';
    paintAct();
    try {
        const idea = ideaNow(), who = S.who, kind = S.kind, length = S.length, loop = S.loop;
        const { thumb, ...pic } = await copyForComfy(S.ref.url, kind);
        return await queue.add({ kind, who, ...idea, length, loop, thumb }, pic);
    } catch (error) { S.note = error.message; return ''; } finally { S.adding = false; paint(); }
}

/** Shows the total and waits for her yes. Nothing is sent before that. */
async function askFor(only) {
    if (!only) S.asking = queue.bill();
    else { const id = await addNow(); if (id) S.asking = queue.bill([id]); }
    if (S.asking && !S.asking.count) S.asking = null;
    if (S.asking) S.asking.fresh = only;
    paint();
}

/** A finished run: fetch it, make the GIF, save everything as new files. */
async function finish(entry, job, onStep) {
    onStep('Fetching it from Comfy', 1);
    const get = async (o) => {
        const res = await fetch(`${API}/output/${encodeURIComponent(job.id)}/${o.index}`);
        if (!res.ok) throw new Error('It\'s finished, but the download failed.');
        return res.blob();
    };
    const video = job.outputs.find((o) => o.type === 'video' || /^video\//.test(o.content_type));
    const image = job.outputs.find((o) => /^image\//.test(o.content_type) || o.type === 'image');
    if (!image && !video) throw new Error('Comfy finished, but sent no picture back.');
    const at = Date.now(); // the GIF and its MP4 share one name
    const out = { who: entry.who, label: entry.label, mood: entry.mood, kind: entry.kind, moves: entry.kind === 'gif', seconds: job.seconds };
    if (entry.kind === 'picture') {
        const blob = await get(image);
        out.url = await saveNew(blob, entry.who, /jpe?g/.test(blob.type) ? 'jpg' : /webp/.test(blob.type) ? 'webp' : 'png', entry.label, at);
    } else {
        if (image) {
            const webp = await get(image);
            const gif = await webpToGif(webp, (p) => onStep('Turning it into a GIF', p)).catch(() => null);
            onStep('Saving it to her gallery', 1);
            out.url = await saveNew(gif || webp, entry.who, gif ? 'gif' : 'webp', entry.label, at);
        }
        if (video) out.mp4 = await get(video).then((b) => saveNew(b, entry.who, 'mp4', entry.label, at)).catch(() => '');
        if (!out.url) out.url = out.mp4;
    }
    if (!out.url) throw new Error('Saving it failed.');
    if (job.seconds) out.credits = Math.max(1, Math.round(job.seconds * (S.cloud.rate || 0.266)));
    if (!S.show || !S.open) S.show = out;
    S.fresh = out;
    if (entry.who.avatar === S.who?.avatar) { S.made.unshift({ url: out.url, mp4: out.mp4, gif: entry.kind === 'gif', label: entry.label }); album?.stale(); }
    try { window.DuetStageLibrary?.addPicture?.({ url: out.url, name: `${entry.who.name}: ${entry.label}`, tags: ['photo booth', entry.kind], characterAvatar: entry.who.avatar, source: 'photo-booth' }); } catch { /* the library is optional */ }
    if (!S.open) toast('success', `${entry.who.name}'s ${entry.kind === 'gif' ? 'GIF' : 'picture'} is ready.`);
    hello().then(() => paintAct()).catch(() => {}); // the next estimate learns from this one
}

/** Clean edges or no background, as a new file. The one it came from stays as it is. */
async function redo(item, how) {
    if (S.working) return null;
    const step = how === 'cut' ? 'Taking the background away' : 'Cleaning her edges';
    S.working = `${step}…`; paint();
    try {
        const { blob, format } = await rework(item, how === 'cut', (p) => { S.working = `${step}… ${Math.round(p * 100)}%`; const b = $id('dpb-working'); if (b) b.textContent = S.working; });
        const base = decodeURIComponent(item.url.split('/').pop()).replace(/\.[^.]+$/, '').replace(/^booth_/, '').replace(/_\d{10,}$/, '');
        const url = await saveNew(blob, item.who, format, `${base.slice(0, 15)}-${how === 'cut' ? 'cutout' : 'clean'}`);
        album.stale();
        await loadWho().catch(() => {});
        return { url, mp4: '', moves: item.moves, kind: item.moves ? 'gif' : 'picture', who: item.who, label: item.label, mood: item.mood, seeThrough: how === 'cut' };
    } finally { S.working = ''; paint(); }
}

/**
 * Copies a moving one into her own picture folder, named like her other loops, so the stage finds it.
 * Her background goes first, or she would stand in a box there.
 */
async function addToMoves(item) {
    let it = item;
    if (!item.seeThrough && !/-cutout_\d+\./.test(item.url)) {
        try { it = await redo({ ...item, moves: true }, 'cut') || item; } catch (error) { if (!error.scene) throw error; toast('info', 'This one has a whole scene behind her, so she keeps it on the stage.'); }
    }
    const id = moodsOf({ name: it.label || '', kind: '' })[0];
    const mood = MOODS.find((m) => m[0] === id)?.[3][0] || 'neutral';
    const tag = String(it.label || 'move').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'move';
    // SillyTavern replaces a picture with the same name, so find one nobody has
    const have = new Set((await fetch(`/api/sprites/get?name=${encodeURIComponent(stem(it.who.avatar))}`, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('Her pictures can\'t be read right now.'); return r.json(); }))
        .map((x) => stem(decodeURIComponent(x.path.split('?')[0].split('/').pop())).toLowerCase()));
    let name = `${mood}-${tag}-idle`;
    for (let n = 2; have.has(name); n++) name = `${mood}-${tag}-${n}-idle`;
    await toSprites(it, mood, name);
    it.moved = true;
    return it;
}

async function toSprites(item, label, spriteName) {
    const blob = await fetch(item.url).then((r) => r.blob());
    const form = new FormData();
    form.append('name', stem(item.who.avatar));
    form.append('label', label);
    form.append('spriteName', spriteName);
    form.append('avatar', blob, `${spriteName}.${/gif/.test(blob.type) ? 'gif' : /jpe?g/.test(blob.type) ? 'jpg' : /webp/.test(blob.type) ? 'webp' : 'png'}`);
    const headers = { ...ctx().getRequestHeaders() };
    delete headers['Content-Type'];
    const res = await fetch('/api/sprites/upload', { method: 'POST', headers, body: form });
    if (!res.ok) throw new Error('SillyTavern didn\'t take it.');
    await loadWho();
    album.stale();
}

/** Files a finished face picture under her moods, as a new file. SillyTavern shows it when she feels that way. */
async function useAsMood(item) {
    await toSprites(item, item.mood, `${item.mood}-booth-${Date.now()}`);
    item.filed = true;
}

/** Gives her a new cover. Her card's old file is copied to the put-away folder first. */
async function makeCover(url) {
    const who = S.who;
    await post(`${API}/keep-card`, { avatar: who.avatar });
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const form = new FormData();
    form.append('avatar_url', who.avatar);
    form.append('avatar', await new Promise((r) => canvas.toBlob(r, 'image/png')), 'cover.png');
    const headers = { ...ctx().getRequestHeaders() };
    delete headers['Content-Type'];
    const res = await fetch('/api/characters/edit-avatar', { method: 'POST', headers, body: form });
    if (!res.ok) throw new Error('SillyTavern didn\'t take the new cover. The old one is still there.');
    await ctx().getCharacters?.();
}

/* ---------- cloud ---------- */

async function hello() {
    try {
        S.cloud = await post(`${API}/hello`);
        // the page can be newer than the helper until SillyTavern restarts. An older helper knows no limits, so nothing may be sent.
        if (!/^1\.([2-9]|\d\d)\./.test(S.cloud.version || '')) S.cloud = { key: false, ready: false, code: 'no_helper', message: '' };
        // the first time, ask Comfy how long earlier runs took. Free.
        if (S.cloud.ready && !hello.asked && !Object.keys(S.cloud.times || {}).length) { hello.asked = true; const got = await post(`${API}/past`).catch(() => null); if (got) S.cloud.times = got.times; }
    } catch (error) {
        S.cloud = { key: false, ready: false, code: error.code === '404' ? 'no_helper' : 'oops', message: error.message };
    }
}

async function saveKey() {
    const input = $id('dpb-key');
    const value = String(input?.value || '').trim();
    if (!value) { input?.focus(); return; }
    input.value = '';
    S.cloud = { ...S.cloud, code: 'loading' };
    paint();
    try {
        await dropKey();
        await post('/api/secrets/write', { key: SECRET, value, label: 'Comfy Cloud' });
    } catch { S.note = 'SillyTavern couldn\'t save the key.'; }
    await hello();
    paint();
}

/** SillyTavern lists only the key names it knows, so take ours out without looking: each call removes the active one. */
async function dropKey() {
    for (let i = 0; i < 3; i++) await post('/api/secrets/delete', { key: SECRET });
}

async function removeKey() {
    await dropKey().catch(() => {});
    await hello();
    paint();
}

/* ---------- the screen ---------- */

function build() {
    if ($id('dpb')) return;
    const el = document.createElement('div');
    el.id = 'dpb';
    el.popover = 'manual'; // top layer, so no page style can clip it
    el.innerHTML = `
<div class="dpb-box" tabindex="-1" role="dialog" aria-modal="true" aria-label="Photo Booth">
  <header><span class="dpb-logo">📸</span><b>Photo Booth</b><span id="dpb-who"></span>
    <nav role="tablist"><button type="button" role="tab" data-b="view" data-v="make">✨ Make</button><button type="button" role="tab" data-b="view" data-v="album">🗂️ Album</button></nav><span class="dpb-gap"></span><span id="dpb-cloud"></span>
    <button type="button" class="dpb-x" data-b="close" aria-label="Close" title="Close">✕</button></header>
  <main>
    <section class="dpb-pick"><h3><i>1</i>Pick a picture of <select id="dpb-girl" aria-label="Which girl"></select></h3><div id="dpb-refs"></div></section>
    <section class="dpb-idea"><h3><i>2</i>What do you want?</h3><div id="dpb-kinds"></div><div id="dpb-ideas"></div></section>
    <section class="dpb-go"><h3><i>3</i>Your result</h3><div id="dpb-stage"></div><div id="dpb-act"></div><div id="dpb-queue"></div><div id="dpb-made"></div></section>
  </main>
  <div id="dpb-album" hidden></div>
  <input type="file" id="dpb-file" accept="image/png,image/jpeg,image/webp" hidden>
</div>`;
    document.body.append(el);
    album = createAlbum($id('dpb-album'), {
        post: (path, body) => post(`${API}/${path}`, body), esc, toast, stem,
        who: () => S.who, characters: () => ctx().characters || [],
        use: (card) => { S.ref = { url: card.url, label: card.name, print: card.print }; S.refs = [S.ref, ...S.refs.filter((r) => r.url !== card.url)]; S.show = null; S.view = 'make'; paint(); },
        chat: (card) => putInChat({ url: card.url, who: S.who, label: 'Picture' }),
        cover: (card) => makeCover(card.url),
        working: () => S.working,
        redo: (card, how) => redo({ url: card.url, mp4: card.mp4 || (card.video ? card.url : ''), moves: card.moves, who: S.who, label: labelFrom(card.name) }, how),
        moves: (card) => addToMoves({ url: card.url, who: S.who, label: labelFrom(card.name) }),
        need: (label) => { const face = faceFor(label); S.view = 'make'; S.kind = 'picture'; S.show = null; S.group = IDEAS.picture.findIndex((g) => g[1] === 'Moods'); S.idea = Math.max(0, IDEAS.picture[S.group][2].indexOf(face)); paint(); },
        changed: () => loadWho().then(paint).catch(() => {}),
    });
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', (ev) => {
        ev.stopPropagation(); // SillyTavern's own shortcuts stay out of here
        if (ev.key === 'Escape') close();
        if (ev.key === 'Enter' && ev.target.id === 'dpb-key') saveKey();
    });
    el.addEventListener('input', (ev) => {
        if (ev.target.id === 'dpb-own') { S.own = ev.target.value; paintAct(); }
        if (ev.target.id === 'dpb-name') S.name = ev.target.value;
        if (ev.target.id === 'dpb-avoid') { S.avoid = ev.target.value; paintAct(); }
    });
    el.addEventListener('change', (ev) => { if (ev.target.id === 'dpb-girl') { S.girl = ev.target.value; S.show = null; loadWho().then(paint).catch(() => {}); } });
    $id('dpb-file').addEventListener('change', (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        S.ref = { url: URL.createObjectURL(file), label: 'Your upload', mine: true };
        S.refs = [S.ref, ...S.refs.filter((r) => !r.mine)];
       
        paint();
    });
}

function onClick(ev) {
    if (ev.target.id === 'dpb') { close(); return; }
    const btn = ev.target.closest('[data-b]');
    if (!btn) return;
    const v = btn.dataset.v;
    const act = {
        close,
        view: () => { S.view = v; },
        ref: () => { S.ref = S.refs[Number(v)]; S.show = null; },
        more: () => { S.moreRefs = true; },
        upload: () => $id('dpb-file').click(),
        kind: () => { if (S.kind !== v) { S.kind = v; if (S.group !== MINE) S.group = 0; S.idea = 0; S.show = null; } },
        group: () => { S.group = Number(v); S.idea = 0; if (S.group === MINE) setTimeout(() => $id('dpb-own')?.focus()); },
        mine: () => { const it = mine()[Number(v)]; S.own = it.words; S.name = it.label; S.avoidOn = Boolean(it.avoid); if (it.avoid) S.avoid = it.avoid; },
        keep: async () => { const words = S.own.trim(); if (words) S.notes.ideas = (await post(`${API}/note`, { idea: { kind: S.kind, words, label: S.name.trim(), avoid: S.kind === 'gif' && S.avoidOn ? S.avoid.trim() : '', emoji: /\p{Extended_Pictographic}/u.exec(words)?.[0] || '⭐' } }).catch((e) => { toast('error', e.message); return S.notes; })).ideas; paint(); },
        drop: async () => { const it = mine()[Number(v)]; S.notes.ideas = (await post(`${API}/note`, { dropIdea: it }).catch(() => S.notes)).ideas; paint(); },
        mood: () => { const it = S.show; useAsMood(it).then(() => { toast('success', 'Filed.'); paint(); }).catch(() => toast('error', 'Couldn\'t file it.')); },
        idea: () => { S.idea = Number(v); },
        avoid: () => { S.avoidOn = !S.avoidOn; if (S.avoidOn && !S.avoid.trim()) S.avoid = AVOID; },
        rename: () => { S.naming = S.naming === Number(v) ? -1 : Number(v); setTimeout(() => $id('dpb-rename')?.select()); },
        named: async () => { const it = mine()[S.naming], label = $id('dpb-rename').value; S.naming = -1; if (it && label.trim()) S.notes.ideas = (await post(`${API}/note`, { nameIdea: { ...it, label } }).catch(() => S.notes)).ideas; paint(); },
        length: () => { S.length = v; },
        loop: () => { S.loop = !S.loop; },
        ask: () => askFor(true),
        askall: () => askFor(false),
        add: () => { S.show = null; addNow().then((id) => { if (id) toast('success', 'It\'s in the queue. Nothing is used yet.'); }); },
        no: () => { const a = S.asking; S.asking = null; if (a?.fresh) a.costs.forEach((c) => queue.drop(c.id)); },
        yes: () => { const a = S.asking; S.asking = null; S.note = ''; S.show = null; if (a) queue.approve(a); },
        stop: () => queue.stop().catch((e) => toast('warning', e.message)),
        unq: () => queue.drop(v),
        pause: () => queue.pause(),
        goon: () => { S.note = ''; queue.goOn(); },
        okhalt: () => queue.forget(),
        seen: () => { S.show = S.fresh; },
        cut: () => redo(S.show, 'cut').then((it) => { if (it) { S.show = it; paint(); } }).catch((e) => toast('info', e.message)),
        clean: () => redo(S.show, 'clean').then((it) => { if (it) { S.show = it; paint(); } }).catch((e) => toast('info', e.message)),
        moves: () => { const was = S.show; addToMoves(was).then((it) => { if (S.show === was) S.show = it; toast('success', 'It\'s one of her moves now.'); paint(); }).catch((e) => toast('error', e.message)); },
        savekey: saveKey,
        recheck: async () => { S.cloud = { ...S.cloud, code: 'loading' }; paint(); await hello(); paint(); },
        removekey: removeKey,
        made: () => { S.show = showOf(S.made[Number(v)]); },
        back: () => { S.show = null; },
        move: () => { S.ref = { url: S.show.url, label: 'New picture' }; S.refs = [S.ref, ...S.refs.filter((r) => r.url !== S.ref.url)]; S.kind = 'gif'; S.group = 0; S.idea = 0; S.show = null; },
        chat: () => putInChat(S.show).catch(() => toast('error', 'Couldn\'t add it to the chat.')),
    }[btn.dataset.b];
    if (!act) return;
    act();
    if (S.open) paint();
}

function paintCloud() {
    const c = S.cloud;
    // when something is wrong, step 3 says what to do, so the pill stays out of the way
    $id('dpb-cloud').hidden = !c.ready && c.code !== 'loading';
    $id('dpb-cloud').className = c.ready ? 'ok' : '';
    $id('dpb-cloud').innerHTML = c.ready ? '☁️ Comfy connected ✓ <button type="button" data-b="removekey">Forget key</button>' : '☁️ Checking…';
}

function paintGirls() {
    const box = $id('dpb-girl'), all = [...(ctx().characters || [])].sort((a, b) => a.name.localeCompare(b.name));
    const html = all.map((c) => `<option value="${esc(c.avatar)}">${esc(c.name)}</option>`).join('');
    if (box.dataset.n !== String(all.length)) { box.innerHTML = html; box.dataset.n = String(all.length); }
    box.value = S.who?.avatar || '';
}

function paintRefs() {
    const shown = S.moreRefs ? S.refs : S.refs.slice(0, 11);
    $id('dpb-refs').innerHTML = `<button type="button" class="dpb-ref add" data-b="upload"><span>＋</span>Upload</button>`
        + shown.map((r, i) => `<button type="button" class="dpb-ref" data-b="ref" data-v="${i}" aria-pressed="${r.url === S.ref?.url}" title="${esc(r.label)}"><img loading="lazy" alt="${esc(r.label)}" src="${esc(r.url)}"></button>`).join('')
        + (S.refs.length > shown.length ? `<button type="button" class="dpb-ref add" data-b="more"><span>⋯</span>${S.refs.length - shown.length} more</button>` : '');
}

function paintIdeas() {
    $id('dpb-kinds').innerHTML = [['gif', '🎬', 'GIF'], ['picture', '🖼️', 'Picture']].map(([k, e, t]) => `<button type="button" data-b="kind" data-v="${k}" aria-pressed="${S.kind === k}"><span>${e}</span><b>${t}</b></button>`).join('');
    const focus = ['dpb-own', 'dpb-avoid', 'dpb-name', 'dpb-rename'].includes(document.activeElement?.id) ? [document.activeElement.id, document.activeElement.selectionStart, document.activeElement.value] : null;
    const tabs = [...IDEAS[S.kind].map(([e, t], i) => [i, e, t]), [MINE, '✏️', 'Mine']];
    const kept = mine();
    $id('dpb-ideas').innerHTML = `<div class="dpb-tabs">${tabs.map(([i, e, t]) => `<button type="button" data-b="group" data-v="${i}" aria-pressed="${S.group === i}">${e} ${t}</button>`).join('')}</div>
${S.group === MINE ? `<textarea id="dpb-own" rows="3" maxlength="600" aria-label="Your own idea" placeholder="${S.kind === 'gif' ? 'Type your own move…' : 'Type your own picture…'}">${esc(S.own)}</textarea>
${S.kind === 'gif' ? `<div class="dpb-opts"><button type="button" data-b="avoid" aria-pressed="${S.avoidOn}">🚫 Things to avoid</button></div>
${S.avoidOn ? `<textarea id="dpb-avoid" rows="2" maxlength="600" aria-label="Things to avoid">${esc(S.avoid)}</textarea><p class="dpb-hint">Slower and uses more credits. The fast way skips this list, so Comfy draws half of it the careful way.</p>` : '<p class="dpb-hint">Off, because the fast way skips that list. Turning it on is slower and uses more credits.</p>'}` : ''}
<div class="dpb-row"><input id="dpb-name" maxlength="28" placeholder="Name it" aria-label="Name for this button" value="${esc(S.name)}"><button type="button" data-b="keep">⭐ Save as a button</button></div>
${kept.length ? `<div class="dpb-kept">${kept.map((x, i) => (S.naming === i ? `<span><input id="dpb-rename" maxlength="28" aria-label="New name" value="${esc(x.label)}"><button type="button" data-b="named">✓</button></span>`
        : `<span><button type="button" data-b="mine" data-v="${i}" aria-pressed="${S.own.trim() === x.words}">${esc(x.emoji)} ${esc(x.label)}</button><button type="button" data-b="rename" data-v="${i}" aria-label="Rename ${esc(x.label)}">✎</button><button type="button" data-b="drop" data-v="${i}" aria-label="Remove ${esc(x.label)}">✕</button></span>`)).join('')}</div>` : ''}`
        : `<div class="dpb-tiles">${IDEAS[S.kind][S.group][2].map(([e, t], i) => `<button type="button" data-b="idea" data-v="${i}" aria-pressed="${S.idea === i}"><span>${e}</span>${esc(t)}</button>`).join('')}</div>`}
${S.kind === 'gif' ? `<div class="dpb-opts"><button type="button" data-b="length" data-v="short" aria-pressed="${S.length === 'short'}">3 seconds</button><button type="button" data-b="length" data-v="long" aria-pressed="${S.length === 'long'}">5 seconds</button><button type="button" data-b="loop" aria-pressed="${S.loop}">🔁 Smooth loop</button></div>` : ''}`;
    const t = focus && $id(focus[0]);
    if (t) { t.value = focus[2]; t.focus(); t.setSelectionRange(focus[1], focus[1]); }
}

function paintStage() {
    const stage = $id('dpb-stage');
    if (S.show) {
        const it = S.show;
        stage.className = 'done';
        stage.innerHTML = /\.mp4$/i.test(it.url) ? `<video src="${esc(it.url)}" autoplay loop muted playsinline></video>` : `<img alt="${esc(it.label)}" src="${esc(it.url)}">`;
        const img = stage.querySelector('img');
        if (img && it.pale === undefined) img.onload = () => { it.pale = isPale(img); if (it.pale && S.show === it) paintAct(); };
        return;
    }
    const it = running();
    stage.className = it || S.adding ? 'busy' : '';
    const src = it?.thumb || S.ref?.url;
    stage.innerHTML = src ? `<img alt="" src="${esc(src)}">` : '<p>Pick one of your girls first.</p>';
    if (it) stage.insertAdjacentHTML('beforeend', `<div class="dpb-prog"><p>${esc(it.emoji || '✨')} ${esc(it.label)} · ${esc(it.who?.name)}</p><ol>${['Load', 'Draw', 'Finish'].map((t, i) => `<li data-i="${i}">${t}</li>`).join('')}</ol><div><i id="dpb-bar"></i></div><b id="dpb-step" role="status"></b><small id="dpb-clock"></small></div>`);
    paintJob();
}

/** Still on the old pink backdrop? Only its top corners are looked at. */
function isPale(img) {
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 40, 40);
    return [0, 39].some((x) => { const [r, gr, b, a] = g.getImageData(x, 1, 1, 1).data; return a > 250 && Math.hypot(r - 247, gr - 201, b - 222) < 30; });
}

const running = () => queue.items().find((x) => x.state === 'run' || x.state === 'sending');

/** Only the bar, the words and the clock. Runs every second, so she can always see that it's alive. */
function paintJob() {
    if (!S.open || !$id('dpb-step')) return;
    const l = queue.live;
    const gone = l.since ? Math.max(0, Math.round((Date.now() - l.since) / 1000)) : 0;
    const time = `${Math.floor(gone / 60)}:${String(gone % 60).padStart(2, '0')}`;
    const step = l.id ? l.step : 'Another tab is working on it';
    if ($id('dpb-step').textContent !== `${step}…`) $id('dpb-step').textContent = `${step}…`;
    const cold = !running()?.kind || !(S.cloud.times && Object.keys(S.cloud.times).length);
    $id('dpb-clock').textContent = l.id ? `${time}${l.phase === 0 ? (cold || gone > 20 ? ' · the first one is slow, it isn\'t stuck' : '') : ''}` : '';
    // each part of the work has its own third of the bar
    $id('dpb-bar').style.width = `${Math.max(4, Math.round(l.phase === 2 ? 85 + 15 * l.progress : l.phase === 1 ? 15 + 70 * l.progress : 15 * Math.min(1, gone / 40)))}%`;
    for (const li of $id('dpb-stage').querySelectorAll('li')) li.className = Number(li.dataset.i) < l.phase ? 'ok' : Number(li.dataset.i) === l.phase ? 'now' : '';
}

const credits = (n) => `<b>${n}</b> ${n === 1 ? 'credit' : 'credits'}`;

function paintAct() {
    const act = $id('dpb-act');
    const c = S.cloud;
    const note = S.note ? `<p class="dpb-note">${esc(S.note)}</p>` : '';
    const what = S.kind === 'gif' ? 'GIF' : 'picture';
    let html;
    if (S.show) {
        const it = S.show;
        const still = it.kind === 'picture', off = S.working ? 'disabled' : '';
        const pale = it.pale;
        html = `${S.working ? `<p class="dpb-hint" id="dpb-working">${esc(S.working)}</p>` : it.credits ? `<p class="dpb-hint">That took ${Math.round(it.seconds)} seconds on Comfy, about ${it.credits} credits.</p>` : ''}
<div class="dpb-row">${still ? '<button type="button" class="dpb-big" data-b="move">🎬 Make her move</button>' : `<button type="button" class="dpb-big" data-b="moves" ${it.moved || S.working ? 'disabled' : ''}>💃 ${it.moved ? 'It\'s one of her moves' : 'Add to her moves'}</button>`}</div>
<div class="dpb-row"><button type="button" data-b="chat">💬 Put in chat</button>${it.seeThrough ? '' : `<button type="button" data-b="cut" ${off}>🪄 Remove background</button>`}${pale ? `<button type="button" data-b="clean" ${off}>🧽 Clean edges</button>` : ''}${it.mood ? `<button type="button" data-b="mood" ${it.filed ? 'disabled' : ''}>🎭 ${it.filed ? 'It\'s a mood now' : 'Use for this mood'}</button>` : ''}<a href="${esc(it.url)}" download>⬇️ Save</a>${it.mp4 ? `<a href="${esc(it.mp4)}" download>📱 MP4</a>` : ''}<button type="button" data-b="back">↩ Back</button></div>`;
    } else if (c.code === 'no_helper') {
        html = '<p class="dpb-note">The cloud helper isn\'t running yet. Close SillyTavern\'s black window, open SillyTavern again, then press this.</p><div class="dpb-row"><button type="button" data-b="recheck">Check again</button></div>';
    } else if (!c.ready && c.key && !['bad_key', 'plan', 'no_key'].includes(c.code) && c.code !== 'loading') {
        // the key is saved and wasn't refused, so asking for it again would only mislead
        html = `<p class="dpb-note">Your key is saved, but Comfy didn't answer the check. ${esc(c.message)}</p><div class="dpb-row"><button type="button" data-b="recheck">Check again</button></div>`;
    } else if (!c.ready && c.code !== 'loading') {
        html = `<div class="dpb-key"><b>🔑 Your Comfy key, one time only</b>
<ol><li><a href="https://platform.comfy.org/login" target="_blank" rel="noopener noreferrer">Open Comfy's key page ↗</a></li><li>Under API Keys press <b>+ New</b>, name it, press <b>Generate</b>, copy it</li><li>Paste it here</li></ol>
<div class="dpb-row"><input id="dpb-key" type="password" autocomplete="off" spellcheck="false" placeholder="Paste key" aria-label="Comfy Cloud key"><button type="button" class="dpb-pink" data-b="savekey">Save</button></div>
${c.message && c.code !== 'no_key' && c.message !== S.note ? `<p class="dpb-note">${esc(c.message)}</p>` : '<p class="dpb-hint">It stays in SillyTavern\'s key vault on this PC. Comfy needs a paid plan for this.</p>'}</div>`;
    } else if (S.asking) {
        const a = S.asking;
        html = `<div class="dpb-ask"><p>${a.count === 1 ? `This one uses about ${credits(a.likely)}.` : `These ${a.count} use about ${credits(a.likely)} together.`} It can't go over ${credits(a.most)}, I stop it there.${a.known ? '' : ' That\'s a guess until your first runs show the real number.'}</p><div class="dpb-row"><button type="button" class="dpb-pink" data-b="yes">✅ Yes, use credits</button><button type="button" data-b="no">Not yet</button></div></div>`;
    } else {
        const ok = c.ready && S.ref && !S.adding && (S.group !== MINE || S.own.trim());
        const busy = queue.busy() || queue.approved();
        const p = planNow();
        html = `<div class="dpb-row dpb-make">${busy ? `<button type="button" class="dpb-big" disabled>${queue.halt() ? '⏸ Queue is paused' : '✨ Making one now'}</button>` : `<button type="button" class="dpb-big" data-b="ask" ${ok ? '' : 'disabled'}>✨ Make my ${what}</button>`}<button type="button" data-b="add" ${ok ? '' : 'disabled'}>➕ Add to queue</button></div><p class="dpb-hint">About ${p.likely} ${p.likely === 1 ? 'credit' : 'credits'} for this one.${busy && !queue.halt() ? ' You can close this and keep chatting. It saves by itself.' : ''}</p>`;
    }
    act.innerHTML = note + html;
}

function paintQueue() {
    const all = queue.items(), open = all.filter((x) => x.state !== 'done' && x.state !== 'failed');
    const stopped = queue.halt(), ready = queue.approved(), bill = queue.bill(), run = running();
    const mark = { wait: '', sending: '⏳', run: '⏳', done: '✓', failed: '!' };
    // a single one she is being asked about right now needs no list
    if (!all.length || (all.length === 1 && S.asking?.fresh)) { $id('dpb-queue').innerHTML = ''; return; }
    $id('dpb-queue').innerHTML = `<h4>Queue <small>${open.length ? `${open.length} to go` : 'all done'}</small></h4>
${stopped ? `<p class="dpb-note">${esc(stopped)}</p>` : ''}
<div class="dpb-row">${run ? '<button type="button" data-b="stop">✋ Stop this one</button>' : ''}${stopped && (ready || run) ? `<button type="button" class="dpb-pink" data-b="goon">▶ Continue</button>` : ''}${ready && !stopped ? `<button type="button" data-b="pause">⏸ Don't start the other ${ready}</button>` : ''}${bill.count && !S.asking && !(stopped && ready) ? `<button type="button" class="dpb-pink" data-b="askall">▶ Make ${bill.count === 1 ? 'it' : `all ${bill.count}`} · about ${bill.likely} credits</button>` : ''}${!open.length || (stopped && !ready && !run) ? '<button type="button" data-b="okhalt">👍 Clear finished</button>' : ''}${S.fresh && S.fresh !== S.show ? '<button type="button" data-b="seen">👀 See the newest</button>' : ''}</div>
<div class="dpb-line">${all.map((x) => `<span class="dpb-item ${x.state}${x.state === 'wait' && queue.isReady(x) ? ' paid' : ''}" title="${esc(`${x.label} · ${x.who?.name || ''}${x.why ? ` · ${x.why}` : x.credits ? ` · about ${x.credits} credits` : ''}`)}">${x.thumb ? `<img alt="" src="${esc(x.thumb)}">` : ''}<em>${esc(x.emoji || (x.kind === 'gif' ? '🎬' : '🖼️'))}</em><i>${mark[x.state]}</i><small>${esc(x.label)}</small>${x.state === 'wait' ? `<button type="button" data-b="unq" data-v="${x.id}" aria-label="Take ${esc(x.label)} out">✕</button>` : ''}</span>`).join('')}</div>`;
}

function paintMade() {
    $id('dpb-made').innerHTML = S.made.length ? `<h4>Made here</h4><div>${S.made.map((m, i) => `<button type="button" data-b="made" data-v="${i}" aria-pressed="${S.show?.url === m.url}">${/\.mp4$/i.test(m.url) ? `<video muted preload="metadata" src="${esc(m.url)}"></video>` : `<img loading="lazy" alt="" src="${esc(m.url)}">`}${m.gif ? `<span>${/\.mp4$/i.test(m.url) ? 'MP4' : 'GIF'}</span>` : ''}</button>`).join('')}</div>` : '';
}

function paint() {
    if (!S.open || !$id('dpb')) return;
    $id('dpb-who').textContent = S.who ? `with ${S.who.name}` : '';
    paintGirls();
    // keep a half-pasted key when something else changes
    const typed = $id('dpb-key')?.value || '';
    const scroll = $id('dpb-refs').scrollTop;
    const had = document.activeElement;
    const back = had?.dataset?.b && $id('dpb').contains(had) ? `[data-b="${had.dataset.b}"]${had.dataset.v ? `[data-v="${had.dataset.v}"]` : ''}` : '';
    const inAlbum = S.view === 'album';
    for (const t of $id('dpb').querySelectorAll('[data-b="view"]')) t.setAttribute('aria-selected', String(t.dataset.v === S.view));
    $id('dpb').querySelector('main').hidden = inAlbum;
    $id('dpb-album').hidden = !inAlbum;
    album.show(inAlbum);
    paintCloud(); paintRefs(); paintIdeas(); paintStage(); paintAct(); paintQueue(); paintMade();
    $id('dpb-refs').scrollTop = scroll;
    if (typed && $id('dpb-key')) $id('dpb-key').value = typed;
    // redrawing drops the focus, so hand it back for keyboard use
    if (!$id('dpb').contains(document.activeElement)) ((back && $id('dpb').querySelector(back)) || $id('dpb').querySelector('.dpb-box')).focus({ preventScroll: true });
}

async function open() {
    build();
    S.open = true;
    if (!$id('dpb').matches(':popover-open')) $id('dpb').showPopover();
    paint();
    $id('dpb').querySelector('.dpb-box').focus({ preventScroll: true });
    await Promise.all([loadWho().catch(() => {}), hello()]);
    paint();
    queue.pump();
}

function close() {
    S.open = false;
    if (S.asking) { if (S.asking.fresh) S.asking.costs.forEach((c) => queue.drop(c.id)); S.asking = null; }
    album?.show(false);
    const el = $id('dpb');
    if (el?.matches(':popover-open')) el.hidePopover();
}

/* ---------- ways in ---------- */

function addWaysIn() {
    const nav = document.querySelector('#duet-nav .dv-nav');
    if (nav && !$id('dpb-nav')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'dpb-nav';
        btn.setAttribute('data-duet-tip', 'Make pictures and GIFs of her');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 8h3l1.6-2.5h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg><span class="lbl">Photo Booth</span>';
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); open(); });
        const lib = nav.querySelector('[data-nav="library"]');
        if (lib) lib.after(btn); else nav.append(btn);
    }
    const wand = $id('extensionsMenu');
    if (wand && !$id('dpb-wand')) {
        const item = document.createElement('div');
        item.id = 'dpb-wand';
        item.className = 'list-group-item flex-container flexGap5 interactable';
        item.tabIndex = 0;
        item.innerHTML = '<div class="fa-solid fa-camera extensionsMenuExtensionButton"></div><span>Photo Booth</span>';
        item.addEventListener('click', open);
        wand.append(item);
    }
    if (!addWaysIn.panel && window.DuetStage?.registerPanel) addWaysIn.panel = window.DuetStage.registerPanel('photo-booth', open, '📸 Photo Booth');
}

function boot() {
    const c = ctx();
    queue = createQueue({ post: (path, body) => post(`${API}/${path}`, body), finish, cloud: () => S.cloud, changed: (only) => { if (!S.open) return; if (only === 'bar') paintJob(); else paint(); } });
    build();
    addWaysIn();
    setInterval(addWaysIn, 2500); // Duet Stage redraws its menu now and then
    c.eventSource.on(c.eventTypes?.CHAT_CHANGED || 'chat_id_changed', () => { S.girl = ''; album?.stale(); if (S.open) loadWho().then(paint).catch(() => {}); });
    try {
        c.SlashCommandParser.addCommandObject(c.SlashCommand.fromProps({ name: 'photobooth', aliases: ['booth'], callback: () => { open(); return ''; }, helpString: 'Opens Photo Booth, where you make pictures and small GIFs of the open character.' }));
    } catch { /* the buttons still work */ }
    window.DuetPhotoBooth = { open, close };
    // runs started before this version
    try { for (const j of JSON.parse(localStorage.getItem(JOBS) || '[]')) if (j?.id) queue.adopt(j); localStorage.removeItem(JOBS); } catch { /* none */ }
    setInterval(paintJob, 1000);
    // a moment's wait, so the page is up before a queue goes on
    setTimeout(() => hello().then(() => queue.pump()), 1500);
}

jQuery(boot);
