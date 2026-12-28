// 0.7.0 checks in a real browser: one steady picture, stepping aside, dragging, Cast folders, Library colours, You two.
// Usage: node test/standin/comfort.js     (needs what smoke.js needs; screenshots go to $SHOTS)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const out = process.env.SHOTS || path.join(require('os').tmpdir(), 'duet-stage-standin');
fs.mkdirSync(out, { recursive: true });
const PORT = 8790;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) console.log('      ' + JSON.stringify(detail)); };
(async () => {
    const server = spawn('node', [path.join(__dirname, 'server.mjs'), path.join(__dirname, '..', '..'), String(PORT)], { stdio: 'ignore' });
    await sleep(700);
    const browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 3000, height: 885 } })).newPage();
    const open = async (query, w = 3000, h = 885) => {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(`http://127.0.0.1:${PORT}/?fresh=1&${query}`, { waitUntil: 'load' });
        await page.waitForFunction(() => !!window.DuetStage && !!document.querySelector('#duet-fig-r :is(img, video)'), null, { timeout: 15000 });
        await sleep(900);
    };
    const her = () => page.evaluate(() => { const f = document.getElementById('duet-fig-r'); const r = f.getBoundingClientRect(); const i = f.querySelector('.dv-stand :is(img, video):not(.is-leaving)'); return { l: r.left, r: r.right, mid: r.left + r.width / 2, imgH: i.offsetHeight, turned: f.classList.contains('is-turned'), behind: f.classList.contains('is-behind'), src: i.getAttribute('src'), n: f.querySelectorAll('img').length }; });
    const over = (sel) => page.evaluate((s) => { const i = document.querySelector('#duet-fig-r .dv-stand :is(img, video):not(.is-leaving)'); const q = i.getBoundingClientRect(); const w = Math.min(q.width, q.height * (i.naturalWidth || i.videoWidth) / (i.naturalHeight || i.videoHeight)); const m = q.left + q.width / 2; const a = { left: m - w / 2 + 12, right: m + w / 2 - 12 }; const b = document.querySelector(s).getBoundingClientRect(); return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)); }, sel);
    try {
        await open('idle=1&boxed=1&hearts=1&cast=1');
        await page.screenshot({ path: path.join(out, 'stage-shut.png') });
        // one steady picture
        await page.evaluate(() => { window.one = document.querySelector('#duet-fig-r img'); });
        await page.evaluate(async () => { for (let i = 0; i < 12; i++) { await mock.eventSource.emit(mock.eventTypes.MESSAGE_UPDATED, 1); await new Promise((r) => setTimeout(r, 90)); } });
        check('twelve events in a row leave the very same picture up', await page.evaluate(() => window.one.isConnected && document.querySelectorAll('#duet-fig-r img').length === 1));
        const h0 = (await her()).imgH;
        await page.evaluate(() => { const i = document.getElementById('expression-image'); i.className = 'expression'; i.dataset.expression = 'amusement'; i.setAttribute('src', '/characters/bambi/amusement-boxed.png'); });
        await sleep(1100);
        const calm = await her();
        check('a boxed mood picture is swapped for the clean one of the same mood, without waiting for a click', /amusement\.png/.test(calm.src) && calm.n === 1, calm);
        check('her size stays the same across pictures', Math.abs(calm.imgH - h0) <= 2, { h0, now: calm.imgH });
        const midOf = () => page.evaluate(() => { const q = document.querySelector('#duet-fig-r .dv-stand :is(img, video)').getBoundingClientRect(); const f = document.getElementById('duet-fig-r').getBoundingClientRect(); return Math.round(q.left + q.width / 2 - f.left - f.width / 2); });
        const sway = await midOf();
        await page.click('#duet-calm'); await sleep(300);
        const still = await midOf();
        await page.click('#duet-calm'); await sleep(300);
        check('Calm on or off, she stays in the middle of her spot', Math.abs(sway) <= 8 && Math.abs(still) <= 2, { sway, still });
        // stepping aside
        const shut = await her();
        await page.click('#duet-nav [data-nav="library"]'); await sleep(1100);
        const aside = await her();
        check('a menu opens: she moves out of its way and turns', aside.mid < shut.mid && aside.turned && await over('#duet-drawer') < 2 && await over('#duet-composer') < 2, { shut, aside, over: await over('#duet-drawer') });
        await page.screenshot({ path: path.join(out, 'library.png') });
        // library
        const lib = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.dv-feel')].map((x) => x.textContent), tiles: document.querySelectorAll('.dv-shelf').length, colors: new Set([...document.querySelectorAll('.dv-shelf')].map((x) => x.style.getPropertyValue('--k'))).size, del: document.querySelectorAll('.dv-del').length }));
        check('the Library is grouped by feeling, one colour each, with Delete tucked away', lib.tiles === 10 && lib.colors >= 4 && lib.del === 0, lib);
        await page.click('.dv-feel[data-feel="mad"]'); await sleep(200);
        await page.click('.dv-shelf button'); await sleep(900);
        check('a tap makes her wear that picture', /anger/.test((await her()).src));
        await page.click('[data-act="lib-follow"]'); await sleep(900);
        check('Follow her mood puts her back', /amusement|\.gif/.test((await her()).src));
        await page.click('[data-act="lib-edit"]'); await sleep(200);
        const dels = () => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /sprites\/delete/.test(e.name)).length);
        await page.click('.dv-del'); await sleep(200);
        const first = await dels();
        check('one tap on Delete only asks', first === 0 && await page.evaluate(() => /for good/.test(document.querySelector('.dv-del.is-sure')?.textContent || '')), first);
        await page.keyboard.press('Escape'); await sleep(900);
        const back = await her();
        check('the menu closes: she walks back and faces front', Math.abs(back.mid - shut.mid) < 3 && !back.turned, { back, shut });
        // drag her
        const y = 600;
        await page.mouse.move(back.mid, y); await page.mouse.down(); await page.mouse.move(back.mid + 200, y, { steps: 6 }); await page.mouse.up(); await sleep(300);
        const moved = await her();
        check('she can be dragged, and it is remembered', Math.abs(moved.mid - back.mid - 200) < 6 && await page.evaluate(() => typeof mock.state.extensionSettings['st-duet-stage'].stand.x === 'number'), { back, moved });
        await page.click('[data-stand="flip"]'); await sleep(200);
        check('the flip button turns her', (await her()).turned);
        await page.click('[data-stand="home"]'); await sleep(900);
        check('↺ puts her back', Math.abs((await her()).mid - shut.mid) < 3 && !(await her()).turned);
        // you two
        check('the relationship is guessed from the bars', await page.evaluate(() => /Crushing/.test(document.querySelector('.dv-rel-now').textContent) && /guess/.test(document.querySelector('.dv-rel-now').textContent)));
        await page.click('.dv-rel-now'); await sleep(200);
        await page.screenshot({ path: path.join(out, 'you-two.png') });
        await page.click('[data-rel="dating"]'); await sleep(200);
        const rel = await page.evaluate(() => ({ meta: mock.state.chatMetadata.duet_scene.rel, text: document.querySelector('.dv-rel').textContent, prompt: calls.filter((c) => c[0] === 'setExtensionPrompt' && c[1] === 'st-duet-stage-rel').pop()[2] }));
        check('a tap sets it, she is told, and the guess is offered beside it', rel.meta.id === 'dating' && rel.meta.by === 'you' && /are dating/.test(rel.prompt) && /I'd guess/.test(rel.text), rel);
        await page.click('.dv-rel-now'); await sleep(150); await page.click('[data-act="rel-auto"]'); await sleep(200);
        check('Guess for me hands it back and takes the note out of her prompt', await page.evaluate(() => !mock.state.chatMetadata.duet_scene.rel.by && calls.filter((c) => c[1] === 'st-duet-stage-rel').pop()[2] === ''));
        // cast folders
        await page.click('#duet-nav [data-nav="cast"]'); await sleep(600);
        await page.screenshot({ path: path.join(out, 'cast.png') });
        await page.dragAndDrop('[data-cast="c4.png"]', '[data-cast="c3.png"]'); await sleep(400);
        const made = await page.evaluate(() => ({ tag: mock.state.tags[1], map: mock.state.tagMap, name: document.getElementById('duet-folder-name')?.value, focus: document.activeElement.id }));
        check('dropping one on another makes a SillyTavern folder with both, ready to name', made.tag?.folder_type === 'CLOSED' && made.map['c3.png'].includes(made.tag.id) && made.map['c4.png'].includes(made.tag.id) && made.focus === 'duet-folder-name', made);
        await page.fill('#duet-folder-name', 'Sleepy girls'); await page.keyboard.press('Tab'); await sleep(200);
        await page.click('.dv-dot[data-color="#7dd3fc"]'); await page.click('[data-act="folder-cover"][data-avatar="c4.png"]'); await sleep(200);
        const styled = await page.evaluate(() => ({ t: mock.state.tags[1], cover: mock.state.extensionSettings['st-duet-stage'].castFolders.covers[mock.state.tags[1].id] }));
        check('name, colour and cover stick', styled.t.name === 'Sleepy girls' && styled.t.color === '#7dd3fc' && styled.cover === 'c4.png', styled);
        await page.screenshot({ path: path.join(out, 'folder-open.png') });
        await page.dragAndDrop('[data-cast="c3.png"]', '[data-drop="out"]'); await sleep(200);
        await page.click('[data-act="folder-close"]'); await sleep(200);
        await page.dragAndDrop('[data-cast="valerie.png"]', '[data-folder]'); await sleep(200);
        check('drag onto ← All takes one out; drag onto a folder puts one in', await page.evaluate(() => { const id = mock.state.tags[1].id; return !mock.state.tagMap['c3.png'].includes(id) && mock.state.tagMap['valerie.png'].includes(id); }));
        await page.click('[data-act="folder-idea"]'); await sleep(300); await page.click('[data-act="folder-close"]'); await sleep(300);
        const grid = await page.evaluate(() => ({ folders: [...document.querySelectorAll('.dv-folder')].map((x) => x.textContent), bambiKeepsTag: mock.state.tagMap['bambi.png'].join() === 't1' }));
        check('one tap folders up everyone who shares a name', grid.folders.length === 2 && grid.folders.some((f) => /Mira/.test(f) && /3/.test(f)) && grid.bambiKeepsTag, grid);
        await page.screenshot({ path: path.join(out, 'cast-folders.png') });
        await page.click('.dv-folder:nth-of-type(1) button'); await page.click('[data-act="folder-unfold"]'); await sleep(150);
        const asks = await page.evaluate(() => mock.state.tags.length); await page.click('[data-act="folder-unfold"]'); await sleep(200);
        check('Unfold asks first, then keeps every character', asks === 3 && await page.evaluate(() => mock.state.tags.length === 2 && mock.state.characters.length === 8));
        await page.click('[data-act="cast-side"][data-side="l"]'); await sleep(300);
        check('nameless personas say so and come last', await page.evaluate(() => { const b = [...document.querySelectorAll('[data-act="pick-persona"] b')].map((x) => x.textContent); return b[0] === 'Del' && b[1] === 'No name yet'; }));
        // the chat box buttons from Duet Staging (0.7.1)
        await page.addInitScript(() => {
            window.said = [];
            Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel() { window.said.push('stop'); }, speak(u) { window.said.push(u.text); }, getVoices: () => [{ name: 'Microsoft Aria Online (Natural)', lang: 'en-US' }, { name: 'Robot', lang: 'de-DE' }] } });
            window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
        });
        await open('idle=1&boxed=1&hearts=1', 1600, 870);
        const box = () => page.evaluate(() => { const v = (n) => !!n && n.offsetParent !== null; const c = document.getElementById('duet-composer'); const r = c.getBoundingClientRect(); return { names: [...c.querySelectorAll('.dv-row button, .dv-row select, .dv-bar button')].filter(v).map((n) => n.getAttribute('aria-label') || n.textContent.trim()), spill: [...c.querySelectorAll('.dv-row > *, .dv-row button, .dv-bar > *')].filter(v).filter((n) => { const q = n.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1; }).length }; });
        await page.click('#duet-tools-btn'); await sleep(200);
        const seen = await box();
        check('⋯ opens the tools; nothing is there twice and nothing spills out of the box', ['Her pictures', 'Background', 'Voice', 'Look', 'Short chat', 'Tuck the chat away', 'Info panel', 'Token meter'].every((n) => seen.names.filter((x) => x === n).length === 1) && new Set(seen.names).size === seen.names.length && !seen.spill, seen);
        await page.screenshot({ path: path.join(out, 'box-tools.png') });
        await page.click('[data-pop="bg"]'); await page.waitForSelector('.dv-pic.wide[data-file="night sky.jpg"]');
        await page.click('.dv-pic.wide[data-file="night sky.jpg"]'); await sleep(500);
        check('Background puts the picked one behind her', await page.evaluate(() => { const b = document.getElementById('duet-bg'); return /night%20sky/.test(b.style.backgroundImage) && Number(b.style.opacity) > 0.1; }));
        await page.screenshot({ path: path.join(out, 'box-bg.png') });
        await page.click('.dv-pic.wide[data-file=""]'); await page.keyboard.press('Escape');
        check('None takes it off, and Escape closes the pop-up', await page.evaluate(() => document.getElementById('duet-bg').style.opacity === '0' && document.getElementById('duet-pop').hidden));
        await page.click('[data-pop="voice"]'); await page.click('[data-act="voice-say"]');
        check('Voice reads her last line, without the mood tag', await page.evaluate(() => /^Aww, come sit with me then/.test(window.said.filter((x) => x !== 'stop')[0]) && document.querySelector('[data-box="voice"]').value.includes('Aria')), await page.evaluate(() => window.said));
        await page.click('[data-box="auto"]');
        await page.evaluate(() => { window.said.length = 0; });
        await page.fill('#duet-ta', 'Sitting down now.'); await page.click('#duet-send'); await sleep(2600);
        check('with "Read every new line" on, her reply is read exactly once', await page.evaluate(() => window.said.filter((x) => x !== 'stop').join('|') === 'Mmm, that is exactly what I hoped you would say.'), await page.evaluate(() => window.said));
        await page.click('[data-pop="look"]'); await page.click('[data-k="clear"]');
        await page.evaluate(() => { const i = document.querySelector('[data-box="text"]'); i.value = '1.3'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
        check('Look changes the bubbles and the text size', await page.evaluate(() => document.getElementById('duet-scene').dataset.bubbles === 'clear' && parseFloat(getComputedStyle(document.querySelector('.dv-turn .body')).fontSize) > 18));
        await page.click('[data-k="glass"]'); await page.click('#duet-count');
        check('the token meter opens its breakdown', await page.evaluate(() => document.querySelectorAll('.dv-size').length === 3 && /of 8\.2k/.test(document.getElementById('duet-pop').textContent)), await page.evaluate(() => document.getElementById('duet-pop').textContent));
        await page.click('#duet-log', { position: { x: 5, y: 60 } });
        check('a click elsewhere closes the pop-up', await page.evaluate(() => document.getElementById('duet-pop').hidden));
        const tall = await page.evaluate(() => document.getElementById('duet-log').getBoundingClientRect().height);
        await page.click('#duet-short-btn'); await sleep(200);
        check('◱ makes the chat short', await page.evaluate((t) => document.getElementById('duet-log').getBoundingClientRect().height < t * 0.75, tall));
        await page.click('#duet-short-btn');
        await page.click('[aria-label="Tuck the chat away"]'); await sleep(200);
        const tucked = await page.evaluate(() => ({ log: document.getElementById('duet-log').offsetParent === null, h: document.getElementById('duet-composer').offsetHeight, line: document.querySelector('#duet-untuck span').textContent }));
        await page.click('#duet-untuck'); await sleep(200);
        check('▾ tucks the chat into one small bar, and a tap brings it back', tucked.log && tucked.h < 90 && /exactly what I hoped/.test(tucked.line) && await page.evaluate(() => document.getElementById('duet-log').offsetParent !== null && document.getElementById('duet-ta').offsetParent !== null), tucked);
        await page.click('#duet-info-btn'); await sleep(300);
        const noInfo = await page.evaluate(() => ({ hid: document.getElementById('duet-game').hidden, left: document.getElementById('duet-composer').getBoundingClientRect().left }));
        await page.click('#duet-info-btn'); await sleep(300);
        check('the info button hides the panel, gives its room to the chat, and brings it back', noInfo.hid && await page.evaluate((l) => !document.getElementById('duet-game').hidden && document.getElementById('duet-composer').getBoundingClientRect().left > l + 100, noInfo.left), noInfo);
        await page.click('[data-pop="idle"]'); await page.waitForSelector('[data-path*="hair-sway"]');
        await page.click('.is-keep[data-path*="hair-sway"]'); await sleep(900);
        const posed = (await her()).src;
        await page.click('.is-keep[data-path=""]'); await sleep(300); await page.keyboard.press('Escape');
        check('📌 in Her moves keeps the one you pick', /hair-sway/.test(posed), posed);
        // her idle loop (0.9.0)
        {
            const set = (o) => page.evaluate((x) => Object.assign(window.mock.state.extensionSettings['st-duet-stage'].box.loop, x), o);
            const src = async () => (await her()).src;
            await set({ stay: 4, pace: 'quick' });
            const say = (mes) => page.evaluate(async (t) => { const c = window.mock.state.chat; c.push({ name: 'Bambi', is_user: false, mes: t, swipes: [t], swipe_id: 0 }); await window.mock.eventSource.emit(window.mock.eventTypes.MESSAGE_UPDATED, c.length - 1); }, mes);
            await say('[happy] Hi you!'); await sleep(900);
            const felt = await src();
            const seen = new Set();
            for (let i = 0; i < 30; i++) { await sleep(1000); if (i > 5) seen.add(await src()); }
            check('her line shows its own moving clip first', /joy-happy-breath/.test(felt), felt);
            check('then she goes back to her loop by herself and changes clip in it', seen.size >= 2 && [...seen].every((x) => /\.(gif|webm)/.test(x)), [...seen]);
            await set({ stay: 30 });
            const before = await src();
            const spot = await page.evaluate(() => { const r = document.querySelector('#duet-fig-r .dv-stand :is(img, video):not(.is-leaving)').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
            await page.mouse.click(...spot); await sleep(900);
            const tapped = await src();
            check('a tap on her plays another clip', tapped !== before && /\.(gif|webm)/.test(tapped), { before, tapped });
            await page.click('[data-pop="idle"]'); await page.waitForSelector('[data-act="loop-pace"]');
            await page.screenshot({ path: path.join(out, 'idle-pop.png') });
            const l = await page.evaluate(() => { const p = document.querySelector('#duet-pop'); return { w: p.scrollWidth <= p.clientWidth + 1, mix: p.querySelectorAll('.dv-mix').length }; });
            check('Idle pose holds the loop settings, and each clip has its own tick', l.w && l.mix >= 2, l);
            await page.click('[data-act="loop-move"][data-k="float"]'); await sleep(200);
            const moved = await page.evaluate(() => getComputedStyle(document.querySelector('#duet-fig-r .dv-stand')).animationName);
            check('How she moves changes at once', moved === 'dv-float', moved);
            // Red's own case: Calm on, a feeling without a clip of its own, a glow from her Custom CSS
            await page.keyboard.press('Escape'); await page.click('#duet-calm'); await set({ stay: 14, pace: 'quick' });
            const face = (l, src) => page.evaluate(([a, b]) => { const i = document.getElementById('expression-image'); i.className = 'expression'; i.dataset.expression = a; i.setAttribute('src', b); }, [l, src]);
            await face('anger', '/characters/bambi/anger.png'); await sleep(1200);
            const mad = await src();
            const calmSeen = new Set();
            for (let i = 0; i < 14; i++) { await sleep(1000); if (i > 5) calmSeen.add(await src()); }
            check('an expression without a clip is a quick look, and then she moves again, with Calm on too', /anger\.png/.test(mad) && calmSeen.size === 1 && /\.(gif|webm)/.test([...calmSeen][0]), { mad, calm: [...calmSeen] });
            await face('love', '/characters/bambi/love.png'); await sleep(1200);
            check('a feeling whose picture is still borrows a moving clip with the same mood', /desire-flirty-cycle\.gif/.test(await src()), await src());
            await page.click('#duet-calm'); await page.click('[data-pop="idle"]'); await page.waitForSelector('.dv-picwrap');
            check('the picker offers moving idles only', await page.evaluate(() => [...document.querySelectorAll('.dv-picwrap .dv-pic')].every((b) => /\.(gif|webm)$/.test(b.dataset.path))));
            // Her moves (0.9.1): names, her gallery videos, play now, the sign
            const mv = await page.evaluate(() => ({ names: [...document.querySelectorAll('#duet-pop .dv-picname')].map((e) => e.textContent), films: document.querySelectorAll('#duet-pop .dv-pic video').length, now: document.querySelector('#duet-pop .dv-now').textContent }));
            check('Her moves names every clip and adds the gallery video she did not have yet', mv.names.includes('Hair sway') && mv.names.includes('Spin') && mv.films === 1 && /Moving/.test(mv.now), mv);
            await page.click('#duet-pop [data-act="move-play"][data-path$=".webm"]'); await sleep(1200);
            const film = await page.evaluate(() => { const v = document.querySelector('#duet-fig-r .dv-stand video:not(.is-leaving)'); return { on: !!v && !v.paused && v.muted && v.loop, sign: document.getElementById('duet-sign').textContent }; });
            const t0 = await page.evaluate(() => document.querySelector('#duet-fig-r .dv-stand video').currentTime); await sleep(350);
            const t1 = await page.evaluate(() => document.querySelector('#duet-fig-r .dv-stand video').currentTime);
            check('a video loop plays on the stage when you tap it, and the sign says so', film.on && t0 !== t1 && /Moving · Spin/.test(film.sign), { ...film, t0, t1 });
            await page.evaluate(() => { document.getElementById('duet-pop').scrollTop = 0; });
            await page.click('#duet-game [data-act="meter"][data-k="trust"]', { noWaitAfter: true }); await sleep(200);
            const mean = await page.evaluate(() => { const b = document.querySelector('#duet-game .dv-meter.is-open'); return { k: b?.dataset.bar, t: b?.textContent || '', w: b ? b.scrollWidth <= b.clientWidth + 1 : false }; });
            check('a tap on a bar says what it does and what moves it', mean.k === 'trust' && /Low.*Middle.*High.*Goes up.*Goes down/s.test(mean.t) && mean.w, mean);
            if (!await page.evaluate(() => !!document.querySelector('#duet-pop .dv-now'))) { await page.click('[data-pop="idle"]'); await page.waitForSelector('.dv-picwrap'); }
            await page.mouse.move(5, 5); await sleep(400);
            await page.screenshot({ path: path.join(out, 'her-moves.png') });
            await page.click('#duet-pop [data-act="loop-out"]'); await sleep(200);
            const outN = await page.evaluate(() => Object.values(window.mock.state.extensionSettings['st-duet-stage'].box.loop.out).flat().length);
            check('a clip can be left out of the loop', outN === 1, outN);
            await page.keyboard.press('Escape'); await sleep(200);
            // her clips were moved away while the stage was open
            await page.route(/\/characters\/bambi\/.*\.gif|\/user\/images\//, (r) => r.abort());
            await set({ stay: 4, pace: 'quick' }); await page.evaluate(() => window.mock.eventSource.emit(window.mock.eventTypes.CHAT_CHANGED));
            await say('[flirty] Mm.'); await sleep(7000);
            const gone = await page.evaluate(() => { const f = document.getElementById('duet-fig-r'); const i = f.querySelector('.dv-stand :is(img, video):not(.is-leaving)'); return { src: f.dataset.pic, up: !!i && (i.naturalWidth || i.videoWidth) > 0, empty: f.classList.contains('is-empty') }; });
            check('clips that were moved away leave her on a still, never on an empty stage', gone.up && !gone.empty, gone);
            await page.unroute(/\/characters\/bambi\/.*\.gif|\/user\/images\//);
        }
        for (const w of [3000, 1366, 1100, 700, 390]) {
            await page.setViewportSize({ width: w, height: 800 }); await sleep(400);
            const fit = await box();
            check(`${w} wide: every button stays inside the box`, !fit.spill && fit.names.includes('Send'), fit);
            await page.screenshot({ path: path.join(out, `box-${w}.png`) });
        }
        // windows, with the docks and the Custom CSS from Del's own SillyTavern (0.7.2)
        const docks = () => page.evaluate(() => {
            const css = document.createElement('style');
            css.textContent = `.stcc-dock{position:fixed;top:46px;bottom:0;z-index:3000;width:300px;display:flex;flex-direction:column;background:#14161d}.stcc-dock-left{left:0}.stcc-dock-right{right:0}
              #ssp-info{position:fixed;left:0;top:52px;width:300px;height:600px;z-index:2990;background:#241;display:flex}#ssp-info.ssp-collapsed{display:none}
              body.st-duet-vn.ssp-info-open #duet-vn{left:300px!important;width:calc(100vw - 300px)!important}
              body.st-duet-vn #duet-stow-tab{right:330px!important;left:auto!important}
              body.st-duet-vn.stcc-right-open #duet-drawer{right:300px!important}
              #duet-side-panel.stcc-on > *:not(.duet-sp-resize):not(#stcc-tabs):not(#stcc-pane):not(#stcc-stage):not(.stcc-sa-head){display:none!important}#stcc-tabs{display:flex}#duet-side-panel.stcc-on{display:flex!important}`;
            document.head.append(css);
            for (const side of ['left', 'right']) {
                const el = document.createElement('aside');
                el.id = `stcc-dock-${side}`; el.className = `stcc-dock stcc-dock-${side}`; el.style.width = side === 'left' ? '300px' : '831px';
                el.innerHTML = '<header style="display:flex;justify-content:space-between;padding:8px"><b>dock</b><button class="stcc-x" title="Close">×</button></header>';
                document.body.append(el);
                el.querySelector('.stcc-x').onclick = () => { el.hidden = true; document.body.classList.remove(`stcc-${side}-open`); };
                document.body.classList.add(`stcc-${side}-open`);
            }
            const n = document.createElement('aside'); n.id = 'ssp-info'; n.innerHTML = '<button class="ssp-info-toggle" style="width:28px;height:28px">x</button>'; document.body.append(n); document.body.classList.add('ssp-info-open');
            n.firstChild.onclick = () => { n.classList.toggle('ssp-collapsed'); document.body.classList.remove('ssp-info-open'); };
        });
        /* the middle of the button is really the button */
        const reach = (sel) => page.evaluate((s) => { const b = document.querySelector(s); if (!b) return 'missing'; const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b === t || b.contains(t) ? 'ok' : `under ${t?.closest('[id]')?.id || t?.tagName || 'nothing'}`; }, sel);
        const gone = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !e || getComputedStyle(e).display === 'none' || e.hidden; }, sel);
        const X = { '#duet-drawer': '#duet-drawer [data-act="close-drawer"]', '#stcc-dock-right': '#stcc-dock-right .stcc-x', '#stcc-dock-left': '#stcc-dock-left .stcc-x', '#ssp-info': '#ssp-info .ssp-info-toggle' };
        for (const [w, h] of [[2814, 885], [1600, 870]]) {
            await open('idle=1&hearts=1', w, h); await docks(); await sleep(600);
            await page.evaluate(() => document.querySelector('#duet-nav [data-nav="library"]').click()); await sleep(700);
            await page.screenshot({ path: path.join(out, `windows-${w}.png`) });
            const saw = {};
            for (const win of Object.keys(X)) { saw[win] = await reach(X[win]); if (saw[win] !== 'ok') continue; await page.click(X[win]); await sleep(450); saw[win] = await gone(win) ? 'closed' : 'stayed'; }
            check(`${w} wide, everything open at once: every ✕ can be reached and closes its window`, Object.values(saw).every((v) => v === 'closed'), saw);
            check(`${w} wide: the stage takes the whole width back`, await page.evaluate(() => document.getElementById('duet-vn').getBoundingClientRect().left === 0));
        }
        await open('idle=1&hearts=1', 2814, 885); await docks(); await page.click('#duet-nav [data-nav="cast"]'); await sleep(600);
        await page.click('#duet-ta');
        const esc = [];
        for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await sleep(350); esc.push((await Promise.all(Object.keys(X).map(gone))).filter(Boolean).length); }
        check('Esc closes one window at a time, the top one first', esc.join() === '1,2,3,4', esc);
        await page.evaluate(() => { const p = document.getElementById('duet-side-panel'); const t = document.createElement('div'); t.id = 'stcc-tabs'; t.innerHTML = '<button>Card creator</button>'; const st = document.createElement('div'); st.id = 'stcc-stage'; st.style.cssText = 'flex:none;height:120px'; p.append(st, t); p.classList.add('stcc-on', 'stcc-wide'); p.style.zIndex = 9400; window.DuetStage.toggleSidePanel?.(); if (!p.classList.contains('open')) document.querySelector('[data-duet-menu]')?.click(); });
        await sleep(700);
        if (await page.evaluate(() => document.getElementById('duet-side-panel').classList.contains('open'))) {
            const r = await reach('.duet-sp-x'); await page.click('.duet-sp-x'); await sleep(400);
            check('the Card creator window has a ✕ that closes it', r === 'ok' && await gone('#duet-side-panel'), r);
        } else check('the side panel opened for the test', false);
        // reading back
        await open('idle=1&hearts=1', 1600, 870);
        await page.evaluate(async () => { const c = mock.state.chat; for (let i = 0; i < 300; i++) c.push({ name: i % 2 ? 'Bambi' : 'Del', is_user: !(i % 2), mes: `Line number ${i}. A little more text so it takes some room.`, extra: {} }); await mock.eventSource.emit(mock.eventTypes.CHAT_CHANGED); }); await sleep(700);
        const at = () => page.evaluate(() => { const l = document.getElementById('duet-log'); return { top: Math.round(l.scrollTop), h: l.scrollHeight, end: l.scrollHeight - l.scrollTop - l.clientHeight, n: l.querySelectorAll('.dv-turn').length, down: !document.getElementById('duet-down').hidden }; });
        const end = await at();
        await page.setViewportSize({ width: 1366, height: 700 }); await sleep(900);
        const thin = await at();
        check('it stays at the newest line when the window changes size', thin.end < 4 && !thin.down, thin);
        await page.setViewportSize({ width: 1600, height: 870 }); await sleep(900);
        check('one endless word does not stretch the chat', await page.evaluate(async () => { mock.state.chat.push({ name: 'Bambi', is_user: false, mes: 'so' + 'o'.repeat(900), extra: {} }); await mock.eventSource.emit(mock.eventTypes.MESSAGE_RECEIVED, 302); await new Promise((r) => setTimeout(r, 400)); const l = document.getElementById('duet-log'); return l.scrollWidth <= l.clientWidth; }));
        await page.evaluate(() => mock.state.chat.pop());
        check('a long chat opens at the newest line', end.end < 4 && end.h > 3000 && !end.down, end);
        await page.mouse.move(700, 300); await page.mouse.wheel(0, -900); await sleep(300);
        const up = await at();
        check('the wheel scrolls up, and ↓ Newest shows', up.end > 600 && up.down, { end, up });
        const wasLine = await page.evaluate(() => { const l = document.getElementById('duet-log'); l.scrollTop = 50; return null; }); await sleep(300);
        const more = await at();
        check('older lines load as you near the top, without a jump', more.n > up.n && more.top > 600, { up, more, wasLine });
        for (let i = 0; i < 8; i++) { await page.evaluate(() => { document.getElementById('duet-log').scrollTop = 0; }); await sleep(120); }
        check('you can get back to the very first line', await page.evaluate(() => /longest day/.test(document.querySelector('#duet-log .dv-turn').textContent)), await at());
        await page.click('#duet-down'); await sleep(900);
        check('↓ Newest goes back down', (await at()).end < 160, await at());
        // you
        await open('idle=1&hearts=1', 2814, 885); await sleep(500);
        const you = await page.evaluate(() => { const f = document.getElementById('duet-fig-l'); const r = f.getBoundingClientRect(); const c = document.getElementById('duet-composer').getBoundingClientRect(); const g = document.getElementById('duet-game').getBoundingClientRect(); const i = f.querySelector('img'); return { w: r.width, ok: r.left >= g.right && r.right <= c.left, src: i?.getAttribute('src'), nw: i?.naturalWidth, card: document.querySelector('.dv-youcard').offsetParent !== null, cap: f.querySelector('figcaption').textContent }; });
        check('your own character stands between the info panel and the chat', you.w > 200 && you.ok && you.nw > 0 && /del\.png/.test(you.src) && !you.card, you);
        check('and she still has her side', await over('#duet-composer') < 2 && !(await her()).behind);
        await page.screenshot({ path: path.join(out, 'you-2814.png') });
        await page.setViewportSize({ width: 1366, height: 768 }); await sleep(900);
        check('in a smaller window you are a card in the info panel', await page.evaluate(() => document.querySelector('.dv-youcard').offsetParent !== null && document.getElementById('duet-fig-l').offsetParent === null));
        await page.screenshot({ path: path.join(out, 'you-1366.png') });
        // she types live, and the mechanics stay hidden (0.8.0)
        await open('idle=1&hearts=1', 1600, 870);
        const line = '[flirty] *She leans closer and smiles.* Come here, you. I missed talking with you today, and I have been thinking about your story ever since breakfast. ' + 'Then the evening went on and on. '.repeat(20);
        await page.evaluate(() => { window.seen = []; const body = () => document.querySelector('#duet-log .dv-turn.them[data-live] .body'); window.watch = setInterval(() => { const b = body(); if (b && b.closest('.is-typing')) seen.push(b.textContent); }, 16); });
        const reply = (text, type = 'normal') => page.evaluate(async ([t, kind]) => {
            const { chat } = mock.state; const es = mock.eventSource; const T = mock.eventTypes;
            await es.emit(T.GENERATION_STARTED, kind, {}, false);
            const m = { name: 'Bambi', is_user: false, mes: '', extra: {} }; chat.push(m);
            const words = t.split(/(?<= )/);
            for (let i = 0; i < words.length; i++) { m.mes += words[i]; if (i % 4 === 0) { await es.emit(T.STREAM_TOKEN_RECEIVED, m.mes); await new Promise((r) => setTimeout(r, 12)); } }
            await es.emit(T.MESSAGE_RECEIVED, chat.length - 1); await es.emit(T.GENERATION_ENDED, chat.length);
        }, [text, type]);
        await reply(line); await sleep(500);
        const mid = await page.evaluate(() => ({ typing: !!document.querySelector('.is-typing'), len: document.querySelector('.dv-turn[data-live] .body').textContent.length, em: !!document.querySelector('.dv-turn[data-live] .body em'), saved: mock.state.chat.at(-1).mes.length, n: mock.state.chat.length }));
        check('her reply is typed out while the saved message is already whole', mid.typing && mid.len < 400 && mid.saved > 700, mid);
        await page.screenshot({ path: path.join(out, 'typing.png') });
        const t0 = Date.now();
        await page.waitForFunction(() => !document.querySelector('.is-typing'), null, { timeout: 25000 });
        const typed = await page.evaluate(() => { clearInterval(window.watch); const s = window.seen; let back = 0; for (let i = 1; i < s.length; i++) if (s[i].length < s[i - 1].length) back++; return { back, frames: s.length, left: document.querySelectorAll('.dv-caret, .dv-yet').length, text: [...document.querySelectorAll('.dv-turn[data-live] .body')].map((b) => { const c = b.cloneNode(true); c.querySelectorAll('.dv-emo-in').forEach((e) => e.remove()); return c.textContent; })[0], mid: document.querySelectorAll('.dv-turn[data-live] .dv-emo-in').length, emo: document.querySelector('.dv-turn[data-live] .dv-emo')?.textContent || '', saved: mock.state.chat.at(-1).mes, saves: window.calls.filter((c) => c[0] === 'saveChat').length }; });
        check('she deletes and corrects on the way', typed.back >= 3, { back: typed.back, frames: typed.frames });
        check('the whole line is there at the end, nothing left over, and the saved text is untouched', typed.text.trim() === line.replace(/\*/g, '').trim() && typed.left === 0 && typed.saved === line, { text: typed.text.slice(0, 160), left: typed.left });
        check('emoji sit between her sentences too, on the stage only', typed.mid >= 2 && !/\p{Extended_Pictographic}/u.test(typed.saved), { mid: typed.mid });
        const hue = await page.evaluate(() => { const t = document.querySelector('.dv-turn[data-live] .body'); return [getComputedStyle(t).color, getComputedStyle(t.querySelector('em')).color]; });
        check('her actions have her own color', hue[0] !== hue[1], hue);
        await page.screenshot({ path: path.join(out, 'typed.png') });
        check('a long line is done within 15 seconds', Date.now() - t0 < 15000, Date.now() - t0);
        await reply('Another line that is long enough to still be typing when you tap it, honestly, it goes on for a bit. ' + line); await sleep(300);
        await page.click('.dv-turn.is-typing .bubble', { position: { x: 30, y: 30 } }); await sleep(100);
        check('a tap on the bubble shows it all', await page.evaluate(() => !document.querySelector('.is-typing') && document.querySelector('.dv-turn[data-live] .body').textContent.includes('Another line') && document.querySelector('.dv-turn[data-live] .body').textContent.length > 700));
        await reply('One more line for the stop button, and it also goes on for a while before it ends. ' + line); await sleep(200);
        await page.evaluate(() => mock.eventSource.emit(mock.eventTypes.GENERATION_STOPPED)); await sleep(100);
        check('Stop shows it all', await page.evaluate(() => !document.querySelector('.is-typing')));
        await page.click('#duet-tools-btn'); await page.click('[data-pop="look"]'); await page.click('[data-box="typeOn"]'); await page.click('[data-act="look-emoji"][data-k="none"]'); await page.keyboard.press('Escape');
        await reply('No show this time.'); await sleep(200);
        check('the switches under Look turn typing and emoji off', await page.evaluate(() => !document.querySelector('.is-typing') && !document.querySelector('.dv-emo') && /No show/.test(document.querySelector('.dv-turn[data-live] .body').textContent)));
        const sent = await page.evaluate(async () => { const d = { prompt: 'Story so far.\n<bst_inject_block>\n<BST_TRACKER_STATE>\n- Bambi: trust=50; desire=33; mood=Playful\n</BST_TRACKER_STATE>\n</bst_inject_block>\nBambi:' }; await mock.eventSource.emit(mock.eventTypes.GENERATE_AFTER_COMBINE_PROMPTS, d); const c = { chat: [{ role: 'system', content: d.prompt.replace('Story', 'x') }, { role: 'system', content: '<bst_inject_block>\n<BST_TRACKER_STATE>\n- Bambi: trust=95\n</BST_TRACKER_STATE>\n</bst_inject_block>' }] }; await mock.eventSource.emit(mock.eventTypes.CHAT_COMPLETION_PROMPT_READY, c); return [d.prompt, c.chat[1].content]; });
        check('numbers become feelings in both kinds of prompt', /^Story so far\./.test(sent[0]) && /Bambi:$/.test(sent[0]) && !/\d|bst|tracker/i.test(sent.join(' ')) && /starting to open up/.test(sent[0]) && /trusts them completely/.test(sent[1]), sent);
        // the working sign and auto-send (0.9.1)
        {
            await open('idle=1&hearts=1', 1600, 870);
            const pill = () => page.evaluate(() => [...document.querySelectorAll('#duet-work .dv-pill')].map((p) => `${p.dataset.state}: ${p.textContent}`).join(' | '));
            const mine = () => page.evaluate(() => mock.state.chat.filter((m) => m.is_user).length);
            check('no sign when nothing is going on', await pill() === '', await pill());
            await page.evaluate(() => { window.slowMs = 1500; });
            await page.fill('#duet-ta', 'Hi there.'); await page.click('#duet-send'); await sleep(120);
            const at1 = await pill();
            await page.screenshot({ path: path.join(out, 'work-thinking.png') });
            await sleep(1900);
            const at2 = await pill();
            await page.waitForFunction(() => !document.querySelector('.is-typing'), null, { timeout: 15000 }); await page.waitForFunction(() => !document.querySelector('#duet-work .dv-pill'), null, { timeout: 8000 });
            check('the sign goes from thinking to typing, then away', /^thinking: Got it\. Bambi is thinking/.test(at1) && /^typing: Bambi is typing/.test(at2), { at1, at2 });
            const n = await mine();
            await page.evaluate(() => { window.failNext = true; window.slowMs = 200; });
            await page.fill('#duet-ta', 'Are you there?'); await page.click('#duet-send'); await sleep(1600);
            const bad = await pill();
            await page.screenshot({ path: path.join(out, 'work-failed.png') });
            check('an answer that never came says so', /^failed: .*didn't work\. Tap to try again/.test(bad) && await page.inputValue('#duet-ta') === '', bad);
            await page.click('#duet-work [data-act="work"]'); await sleep(1200);
            const after = await page.evaluate(() => { const c = mock.state.chat; return { mine: c.filter((m) => m.is_user).length, hers: !c.at(-1).is_user }; });
            check('trying again gets her answer and does not send your line twice', after.mine === n + 1 && after.hers && !/failed/.test(await pill()), { after, n, p: await pill() });
            await page.waitForFunction(() => !document.querySelector('.is-typing'), null, { timeout: 15000 }); await sleep(1500);
            // auto-send: off until switched on, once, with a countdown and a Cancel
            const set = () => page.evaluate(() => Object.assign(window.mock.state.extensionSettings['st-duet-stage'].box.autosend, { secs: 4 }));
            await set();
            const m0 = await mine();
            await page.type('#duet-ta', 'Left alone'); await sleep(5500);
            check('auto-send is off until you switch it on', await mine() === m0);
            await page.click('#duet-tools-btn'); await page.click('[data-pop="send"]'); await page.click('[data-box="autoSend"]'); await set(); await page.keyboard.press('Escape');
            await page.type('#duet-ta', '!'); await sleep(1200);
            const c1 = await pill();
            await page.screenshot({ path: path.join(out, 'auto-send.png') });
            await page.click('#duet-work [data-act="auto-cancel"]'); await sleep(5000);
            check('a countdown shows, and Cancel stops it', /^count: Sending in \d/.test(c1) && await mine() === m0 && await page.inputValue('#duet-ta') === 'Left alone!', c1);
            await page.type('#duet-ta', '!'); await sleep(2500); await page.type('#duet-ta', '!'); await sleep(2500);
            const held = await mine();
            await sleep(3000);
            check('a key starts the wait again, then it sends itself once', held === m0 && await mine() === m0 + 1 && await page.inputValue('#duet-ta') === '', { held, m0, now: await mine() });
            await sleep(5000);
            check('and never a second time', await mine() === m0 + 1, await mine());
        }
        // the helper's memory list (Duet Agents 1.1.0), only when that helper is there
        {
            await open('idle=1&hearts=1', 1600, 870);
            const look = async (nav) => { await page.click(`#duet-nav [data-nav="${nav}"]`); await sleep(300); const got = await page.evaluate(() => { const d = document.getElementById('duet-drawer'); return { list: [...d.querySelectorAll('duet-memory')].map((e) => `${e.getAttribute('layer')}|${e.getAttribute('avatar') || ''}`).join(), old: !!d.querySelector('#duet-mem, #duet-card-name') }; }); await page.click(`#duet-nav [data-nav="${nav}"]`); await sleep(200); return got; };
            const no = [await look('memory'), await look('card')];
            await page.evaluate(() => customElements.define('duet-memory', class extends HTMLElement {}));
            const yes = [await look('memory'), await look('card')];
            check("the helper's memory shows only when it is installed, and the chat's own note stays", no.every((x) => !x.list && x.old) && yes[0].list === 'user|' && yes[1].list === 'her|bambi.png' && yes.every((x) => x.old), { no, yes });
        }
        // eleven stats and the Mix (0.10.0)
        {
            await open('idle=1&hearts=1', 1600, 870);
            const note = (k) => page.evaluate((key) => window.calls.filter((c) => c[0] === 'setExtensionPrompt' && c[1] === key).at(-1)?.[2] || '', k);
            const val = (k) => page.evaluate((key) => Number(document.querySelector(`#duet-game [data-bar="${key}"]`)?.dataset.value), k);
            check('eleven stats show, each with a sentence', await page.evaluate(() => { const b = [...document.querySelectorAll('#duet-game [data-bar]')]; return b.length === 11 && b.every((x) => x.querySelector('small').textContent.length > 12); }));
            await page.evaluate(() => { window.feelings = 'heat 4, energy -2, team 3, torn 0'; });
            const h0 = await val('heat');
            await page.fill('#duet-ta', 'Come here.'); await page.click('#duet-send'); await page.waitForFunction((h) => Number(document.querySelector('#duet-game [data-bar="heat"]').dataset.value) !== h, h0, { timeout: 12000 });
            check('her reply moves the new stats, in the ask that was already there', await val('heat') === h0 + 4 && await page.evaluate(() => window.calls.filter((c) => c[0] === 'quiet-scene').length === 1), await val('heat'));
            await page.click('#duet-game [data-act="stats-set"]'); await sleep(200);
            const set = (k, v) => page.evaluate(([key, x]) => { const i = document.querySelector(`#duet-game [data-stat="${key}"]`); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.parentElement.querySelector('small').textContent; }, [k, v]);
            const words = await set('jeal', 170); await set('spark', 85);
            await page.screenshot({ path: path.join(out, 'stats-set.png') });
            const told = await note('st-duet-stage-stats');
            check('a slider past 100 puts her in overdrive and she is told in words', /rival behind everything/.test(words) && /takes over right now: Bambi suspects a rival/.test(told) && !/\d/.test(told), { words, told });
            await page.click('#duet-game [data-act="stats-set"]'); await sleep(200);
            const hot = await page.evaluate(() => { const g = document.querySelector('#duet-game .dv-ib'); const e = document.querySelector('#duet-game [data-bar="jeal"]'); e.scrollIntoView({ block: 'center' }); return { over: e.classList.contains('is-over'), wide: g.scrollWidth <= g.clientWidth + 1 }; });
            check('overdrive looks different on its bar, and nothing sticks out', hot.over && hot.wide, hot);
            await page.click('#duet-game [data-act="meter"][data-k="jeal"]'); await sleep(200);
            await page.evaluate(() => document.querySelector('#duet-game [data-bar="jeal"]').scrollIntoView({ block: 'start' }));
            await page.screenshot({ path: path.join(out, 'stats-over.png') });
            await page.click('#duet-game [data-act="stats-set"]'); await page.click('[data-stat-hot="jeal"]'); await page.click('[data-stat-on="torn"]'); await page.click('#duet-game [data-act="stats-set"]'); await sleep(200);
            check('overdrive and a whole stat can be switched off', await val('jeal') === 100 && Number.isNaN(await val('torn')) && !/takes over/.test(await note('st-duet-stage-stats')));
            // Mix
            await page.click('[data-pop="mix"]'); await sleep(200);
            await page.click('#duet-pop [data-act="mix-flip"][data-id="jealous"]'); await page.click('#duet-pop [data-act="mix-flip"][data-id="slow"]');
            await page.click('#duet-pop [data-act="mix-side"][data-k="you"]'); await page.click('#duet-pop [data-act="mix-flip"][data-id="argue"]');
            await page.fill('#duet-mix-own', 'always talks about shoes'); await page.click('[data-act="mix-add"]'); await sleep(200);
            const mix = await page.evaluate(() => ({ chips: [...document.querySelectorAll('#duet-mixrow .dv-mchip')].map((c) => `${c.dataset.side}:${c.textContent}`), meta: mock.state.chatMetadata.duet_mix, pop: document.getElementById('duet-pop').scrollWidth <= document.getElementById('duet-pop').clientWidth + 1 && document.getElementById('duet-pop').getBoundingClientRect().top >= 40 }));
            await page.evaluate(() => { document.getElementById('duet-pop').scrollTop = 0; }); await page.screenshot({ path: path.join(out, 'mix.png') });
            const m1 = await note('st-duet-stage-mix');
            check('Mix has her side and yours, shown as tags above the box', mix.chips.length === 4 && mix.chips.filter((c) => c.startsWith('you:')).length === 2 && mix.pop && /Bambi clearly is jealous/.test(m1) && /Del clearly disputes/.test(m1) && /Never write Del's words/.test(m1), { mix, m1 });
            await page.fill('#duet-mix-own', 'a schoolgirl'); await page.click('[data-act="mix-add"]'); await sleep(200);
            check('a school or underage tag of your own is refused', await page.evaluate(() => mock.state.extensionSettings['st-duet-stage'].box.mixOwn.length) === 1 && /only adults/.test(await page.evaluate(() => document.querySelector('#duet-pop .dv-now').textContent)));
            await page.click('#duet-pop [data-act="mix-side"][data-k="her"]'); await page.click('[data-act="mix-surprise"]'); await sleep(200);
            const sur = await page.evaluate(() => Object.keys(mock.state.chatMetadata.duet_mix.her).length);
            await page.keyboard.press('Escape'); await sleep(200);
            await page.click('#duet-mixrow [data-side="you"] [data-act="mix-how"]'); await sleep(100);
            const strong = await note('st-duet-stage-mix');
            for (let i = 0; i < 6; i++) if (await page.$('#duet-mixrow [data-act="mix-flip"]')) { await page.click('#duet-mixrow [data-act="mix-flip"]'); await sleep(80); }
            check('Surprise me picks two or three, a tap makes a tag stronger, ✕ ends it', sur >= 2 && sur <= 3 && /Del strongly/.test(strong) && await page.evaluate(() => document.getElementById('duet-mixrow').hidden) && await note('st-duet-stage-mix') === '', { sur, strong });
            const sent = await page.evaluate(() => mock.state.chat.filter((m) => m.is_user).length);
            check('Mix never writes or sends a line for you', sent === 2 && await page.inputValue('#duet-ta') === '', sent);
        }
        // reply ideas, next to SillyTavern-Choices (0.9.1)
        {
        await open('idle=1&hearts=1&choices=1', 1600, 870); await sleep(1300);
        const ideas = () => page.evaluate(() => [...document.querySelectorAll('#duet-sug button')].map((x) => x.textContent));
        check("another extension's leftover ideas for an older line are not offered", (await ideas()).length === 0 && await page.evaluate(() => getComputedStyle(document.querySelector('.st-choices-container')).display === 'none'), await ideas());
        await page.fill('#duet-ta', 'Hi.'); await page.click('#duet-send'); await sleep(700);
        check('her reply ends for the stage while the ideas are still being made', await page.evaluate(() => !!document.querySelector('.is-typing')) && !(await page.evaluate(() => window.quietMost > 1)));
        await sleep(6500);
        const first = await ideas();
        check('the ideas for her newest line show in the Duet chat, without the broken one or the backticks', first.length === 3 && /round 1/.test(first[0]) && first[1] === 'Can I sit closer?', first);
        check('one background ask at a time: ideas first, then the scene notes', await page.evaluate(() => window.quietMost === 1 && window.calls.filter((c) => c[0] === 'quiet-scene').length === 1 && window.calls.filter((c) => c[0] === 'quiet').length === 0), await page.evaluate(() => [window.quietMost, window.calls.filter((c) => /quiet/.test(c[0])).map((c) => c[0])]));
        await page.screenshot({ path: path.join(out, 'ideas.png') });
        await page.click('#duet-sug button:nth-child(2)');
        check('a tap puts the idea in the box', await page.evaluate(() => document.getElementById('duet-ta').value === 'Can I sit closer?'));
        await page.click('#duet-send'); await sleep(400);
        check('they clear when you send', (await ideas()).length === 0, await ideas());
        await sleep(2600);
        const second = await ideas();
        check('the next reply brings new ideas, and not the line you just used', /round 2/.test(second[0]) && !second.includes('Can I sit closer?'), second);
        await page.evaluate(() => { document.getElementById('mes_stop').style.display = 'flex'; document.querySelector('.last_mes .st-choices-send-selected').click(); });
        await sleep(800); await page.evaluate(() => { document.getElementById('mes_stop').style.display = 'none'; }); await sleep(700);
        const sends = await page.evaluate(() => window.calls.filter((c) => c[0] === 'send_but').map((c) => c[1]));
        check('a Send that SillyTavern dropped goes out once the AI is free', sends.join() === 'dropped,sent', sends);
        check('ideas go out as words, not as code', await page.evaluate(() => window.mock.state.extensionSettings.sillytavern_choices.llm_prompt_impersonate === '{{suggestionText}}'));
        }
        await open('idle=1&hearts=1', 1600, 870);
        // what's new
        check("What's new has a dot until you open it", await page.evaluate(() => document.getElementById('duet-news-btn').classList.contains('has-news')));
        await page.click('#duet-news-btn'); await sleep(400);
        check("What's new: newest first, dated, matching this version", await page.evaluate(() => { const c = [...document.querySelectorAll('#duet-drawer .dv-news')]; return c[0].textContent.includes(window.DuetStage.version) && /Dec \d+, 2026/.test(c[0].textContent) && c.length > 5 && !document.getElementById('duet-news-btn').classList.contains('has-news'); }));
        await page.screenshot({ path: path.join(out, 'news.png') });
        await page.keyboard.press('Escape');
        // a normal laptop window
        for (const [w, h] of [[1600, 870], [1366, 768], [1100, 700]]) {
            await open('idle=1&hearts=1', w, h);
            const hidden = await over('#duet-composer');
            const now = await her();
            check(`${w}x${h}: ${w > 1100 ? 'she and the chat box do not cover each other' : 'no room beside the chat, so she fades behind it'}`, w > 1100 ? hidden < 2 : now.behind, { hidden, now });
            await page.screenshot({ path: path.join(out, `stage-${w}.png`) });
        }
        await page.evaluate(() => document.querySelector('#duet-under [data-nav="settings"]').click()); await sleep(300);
        await page.click('#duet-drawer [data-feature-toggle="stepaside"]', { timeout: 5000 }); await sleep(700);
        check('the switch off gives back her old fixed spot', await page.evaluate(() => { const f = document.getElementById('duet-fig-r'); return !f.classList.contains('is-placed') && !f.style.left; }));
        check('no page errors in the whole pass', await page.evaluate(() => window.pageErrors.length === 0), await page.evaluate(() => window.pageErrors));
    } catch (e) { failed++; console.log('CRASH', e); } finally { await browser.close(); server.kill(); }
    console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
    process.exit(failed ? 1 : 0);
})();
