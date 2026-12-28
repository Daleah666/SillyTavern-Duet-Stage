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
        await page.waitForFunction(() => !!window.DuetStage && !!document.querySelector('#duet-fig-r img'), null, { timeout: 15000 });
        await sleep(900);
    };
    const her = () => page.evaluate(() => { const f = document.getElementById('duet-fig-r'); const r = f.getBoundingClientRect(); const i = f.querySelector('.dv-stand img:not(.is-leaving)'); return { l: r.left, r: r.right, mid: r.left + r.width / 2, imgH: i.offsetHeight, turned: f.classList.contains('is-turned'), behind: f.classList.contains('is-behind'), src: i.getAttribute('src'), n: f.querySelectorAll('img').length }; });
    const over = (sel) => page.evaluate((s) => { const i = document.querySelector('#duet-fig-r .dv-stand img:not(.is-leaving)'); const q = i.getBoundingClientRect(); const w = Math.min(q.width, q.height * i.naturalWidth / i.naturalHeight); const m = q.left + q.width / 2; const a = { left: m - w / 2 + 12, right: m + w / 2 - 12 }; const b = document.querySelector(s).getBoundingClientRect(); return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)); }, sel);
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
        const midOf = () => page.evaluate(() => { const q = document.querySelector('#duet-fig-r .dv-stand img').getBoundingClientRect(); const f = document.getElementById('duet-fig-r').getBoundingClientRect(); return Math.round(q.left + q.width / 2 - f.left - f.width / 2); });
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
        check('Follow her mood puts her back', /amusement/.test((await her()).src));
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
        await page.click('[data-path*="hair-sway"]'); await sleep(900);
        const posed = (await her()).src;
        await page.click('.dv-pic[data-path=""]'); await sleep(300); await page.keyboard.press('Escape');
        check('Idle pose keeps the one you pick', /hair-sway/.test(posed), posed);
        for (const w of [3000, 1366, 1100, 700, 390]) {
            await page.setViewportSize({ width: w, height: 800 }); await sleep(400);
            const fit = await box();
            check(`${w} wide: every button stays inside the box`, !fit.spill && fit.names.includes('Send'), fit);
            await page.screenshot({ path: path.join(out, `box-${w}.png`) });
        }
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
