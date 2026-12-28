/**
 * Folders in Cast. They are SillyTavern's own tags shown as folders, so a folder made here is also in
 * SillyTavern's character list, and the other way round. The tag keeps the name and colour.
 * The cover is only an avatar file name in this extension's settings. No picture is copied or changed.
 */

export const FOLDER_COLORS = ['#ff7cbf', '#c084fc', '#7dd3fc', '#86efac', '#fde047', '#fb923c', '#fb7185', '#94a3b8'];
const CLOSED = 'CLOSED';
const isFolder = (t) => !!t && (t.folder_type === 'OPEN' || t.folder_type === 'CLOSED');

export function folderPrefs(s) {
    if (!s.castFolders || typeof s.castFolders !== 'object') s.castFolders = {};
    const f = s.castFolders;
    if (!f.covers || typeof f.covers !== 'object') f.covers = {};
    if (!Array.isArray(f.made)) f.made = [];
    if (!['recent', 'name'].includes(f.sort)) f.sort = 'recent';
    return f;
}

export const tagsOf = (ctx) => (Array.isArray(ctx.tags) ? ctx.tags : []);
const mapOf = (ctx) => (ctx.tagMap && typeof ctx.tagMap === 'object' ? ctx.tagMap : {});
export const inFolder = (ctx, avatar, id) => (mapOf(ctx)[avatar] || []).includes(id);

export function foldersOf(ctx, prefs) {
    const chars = (ctx.characters || []).filter(Boolean);
    return tagsOf(ctx).filter(isFolder).map((t, i) => {
        const inside = chars.filter((c) => inFolder(ctx, c.avatar, t.id));
        const cover = inside.find((c) => c.avatar === prefs.covers[t.id]) || inside[0] || null;
        return { id: t.id, name: t.name, color: hex(t.color) || FOLDER_COLORS[i % FOLDER_COLORS.length], inside, cover, tag: t };
    }).filter((f) => f.inside.length || prefs.made.includes(f.id));
}

