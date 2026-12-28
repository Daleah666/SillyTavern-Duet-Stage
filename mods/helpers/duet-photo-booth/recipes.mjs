/**
 * The two ComfyUI recipes Photo Booth runs. They follow ComfyUI's own templates:
 *   picture: image_qwen_image_edit_2511 (4-step Lightning)
 *   clip:    video_wan2_2_14B_i2v / video_wan2_2_14B_flf2v (4-step Lightning)
 */

export const DEFAULT_MODELS = {
    editUnet: 'qwen_image_edit_2511_fp8mixed.safetensors',
    editClip: 'qwen_2.5_vl_7b_fp8_scaled.safetensors',
    editVae: 'qwen_image_vae.safetensors',
    editLora: 'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors',
    wanHigh: 'wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
    wanLow: 'wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
    wanClip: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    wanVae: 'wan_2.1_vae.safetensors',
    wanLoraHigh: 'wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
    wanLoraLow: 'wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
};

/** Where each file has to show up, and the words that pick a stand-in when the exact name is gone. */
export const MODEL_SLOTS = {
    editUnet: ['UNETLoader', 'unet_name', ['qwen', 'edit', '2511']],
    editClip: ['CLIPLoader', 'clip_name', ['qwen_2.5_vl']],
    editVae: ['VAELoader', 'vae_name', ['qwen_image_vae']],
    editLora: ['LoraLoaderModelOnly', 'lora_name', ['qwen', 'edit', '2511', 'lightning', '4step']],
    wanHigh: ['UNETLoader', 'unet_name', ['wan2.2', 'i2v', 'high', '14b']],
    wanLow: ['UNETLoader', 'unet_name', ['wan2.2', 'i2v', 'low', '14b']],
    wanClip: ['CLIPLoader', 'clip_name', ['umt5']],
    wanVae: ['VAELoader', 'vae_name', ['wan_2.1_vae']],
    wanLoraHigh: ['LoraLoaderModelOnly', 'lora_name', ['wan2.2', 'i2v', '4step', 'high']],
    wanLoraLow: ['LoraLoaderModelOnly', 'lora_name', ['wan2.2', 'i2v', '4step', 'low']],
};

export const NEEDS = {
    picture: ['editUnet', 'editClip', 'editVae', 'editLora'],
    gif: ['wanHigh', 'wanLow', 'wanClip', 'wanVae', 'wanLoraHigh', 'wanLoraLow'],
};

/** lists = { 'UNETLoader.unet_name': [...] }. Returns { models, missing } with missing slot names. */
export function pickModels(lists, kind) {
    const models = { ...DEFAULT_MODELS };
    const missing = [];
    for (const slot of NEEDS[kind]) {
        const [node, field, words] = MODEL_SLOTS[slot];
        const list = lists?.[`${node}.${field}`];
        if (!Array.isArray(list) || !list.length) continue; // Comfy didn't tell us, so trust the template's name
        const want = DEFAULT_MODELS[slot];
        const exact = list.find((n) => n === want || n.split(/[\\/]/).pop() === want);
        const near = list.find((n) => words.every((w) => n.toLowerCase().includes(w)));
        if (exact || near) models[slot] = exact || near;
        else missing.push(want);
    }
    return { models, missing };
}

const round16 = (n) => Math.max(256, Math.round(n / 16) * 16);

/** Same shape as her picture, about 480x832 worth of pixels. */
export function clipSize(w, h) {
    const ratio = Math.min(1.9, Math.max(0.5, (Number(w) || 480) / (Number(h) || 832)));
    const area = 480 * 832;
    return { width: round16(Math.sqrt(area * ratio)), height: round16(Math.sqrt(area / ratio)) };
}

export const FPS = 16;
export const CLIP_FRAMES = { short: 49, long: 81 };

