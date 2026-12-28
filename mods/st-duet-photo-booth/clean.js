/**
 * Clean edges and see-through backgrounds. No network, no files, only pixels in memory, so it costs nothing.
 *
 * Her cutouts have tiny see-through gaps where dark lines used to be (glasses, lashes, hair strands). On a pale
 * backdrop those gaps shine through as specks. So new pictures go on a dark plum backdrop with the gaps filled in
 * first (standOn), and finished ones can be cleaned afterwards (cleaner).
 */
const PALE = [[247, 201, 222], [169, 196, 245]]; // what Photo Booth 1.0 and 1.1 put behind her
export const PLUM = [48, 26, 68];
const GAP = [22, 13, 24];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ramp = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const lum = (r, g, b) => (r * 3 + g * 6 + b) / 10;

/** The sum of every (2R+1) square, fast at any size. */
function sums(src, w, h, R) {
    const half = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) {
        let s = 0;
        for (let x = -R; x < w; x++) {
            if (x + R < w) s += src[y * w + x + R];
            if (x - R - 1 >= 0) s -= src[y * w + x - R - 1];
            if (x >= 0) half[y * w + x] = s;
        }
    }
    for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = -R; y < h; y++) {
            if (y + R < h) s += half[(y + R) * w + x];
            if (y - R - 1 >= 0) s -= half[(y - R - 1) * w + x];
            if (y >= 0) out[y * w + x] = s;
        }
    }
    return out;
}

/**
 * Which open pixels are really behind her. It floods in from the picture's edges, but only through openings
 * wide enough, so it can't creep along a strand of hair into her glasses.
 */
function behind(w, h, open) {
    const n = w * h, R = Math.max(2, Math.round(w / 85));
    const is = new Float32Array(n);
    for (let p = 0; p < n; p++) is[p] = open(p) ? 1 : 0;
    const full = sums(is, w, h, R);
    const wide = (p) => {
        const x = p % w, y = (p / w) | 0;
        const area = (Math.min(w - 1, x + R) - Math.max(0, x - R) + 1) * (Math.min(h - 1, y + R) - Math.max(0, y - R) + 1);
        return is[p] && full[p] > area * 0.93;
    };
    const out = new Float32Array(n), todo = new Int32Array(n);
    let from = 0, end = 0;
    const add = (p) => { if (!out[p] && wide(p)) { out[p] = 1; todo[end++] = p; } };
    const spread = () => {
        while (from < end) {
            const p = todo[from++], x = p % w;
            if (x) add(p - 1);
            if (x < w - 1) add(p + 1);
            if (p >= w) add(p - w);
            if (p < n - w) add(p + w);
        }
    };
    for (let x = 0; x < w; x++) { add(x); add(n - 1 - x); }
    for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
    spread();
    // a big closed-in opening lower down (under an arm) is backdrop too. Up by her face it's the shadow of her hair.
    for (let p = Math.floor(h * 0.4) * w; p < n; p++) {
        if (out[p] || !wide(p)) continue;
        const start = end;
        add(p); spread();
        let high = false;
        for (let i = start; i < end; i++) if (todo[i] < h * 0.36 * w) high = true;
        if (high || end - start < n * 0.0005) for (let i = start; i < end; i++) out[todo[i]] = 2; // looked at, not backdrop
    }
    for (let p = 0; p < n; p++) if (out[p] === 2) out[p] = 0;
    // back out to the real edge again
    const near = sums(out, w, h, R + 1), done = new Uint8Array(n);
    for (let p = 0; p < n; p++) done[p] = is[p] && near[p] > 0 ? 1 : 0;
    return done;
}

