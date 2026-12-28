/*
 * What you see of the memory. One element, <duet-memory layer="user"> or <duet-memory layer="her" avatar="Name.png">,
 * that works in any window: this mod's own one, or a drawer of Duet Stage. It fills itself in and stays up to date.
 */
export function createView(memory, { ctx, settings, save, clean, looksSecret, refreshPanel }, KINDS, LAYERS) {
    // Kept outside the element, because a drawer may redraw it at any moment.
    const kept = {};
    const stateOf = view => kept[view.layer === 'user' ? 'user' : `her:${view.card()?.avatar}`] ??= { draft: '', find: '', editing: null, talk: null, busy: null, away: false, others: false };

    const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter(k => k != null && k !== false)); return n; };
    const button = (text, title, onclick, cls = '') => el('button', { type: 'button', textContent: text, title, ariaLabel: title, className: cls, onclick });
    const when = at => {
        if (!at) return '';
        const day = t => new Date(t).setHours(0, 0, 0, 0), d = Math.round((day(Date.now()) - day(at)) / 864e5);
        return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    };
    const reason = e => String(e?.cause?.message ?? e?.message ?? e);

    /** One line about a change, with its Undo. */
    function changeLine(x, redraw) {
        const undo = button('Undo', 'Undo this change', async () => {
            undo.disabled = true;
            try { await memory.undo(x.ops); x.undone = true; } catch (e) { x.undone = true; toastr.info(reason(e), 'Memory'); }
            redraw?.();
        }, 'dm-undo');
        return el('span', { className: `dm-change${x.undone ? ' undone' : ''}` }, el('span', { textContent: x.t }), x.undone ? el('small', { textContent: 'undone' }) : undo);
    }

    class DuetMemory extends HTMLElement {
        static observedAttributes = ['layer', 'avatar'];
        get layer() { return this.getAttribute('layer') === 'her' ? 'her' : 'user'; }
        card() { const a = this.getAttribute('avatar'); return (a && ctx().characters.find(c => c.avatar === a)) || memory.currentCard(); }
        connectedCallback() {
            this.redraw = () => this.draw();
            document.addEventListener('duet-memory-changed', this.redraw);
            // The page listens for keys everywhere (arrows swipe, Esc stops her). Not while typing in here.
            this.onkeydown ??= e => { if (e.key !== 'Escape') e.stopPropagation(); };
            this.draw();
        }
        disconnectedCallback() { document.removeEventListener('duet-memory-changed', this.redraw); }
        attributeChangedCallback() { if (this.isConnected) this.draw(); }

        async draw() {
            const turn = this.turn = (this.turn ?? 0) + 1, card = this.card(), s = stateOf(this), user = this.layer === 'user', me = ctx().name1;
            const list = user ? await memory.listUser() : await memory.listHer(card);
            const away = await memory.listAway(user ? memory.userBookName() : card ? await memory.herBookName(card) : '');
            if (turn !== this.turn || !this.isConnected) return;
            const typing = this.contains(document.activeElement) && document.activeElement.dataset.keep, low = s.find.toLowerCase();
            const fits = list.filter(m => m.text.toLowerCase().includes(low)).sort((x, y) => y.pin - x.pin || y.at - x.at);
            const group = (title, hint, rows, empty) => [el('h4', { textContent: title }), hint && el('small', { className: 'dm-hint', textContent: hint }),
                el('ul', {}, rows.length ? rows.map(m => this.row(m, s, card)) : el('li', { className: 'dm-empty', textContent: s.find ? 'Nothing here matches.' : empty }))];
            const kids = [this.top(s, card, user)];
            if (!user && !card) kids.push(el('p', { className: 'dm-hint', textContent: 'Open a character first.' }));
            else {
                kids.push(this.talkBox(s, card, user));
                if (list.length) kids.push(el('p', { className: 'dm-hint dm-key', textContent: 'Who knows it? Tap to move: 🌍 every girl · 💗 just her · 🎬 only this story' }));
                if (user) kids.push(...group(`🌍 The real ${me} (${list.length})`, 'Every girl knows this, in every chat.', fits, 'Nothing yet. She adds things by herself as you chat, or tell her above.'));
                else {
                    const current = card.avatar === memory.currentCard()?.avatar, her = fits.filter(m => m.layer === 'her'), here = fits.filter(m => m.layer === 'story' && m.here), other = fits.filter(m => !m.here);
                    const last = current && memory.leftOff();
                    if (current) kids.push(...group(`🎬 Only in this story (${here.length})`, `A new chat with ${card.name} starts clean.`, here, 'Nothing big has happened yet.'));
                    if (last) kids.push(el('p', { className: 'dm-left' }, el('b', { textContent: 'Where you left off: ' }), last));
                    kids.push(...group(`💗 ${card.name} and ${me}, always (${her.length})`, `Only ${card.name} knows this, in every chat with her.`, her, 'Empty. Tap 💗 on a story memory to take it into every chat with her.'));
                    if (other.length) kids.push(this.fold(`📚 Her other stories (${other.length})`, 'others', s, other.map(m => this.row(m, s, card))));
                    const older = current && !ctx().groupId && settings().memory ? memory.olderMessages().length : 0, calls = Math.ceil(older / memory.PAGE);
                    if (older) kids.push(button(s.busy === 'older' ? s.progress : `📖 Read the ${older} older messages in this chat (${calls} small helper ${calls === 1 ? 'request' : 'requests'})`, 'Look for memories in the older messages of this chat', () => this.readOlder(s), 'dm-older'));
                }
                if (away.length) kids.push(this.fold(`🗑️ Put away (${away.length})`, 'away', s, away.filter(b => b.entry.content.toLowerCase().includes(low)).slice(0, 80).map(b => el('li', {},
                    el('div', { className: 'dm-text' }, el('p', { textContent: b.entry.content }), el('small', { textContent: `put away ${when(b.at)}` })),
                    el('div', { className: 'dm-do' }, button('Bring back', 'Bring this memory back', () => this.act(s, async () => [await memory.bringBack(b)], `📔 back: ${b.entry.content}`), 'dm-main'))))));
            }
            this.replaceChildren(...kids);
            if (typing) { const f = this.querySelector(`[data-keep="${typing}"]`); if (f) { f.focus(); f.setSelectionRange?.(f.value.length, f.value.length); } }
        }
        fold(title, key, s, rows) {
            const d = el('details', { open: s[key], ontoggle: () => { s[key] = d.open; } }, el('summary', { textContent: title }), el('ul', {}, rows));
            return d;
        }
        top(s) {
            const on = settings().memory, off = !on ? 'Memory is off. She writes nothing down and uses none of this.' : !settings().enabled ? 'The helper is off, so nothing new gets written down. She still uses what is here.' : '';
            const find = el('input', { type: 'search', placeholder: 'Find', ariaLabel: 'Find a memory', value: s.find, oninput: () => { s.find = find.value; this.draw(); } });
            find.dataset.keep = 'find';
            return el('div', {}, el('div', { className: 'dm-bar' }, el('label', { className: 'dm-on' }, el('input', { type: 'checkbox', checked: on, onchange: e => { settings().memory = e.target.checked; save(); refreshPanel(); memory.changed(); } }), el('span', { textContent: 'Remember things' })), find),
                off && el('p', { className: 'dm-off', textContent: off }));
        }
        talkBox(s, card, user) {
            const name = card?.name ?? 'her', box = el('textarea', { rows: 2, maxLength: 600, value: s.draft, disabled: !!s.busy, placeholder: user ? 'Say what to change, like: I like matcha now, forget the coffee thing' : `Say what to change, like: forget our fight, or ${name} calls me bunny`, ariaLabel: 'Tell the memory what to change', oninput: () => { s.draft = box.value; } });
            box.dataset.keep = 'talk';
            const send = () => { if (box.value.trim()) this.tell(s, box.value.trim(), card, user); };
            box.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
            const t = s.talk;
            return el('div', { className: 'dm-talk' }, box, el('div', { className: 'dm-do' },
                button(s.busy === 'tell' ? 'One sec…' : '💬 Tell it', 'Change the memory by talking. Uses one small helper request', send, 'dm-main'),
                button('Just write it down', 'Save these words as a memory, free', () => { const text = clean(memory.named(box.value), 220); if (text) this.write(s, text, card, user); })),
            t && el('div', { className: 'dm-answer', role: 'status' }, t.say && el('p', { textContent: t.say }), t.did?.map(x => changeLine(x, () => this.draw())),
                t.ask && el('div', { className: 'dm-do' }, el('span', { textContent: `Put away ${t.ask.length} memories? You can bring them back.` }), button('Yes, put them away', 'Put them all away', () => this.act(s, () => memory.forget(t.ask), `📔 let go of ${t.ask.length} memories`), 'dm-main'), button('Keep them', 'Change nothing', () => { s.talk = null; this.draw(); }))));
        }
        async tell(s, text, card, user) {
            if (s.busy) return;
            if (looksSecret(text)) { s.talk = { say: 'That looks like a password or key, so I left it out.' }; return this.draw(); }
            s.busy = 'tell'; s.talk = null; this.draw();
            const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('it took too long.')), 45000);
            try {
                const r = await memory.tell(text, { layer: user ? 'user' : card?.avatar === memory.currentCard()?.avatar ? 'story' : 'her', card, signal: stop.signal });
                if (r.ask === 'all') r.ask = user ? await memory.listUser() : await memory.listHer(card);
                s.talk = r.ask?.length || r.did.length || r.say ? { say: r.ask?.length || r.did.length ? '' : r.say, did: r.did, ask: r.ask?.length ? r.ask : null } : { say: "I didn't change anything. Try naming the thing, like: forget the coffee thing." };
                s.draft = '';
            } catch (e) { s.talk = { say: `Nothing changed: ${reason(e)}` }; } finally { clearTimeout(timer); s.busy = null; }
            this.draw();
        }
        async write(s, text, card, user) {
            if (looksSecret(text)) { s.talk = { say: 'That looks like a password or key, so I left it out.' }; return this.draw(); }
            await this.act(s, async () => { const r = await memory.keep({ layer: user ? 'user' : card.avatar === memory.currentCard()?.avatar ? 'story' : 'her', kind: user ? 'fact' : 'moment', text }, card); if (!r) throw new Error('she knows that one already.'); s.draft = ''; return [r.op]; }, `📔 noted: ${text}`);
        }
        async act(s, fn, t) {
            try { const ops = (await fn()).filter(Boolean); s.talk = { did: [{ t, ops }] }; } catch (e) { s.talk = { say: `Nothing changed: ${reason(e)}` }; }
            s.editing = null;
            memory.changed();
        }
        async readOlder(s) {
            if (s.busy === 'older') return s.stop.abort(new Error('you stopped it.'));
            if (s.busy) return;
            s.busy = 'older'; s.stop = new AbortController();
            try {
                const did = await memory.readOlder((p, all, k) => { s.progress = `📖 Reading ${p + 1} of ${all}, ${k} kept so far. Tap to stop`; this.draw(); }, s.stop.signal);
                s.talk = did.length ? { did } : { say: 'Done. Nothing in there was big enough to keep.' };
            } catch (e) { s.talk = { say: `I stopped reading: ${reason(e)}` }; } finally { s.busy = null; }
            this.draw();
        }
        row(m, s, card) {
            const [emoji, label] = KINDS[m.kind], key = `${m.book}|${m.uid}`, short = m.text.length > 60 ? `${m.text.slice(0, 57)}...` : m.text;
            if (s.editing === key) {
                const box = el('textarea', { value: s.editText ?? m.text, rows: 2, maxLength: 220, ariaLabel: 'Memory text', oninput: () => { s.editText = box.value; } });
                box.dataset.keep = 'edit';
                const ok = () => { const t = clean(box.value, 220); if (t) this.act(s, async () => [await memory.editEntry(m, e => memory.write(e, t))], `📔 changed: ${t}`); };
                box.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ok(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); s.editing = null; this.draw(); } };
                setTimeout(() => box.isConnected && box.focus());
                return el('li', { className: 'editing' }, box, el('div', { className: 'dm-do' }, button('Save', 'Save this memory', ok, 'dm-main'), button('Never mind', 'Keep the old text', () => { s.editing = null; this.draw(); })));
            }
            const layers = el('div', { className: 'dm-layers', role: 'group', ariaLabel: 'Who knows it' }, Object.entries(LAYERS).map(([id, [e, name, hint]]) => {
                const on = m.layer === id && m.here, b = button(e, on ? `${name}: ${hint}` : `Move to "${name}": ${hint}`, () => !on && this.act(s, () => memory.move(m, id, card), `📔 moved to ${name.toLowerCase()}: ${short}`), on ? 'on' : '');
                b.setAttribute('aria-pressed', on);
                b.disabled = id === 'story' && card?.avatar !== memory.currentCard()?.avatar;
                return b;
            }));
            return el('li', { className: m.pin ? 'pinned' : '' }, el('span', { className: 'dm-kind', textContent: emoji, title: label }),
                el('div', { className: 'dm-text' }, el('p', { textContent: m.text }), el('small', { textContent: [label, when(m.at), m.pin && 'always in mind', memory.isOnHerMind(m) && 'on her mind now'].filter(Boolean).join(' · ') })),
                layers, el('div', { className: 'dm-do' },
                    button('📍', m.pin ? 'Unpin' : 'Pin, so she always has it in mind', () => this.act(s, async () => [await memory.editEntry(m, e => memory.write(e, e.content, { pin: !m.pin, kind: m.kind, big: m.big }))], `📔 ${m.pin ? 'unpinned' : 'pinned'}: ${short}`), m.pin ? 'on' : ''),
                    button('✏️', 'Edit', () => { s.editing = key; s.editText = null; this.draw(); }),
                    button('🗑️', 'Put away', () => this.act(s, () => memory.forget([m]), `📔 put away: ${short}`))));
        }
    }
    if (!customElements.get('duet-memory')) customElements.define('duet-memory', DuetMemory);

    let dialog = null;
    function open(layer = 'user', avatar = '') {
        if (!dialog) {
            dialog = el('dialog', { id: 'duet-memory-window' });
            dialog.setAttribute('aria-labelledby', 'dm-title');
            const view = el('duet-memory'), tabs = el('nav', { className: 'dm-tabs' }), pick = el('select', { ariaLabel: 'Which girl', onchange: () => show('her', pick.value) });
            const show = dialog.show2 = (layer, avatar) => {
                const card = ctx().characters.find(c => c.avatar === avatar) ?? memory.currentCard(), tab = (id, text) => { const b = button(text, text, () => show(id, avatar), layer === id ? 'on' : ''); b.setAttribute('aria-pressed', layer === id); return b; };
                pick.replaceChildren(...[...ctx().characters].sort((x, y) => x.name.localeCompare(y.name)).map(x => new Option(x.name, x.avatar, false, x.avatar === card?.avatar)));
                pick.hidden = layer === 'user' || !ctx().characters.length;
                tabs.replaceChildren(tab('user', `🧠 About ${ctx().name1}`), tab('her', `💗 ${card?.name ?? 'Her'}`), pick);
                view.setAttribute('avatar', card?.avatar ?? '');
                view.setAttribute('layer', layer);
            };
            dialog.append(el('header', {}, el('h2', { id: 'dm-title', textContent: '📔 What your girls remember' }), button('✕', 'Close', () => dialog.close(), 'dm-x')), tabs, view);
            dialog.addEventListener('keydown', e => e.stopPropagation());
            dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
        }
        dialog.show2(layer, avatar);
        if (!dialog.isConnected) document.body.append(dialog);
        if (!dialog.open) dialog.showModal();
    }
    return { open, changeLine };
}