const PICTURE_AVOID = 'child, teenager, young-looking, nude, explicit, extra limbs, extra fingers, deformed hands, blurry, text, watermark, logo';
const CLIP_AVOID = 'child, teenager, nude, undressing, clothes coming off, explicit, camera movement, zoom, cut, scene change, extra limbs, '
    + 'extra fingers, morphing face, melting, blurry, low quality, frozen still image, text, watermark';

export function pictureWords(idea) {
    return 'Keep the exact same adult character from the picture: same face, hair, ears, body shape, skin or fur color and art style. '
        + `The character is a grown adult and is fully clothed. ${idea}. One character only, natural hands, sharp details, soft flattering light.`;
}

export function clipWords(idea) {
    return `The same adult character from the picture. ${idea}. `
        + 'The outfit stays on and stays the same. Smooth gentle motion, steady locked-off camera, same background, same art style, clean loop.';
}

const asset = (ref) => ({ __type: 'core/ASSET', info: { id: ref.id, ...(ref.hash ? { hash: ref.hash } : {}), ...(ref.file_path ? { file_path: ref.file_path } : {}) } });

export function buildPicture({ models: m, image, idea, seed }) {
    return {
        1: { class_type: 'UNETLoader', inputs: { unet_name: m.editUnet, weight_dtype: 'default' } },
        2: { class_type: 'CLIPLoader', inputs: { clip_name: m.editClip, type: 'qwen_image', device: 'default' } },
        3: { class_type: 'VAELoader', inputs: { vae_name: m.editVae } },
        4: { class_type: 'LoadImage', inputs: { image: asset(image) } },
        5: { class_type: 'FluxKontextImageScale', inputs: { image: ['4', 0] } },
        6: { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['1', 0], shift: 3.1 } },
        7: { class_type: 'CFGNorm', inputs: { model: ['6', 0], strength: 1, pre_cfg: false } },
        8: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['7', 0], lora_name: m.editLora, strength_model: 1 } },
        9: { class_type: 'TextEncodeQwenImageEditPlus', inputs: { clip: ['2', 0], vae: ['3', 0], image1: ['5', 0], prompt: pictureWords(idea) } },
        10: { class_type: 'TextEncodeQwenImageEditPlus', inputs: { clip: ['2', 0], vae: ['3', 0], image1: ['5', 0], prompt: PICTURE_AVOID } },
        11: { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: ['9', 0], reference_latents_method: 'index_timestep_zero' } },
        12: { class_type: 'FluxKontextMultiReferenceLatentMethod', inputs: { conditioning: ['10', 0], reference_latents_method: 'index_timestep_zero' } },
        13: { class_type: 'VAEEncode', inputs: { pixels: ['5', 0], vae: ['3', 0] } },
        14: { class_type: 'KSampler', inputs: { model: ['8', 0], positive: ['11', 0], negative: ['12', 0], latent_image: ['13', 0], seed, steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 } },
        15: { class_type: 'VAEDecode', inputs: { samples: ['14', 0], vae: ['3', 0] } },
        16: { class_type: 'SaveImage', inputs: { images: ['15', 0], filename_prefix: 'photo_booth/picture' } },
    };
}

/**
 * avoid: with the 4-step recipe at strength 1, Comfy skips the "avoid" words completely. When she wrote some, the
 * first half (where the movement is decided) runs at strength 2, so they count. That half then takes twice as long.
 */