/* SillyTavern saves tag colours as rgba(); the colour dots here use hex */
export function hex(color) {
    const c = String(color || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
    const m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
    return m ? '#' + m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('') : '';
}

function uuid() {
    try { return crypto.randomUUID(); } catch { return `duet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; }
}

export function sharedName(chars) {
    const first = chars.map((c) => String(c?.name || '').trim().split(/\s+/)[0]);
    if (first.length > 1 && first[0] && first.every((f) => f.toLowerCase() === first[0].toLowerCase())) return first[0];
    return first.filter(Boolean).slice(0, 2).join(' + ') || 'New folder';
}

export function makeFolder(ctx, prefs, avatars, name) {
    const chars = avatars.map((a) => (ctx.characters || []).find((c) => c?.avatar === a)).filter(Boolean);
    if (chars.length < 1) return null;
    const tags = tagsOf(ctx);
    let title = String(name || '').trim() || sharedName(chars);
    const taken = new Set(tags.map((t) => String(t.name).toLowerCase()));
    for (let n = 2, base = title; taken.has(title.toLowerCase()); n++) title = `${base} ${n}`;
    const used = tags.filter(isFolder).length;
    const tag = {
        id: uuid(),
        name: title,
        folder_type: CLOSED,
        filter_state: 'UNDEFINED',
        sort_order: Math.max(0, ...tags.map((t) => Number(t.sort_order) || 0)) + 1,
        is_hidden_on_character_card: false,
        color: FOLDER_COLORS[used % FOLDER_COLORS.length],
        color2: '',
        create_date: Date.now(),
    };
    tags.push(tag);
    prefs.made.push(tag.id);
    prefs.covers[tag.id] = chars[0].avatar;
    chars.forEach((c) => putIn(ctx, c.avatar, tag.id));
    return tag;
}

export function putIn(ctx, avatar, id) {
    const map = mapOf(ctx);
    if (!Array.isArray(map[avatar])) map[avatar] = [];
    if (!map[avatar].includes(id)) map[avatar].push(id);
}

export function takeOut(ctx, prefs, avatar, id) {
    const map = mapOf(ctx);
    if (Array.isArray(map[avatar])) map[avatar] = map[avatar].filter((t) => t !== id);
    if (prefs.covers[id] === avatar) delete prefs.covers[id];
}

/* The girls all stay. A folder made here goes away with its tag; a tag you already had only stops being a folder. */
export function unfold(ctx, prefs, id) {
    const tags = tagsOf(ctx);
    const at = tags.findIndex((t) => t.id === id);
    if (at < 0) return;
    if (prefs.made.includes(id)) {
        const map = mapOf(ctx);
        for (const key of Object.keys(map)) if (Array.isArray(map[key])) map[key] = map[key].filter((t) => t !== id);
        tags.splice(at, 1);
    } else tags[at].folder_type = 'NONE';
    prefs.made = prefs.made.filter((t) => t !== id);
    delete prefs.covers[id];
}

/* Loose characters who share a first name, three or more: the one-tap tidy up */
export function tidyIdeas(ctx, prefs) {
    const taken = new Set(foldersOf(ctx, prefs).flatMap((f) => f.inside.map((c) => c.avatar)));
    const by = new Map();
    for (const c of (ctx.characters || []).filter((x) => x && !taken.has(x.avatar))) {
        const k = String(c.name || '').trim().split(/\s+/)[0];
        if (k.length < 3) continue;
        const key = k.toLowerCase();
        if (!by.has(key)) by.set(key, { name: k, avatars: [] });
        by.get(key).avatars.push(c.avatar);
    }
    return [...by.values()].filter((g) => g.avatars.length >= 3);
}

export function sortCast(list, how) {
    const out = [...list];
    if (how === 'name') out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else out.sort((a, b) => (Number(b.date_last_chat) || 0) - (Number(a.date_last_chat) || 0));
    return out;
}

export function castGridHTML({ ctx, prefs, ui, q, current, esc, thumb }) {
    const all = (ctx.characters || []).filter(Boolean);
    const folders = foldersOf(ctx, prefs);
    const tile = (ch, folder) => {
        const on = ch.avatar === current;
        const picked = ui.picked.has(ch.avatar);
        const cover = folder && folder.cover?.avatar === ch.avatar;
        return `<div class="dv-cast${on ? ' is-on' : ''}${picked ? ' is-picked' : ''}" draggable="true" data-cast="${esc(ch.avatar)}">
<button type="button" class="dv-tile" data-act="${ui.picking ? 'cast-tick' : 'pick-char'}" data-avatar="${esc(ch.avatar)}" aria-pressed="${ui.picking ? picked : on}"><img alt="" draggable="false" loading="lazy" src="${esc(thumb('avatar', ch.avatar))}"><b>${esc(ch.name)}</b></button>
${ui.picking ? `<span class="dv-tick" aria-hidden="true">${picked ? '✓' : ''}</span>` : ''}
${folder && !ui.picking ? `<span class="dv-cast-tools"><button type="button" data-act="folder-cover" data-avatar="${esc(ch.avatar)}" aria-pressed="${!!cover}" title="${cover ? 'She is the cover' : 'Make her the cover'}" aria-label="Make ${esc(ch.name)} the cover">${cover ? '★' : '☆'}</button><button type="button" data-act="folder-out" data-avatar="${esc(ch.avatar)}" title="Take her out" aria-label="Take ${esc(ch.name)} out of the folder">↩</button></span>` : ''}
</div>`;
    };
    const open = folders.find((f) => f.id === ui.open);
    if (q) {
        const hits = sortCast(all.filter((c) => String(c.name || '').toLowerCase().includes(q)), prefs.sort);
        return `<div class="dv-castgrid">${hits.map((c) => tile(c)).join('') || '<p class="dv-note">Nobody by that name.</p>'}</div>`;
    }
    const tools = (n) => ui.picking
        ? `<div class="dv-castbar"><button type="button" class="primary" data-act="folder-make"${ui.picked.size ? '' : ' disabled'}>📁 Put ${ui.picked.size || ''} in a folder</button><button type="button" data-act="cast-picking">Cancel</button></div>`
        : `<div class="dv-castbar"><button type="button" data-act="cast-picking">☑ Pick a few</button><button type="button" data-act="cast-sort" aria-label="Sort: ${prefs.sort === 'name' ? 'A to Z' : 'newest first'}">${prefs.sort === 'name' ? '🔤 A–Z' : '🕒 Newest'}</button><small>${n}</small></div>`;
    if (open) {
        const dots = FOLDER_COLORS.map((c) => `<button type="button" class="dv-dot" data-act="folder-color" data-color="${c}" style="--f:${c}" aria-pressed="${open.color === c}" aria-label="Folder color ${c}"></button>`).join('');
        return `<div class="dv-openfolder" style="--f:${open.color}">
<header data-drop="out"><button type="button" data-act="folder-close">← All</button><input id="duet-folder-name" type="text" maxlength="40" value="${esc(open.name)}" aria-label="Folder name"></header>
<div class="dv-dots" role="group" aria-label="Folder color">${dots}<button type="button" class="dv-unfold" data-act="folder-unfold">${ui.sure ? 'Tap again: girls stay' : 'Unfold'}</button></div>
<p class="dv-note">★ makes her the cover. ↩ takes her out, or drag her onto ← All.</p></div>
${ui.picking ? tools('') : ''}<div class="dv-castgrid">${sortCast(open.inside, prefs.sort).map((c) => tile(c, open)).join('') || '<p class="dv-note">Empty. Drag someone in from All.</p>'}</div>`;
    }
    const taken = new Set(folders.flatMap((f) => f.inside.map((c) => c.avatar)));
    const loose = sortCast(all.filter((c) => !taken.has(c.avatar)), prefs.sort);
    const ideas = tidyIdeas(ctx, prefs);
    return `${tools(`${all.length} here`)}
${ideas.length && !ui.picking ? `<div class="dv-ideas">${ideas.map((g) => `<button type="button" data-act="folder-idea" data-name="${esc(g.name)}">✨ Folder up all ${g.avatars.length} ${esc(g.name)}s</button>`).join('')}</div>` : ''}
<div class="dv-castgrid">${folders.map((f) => `<div class="dv-folder" data-folder="${esc(f.id)}" style="--f:${f.color}"><button type="button" class="dv-tile" data-act="folder-open" data-id="${esc(f.id)}">${f.cover ? `<img alt="" draggable="false" loading="lazy" src="${esc(thumb('avatar', f.cover.avatar))}">` : '<span class="dv-nocover">📁</span>'}<b>📁 ${esc(f.name)}</b><small>${f.inside.length}</small></button></div>`).join('')}${loose.map((c) => tile(c)).join('')}</div>
${loose.length > 1 && !folders.length ? '<p class="dv-note">✋ Drag one onto another to make a folder.</p>' : ''}`;
}
