/**
 * The working sign and auto-send, for the chat box.
 * The sign follows what SillyTavern is really doing: its start and end events, its Stop button and the text that has come in.
 * No state here is a guess on a timer; the seconds only count how long the real one has lasted.
 */

/* f: { fail, queued, main, text, typing, quiet, what, name } -> [state, words] or null when nothing is going on */
export function workingOf({ fail = null, queued = false, main = false, text = false, typing = false, quiet = false, what = '', name = 'She' } = {}) {
    if (queued) return ['queued', 'Got it. Sending when the helper is done'];
    if (typing || (main && text)) return ['typing', `${name} is typing`];
    if (main) return ['thinking', `Got it. ${name} is thinking`];
    if (fail) return ['failed', "That didn't work. Tap to try again"];
    if (quiet) return ['helper', what || 'The helper is busy in the background'];
    return null;
}

/* Did the run that just ended bring anything? before: { n, text } from its start; type: SillyTavern's own word for the run */
export function cameBack(before, chat, type) {
    if (!before || type === 'impersonate' || type === 'quiet') return true;
    const last = chat[chat.length - 1];
    if (!last || last.is_user) return !chat.length;
    const text = String(last.mes || '').trim();
    if (!text || text === '...') return false;
    if (before.sid !== undefined) return Number(last.swipe_id) >= before.sid;      /* a swipe that failed goes back to the one before */
    return chat.length > before.n || text !== String(before.text || '').trim();
}

export const AUTO_MIN = 20;
export function autoPrefs(a) {
    const o = a && typeof a === 'object' ? a : {};
    return { on: o.on === true, secs: Math.min(300, Math.max(3, Number(o.secs) || 60)), asked: o.asked === true };
}

/* Text you typed and left alone sends itself once. poke(): you typed, spoke or clicked in the box */
export function makeAutoSend({ now = () => Date.now() } = {}) {
    let since = 0;
    let armed = false;
    return {
        poke(typed) { since = now(); if (typed) armed = true; },
        cancel() { armed = false; },
        /* f: { on, secs, text, busy, hidden, listening } -> seconds left, 0 when it is time (then it is unarmed, so never twice), or null */
        look({ on, secs, text, busy, hidden, listening }) {
            const line = String(text || '').trim();
            if (!line) { armed = false; return null; }
            if (busy || hidden || listening) { since = now(); return null; }
            if (!on || !armed || line.startsWith('/')) return null;
            const left = Math.ceil((since + secs * 1000 - now()) / 1000);
            if (left > 0) return left;
            armed = false;
            return 0;
        },
        waited: () => (armed ? (now() - since) / 1000 : 0),
    };
}
