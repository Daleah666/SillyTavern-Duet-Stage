/** Reads finished clips frame by frame and saves them again, always as a new picture. Runs in the browser, so it's free. */
import { GIFEncoder, quantize, applyPalette } from './gifenc.js';
import { cleaner, joinWebp, readBackdrop } from './clean.js';

const WIDE = 400;
const FPS = 16;
const breathe = () => new Promise((r) => setTimeout(r));

function canvasFor(w, h) {
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    return g;
}

/** A moving file, one frame at a time: { w, h, count, each(fn(imageData, ms, i)) }. */
async function openClip({ url, mp4, blob }) {
    // the MP4 has far better colours than the 256 a GIF can hold
    if (mp4 && !blob) {
        const v = document.createElement('video');
        v.muted = true; v.preload = 'auto'; v.src = mp4;
        const ok = await new Promise((r) => { v.onloadeddata = () => r(true); v.onerror = () => r(false); setTimeout(() => r(false), 15000); });
        if (ok && v.videoWidth && Number.isFinite(v.duration)) {
            const s = Math.min(1, WIDE / v.videoWidth), w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
            const all = Math.round(v.duration * FPS), count = all > 8 ? all - 1 : all;
            const g = canvasFor(w, h);
            return { w, h, count, each: async (fn) => {
                for (let i = 0; i < count; i++) {
                    await new Promise((r) => { v.onseeked = r; v.currentTime = (i + 0.5) / FPS; });
                    g.drawImage(v, 0, 0, w, h);
                    await fn(g.getImageData(0, 0, w, h), 1000 / FPS, i);
                }
                v.removeAttribute('src'); v.load();
            } };
        }
    }
    if (!('ImageDecoder' in window)) return null;
    const file = blob || await fetch(url).then((r) => { if (!r.ok) throw new Error('That file wouldn\'t open.'); return r.blob(); });
    const type = file.type || (/\.gif/i.test(url) ? 'image/gif' : 'image/webp');
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
    await dec.tracks.ready;
    const total = dec.tracks.selectedTrack.frameCount;
    if (total < 2) { dec.close(); return null; }
    const one = (await dec.decode({ frameIndex: 0 })).image;
    const s = Math.min(1, WIDE / one.displayWidth), w = Math.round(one.displayWidth * s), h = Math.round(one.displayHeight * s);
    one.close();
    // Comfy's loop ends on its first frame, so leave that one out. GIFs from here are already cut.
    const count = type === 'image/webp' && blob && total > 8 ? total - 1 : total;
    const g = canvasFor(w, h);
    return { w, h, count, each: async (fn) => {
        for (let i = 0; i < count; i++) {
            const { image } = await dec.decode({ frameIndex: i });
            const ms = (image.duration || 62_500) / 1000;
            g.clearRect(0, 0, w, h); g.drawImage(image, 0, 0, w, h);
            image.close();
            await fn(g.getImageData(0, 0, w, h), ms, i);
        }
        dec.close();
    } };
}

function gifMaker(w, h) {
    const gif = GIFEncoder();
    return {
        add(data, ms) {
            const palette = quantize(data, 256);
            gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay: Math.max(20, Math.round(ms / 10) * 10), repeat: 0 });
        },
        done() { gif.finish(); return new Blob([gif.bytes()], { type: 'image/gif' }); },
    };
}

/** Comfy's animated WEBP in, GIF out. */
export async function webpToGif(blob, onStep) {
    const clip = await openClip({ blob });
    if (!clip) return null;
    const gif = gifMaker(clip.w, clip.h);
    await clip.each(async (im, ms, i) => { gif.add(im.data, ms); onStep?.((i + 1) / clip.count); await breathe(); });
    return gif.done();
}

const SCENE = 'There\'s a whole scene behind her in this one, so I can\'t lift her out of it here. It works on pictures and GIFs with a plain background.';

/**
 * cut = true: see-through around her (a moving one becomes an animated WEBP, because a GIF can't have soft edges).
 * cut = false: the pale specks from the old backdrop go away.
 */
export async function rework({ url, mp4, moves }, cut, onStep) {
    if (moves) {
        const clip = await openClip({ url, mp4 });
        if (!clip) throw new Error('This browser can\'t open that clip.');
        const gif = cut ? null : gifMaker(clip.w, clip.h), out = [];
        let back;
        const g = canvasFor(clip.w, clip.h);
        await clip.each(async (im, ms, i) => {
            const now = readBackdrop(im.data, clip.w, clip.h);
            if (!i && !now) throw Object.assign(new Error(SCENE), { scene: true });
            if (!i && !cut && now.kind !== 'pale') throw new Error('This one is clean already.');
            back = now || back;
            cleaner(im.data, clip.w, clip.h, back, cut);
            if (gif) gif.add(im.data, ms);
            else { g.putImageData(im, 0, 0); out.push({ ms, blob: await g.canvas.convertToBlob({ type: 'image/webp', quality: 0.86 }) }); }
            onStep?.((i + 1) / clip.count);
            await breathe();
        });
        return gif ? { blob: gif.done(), format: 'gif' } : { blob: await joinWebp(out, clip.w, clip.h), format: 'webp' };
    }
    const bmp = await createImageBitmap(await fetch(url).then((r) => { if (!r.ok) throw new Error('That picture wouldn\'t open.'); return r.blob(); }));
    const g = canvasFor(bmp.width, bmp.height);
    g.drawImage(bmp, 0, 0);
    const im = g.getImageData(0, 0, bmp.width, bmp.height);
    let clear = 0;
    for (let i = 3; i < im.data.length; i += 64) if (im.data[i] < 20) clear++;
    if (cut && clear > im.data.length / 64 * 0.05) throw new Error('Her background is already see-through here.');
    const back = readBackdrop(im.data, bmp.width, bmp.height);
    if (!back) throw Object.assign(new Error(SCENE), { scene: true });
    if (!cut && back.kind !== 'pale') throw new Error('This one is clean already.');
    cleaner(im.data, bmp.width, bmp.height, back, cut);
    g.putImageData(im, 0, 0);
    return { blob: await g.canvas.convertToBlob({ type: 'image/png' }), format: 'png' };
}
