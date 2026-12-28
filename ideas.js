/**
 * Reply ideas: the lines you can tap instead of typing. They come from ✨ here, or from the SillyTavern-Choices
 * extension when it already made some for her newest line, so the same reply is never asked for twice.
 * Only this stage's own row is drawn here. What Choices saved on the chat is read, never changed.
 */

const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/* a model that got stuck: "la lala la lala la lala" */
export function isStuck(text) {
    const words = plain(text).split(' ').filter(Boolean);
    /* "lalala" inside a word; laughing (hahaha) and stretched letters (aaaah) are fine */
    const loop = plain(text).match(/([a-z]{2,4})\1{2,}/);
    if (loop && !/^(h[aeio]|[aeio]h)+$/.test(loop[1]) && !/^(.)\1+$/.test(loop[1])) return true;
    if (/(\S+(?: \S+){0,2})(?: \1){2,}/.test(words.join(' '))) return true;
    if (words.filter((w) => /^(.{2,3})\1+$/.test(w)).length * 2 >= words.length) return true;
    return words.length >= 8 && new Set(words).size / words.length < 0.45;
}

/* clean lines, each one once, none that you already said or that was just offered */
export function cleanIdeas(list, { said = [], max = 5 } = {}) {
    const seen = new Set(said.map(plain).filter(Boolean));
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
        const bareOf = (t) => t.replace(/^[\s"“'`]+|[\s"”'`]+$/g, '');
        const text = bareOf(bareOf(String(item || '')).replace(/^[A-H][.)]\s+/, ''));
        const key = plain(text);
        if (key.length < 2 || text.length > 220 || seen.has(key) || isStuck(text)) continue;
        seen.add(key);
        out.push(text);
        if (out.length === max) break;
    }
    return out;
}

const lines = (ctx) => (Array.isArray(ctx.chat) ? ctx.chat : []);
export const yourLines = (ctx, n = 6) => lines(ctx).filter((m) => m?.is_user && !m.is_system).slice(-n).map((m) => m.mes);

export function choicesOn(ctx) {
    const c = ctx.extensionSettings?.sillytavern_choices;
    return !!c && c.enabled !== false;
}

/* what Choices made for her newest line; its sets for older lines are leftovers */
export function choiceIdeas(ctx) {
    const chat = lines(ctx);
    const last = chat[chat.length - 1];
    if (!choicesOn(ctx) || !last || last.is_user || last.is_system) return [];
    return cleanIdeas(ctx.chatMetadata?.st_choices?.[String(chat.length - 1)], { said: yourLines(ctx) });
}

/* Choices' own buttons in the SillyTavern chat: broken lines go, and a tapped idea is sent as words, not as code */
export function tidyChoices(ctx, save) {
    for (const b of document.querySelectorAll('.st-choices-btn:not([data-duet])')) {
        b.dataset.duet = '1';
        if (isStuck(b.dataset.choiceText || b.textContent)) b.style.setProperty('display', 'none', 'important');
    }
    const c = ctx.extensionSettings?.sillytavern_choices;
    if (c && /^\s*`+\s*\{\{suggestionText\}\}\s*`+\s*$/.test(String(c.llm_prompt_impersonate || ''))) {
        c.llm_prompt_impersonate = '{{suggestionText}}';
        save();
    }
}
