/**
 * Memory, Photo Booth and Coder ride along in this folder (mods/), so the refresh that updates
 * Duet Stage updates them too. autoupdate.js does the updating. This file only starts them.
 *
 * - A copy that was put in by hand (its own folder in SillyTavern) is switched off, never deleted,
 *   so nothing runs twice. If the new one cannot start, the old one is switched back on.
 * - Photo Booth and Coder also have a helper that runs inside SillyTavern's server (mods/helpers/).
 *   Small signposts in SillyTavern\plugins point at them (see mods/README.md). Until a helper is
 *   new enough, its page half waits and a copy put in by hand keeps working.
 */
import { featureOn } from './features.js';

const MODS = [
    { id: 'st-duet-agents', name: 'Memory', feature: 'modmemory', interceptor: 'duetAgentsInterceptor' },
    { id: 'st-duet-photo-booth', name: 'Photo Booth', feature: 'modbooth', helper: { url: '/api/plugins/duet-photo-booth/hello', method: 'POST', needs: '1.2.0' } },
    { id: 'st-duet-coder', name: 'Coder', feature: 'modcoder', helper: { url: '/api/plugins/duet-coder/status', method: 'GET', needs: '1.0.1' } },
];
const TAG = '[Duet Stage mods]';
const ctx = () => SillyTavern.getContext();
const folder = (mod) => `third-party/${mod.id}`;
const say = (kind, text) => { try { window.toastr[kind](text, 'Duet Stage', { timeOut: 9000 }); } catch { /* no toasts */ } };
const recent = (key) => { try { const k = `duet-mods:${key}`, was = +(localStorage.getItem(k) || 0); if (Date.now() - was < 120000) return true; localStorage.setItem(k, String(Date.now())); } catch { /* private window */ } return false; };
/* A version that would not start is left alone for six hours, or until the next version. */
const BAD = (mod) => `duet-mods:bad:${mod.id}`;
async function versionOf(mod) {
    const read = async (path) => { try { return (await (await fetch(new URL(path, import.meta.url), { cache: 'no-store' })).json()).version; } catch { return ''; } };
    return `${await read('./manifest.json')} ${await read(`./mods/${mod.id}/manifest.json`)}`;
}
async function markBad(mod) { try { localStorage.setItem(BAD(mod), JSON.stringify({ v: await versionOf(mod), at: Date.now() })); } catch { /* private window */ } }
async function knownBad(mod) { try { const x = JSON.parse(localStorage.getItem(BAD(mod))); return !!x && Date.now() - x.at < 6 * 3600e3 && x.v === await versionOf(mod); } catch { return false; } }
export const older = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };

/* Only one manifest can name a mod's hook into the prompt, or it would run twice for one message. */
const interceptors = new Map();
globalThis.duetStageInterceptor = async (...args) => { for (const run of interceptors.values()) await run(...args); };

async function helperVersion({ url, method }) {
    try {
        const r = await fetch(url, { method, headers: ctx().getRequestHeaders(), body: method === 'POST' ? '{}' : undefined });
        return r.ok ? String((await r.json()).version || '0') : '';
    } catch { return ''; }
}

function start(mod) {
    const at = new URL(`./mods/${mod.id}/`, import.meta.url);
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('style.css', at).href });
    document.head.append(css);
    return import(new URL('index.js', at).href).then(() => {
        if (!mod.interceptor) return;
        interceptors.set(mod.id, globalThis[mod.interceptor]);
        delete globalThis[mod.interceptor];
    }).catch((e) => { css.remove(); throw e; });
}

async function boot() {
    const st = await import(new URL('/scripts/extensions.js', location.origin).href);
    const off = ctx().extensionSettings.disabledExtensions ?? [];
    const here = new Set((await (await fetch('/api/extensions/discover')).json()).map((x) => x.name));
    const switched = [];
    for (const mod of MODS) {
        const oldCopyRuns = here.has(folder(mod)) && !off.includes(folder(mod));
        if (!featureOn(ctx().extensionSettings['st-duet-stage'], mod.feature)) {
            if (oldCopyRuns && !recent(`off:${mod.id}`)) { await st.disableExtension(folder(mod), false); switched.push(mod.name); }
            continue;
        }
        if (mod.helper) {
            const has = await helperVersion(mod.helper);
            if (!has || older(has, mod.helper.needs)) {
                if (has && !oldCopyRuns) say('info', `${mod.name} has an update. Close SillyTavern and open it again once to finish it.`);
                continue;
            }
        }
        if (oldCopyRuns) {
            if (await knownBad(mod)) continue;
            if (recent(`off:${mod.id}`)) { console.warn(TAG, mod.name, 'the copy put in by hand is still on, so it stays in charge'); continue; }
            await st.disableExtension(folder(mod), false);
            switched.push(mod.name);
            continue;
        }
        try { await start(mod); console.info(TAG, mod.name, 'started'); } catch (e) {
            console.error(TAG, mod.name, e);
            await markBad(mod);
            const back = here.has(folder(mod));
            say('warning', `${mod.name}'s new version did not start.${back ? ' The one before it is coming back.' : ' Tell Claude.'}`);
            if (back) { await st.enableExtension(folder(mod), false); setTimeout(() => location.reload(), 2500); return; }
        }
    }
    if (switched.length) { say('success', `${switched.join(' and ')} now update by themselves. Reloading once…`); setTimeout(() => location.reload(), 1200); }
}

if (globalThis.SillyTavern?.getContext) {
    const c = ctx();
    let begun = false;
    // APP_READY also fires for listeners that arrive after start-up. Settings can be saved from then on.
    c.eventSource?.on?.(c.eventTypes?.APP_READY || 'app_ready', () => { if (begun) return; begun = true; boot().catch((e) => console.error(TAG, e)); });
}