/** Puts her own see-through picture on the plum backdrop: the gaps inside her turn dark, like the lines they were. data = RGBA, changed in place. */
export function standOn(data, w, h) {
    let clear = 0;
    for (let i = 3; i < data.length; i += 16) if (data[i] < 200) clear++;
    if (clear < data.length / 16 * 0.01) return false; // a full picture with its own background
    const outside = behind(w, h, (p) => data[p * 4 + 3] < 128);
    // where her soft edge is pale, the cutout came from a pale picture and a dark filling would look like dirt
    let n = 0, light = 0;
    for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; if (a > 30 && a < 225) { n++; light += lum(data[i], data[i + 1], data[i + 2]); } }
    const paleCut = n > 200 && light / n > 185;
    for (let p = 0; p < w * h; p++) {
        const i = p * 4, a = data[i + 3] / 255;
        if (a === 1) continue;
        const B = outside[p] ? PLUM : paleCut ? [205, 190, 195] : GAP;
        for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * a + B[c] * (1 - a);
        data[i + 3] = 255;
    }
    return true;
}

const far = (r, g, b, B) => Math.sqrt(((r - B[0]) ** 2 + (g - B[1]) ** 2 + (b - B[2]) ** 2));

/** What is behind her: our old pale backdrop, one plain colour, or null for a real scene. */
export function readBackdrop(data, w, h) {
    const side = Math.max(3, Math.round(w * 0.03));
    const spots = (y) => Array.from({ length: side * 2 }, (_, k) => (y * w + (k < side ? k : w - 1 - (k - side))) * 4);
    const read = (want, reach) => {
        const rows = [];
        let hits = 0, off = [0, 0, 0];
        for (let y = 0; y < h; y++) {
            const W = want(y).map((v, c) => v + off[c]), sum = [0, 0, 0];
            let n = 0;
            for (const i of spots(y)) if (far(data[i], data[i + 1], data[i + 2], W) < reach) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; n++; }
            if (n >= side * 0.6) { hits++; off = off.map((v, c) => v + (sum[c] / n - W[c]) * 0.2); }
            rows.push(want(y).map((v, c) => v + off[c]));
        }
        return { rows, part: hits / h };
    };
    const pale = read((y) => mix(PALE[0], PALE[1], y / (h - 1)), 40);
    if (pale.part > 0.4) return { kind: 'pale', rows: pale.rows };
    const top = [];
    for (let y = 0; y < h * 0.25; y += 2) for (const i of spots(y)) top.push([data[i], data[i + 1], data[i + 2]]);
    const mid = [0, 1, 2].map((c) => top.map((v) => v[c]).sort((a, b) => a - b)[top.length >> 1]);
    if (top.filter((v) => far(...v, mid) < 26).length < top.length * 0.85) return null;
    const plain = read(() => mid, 26);
    return plain.part > 0.45 ? { kind: 'plain', rows: plain.rows } : null;
}

/** How much of each pixel is backdrop, 0 to 1. */
function matte(data, w, h, { kind, rows }) {
    const n = w * h, pale = kind === 'pale';
    const t = new Float32Array(n), own = new Float32Array(n);
    const ch = [0, 1, 2].map(() => new Float32Array(n));
    for (let y = 0, p = 0; y < h; y++) {
        const B = rows[y], cold = B[0] - B[2];
        for (let x = 0; x < w; x++, p++) {
            const r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2];
            const d = far(r, g, b, B);
            // the pale backdrop is cool and she is warm, so red minus blue finds it even in a hair-thin gap
            t[p] = pale ? (d < 14 ? 1 : (1 - ramp(r - b - cold, 14, 38)) * ramp(lum(r, g, b), 112, 160) * (1 - ramp(d, 75, 115))) : 1 - ramp(d, 12, 30);
            if (t[p] < 0.05) { own[p] = 1; ch[0][p] = r; ch[1][p] = g; ch[2][p] = b; }
        }
    }
    const close = sums(t, w, h, Math.max(1, Math.round(w / 260)));
    const R = Math.max(3, Math.round(w / 70));
    const much = sums(own, w, h, R), sum = ch.map((c) => sums(c, w, h, R));
    const out = new Float32Array(t);
    for (let y = 0, p = 0; y < h; y++) {
        const B = rows[y];
        for (let x = 0; x < w; x++, p++) {
            if (t[p] >= 1 || much[p] < 3) continue;
            const F = [sum[0][p] / much[p], sum[1][p] / much[p], sum[2][p] / much[p]];
            const r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2];
            const touching = close[p] >= 0.4;
            if (!touching) {
                // a thin pale line inside her: cooler and lighter than everything around it
                if (!pale || F[0] - F[2] < B[0] - B[2] + 66 || r - b > F[0] - F[2] - 18 || r - b > B[0] - B[2] + 64 || lum(r, g, b) < lum(...F) + 2) continue;
            }
            let a = 0, len = 0;
            for (let c = 0; c < 3; c++) { a += (data[p * 4 + c] - F[c]) * (B[c] - F[c]); len += (B[c] - F[c]) ** 2; }
            if (len > (touching ? 400 : 3000)) out[p] = Math.max(t[p], ramp(a / len, touching ? 0.12 : 0.14, touching ? 0.72 : 0.5));
        }
    }
    return out;
}

