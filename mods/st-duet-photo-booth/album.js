/** The Album: every picture and clip, sorted by itself. Moving ones apart from stills, then by mood. */
import { MOODS, OTHER, ST_MOODS, labelOf, libraries, moodInfo, sortFiles } from './moods.js';
import { createPlayer } from './player.js';

const PLAY = 'duet-photo-booth-previews';

export function createAlbum(el, api) {
    const { esc } = api;
    const A = {
        on: false, fresh: false, loading: false, trouble: '', every: [], files: [], libs: [], cards: [], notes: {}, scope: '', menu: false, wide: new Set(),
        kind: 'all', mood: '', open: null, picking: false, picked: new Set(), sure: false, away: 0, box: null,
        play: localStorage.getItem(PLAY) !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches, for: '',
    };
    el.innerHTML = '<div class="dpb-bar"></div><div class="dpb-two"><div class="dpb-grid" tabindex="-1"></div><aside hidden></aside></div>';
    const [bar, grid, side] = [el.querySelector('.dpb-bar'), el.querySelector('.dpb-grid'), el.querySelector('aside')];
    const byPrint = new Map();
    const player = createPlayer(grid, (tile) => byPrint.get(tile.dataset.p));
    player.play(A.play);

    const inKind = (c) => A.kind === 'all' || (A.kind === 'moving' ? c.moves : A.kind === 'still' ? !c.moves : c.star);
    const inMood = (c) => !A.mood || (A.mood === 'other' ? c.mood === 'other' : c.moods.includes(A.mood));

    async function load() {
        if (A.loading) return;
        const who = api.who();
        A.loading = true; A.trouble = '';
        A.for = who?.avatar || '';
        draw();
        try {
            const got = await api.post('album', { all: true });
            A.every = got.files; A.away = got.away;
            A.libs = libraries(got.files, api.characters().map((c) => ({ avatar: c.avatar, name: c.name })));
            A.notes = { moods: got.moods, stars: got.stars, ideas: got.ideas };
            sort();
            A.fresh = true;
        } catch (error) {
            A.trouble = error.code === '404' ? 'The Album needs the new helper. Close SillyTavern\'s black window and open SillyTavern again.' : error.message;
        }
        A.loading = false;
        if (A.on && A.for !== (api.who()?.avatar || '')) { A.fresh = false; load(); return; }
        draw();
    }

    const hers = () => A.libs.find((g) => g.who.some((w) => w.id === api.who()?.avatar));
    /** What the dropdown is on: everyone, a shared library, or one character. */
    function chosen() {
        if (A.scope === 'all') return null;
        for (const g of A.libs) { if (g.id === A.scope) return g; const w = g.who.find((x) => x.id === A.scope); if (w) return w; }
        return hers() || null;
    }

    function sort() {
        const at = chosen();
        A.files = at ? A.every.filter((f) => at.folders.includes(`${f.kind}/${f.folder}`)) : A.every;
        A.cards = sortFiles(A.files, A.notes);
        byPrint.clear();
        for (const c of A.cards) byPrint.set(c.print, c);
        for (const p of [...A.picked]) if (!byPrint.has(p)) A.picked.delete(p);
        A.open = A.open && byPrint.get(A.open.print) || null;
    }

    /* ---------- drawing ---------- */

    const press = (b, v, text, on, more = '') => `<button type="button" data-a="${b}" data-v="${esc(v)}" aria-pressed="${Boolean(on)}" ${more}>${text}</button>`;

    function drawBar() {
        const n = (f) => A.cards.filter(f).length;
        const who = api.who();
        const kinds = [['all', 'All', A.cards.length], ['moving', '🎬 Moving', n((c) => c.moves)], ['still', '🖼️ Still', n((c) => !c.moves)], ['star', '⭐ Favorites', n((c) => c.star)]];
        const shown = A.cards.filter(inKind);
        const moods = [...MOODS, OTHER].map(([id, e, t]) => [id, e, t, shown.filter((c) => (id === 'other' ? c.mood === 'other' : c.moods.includes(id))).length]).filter((m) => m[3] || m[0] === A.mood);
        // whole moods SillyTavern asks for that this girl has nothing for
        const have = new Set(A.files.filter((f) => f.kind === 'characters').map((f) => labelOf(f.name)));
        const at = chosen();
        // only for the girl whose chat is open, since that is who Make works on
        const need = !at || !who || A.loading || !(at.id === who.avatar || at.who?.some((w) => w.id === who.avatar)) ? [] : MOODS.map(([, e, t, labels]) => [e, t, labels.filter((l) => ST_MOODS.includes(l))]).filter(([, , l]) => l.length && !l.some((x) => have.has(x)));
        bar.innerHTML = `<div class="dpb-line"><span class="dpb-whose"><button type="button" data-a="menu" aria-haspopup="true" aria-expanded="${A.menu}">${at?.who?.length > 1 ? '👯' : '👤'} ${at ? esc(at.name) : 'Everyone'}${at?.who?.length > 1 ? ` <small>${at.who.length} characters</small>` : ''} ▾</button>${A.menu ? menu(at) : ''}</span>
<span class="dpb-seg">${kinds.map(([k, t, c]) => press('kind', k, `${t} <small>${c}</small>`, A.kind === k)).join('')}</span><span class="dpb-gap"></span>
${press('play', '', A.play ? '▶ Previews move' : '⏸ Previews are still', A.play)}${press('picking', '', '☑️ Pick several', A.picking)}${A.away || A.box ? press('box', '', `📦 Put away <small>${A.away}</small>`, A.box) : ''}</div>
<div class="dpb-line dpb-moods">${press('mood', '', 'Every mood', !A.mood)}${moods.map(([id, e, t, c]) => press('mood', id, `${e} ${t} <small>${c}</small>`, A.mood === id)).join('')}</div>
${need.length ? `<div class="dpb-line dpb-need"><span>No picture yet, tap to make one:</span>${need.map(([e, t, l]) => `<button type="button" data-a="need" data-v="${l[0]}">＋ ${e} ${t}</button>`).join('')}</div>` : ''}`;
    }

    function menu(at) {
        const pick = (id, name, n, on) => `<button type="button" data-a="scope" data-v="${esc(id)}" aria-pressed="${on}"><span>${name}</span><small>${n}</small></button>`;
        return `<div class="dpb-menu">${pick('all', '🌍 Everyone', new Set(A.every.map((f) => f.print)).size, !at)}${A.libs.map((g) => {
            if (g.who.length === 1) return `<div>${pick(g.id, `👤 ${esc(g.name)}`, g.count, at?.id === g.id || at?.id === g.who[0].id)}</div>`;
            const open = A.wide.has(g.id) || g.who.some((w) => w.id === at?.id);
            return `<div>${pick(g.id, `👯 ${esc(g.name)}`, g.count, at?.id === g.id)}<button type="button" class="dpb-more" data-a="wide" data-v="${esc(g.id)}" aria-expanded="${open}" aria-label="Characters in ${esc(g.name)}">${g.who.length} ${open ? '▴' : '▾'}</button></div>${open ? `<div class="dpb-kin">${g.who.map((w) => pick(w.id, esc(w.name), w.count, at?.id === w.id)).join('')}</div>` : ''}`;
        }).join('')}</div>`;
    }

    const tile = (c) => `<button type="button" class="dpb-tile" data-a="open" data-p="${c.print}" ${c.moves ? 'data-moves="1"' : ''} aria-pressed="${A.picking ? A.picked.has(c.print) : A.open?.print === c.print}" aria-label="${esc(c.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))}"><img class="s" alt="">${c.moves ? `<i>${c.video ? 'VIDEO' : 'GIF'}</i>` : ''}${c.star ? '<em>⭐</em>' : ''}${A.picking ? `<u>${A.picked.has(c.print) ? '✓' : ''}</u>` : ''}</button>`;

    function drawGrid() {
        if (A.box) { drawBox(); return; }
        if (A.trouble || (A.loading && !A.cards.length)) { grid.innerHTML = `<p class="dpb-empty">${A.trouble ? esc(A.trouble) : 'Sorting your pictures…'}</p>`; return; }
        const list = A.cards.filter((c) => inKind(c) && inMood(c));
        if (!list.length) { grid.innerHTML = '<p class="dpb-empty">Nothing here yet.</p>'; return; }
        const part = (title, cards) => {
            if (!cards.length) return '';
            const groups = A.mood ? [[A.mood, cards]] : [...MOODS, OTHER].map((m) => [m[0], cards.filter((c) => c.mood === m[0])]).filter((g) => g[1].length);
            return `<section><h4>${title}</h4>${groups.map(([id, g]) => { const m = moodInfo(id); return `${A.mood ? '' : `<h5>${m[1]} ${m[2]}</h5>`}<div class="dpb-tilesgrid">${g.map(tile).join('')}</div>`; }).join('')}</section>`;
        };
        grid.innerHTML = part('🎬 GIFs and videos', list.filter((c) => c.moves)) + part('🖼️ Pictures', list.filter((c) => !c.moves));
        player.refresh();
    }

    function drawBox() {
        const items = A.box;
        const batches = [...new Set(items.map((i) => i.batch))].reverse();
        grid.innerHTML = items.length ? batches.map((b) => {
            const g = items.filter((i) => i.batch === b);
            return `<section><h4>📦 ${esc(b.slice(0, 16).replace('.', ':'))} <button type="button" data-a="backall" data-v="${esc(b)}">↩ Put all ${g.length} back</button></h4><div class="dpb-tilesgrid">${g.map((i) => { const src = `/api/plugins/duet-photo-booth/away-file?f=${encodeURIComponent(i.now)}`; return `<button type="button" class="dpb-tile in" data-a="back" data-v="${esc(i.now)}" title="Put back in ${esc(i.from.split('/')[1])}">${i.video ? `<video muted preload="metadata" src="${esc(src)}"></video>` : `<img class="s" loading="lazy" alt="" src="${esc(src)}">`}<i>↩</i></button>`; }).join('')}</div></section>`;
        }).join('') : '<p class="dpb-empty">Nothing is put away.</p>';
    }

    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const picks = () => A.cards.filter((c) => A.picked.has(c.print));

    function drawSide() {
        const c = A.open;
        const several = A.picking && A.picked.size;
        side.hidden = Boolean(A.box) || (!several && (!c || A.picking));
        if (side.hidden) { side.innerHTML = ''; return; }
        const cards = several ? picks() : [c];
        const files = cards.flatMap((x) => x.files);
        const folders = new Set(cards.flatMap((x) => [...x.folders]));
        const sharers = A.libs.flatMap((g) => g.who).filter((w) => w.folders.some((k) => folders.has(k))).length;
        const own = several ? '' : c.own ? c.mood : '';
        const active = several ? [] : c.moods;
        const view = several ? `<b class="dpb-many">${count(cards.length, 'picture', 'pictures')} picked</b>`
            : `<div class="dpb-view">${c.video ? `<video src="${esc(c.url)}" autoplay loop muted playsinline controls></video>` : `<img alt="" src="${esc(c.url)}">`}</div>`;
        const here = api.who();
        const isHers = !several && here && [...c.folders].some((f) => f === `characters/${api.stem(here.avatar)}` || f === `images/${here.name}`);
        side.innerHTML = `${view}<div class="dpb-acts">
${!several && !c.moves ? press('use', '', '✨ Make something with it', false, 'class="dpb-pink"') : ''}
${isHers ? press('chat', '', '💬 Put in chat', false) : ''}
${isHers && c.moves && !/^characters/.test(c.files[0]) ? press('moves', '', '💃 Add to her moves', false) : ''}
${!several ? press('cut', '', '🪄 Remove background', false) : ''}
${isHers && !c.moves ? press('cover', '', '👤 Make it her cover', false) : ''}
${press('star', '', several ? '⭐ Favorite' : c.star ? '⭐ Unfavorite' : '⭐ Favorite', false)}</div>
<h4>Move to another mood</h4><div class="dpb-faces">${MOODS.map(([id, e, t]) => press('file', id, e, active.includes(id), `title="${t}" aria-label="${t}"`)).join('')}${own ? press('file', '', '↺', false, 'title="Sort by itself" aria-label="Sort by itself"') : ''}</div>
${A.sure ? `<div class="dpb-ask"><p>Move ${count(files.length, 'file', 'files')}${sharers > 1 ? ` that ${sharers} characters use` : ''} out of sight? You can put ${files.length === 1 ? 'it' : 'them'} back any time.</p><div class="dpb-row">${press('sure', '', '📦 Yes, put away', false, 'class="dpb-pink"')}${press('unsure', '', 'Keep', false)}</div></div>` : press('away', '', '📦 Put away', false, 'class="dpb-away"')}`;
    }

    function draw() {
        if (!A.on) return;
        const top = grid.scrollTop;
        drawBar(); drawGrid(); drawSide();
        grid.scrollTop = top;
    }

    /** Only marks what is chosen, so clips that are playing keep playing. */
    function mark() {
        for (const t of grid.querySelectorAll('[data-p]')) {
            const on = A.picking ? A.picked.has(t.dataset.p) : A.open?.print === t.dataset.p;
            t.setAttribute('aria-pressed', String(on));
            const u = t.querySelector('u');
            if (u) u.textContent = on ? '✓' : '';
        }
        drawSide();
    }

    /* ---------- presses ---------- */

    async function notes(body) {
        const cards = A.picking && A.picked.size ? picks() : [A.open];
        try { for (const c of cards) A.notes = await api.post('note', { print: c.print, ...body(c) }); } catch (error) { api.toast('error', error.message); }
        sort(); draw(); api.changed();
    }
    async function openBox() { A.box = (await api.post('away')).items; A.away = A.box.length; A.open = null; A.picking = false; A.picked.clear(); }
    async function putBack(items) {
        const got = await api.post('put-back', { items });
        if (got.stuck.length) api.toast('warning', `${count(got.stuck.length, 'picture stays', 'pictures stay')} here, because the old spot is taken.`);
        if (got.back) api.toast('success', `${count(got.back, 'picture is', 'pictures are')} back.`);
        await openBox(); A.fresh = false; api.changed();
    }

    el.addEventListener('click', async (ev) => {
        const btn = ev.target.closest('[data-a]');
        if (A.menu && !ev.target.closest('.dpb-whose')) { A.menu = false; drawBar(); if (!btn?.isConnected && bar.contains(ev.target)) return; }
        if (!btn) return;
        ev.stopPropagation();
        const v = btn.dataset.v;
        const leave = () => { if (A.box) { A.box = null; if (!A.fresh) load(); } };
        try {
            switch (btn.dataset.a) {
            case 'open': {
                const p = btn.dataset.p;
                A.sure = false;
                if (A.picking) { if (!A.picked.delete(p)) A.picked.add(p); } else A.open = A.open?.print === p ? null : byPrint.get(p);
                mark(); return;
            }
            case 'menu': A.menu = !A.menu; drawBar(); return;
            case 'wide': if (!A.wide.delete(v)) A.wide.add(v); { const m = bar.querySelector('.dpb-menu'), t = m.scrollTop; drawBar(); bar.querySelector('.dpb-menu').scrollTop = t; } return;
            case 'scope': leave(); A.scope = v; A.menu = false; A.mood = ''; A.open = null; A.picked.clear(); sort(); grid.scrollTop = 0; break;
            case 'kind': leave(); A.kind = v; grid.scrollTop = 0; break;
            case 'mood': leave(); A.mood = v; grid.scrollTop = 0; break;
            case 'play': A.play = !A.play; localStorage.setItem(PLAY, A.play ? 'on' : 'off'); player.play(A.play); drawBar(); return;
            case 'picking': leave(); A.picking = !A.picking; A.picked.clear(); A.open = null; A.sure = false; break;
            case 'box': if (A.box) leave(); else await openBox(); break;
            case 'back': await putBack([v]); break;
            case 'backall': await putBack(A.box.filter((i) => i.batch === v).map((i) => i.now)); break;
            case 'need': api.need(v); return;
            case 'use': api.use(A.open); return;
            case 'chat': await api.chat(A.open); return;
            case 'moves': btn.disabled = true; await api.moves(A.open); api.toast('success', 'It\'s one of her moves now.'); return;
            case 'cut': {
                const c = A.open, step = setInterval(() => { btn.textContent = `🪄 ${api.working() || 'Working…'}`; }, 200);
                btn.disabled = true;
                try { await api.redo(c, 'cut'); api.toast('success', 'Saved as a new one. The old one is still here.'); } catch (error) { api.toast('info', error.message); } finally { clearInterval(step); }
                drawSide(); return;
            }
            case 'cover': btn.disabled = true; btn.textContent = '👤 Changing it…'; await api.cover(A.open); api.toast('success', 'New cover is on. Press F5 to see it everywhere.'); drawSide(); return;
            case 'star': await notes((c) => ({ star: A.picking ? true : !c.star })); return;
            case 'file': await notes(() => ({ mood: v })); return;
            case 'away': A.sure = true; drawSide(); return;
            case 'unsure': A.sure = false; drawSide(); return;
            case 'sure': {
                btn.disabled = true;
                const cards = A.picking && A.picked.size ? picks() : [A.open];
                const got = await api.post('put-away', { ids: cards.flatMap((c) => c.files) });
                A.sure = false; A.open = null; A.picked.clear(); A.picking = false;
                api.toast(got.stuck.length ? 'warning' : 'success', got.stuck.length ? `${got.moved} put away, ${got.stuck.length} were busy and stayed.` : `${count(got.moved, 'file', 'files')} put away.`);
                await load(); api.changed(); return;
            }
            default: return;
            }
        } catch (error) { api.toast('error', error.message || 'That didn\'t work.'); }
        draw();
    });

    return {
        show(on) {
            const was = A.on;
            A.on = on;
            player.awake(on && !A.box);
            if (!on) { if (was) side.querySelector('video')?.pause(); return; }
            if (was && A.fresh) return;
            if (!A.fresh || A.for !== (api.who()?.avatar || '')) { if (!A.loading) { A.open = null; A.picked.clear(); A.mood = ''; A.scope = ''; load(); } } else draw();
        },
        stale() { A.fresh = false; if (A.on) load(); },
        state: () => ({ cards: A.cards.length, playing: player.playing(), away: A.away }),
    };
}
