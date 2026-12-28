/**
 * The queue: several pictures and GIFs, made one after another.
 *
 * - Nothing is sent before she says yes to the total, and the yes covers only what was in the list then.
 * - Every item has its own ticket, so a refresh, a crash or a second tab can't pay for it twice.
 * - Every item has its own limit. The PC stops a run that reaches it, so the total can't go over what she saw.
 * - The first trouble stops the line. The rest waits for her.
 */
const LIST = 'duet-photo-booth-queue';
const DB = 'duet-photo-booth-queue';
export const MOST_ITEMS = 20;
const FRESH = 3 * 3600_000; // a yes from this morning doesn't start runs tonight
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- her pictures, kept as copies until their turn comes ---------- */

let dbp;
const db = () => (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pics');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = null; no(new Error('This browser didn\'t let me keep the picture.')); };
}));
async function pics(how, ...args) {
    const store = (await db()).transaction('pics', how === 'get' ? 'readonly' : 'readwrite').objectStore('pics');
    return new Promise((ok, no) => { const r = store[how](...args); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}

/* ---------- credits ---------- */

/** Seconds of GPU time before we know better, [likely, most]. The first run of the day also loads the model. */
const GUESS = { picture: [18, 75], 'gif-short': [45, 120], 'gif-long': [70, 180] };

/** What one run will likely use and where it is stopped, in credits. Learns from her own finished runs. */
export function costOf({ kind, length, avoid }, { times = {}, rate = 0.266 } = {}) {
    const name = kind === 'gif' ? `gif-${length === 'long' ? 'long' : 'short'}` : 'picture';
    const own = times[name + (avoid ? '-avoid' : '')] || [];
    const base = own.length ? own : times[name] || [];
    const slower = avoid && !own.length ? 1.6 : 1;
    let [likely, most] = GUESS[name];
    if (base.length) {
        const s = [...base].sort((a, b) => a - b);
        likely = s[s.length >> 1];
        most = Math.max(likely * 2, s[s.length - 1] * 1.5, likely + 40);
    }
    likely *= slower; most = Math.min(600, most * slower);
    return { likely: Math.max(1, Math.round(likely * rate)), most: Math.ceil(most * rate), seconds: Math.floor(Math.ceil(most * rate) / rate), known: base.length > 0 };
}

/* ---------- the list itself ---------- */

export function createQueue({ post, changed, finish, cloud }) {
    const read = () => { try { const q = JSON.parse(localStorage.getItem(LIST) || '{}'); return { items: Array.isArray(q.items) ? q.items : [], halt: q.halt || '' }; } catch { return { items: [], halt: '' }; } };
    const write = (q) => { localStorage.setItem(LIST, JSON.stringify(q)); changed(); };
    const edit = (fn) => { const q = read(); fn(q); write(q); };
    const set = (id, bits) => edit((q) => { const it = q.items.find((x) => x.id === id); if (it) Object.assign(it, bits); });
    const live = { id: '', step: '', phase: 0, progress: 0, since: 0 }; // only for the bar on screen

    const open = (it) => it.state === 'wait' || it.state === 'sending' || it.state === 'run';

    async function add(item, pic) {
        if (read().items.filter(open).length >= MOST_ITEMS) throw new Error(`${MOST_ITEMS} is the most at once.`);
        const id = crypto.randomUUID();
        await pics('put', pic, id);
        edit((q) => { q.items = [...q.items.filter(open), { ...item, id, state: 'wait', ok: 0, at: Date.now() }]; if (q.items.length === 1) q.halt = ''; });
        return id;
    }

    function drop(id) {
        const it = read().items.find((x) => x.id === id);
        if (!it || it.state === 'run' || it.state === 'sending') return;
        edit((q) => { q.items = q.items.filter((x) => x.id !== id); if (!q.items.some(open)) q.halt = ''; });
        pics('delete', id).catch(() => {});
    }

    /** Everything still waiting without a valid yes, with the total she would be saying yes to. */
    function bill(only) {
        const items = read().items.filter((x) => x.state === 'wait' && !yes(x) && (!only || only.includes(x.id)));
        const costs = items.map((x) => ({ id: x.id, ...costOf(x, cloud()) }));
        const sum = (k) => costs.reduce((a, c) => a + c[k], 0);
        return { count: items.length, likely: sum('likely'), most: sum('most'), known: costs.every((c) => c.known), costs };
    }
    const yes = (x) => x.ok && Date.now() - x.ok < FRESH;

    /** Her yes: to exactly the items and limits on the bill she saw. */
    function approve(b) {
        edit((q) => { q.halt = ''; for (const c of b.costs) { const it = q.items.find((x) => x.id === c.id); if (it) Object.assign(it, { ok: Date.now(), most: c.most, seconds: c.seconds }); } });
        pump();
    }
    function goOn() { edit((q) => { q.halt = ''; }); pump(); }
    /** Takes back the yes for everything that hasn't started. */
    function pause() { edit((q) => { for (const it of q.items) if (it.state === 'wait') it.ok = 0; }); }

    const halt = (why) => edit((q) => { q.halt = why; });

    let pumping = false;
    function pump() {
        if (pumping) return;
        pumping = true;
        const run = async (lock) => {
            if (lock === null) return; // another tab is on it
            for (;;) {
                if (!cloud().ready) return;
                const q = read();
                const it = q.items.find((x) => x.state === 'run' || x.state === 'sending') || q.items.find((x) => x.state === 'wait' && yes(x));
                if (!it || (q.halt && it.state !== 'run')) return;
                await one(it);
            }
        };
        (navigator.locks ? navigator.locks.request(LIST, { ifAvailable: true }, run) : run({}))
            .catch((error) => halt(error.message))
            .finally(() => { pumping = false; Object.assign(live, { id: '', step: '' }); changed(); });
    }

    async function one(it) {
        Object.assign(live, { id: it.id, step: 'Sending her picture', phase: 0, progress: 0, since: Date.now() });
        changed();
        if (!it.job) {
            const pic = await pics('get', it.id);
            if (!pic) { set(it.id, { state: 'failed', why: 'Her picture is gone, so nothing was sent.' }); halt('One picture was gone, so I stopped there. Nothing was sent for it.'); return; }
            set(it.id, { state: 'sending' });
            for (;;) {
                try {
                    const job = await post('make', { kind: it.kind, image: pic.data, width: pic.width, height: pic.height, idea: it.words, avoid: it.avoid || '', length: it.length, loop: it.loop, ticket: it.id, most: it.seconds, spend: true });
                    it.job = job.id;
                    set(it.id, { state: 'run', job: job.id });
                    break;
                } catch (error) {
                    if (error.code === 'one_at_a_time') { live.step = 'Waiting for the one before it'; changed(); await sleep(4000); continue; }
                    // turned down before anything was sent: this one is out, for good
                    const out = ['young', 'explicit', 'avoid', 'idea', 'image', 'blocked', 'recipe', 'sent_before'].includes(error.code);
                    set(it.id, out ? { state: 'failed', why: error.message } : { state: 'wait' });
                    halt(error.message);
                    return;
                }
            }
        }
        await follow(it);
    }

    async function follow(it) {
        let misses = 0;
        for (;;) {
            let job;
            try { job = await post('job', { id: it.job }); misses = 0; } catch (error) {
                if (error.code === 'job' || error.code === '404') { set(it.id, { state: 'failed', why: error.message }); halt(error.message); return; }
                if (++misses > 20) { halt(`${error.message} It may still finish on Comfy. Press Continue to check again, that costs nothing.`); throw new Error(read().halt); }
                live.step = 'Comfy isn\'t answering, trying again'; changed();
                await sleep(5000);
                continue;
            }
            Object.assign(live, phaseOf(job), job.started ? { since: job.started } : {});
            changed('bar');
            if (['succeeded', 'failed', 'canceled', 'expired'].includes(job.status)) {
                const credits = job.seconds ? Math.max(1, Math.round(job.seconds * (cloud().rate || 0.266))) : null;
                if (job.status === 'succeeded') {
                    try {
                        await finish(it, job, (step, progress) => { Object.assign(live, { step, phase: 2, progress }); changed('bar'); });
                    } catch (error) { halt(`${error.message} Press Continue to fetch it again, that costs nothing.`); throw error; }
                    set(it.id, { state: 'done', used: job.seconds, credits });
                } else {
                    const why = job.over ? `It reached its limit of ${it.most} credits, so I stopped it.` : job.status === 'canceled' ? 'Stopped.' : job.status === 'expired' ? 'Comfy no longer has that one.' : `Comfy couldn't finish it. ${job.error}`.replace(/([^.!?])$/, '$1.');
                    set(it.id, { state: 'failed', why, used: job.seconds, credits });
                    const left = read().items.filter((x) => x.state === 'wait').length;
                    halt(left ? `${why} ${left === 1 ? 'The one after it hasn\'t' : `The other ${left} haven't`} started.` : why);
                }
                pics('delete', it.id).catch(() => {});
                return;
            }
            await sleep(job.status === 'queued' ? 3000 : 2000);
        }
    }

    function stop() {
        const it = read().items.find((x) => x.state === 'run');
        if (it) return post('cancel', { id: it.job });
        return Promise.resolve();
    }

    window.addEventListener('storage', (ev) => { if (ev.key === LIST) changed(); });
    return {
        add, drop, bill, isReady: yes, approve, goOn, pause, pump, stop, live,
        items: () => read().items, halt: () => read().halt, forget: () => edit((q) => { q.halt = ''; q.items = q.items.filter(open); }),
        busy: () => read().items.some((x) => x.state === 'run' || x.state === 'sending'),
        approved: () => read().items.filter((x) => x.state === 'wait' && yes(x)).length,
        adopt(job) { edit((q) => { if (!q.items.some((x) => x.job === job.id)) q.items.push({ id: crypto.randomUUID(), job: job.id, kind: job.kind, who: job.who, label: job.label, mood: job.mood, state: 'run', ok: job.at, at: job.at }); }); },
    };
}

/** Comfy's own step names, in plain words. */
export function phaseOf(job) {
    if (job.status === 'queued') return { step: job.queue > 1 ? `Waiting for a turn, ${job.queue - 1} ahead` : 'Waiting for a turn', phase: 0, progress: 0 };
    if (job.status === 'canceling') return { step: 'Stopping', phase: 1, progress: job.progress };
    const node = job.node || '';
    if (/Decode|Save|CreateVideo|Combine/i.test(node) || (!node && job.progress > 0.92)) return { step: 'Finishing it on Comfy', phase: 2, progress: job.progress };
    if (/Sampler/i.test(node) && job.step > 0) return { step: job.steps ? `Drawing, step ${job.step} of ${job.steps}` : 'Drawing', phase: 1, progress: job.progress };
    if (node || job.progress < 0.1) return { step: 'Loading the model', phase: 0, progress: job.progress };
    return { step: 'Drawing', phase: 1, progress: job.progress };
}