/**
 * Cleans one frame in place. cut = false: she stands on plum, no pale specks. cut = true: see-through around her.
 */
export function cleaner(data, w, h, back, cut) {
    const src = new Uint8ClampedArray(data);
    const t = matte(src, w, h, back);
    const outside = behind(w, h, (p) => t[p] > 0.45);
    const near = sums(Float32Array.from(outside), w, h, 2);
    for (let y = 0, p = 0; y < h; y++) {
        const B = back.rows[y];
        for (let x = 0; x < w; x++, p++) {
            const i = p * 4, out = outside[p] || near[p] > 0;
            let k = t[p];
            if (!k || (!out && back.kind !== 'pale')) continue; // plum and plain backdrops leave no pale specks inside her
            if (cut && out) {
                k = ramp(k, 0.04, 0.9);
                for (let c = 0; c < 3; c++) data[i + c] = k > 0.97 ? 0 : (src[i + c] - B[c] * k) / (1 - k);
                data[i + 3] = 255 * (1 - k);
            } else {
                const D = out ? PLUM : GAP;
                for (let c = 0; c < 3; c++) data[i + c] = src[i + c] - k * Math.max(0, src[i + c] - B[c]) + k * (D[c] - B[c]);
            }
        }
    }
    return data;
}

/* ---------- animated WEBP, soft see-through edges included ---------- */

const text = (s) => [...s].map((c) => c.charCodeAt(0));
const u24 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255];
const u32 = (v) => [...u24(v), (v >>> 24) & 255];

/** frames: [{ blob, ms }], each a still WEBP the browser made. Returns one looping WEBP. */
export async function joinWebp(frames, w, h) {
    const parts = [];
    let size = 4;
    const chunk = (name, ...bits) => {
        const len = bits.reduce((a, b) => a + b.length, 0);
        parts.push(new Uint8Array([...text(name), ...u32(len)]), ...bits);
        if (len & 1) parts.push(new Uint8Array(1));
        size += 8 + len + (len & 1);
    };
    chunk('VP8X', new Uint8Array([0x12, 0, 0, 0, ...u24(w - 1), ...u24(h - 1)]));
    chunk('ANIM', new Uint8Array([0, 0, 0, 0, 0, 0]));
    for (const { blob, ms } of frames) {
        const buf = new Uint8Array(await blob.arrayBuffer()), view = new DataView(buf.buffer);
        const bits = [];
        for (let at = 12; at + 8 <= buf.length;) {
            const name = String.fromCharCode(...buf.subarray(at, at + 4)), len = view.getUint32(at + 4, true), all = 8 + len + (len & 1);
            if (['ALPH', 'VP8 ', 'VP8L'].includes(name)) bits.push(buf.subarray(at, at + all));
            at += all;
        }
        chunk('ANMF', new Uint8Array([...u24(0), ...u24(0), ...u24(w - 1), ...u24(h - 1), ...u24(Math.round(ms)), 0b11]), ...bits);
    }
    return new Blob([new Uint8Array([...text('RIFF'), ...u32(size), ...text('WEBP')]), ...parts], { type: 'image/webp' });
}