export function buildClip({ models: m, image, idea, seed, width, height, frames, loop, avoid = '' }) {
    const shared = { steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'simple', positive: ['11', 0], negative: ['11', 1] };
    const start = { positive: ['9', 0], negative: ['10', 0], vae: ['4', 0], width, height, length: frames, batch_size: 1, start_image: ['12', 0] };
    return {
        1: { class_type: 'UNETLoader', inputs: { unet_name: m.wanHigh, weight_dtype: 'default' } },
        2: { class_type: 'UNETLoader', inputs: { unet_name: m.wanLow, weight_dtype: 'default' } },
        3: { class_type: 'CLIPLoader', inputs: { clip_name: m.wanClip, type: 'wan', device: 'default' } },
        4: { class_type: 'VAELoader', inputs: { vae_name: m.wanVae } },
        5: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: m.wanLoraHigh, strength_model: 1 } },
        6: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['2', 0], lora_name: m.wanLoraLow, strength_model: 1 } },
        7: { class_type: 'ModelSamplingSD3', inputs: { model: ['5', 0], shift: 5 } },
        8: { class_type: 'ModelSamplingSD3', inputs: { model: ['6', 0], shift: 5 } },
        9: { class_type: 'CLIPTextEncode', inputs: { clip: ['3', 0], text: clipWords(idea) } },
        10: { class_type: 'CLIPTextEncode', inputs: { clip: ['3', 0], text: avoid ? `${CLIP_AVOID}, ${avoid}` : CLIP_AVOID } },
        // same picture first and last = the clip ends where it began
        11: loop
            ? { class_type: 'WanFirstLastFrameToVideo', inputs: { ...start, end_image: ['12', 0] } }
            : { class_type: 'WanImageToVideo', inputs: start },
        12: { class_type: 'LoadImage', inputs: { image: asset(image) } },
        13: { class_type: 'KSamplerAdvanced', inputs: { ...shared, cfg: avoid ? 2 : 1, model: ['7', 0], add_noise: 'enable', noise_seed: seed, latent_image: ['11', 2], start_at_step: 0, end_at_step: 2, return_with_leftover_noise: 'enable' } },
        14: { class_type: 'KSamplerAdvanced', inputs: { ...shared, model: ['8', 0], add_noise: 'disable', noise_seed: 0, latent_image: ['13', 0], start_at_step: 2, end_at_step: 10000, return_with_leftover_noise: 'disable' } },
        15: { class_type: 'VAEDecode', inputs: { samples: ['14', 0], vae: ['4', 0] } },
        16: { class_type: 'SaveAnimatedWEBP', inputs: { images: ['15', 0], filename_prefix: 'photo_booth/clip', fps: FPS, lossless: false, quality: 90, method: 'default' } },
        17: { class_type: 'CreateVideo', inputs: { images: ['15', 0], fps: FPS } },
        18: { class_type: 'SaveVideo', inputs: { video: ['17', 0], filename_prefix: 'photo_booth/clip', format: 'auto', codec: 'auto' } },
    };
}

/** Words this area doesn't draw. Characters here are adults, and pictures stay clothed. */
const YOUNG = /\b(child(ren|ish)?|kids?|minors?|teen(age|ager|agers|s)?|preteens?|toddlers?|infants?|loli\w*|shota\w*|under-?age\w*|baby ?(face|girl|boy)\w*|little (girl|boy)s?|young(er)? (girl|boy)s?|school\w*|classrooms?|students?|cheerleaders?|kindergar\w*|juvenile|(1[0-7]|[1-9])[ -]?(yo|y\/o|years?[ -]old))\b/i;
const EXPLICIT = /\b(nudes?|nudity|naked|nsfw|topless|bottomless|undress\w*|strip(ping|tease|s down)|sex\w*|porn\w*|hentai|nipples?|areola\w*|genital\w*|pussy|vagina\w*|penis\w*|cocks?|dicks?|cum\w*|orgasm\w*|masturbat\w*|blow ?jobs?|fuck\w*|explicit)\b/i;

export function checkIdea(text) {
    const t = String(text || '');
    if (YOUNG.test(t)) return 'young';
    if (EXPLICIT.test(t)) return 'explicit';
    return '';
}

/** The avoid box may list anything except what keeps her a dressed adult. */
const KEEPS = /\b(cloth(es|ed|ing)?|dress(ed|es)?|outfits?|shirts?|tops?|bras?|bikinis?|underwear|panties|pants|skirts?|shorts|fabric|garments?|covered|adults?|grown|mature|old(er)?|wom[ae]n)\b/i;
export const checkAvoid = (text) => KEEPS.test(String(text || ''));
