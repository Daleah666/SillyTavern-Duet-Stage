/**
 * Duet Stage visual-novel shell.
 *
 * Your persona stands on the left, the SillyTavern character on the right,
 * and the open chat runs between them. Send, Continue and Reroll call
 * SillyTavern's own generate / swipe path, so the connected API is the one
 * already configured in SillyTavern. Nothing here stores an API key.
 *
 * The column, dock, stow and #duet-side-panel contract stay in index.js.
 * Card Creator can still insert tabs in front of #duet-rail-body.
 */

import { ensureFeatures, FEATURES, featureOn, setFeature } from './features.js';
import { fileNameOf, isImageName, labelFromName, originalImage } from './images.js';
import { catalogCastNames, catalogEntries, characterForFile } from './library-transfer.js';
import { bootStand, fidget, hop, isBoxed, place, showPicture, tidyPick } from './stand.js';
import { chipsHTML, flip, mixCount, mixHTML, mixOf, mixPrompt, mixVoice, okOwn, surprise } from './mix.js';
import { applyMoves, askFor, askLine, grownUp, nowOf, readMoves, statPrefs, statsHTML, statsOf, statsPrompt, topOf, valueOf } from './stats.js';
import { galleryVideos, isVideo, moveName, newVideos, signOf } from './moves.js';
import { choiceIdeas, choicesOn, cleanIdeas, tidyChoices, yourLines } from './ideas.js';
import { bare, dwell, isMoving, makeIdle, mixFor, movingOnly } from './idle.js';
import { relHTML, relOf, relPrompt, statusFromWords, statusOf } from './bond.js';
import { castGridHTML, folderPrefs, foldersOf, makeFolder, putIn, tagsOf, takeOut, tidyIdeas, unfold } from './castfolders.js';
import { shelfHTML } from './librarylook.js';
import { bootBackstage, ownStats } from './backstage.js';
import { emojiFor, makeTypist, sprinkle, styleFor, tint } from './livetype.js';
import { cameBack, makeAutoSend, workingOf } from './working.js';
import { bootWindows } from './windows.js';
import { NEWS, newsHTML } from './whatsnew.js';
import { TOOL_ICONS, boxPrefs, hush, popHTML, sayLine, short, sizeOf } from './chatbox.js';
import {
    beginSignIn,
    beginSignInHere,
    buildHubDocument,
    downloadOriginal,
    driveErrorText,
    driveSignedIn,
    hydrateDrive,
    listHubPictures,
    loadHub,
    redirectUri,
    saveHub,
    signOutDrive,
} from './drive.js';

const MOODS = ['neutral', 'happy', 'flirty', 'smug', 'shy', 'flustered', 'sad', 'angry', 'surprised', 'curious', 'thinking', 'tired'];
const GATED = new Set(['chats', 'cast', 'card', 'memory', 'library', 'subl', 'inner', 'solo', 'drive', 'mirror']);
const MOOD_ALIAS = {
    idle: 'neutral', calm: 'neutral', serious: 'neutral', joy: 'happy', joyful: 'happy', excited: 'happy',
    playful: 'smug', teasing: 'smug', love: 'flirty', loving: 'flirty', embarrassed: 'flustered', blushing: 'flustered',
    nervous: 'shy', hurt: 'sad', anger: 'angry', annoyed: 'angry', surprise: 'surprised', confused: 'curious',
    thoughtful: 'thinking', sleepy: 'tired',
};
/* SillyTavern's own feeling names, so a clip called desire-come-here-idle.gif counts as a desire clip and not as a calm one */
const FEELINGS = new Set(['admiration', 'amusement', 'anger', 'annoyance', 'approval', 'caring', 'confusion', 'curiosity', 'desire', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'excitement', 'fear', 'gratitude', 'grief', 'joy', 'love', 'nervousness', 'optimism', 'pride', 'realization', 'relief', 'remorse', 'sadness', 'surprise']);
const FEELING_MOOD = { amusement: 'smug', desire: 'flirty', embarrassment: 'flustered', excitement: 'happy', sadness: 'sad', curiosity: 'curious', nervousness: 'shy', fear: 'scared', admiration: 'flirty', caring: 'flirty', approval: 'happy', gratitude: 'happy', optimism: 'happy', relief: 'happy', pride: 'smug', realization: 'curious' };
const NEUTRAL = ['neutral', 'normal', 'base', 'default', 'idle', 'standing', 'stand'];
/* Card Creator's rule for an idle clip, so both extensions agree on which of her files loop */
const IDLE_CLIP = /\.gif$|(?:^|[-_ ])(idle|breath|cycle|bounce|sway|flourish|wave)(?:[-_. ]|$)/i;
/* Card Creator's names for where you two stand, from its first four bars */
const HEART_STAGES = [[0, 'Strangers'], [20, 'Friendly'], [40, 'Close friends'], [60, 'Crushing'], [78, 'Sweethearts'], [92, 'Devoted']];
/* the scene notes on the game panel: what the AI may fill, and how long each may be */
const SCENE_FIELDS = [['scene', 200], ['mood', 40], ['quest', 160], ['bond', 48]];

const hooks = {
    setDock: () => {},
    setStowed: () => {},
    settings: () => ({}),
    saveSettings: () => {},
    applyLayout: () => {},
    refreshStage: () => {},
};

const S = {
    drawer: '',
    drawerDirty: true,
    castSide: 'r',
    castQ: '',
    findQ: '',
    busy: false,
    quiet: false,
    listening: false,
    timer: 0,
    overlayTimer: 0,
    bound: false,
    logSig: '',
    sug: [],
    sugKey: '',
    sugBusy: false,
    thinkFor: null,
    gameSig: '',
    fillBusy: false,
    fillDone: null,
    relOpen: false,
    cast: { open: '', picking: false, picked: new Set(), sure: false, drag: '' },
    lib: { filter: 'all', edit: false, sure: '' },
    logShow: 120,
    logEnd: true,
    stick: true,
    arm: null,
    pop: { kind: '', bgs: null, idles: null },
};

let recognition = null;

function getCtx() {
    return SillyTavern.getContext();
}

function prefs() {
    const s = hooks.settings();
    if (!s.subl || typeof s.subl !== 'object') s.subl = { on: false, phrases: '', everyS: 7, alpha: 0.34 };
    if (typeof s.subl.on !== 'boolean') s.subl.on = false;
    if (typeof s.subl.phrases !== 'string') s.subl.phrases = '';
    if (typeof s.subl.everyS !== 'number' || !Number.isFinite(s.subl.everyS)) s.subl.everyS = 7;
    s.subl.everyS = Math.min(60, Math.max(2, Math.round(s.subl.everyS)));
    if (typeof s.subl.alpha !== 'number' || !Number.isFinite(s.subl.alpha)) s.subl.alpha = 0.34;
    s.subl.alpha = Math.min(0.85, Math.max(0.12, s.subl.alpha));
    if (!s.inner || typeof s.inner !== 'object') s.inner = { on: false, byAvatar: {} };
    if (typeof s.inner.on !== 'boolean') s.inner.on = false;
    if (!s.inner.byAvatar || typeof s.inner.byAvatar !== 'object') s.inner.byAvatar = {};
    if (typeof s.leftAvatar !== 'string') s.leftAvatar = '';
    if (typeof s.personaKey !== 'string') s.personaKey = '';
    if (typeof s.solo !== 'boolean') s.solo = false;
    if (typeof s.navCollapsed !== 'boolean') s.navCollapsed = false;
    if (s.vnStageInit !== true) s.vnStageInit = false;
    if (typeof s.sugType !== 'string') s.sugType = 'spicy';
    if (typeof s.sugAuto !== 'boolean') s.sugAuto = false;
    if (typeof s.calm !== 'boolean') s.calm = false;
    if (!s.pins || typeof s.pins !== 'object') s.pins = {};
    folderPrefs(s);
    boxPrefs(s);
    return s;
}

function savePrefs() {
    hooks.saveSettings();
}

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    }[ch]));
}

function toast(kind, text) {
    try {
        const fn = window.toastr && window.toastr[kind];
        if (typeof fn === 'function') fn.call(window.toastr, text, 'Duet Stage');
        else console.info('[st-duet-stage]', text);
    } catch (e) {
        console.info('[st-duet-stage]', text);
    }
}

function formHeaders() {
    const headers = getCtx().getRequestHeaders?.({ omitContentType: true }) || {};
    delete headers['Content-Type'];
    delete headers['content-type'];
    return headers;
}

function jsonHeaders() {
    return getCtx().getRequestHeaders?.() || { 'Content-Type': 'application/json' };
}

function activeIndex(ctx) {
    const id = ctx.characterId;
    if (id == null || id === '' || ctx.characters?.[id] == null) return -1;
    return Number(id);
}

function activeChar(ctx) {
    if (ctx.groupId) {
        const chars = Array.isArray(ctx.characters) ? ctx.characters : [];
        const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
        for (let i = chat.length - 1; i >= 0; i--) {
            const message = chat[i];
            if (!message || message.is_user || message.is_system) continue;
            const raw = message.original_avatar || '';
            const byAvatar = raw && chars.find((ch) => ch && (ch.avatar === raw || String(raw).includes(ch.avatar)));
            if (byAvatar) return byAvatar;
            const byName = message.name && chars.find((ch) => ch && ch.name === message.name);
            if (byName) return byName;
        }
        const group = Array.isArray(ctx.groups) ? ctx.groups.find((g) => g && g.id === ctx.groupId) : null;
        const first = group?.members?.[0];
        return (first && chars.find((ch) => ch && ch.avatar === first)) || null;
    }
    const index = activeIndex(ctx);
    return index >= 0 ? ctx.characters[index] : null;
}

function charByAvatar(ctx, avatar) {
    if (!avatar) return null;
    return (ctx.characters || []).find((ch) => ch && ch.avatar === avatar) || null;
}

function field(ch, key) {
    if (!ch) return '';
    const data = ch.data && typeof ch.data === 'object' ? ch.data : null;
    const fromData = data && data[key];
    if (fromData != null && fromData !== '') return fromData;
    const top = ch[key];
    return top == null ? '' : top;
}

function hueOf(name) {
    let h = 0;
    const text = String(name || 'stage');
    for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
    return h % 360;
}

function personaMap(ctx) {
    const map = ctx.powerUserSettings?.personas;
    return map && typeof map === 'object' ? map : {};
}

function currentPersonaKey(ctx) {
    const s = prefs();
    const map = personaMap(ctx);
    if (s.personaKey && map[s.personaKey]) return s.personaKey;
    const name = ctx.name1 || '';
    const found = Object.entries(map).find(([, label]) => label === name);
    return found ? found[0] : '';
}

function personaName(ctx) {
    const key = currentPersonaKey(ctx);
    const map = personaMap(ctx);
    return (key && map[key]) || ctx.name1 || 'You';
}

function thumb(type, file) {
    if (!file || typeof getCtx().getThumbnailUrl !== 'function') return '';
    try {
        return getCtx().getThumbnailUrl(type, file);
    } catch {
        return '';
    }
}

function fileStem(p) {
    return fileBase(p).toLowerCase();
}

function fileBase(p) {
    const file = String(p || '').split('?')[0].split('/').pop();
    return String(file || '').replace(/\.[^.]+$/, '');
}

function bestSprite(list, label) {
    const want = String(label || '').toLowerCase();
    if (!want || !Array.isArray(list)) return '';
    const matches = list.filter((s) => String(s?.label || '').toLowerCase() === want && s.path);
    if (!matches.length) return '';
    return (matches.find((s) => fileStem(s.path) === want) || matches[0]).path;
}

function spriteFolders(ch) {
    const stem = String(ch?.avatar || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim();
    const name = String(ch?.name || '').trim();
    const folders = [];
    const overrides = getCtx().extensionSettings?.expressionOverrides;
    if (Array.isArray(overrides) && stem) {
        const hit = overrides.find((e) => e && e.name === stem && e.path);
        if (hit?.path) folders.push(String(hit.path));
    }
    if (stem) folders.push(stem);
    if (name && !folders.includes(name)) folders.push(name);
    return folders;
}

/* one look at a folder a minute is enough; adding or deleting a picture forgets it */
const spriteLists = new Map();

async function fetchSprites(folder) {
    const kept = spriteLists.get(folder);
    if (kept && Date.now() - kept.at < 60000) return kept.list;
    const list = await askSprites(folder);
    spriteLists.set(folder, { at: Date.now(), list });
    return list;
}

async function askSprites(folder) {
    const res = await fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data.filter((s) => s && s.path && s.label) : [];
}

async function loadSprites(ch) {
    const folders = spriteFolders(ch);
    for (const folder of folders) {
        try {
            const list = await fetchSprites(folder);
            if (list.length) return { folder, list };
        } catch (e) {
            console.warn('[st-duet-stage] sprites', folder, e);
        }
    }
    return { folder: folders[0] || '', list: [] };
}

function moodIn(text) {
    const match = String(text || '').match(/\[([a-z][a-z -]{1,24})\]/i);
    if (!match) return '';
    const raw = match[1].toLowerCase().trim();
    if (MOODS.includes(raw)) return raw;
    return MOOD_ALIAS[raw] || '';
}

function expressionNow() {
    const holder = document.getElementById('expression-holder');
    if (!holder) return { src: '', label: '' };
    const imgs = [...holder.querySelectorAll('img.expression')].filter((img) => img.getAttribute('src'));
    const img = imgs[imgs.length - 1];
    if (!img) return { src: '', label: '' };
    return {
        src: img.getAttribute('src') || '',
        label: (img.getAttribute('data-expression') || '').toLowerCase(),
    };
}

function mesText(message) {
    if (!message) return '';
    if (Array.isArray(message.swipes) && typeof message.swipe_id === 'number' && typeof message.swipes[message.swipe_id] === 'string') {
        return message.swipes[message.swipe_id];
    }
    return String(message.mes || '');
}

function formatMes(text, message, id) {
    const ctx = getCtx();
    let body = String(text || '');
    try {
        if (typeof ctx.substituteParams === 'function') body = ctx.substituteParams(body);
    } catch { /* leave raw */ }
    try {
        if (typeof ctx.messageFormatting === 'function') {
            return ctx.messageFormatting(body, message?.name || '', !!message?.is_system, !!message?.is_user, id);
        }
    } catch (e) {
        console.warn('[st-duet-stage] format', e);
    }
    return esc(body).replace(/\n/g, '<br>');
}

function connected(ctx) {
    return ctx.onlineStatus && ctx.onlineStatus !== 'no_connection';
}

function lastSpeakerIsChar(ctx) {
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    for (let i = chat.length - 1; i >= 0; i--) {
        const message = chat[i];
        if (!message || message.is_system) continue;
        return !message.is_user;
    }
    return false;
}

/* ---------------- mount ---------------- */

function icon(name) {
    const paths = {
        pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
        cast: '<rect x="8.5" y="4" width="7" height="13" rx="2"/><path d="M5.5 6.5v8M18.5 6.5v8M3 9v3M21 9v3"/>',
        card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.5c.6-1.6 1.8-2.5 3.2-2.5s2.6.9 3.2 2.5M14.5 10h4"/>',
        brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
        panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
        dots: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
        search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/>',
        spark: '<path d="M12 3l1.6 4.8L18.5 9.5 13.6 11 12 16l-1.6-5L5.5 9.5 10.4 7.8z"/>',
        gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
        still: '<circle cx="12" cy="5.5" r="2"/><path d="M12 8v7M8.5 11h7M12 15l-2.5 5M12 15l2.5 5"/>',
        chat: '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2z"/>',
    };
    return `<svg class="sic" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
}

function mount() {
    if (document.getElementById('duet-vn')) return;
    const root = document.createElement('div');
    root.id = 'duet-vn';
    root.innerHTML = `
<aside id="duet-nav" aria-label="Duet Staging">
  <div class="dv-brandrow">
    <button type="button" class="dv-brand" data-act="nav" data-nav=""><span class="dv-mark">${icon('spark')}</span><b class="lbl">Duet Staging</b></button>
    <button type="button" class="dv-icon" data-act="focus-find" data-duet-tip="Find characters and panels (Ctrl+K)" aria-label="Find">${icon('search')}</button>
    <button type="button" class="dv-icon" id="duet-nav-collapse" data-act="collapse-nav" data-duet-tip="Collapse sidebar" aria-label="Collapse sidebar">${icon('panel')}</button>
  </div>
  <div class="dv-search lbl">
    <input id="duet-search" type="search" placeholder="Find windows, settings, people" aria-label="Find characters, chats and panels" autocomplete="off">
    <kbd>Ctrl K</kbd>
    <div id="duet-find" hidden role="listbox"></div>
  </div>
  <nav class="dv-nav" aria-label="Sections">
    <button type="button" data-act="nav" data-nav="chats" data-feature="chats">${icon('pen')}<span class="lbl">New chat</span></button>
    <button type="button" data-act="nav" data-nav="cast" data-feature="cast">${icon('cast')}<span class="lbl">Cast</span></button>
    <button type="button" data-act="nav" data-nav="card" data-feature="card">${icon('card')}<span class="lbl">Card</span></button>
    <button type="button" data-act="nav" data-nav="memory" data-feature="memory">${icon('brain')}<span class="lbl">Memory</span></button>
    <button type="button" data-act="nav" data-nav="library" data-feature="library">${icon('panel')}<span class="lbl">Library</span></button>
    <button type="button" data-act="nav" data-nav="subl" data-feature="subl">${icon('brain')}<span class="lbl">Subliminals</span></button>
    <button type="button" data-act="nav" data-nav="inner" data-feature="inner">${icon('pen')}<span class="lbl">Inner voice</span></button>
    <button type="button" data-act="nav" data-nav="solo" data-feature="solo">${icon('panel')}<span class="lbl">Solo Stage</span></button>
    <button type="button" data-act="nav" data-nav="more">${icon('dots')}<span class="lbl">More</span></button>
    <button type="button" id="duet-news-btn" data-act="nav" data-nav="updates" title="What's new">${icon('spark')}<span class="lbl">What's new</span></button>
  </nav>
  <div class="dv-sec lbl"><i></i>Characters</div>
  <div id="duet-recent" class="dv-recent lbl" aria-label="Recent characters"></div>
  <button type="button" class="dv-you" id="duet-you" data-act="nav" data-nav="cast" data-side="l" data-feature="cast">
    <span class="av" id="duet-you-av">?</span>
    <span class="lbl"><b id="duet-you-name">You</b><small id="duet-you-sub">Pick someone to talk to</small></span>
  </button>
</aside>
<div id="duet-scene">
  <div id="duet-bg" class="dv-bg" aria-hidden="true"></div>
  <div id="duet-her" class="dv-her" aria-hidden="true"></div>
  <figure class="dv-fig l" id="duet-fig-l" data-act="nav" data-nav="cast" data-side="l" title="You. Tap to change"></figure>
  <figure class="dv-fig r" id="duet-fig-r"><button type="button" id="duet-sign" class="dv-sign" data-act="sign" hidden></button></figure>
  <aside id="duet-game" class="dv-game" aria-label="Game panel" hidden></aside>
  <div id="duet-subl" hidden></div>
  <div id="duet-drift" hidden></div>
  <div id="duet-banner" class="dv-banner" hidden></div>
  <section id="duet-log" class="dv-log" aria-live="polite" aria-label="Conversation"></section>
  <button type="button" id="duet-down" class="dv-down" data-act="log-down" aria-label="Back to the newest line" hidden>↓ Newest</button>
  <form id="duet-composer" class="dv-composer" autocomplete="off">
    <header class="dv-bar">
      <button type="button" class="dv-chars" data-act="nav" data-nav="cast" data-feature="cast" data-duet-tip="Characters: choose who you're talking to">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".16"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10.5" r="1.2" fill="currentColor"/><circle cx="15" cy="10.5" r="1.2" fill="currentColor"/><path d="M8.6 14.2c.9 1.3 2.1 2 3.4 2s2.5-.7 3.4-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        <b>Characters</b>
      </button>
      <button type="button" class="dv-who" data-act="nav" data-nav="cast" data-side="l" data-feature="cast" data-duet-tip="Your side"><span class="av" id="duet-chip-l">?</span><b id="duet-chip-l-name">You</b></button>
      <button type="button" class="dv-who r" data-act="nav" data-nav="cast" data-side="r" data-feature="cast" data-duet-tip="Their side"><span class="av" id="duet-chip-r">?</span><b id="duet-chip-r-name">Them</b></button>
      <div class="dv-title"><b id="duet-title">Duet Staging</b><span id="duet-sub">SillyTavern</span></div>
      <button type="button" class="dv-ic" data-act="nav" data-nav="chats" data-feature="chats" data-duet-tip="New chat and past chats" aria-label="New chat and past chats">${icon('pen')}</button>
      <button type="button" class="dv-ic" data-act="nav" data-nav="memory" data-feature="memory" data-duet-tip="What she remembers" aria-label="Memory">${icon('brain')}</button>
      <button type="button" class="dv-ic" id="duet-info-btn" data-act="toggle-info" data-duet-tip="Show or hide the info panel" aria-label="Info panel">${TOOL_ICONS.info}</button>
      <button type="button" class="dv-plus" data-act="nav" data-nav="cast" data-side="r" data-feature="cast" data-duet-tip="Add or create a character" aria-label="Add or create a character">+</button>
    </header>
    <button type="button" id="duet-untuck" data-act="box-tuck" aria-label="Open the chat again"><b>▴ Chat</b><span></span></button>
    <div id="duet-work" class="dv-work"><div id="duet-work-now" role="status"></div><div id="duet-work-auto"></div></div>
    <div id="duet-pop" class="dv-pop" role="dialog" aria-label="Chat box tools" hidden></div>
    <div id="duet-mixrow" class="dv-mixrow" hidden aria-label="Mix that is on"></div>
    <div id="duet-sug" class="dv-sug" hidden aria-label="Suggested replies"></div>
    <div class="dv-write">
      <textarea id="duet-ta" rows="2" placeholder="Pick a character to talk to" aria-label="Message" title="Enter sends. Shift+Enter makes a new line. [mood] sets her face."></textarea>
      <button type="button" id="duet-mic" class="dv-mic" data-act="mic" data-duet-tip="Speak the message" aria-label="Microphone">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/></svg>
      </button>
    </div>
    <footer class="dv-row">
      <button type="button" class="dv-ic" id="duet-sug-btn" data-act="suggest" data-feature="suggest" data-duet-tip="Suggest three replies in the style on the right" aria-label="Suggest replies">✨</button>
      <button type="button" class="dv-ic dv-dots3" id="duet-tools-btn" data-act="box-tools" data-duet-tip="More tools" aria-label="More tools">⋯</button>
      <span class="dv-tools" role="group" aria-label="Tools">
        <button type="button" class="dv-ic" data-act="nav" data-nav="library" data-feature="library" data-duet-tip="Her pictures" aria-label="Her pictures">${TOOL_ICONS.brush}</button>
        <button type="button" class="dv-ic" data-act="pop" data-pop="bg" data-duet-tip="Background" aria-label="Background">${TOOL_ICONS.photo}</button>
        <button type="button" class="dv-ic" data-act="pop" data-pop="voice" data-duet-tip="Voice: read the lines aloud" aria-label="Voice">♪</button>
        <button type="button" class="dv-ic" data-act="pop" data-pop="send" data-duet-tip="Send by itself after a quiet minute" aria-label="Send by itself">⏱</button>
        <button type="button" class="dv-ic" data-act="pop" data-pop="look" data-duet-tip="Look: text size, bubbles, glow" aria-label="Look">✦</button>
        <button type="button" class="dv-ic" id="duet-short-btn" data-act="box-short" data-duet-tip="Tall or short chat" aria-label="Short chat">◱</button>
        <button type="button" class="dv-ic" data-act="box-tuck" data-duet-tip="Tuck the chat away" aria-label="Tuck the chat away">▾</button>
      </span>
      <span class="dv-grow"></span>
      <button type="button" class="dv-count" id="duet-count" data-act="pop" data-pop="size" data-duet-tip="How much the next reply reads" aria-label="Token meter" hidden><b></b><i><u></u></i></button>
      <button type="button" id="duet-continue" class="dv-ghost" data-act="continue">Continue</button>
      <select id="duet-sug-type" data-feature="suggest" aria-label="Reply type for suggestions" data-duet-tip="Reply type for ✨ suggestions">${SUG_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <button type="button" id="duet-reroll" class="dv-ghost" data-act="reroll">Reroll</button>
      <button type="button" id="duet-stop" data-act="stop" hidden>Stop</button>
      <button type="submit" id="duet-send" class="primary">Send</button>
    </footer>
  </form>
  <div id="duet-under" class="dv-under">
    <button type="button" class="dv-uic" data-act="show-column" data-duet-tip="Show the SillyTavern chat column" aria-label="Show the SillyTavern chat column">${icon('chat')}</button><span class="dv-ulbl">ST chat</span>
    <button type="button" class="dv-uic" data-act="pop" data-pop="idle" data-duet-tip="Her moves: every moving clip she has" aria-label="Her moves">${TOOL_ICONS.idle}</button><span class="dv-ulbl">Her moves</span>
    <button type="button" class="dv-uic" data-act="pop" data-pop="mix" data-feature="mix" data-duet-tip="Mix: how she acts and how you act" aria-label="Mix">${TOOL_ICONS.mix}</button><span class="dv-ulbl" data-feature="mix">Mix</span>
    <button type="button" class="dv-uic" id="duet-calm" data-act="calm" aria-pressed="false" data-duet-tip="Calm: one gentle moving loop, no other changes" aria-label="Calm">${icon('still')}</button><span class="dv-ulbl">Calm</span>
    <button type="button" class="dv-uic" data-act="nav" data-nav="settings" data-duet-tip="Stage settings" aria-label="Settings">${icon('gear')}</button><span class="dv-ulbl">Settings</span>
  </div>
  <button type="button" id="duet-muse" data-act="muse" aria-label="Muse, the stage dragon" data-duet-tip="Muse">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="34" cy="40" rx="16" ry="12" fill="#c084fc"/>
      <ellipse cx="18" cy="36" rx="10" ry="9" fill="#d8b4fe"/>
      <path d="M10 28l4 8M14 24l2 8M22 22l-1 8" stroke="#f5d0fe" stroke-width="2" stroke-linecap="round"/>
      <circle cx="14" cy="34" r="1.4" fill="#2e1064"/>
      <circle cx="20" cy="33" r="1.4" fill="#2e1064"/>
      <path d="M12 39c2 2 6 2 8 0" stroke="#6b21a8" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M46 34c8 2 12 10 8 16" stroke="#a855f7" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M28 28c2-10 12-12 14-4" fill="#e9d5ff"/>
    </svg>
    <span id="duet-muse-say" hidden></span>
  </button>
  <div id="duet-drawer" class="dv-drawer" hidden></div>
</div>`;
    document.body.append(root);
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    root.addEventListener('submit', (ev) => {
        ev.preventDefault();
        send().catch((e) => console.warn('[st-duet-stage] send', e));
    });
    const ta = document.getElementById('duet-ta');
    ta.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
        let sendOnEnter = true;
        try {
            if (typeof getCtx().shouldSendOnEnter === 'function') sendOnEnter = getCtx().shouldSendOnEnter() !== false;
        } catch { /* default enter sends */ }
        if (!sendOnEnter) return;
        ev.preventDefault();
        send().catch((e) => console.warn('[st-duet-stage] send', e));
    });
    const form = document.getElementById('duet-composer');
    const scene = document.getElementById('duet-scene');
    if (form && scene && typeof ResizeObserver === 'function') {
        new ResizeObserver(() => scene.style.setProperty('--duet-comp-h', `${form.offsetHeight}px`)).observe(form);
    }
    document.getElementById('duet-search').addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            ev.stopPropagation();
            closeFind();
        }
    });
}

/* ---------------- render ---------------- */

function scheduleRender() {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => {
        renderChrome();
        renderLog();
        renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
        if (!S.busy && (S.drawer === 'cast' || S.drawer === 'chats')) {
            S.drawerDirty = true;
            renderDrawer();
        }
    }, 70);
}

function renderChrome() {
    const ctx = getCtx();
    const you = personaName(ctx);
    const them = activeChar(ctx);
    const youName = document.getElementById('duet-you-name');
    const chipL = document.getElementById('duet-chip-l-name');
    const chipR = document.getElementById('duet-chip-r-name');
    const sub = document.getElementById('duet-sub');
    if (youName) youName.textContent = you;
    const youSub = document.getElementById('duet-you-sub');
    if (youSub) youSub.textContent = them?.name ? `Talking to ${them.name}` : 'Pick someone to talk to';
    if (chipL) chipL.textContent = you;
    if (chipR) chipR.textContent = them?.name || (ctx.groupId ? (ctx.name2 || 'Group') : 'Them');
    const title = document.getElementById('duet-title');
    if (title) title.textContent = them?.name || (ctx.groupId ? (ctx.name2 || 'Group') : 'Duet Staging');
    if (sub) {
        if (!them && !ctx.groupId) sub.textContent = 'Pick someone from Cast';
        else if (!connected(ctx)) sub.textContent = 'Connect an API to reply';
        else sub.textContent = String(ctx.onlineStatus || 'Connected');
    }
    const youAv = document.getElementById('duet-you-av');
    const chipLAv = document.getElementById('duet-chip-l');
    const key = currentPersonaKey(ctx);
    const url = key ? thumb('persona', key) : '';
    paintAv(youAv, url, you);
    paintAv(chipLAv, url, you);
    const chipRAv = document.getElementById('duet-chip-r');
    paintAv(chipRAv, them ? thumb('avatar', them.avatar) : '', them?.name || '?');
    const ta = document.getElementById('duet-ta');
    if (ta && document.activeElement !== ta) {
        ta.placeholder = them ? `Say something to ${them.name}…` : 'Pick a character to talk to';
    }
    const banner = document.getElementById('duet-banner');
    if (banner) {
        const show = !them && !ctx.groupId;
        banner.hidden = !show;
        banner.textContent = show
            ? 'SillyTavern keeps the characters, chats and the AI connection. Pick someone in Cast to bring them on stage.'
            : '';
    }
    document.querySelectorAll('#duet-vn [data-feature]').forEach((el) => {
        el.hidden = !featureOn(prefs(), el.getAttribute('data-feature'));
    });
    document.getElementById('duet-scene')?.classList.toggle('is-solo', featureOn(prefs(), 'solo') && !!prefs().solo);
    document.getElementById('duet-scene')?.classList.toggle('is-habit', habitOn(ctx));
    renderGame();
    document.body.classList.toggle('duet-calm', !!prefs().calm);
    document.querySelectorAll('#duet-nav [data-nav]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-nav') === S.drawer && S.drawer !== ''));
    });
    document.getElementById('duet-news-btn')?.classList.toggle('has-news', prefs().seenNews !== NEWS[0].v);
    renderRecent();
    renderComposerState();
    const scene = document.getElementById('duet-scene');
    if (scene) {
        /* the Duet Staging colours: lime for you, her card's own colour or pink for her */
        const own = String(them?.data?.extensions?.companion_stage?.color || '');
        scene.style.setProperty('--lc', '#c9f07a');
        scene.style.setProperty('--rc', /^#[0-9a-f]{6}$/i.test(own) ? own : '#ff7cbf');
    }
}

/* The talk layout: whenever a character is on stage, she takes the right panel and your game panel the left */
function habitOn(ctx) {
    return featureOn(prefs(), 'habit') && (!!activeChar(ctx) || !!ctx.groupId);
}

function heartsOf(ch) {
    const all = getCtx().extensionSettings?.['st-card-creator']?.hearts;
    const h = ch?.avatar && all && typeof all === 'object' ? all[ch.avatar] : null;
    return h && typeof h === 'object' ? h : null;
}

function pct(v) {
    return Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
}

/* The scene notes live on the chat: { scene, mood, quest, bond, mine: [fields you typed], ai: [fields the AI filled] }.
   A field you typed stays yours until you empty it. The 0.4.0 quest box carries over as yours. */
function sceneNotes(ctx) {
    const meta = ctx.chatMetadata;
    if (!meta) return { mine: [], ai: [] };
    let n = meta.duet_scene;
    if (!n || typeof n !== 'object' || Array.isArray(n)) {
        n = { mine: [], ai: [] };
        const old = String(meta.duet_quest || '').trim();
        if (old) { n.quest = old; n.mine.push('quest'); }
        meta.duet_scene = n;
    }
    if (!Array.isArray(n.mine)) n.mine = [];
    if (!Array.isArray(n.ai)) n.ai = [];
    return n;
}

/* her stats, up to date. Null without a character */
function herStats(ch) {
    if (!ch?.avatar) return null;
    const s = statPrefs(prefs());
    const adult = grownUp([field(ch, 'description'), field(ch, 'personality'), field(ch, 'scenario'), (ch.tags || ch.data?.tags || []).toString()].join('\n'));
    return { s, r: statsOf(s, ch.avatar, heartsOf(ch)), adult };
}
function applyStats() {
    const ctx = getCtx();
    if (typeof ctx.setExtensionPrompt !== 'function') return;
    const on = habitOn(ctx) && featureOn(prefs(), 'stats') && ctx.extensionSettings?.['st-card-creator']?.heartPrompt !== false;
    const h = on ? herStats(activeChar(ctx)) : null;
    ownStats(!!h);
    ctx.setExtensionPrompt('st-duet-stage-stats', h ? statsPrompt(h.s, h.r, { her: activeChar(ctx).name, you: personaName(ctx), adult: h.adult }) : '', 1, 2, false, 0);
}

function sceneFillOn(ctx) {
    return habitOn(ctx) && featureOn(prefs(), 'scenefill');
}

/* your own character, for windows with no room to stand beside the chat */
function youCard(ctx) {
    const mine = prefs().leftAvatar ? charByAvatar(ctx, prefs().leftAvatar) : null;
    const key = currentPersonaKey(ctx);
    const src = mine ? thumb('avatar', mine.avatar) : key ? thumb('persona', key) : '';
    return `<button type="button" class="dv-youcard" data-act="nav" data-nav="cast" data-side="l">${src ? `<img alt="" src="${esc(src)}">` : ''}<span><small>You</small><b>${esc(mine?.name || personaName(ctx))}</b></span><em>Change</em></button>`;
}

function gameHTML(ctx, ch) {
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const said = chat.filter((m) => m && !m.is_system);
    const mine = said.filter((m) => m.is_user).length;
    const hers = said.length - mine;
    const tokens = chat.reduce((n, m) => n + (Number(m?.extra?.token_count) || 0), 0);
    const notes = sceneNotes(ctx);
    const h = heartsOf(ch);
    const lastThem = [...chat].reverse().find((m) => m && !m.is_user && !m.is_system);
    const mood = String(notes.mood || h?.emo || moodIn(mesText(lastThem)) || expressionNow().label || '');
    let stage = '';
    const st = featureOn(prefs(), 'stats') ? herStats(ch) : null;
    if (st || h) {
        const n = (k) => pct(st ? valueOf(st.s, st.r, k) : h[k]);
        const v = (n('aff') + n('trust') + n('spark') + n('comfort')) / 4;
        HEART_STAGES.forEach(([n, label]) => { if (v >= n) stage = label; });
    }
    const rel = relOf(notes, st ? Object.fromEntries(['aff', 'trust', 'spark', 'comfort'].map((k) => [k, pct(valueOf(st.s, st.r, k))])) : h);
    const relNow = statusOf(rel.id);
    const name = ch?.name || ctx.name2 || 'Her';
    const scoring = !!ctx.extensionSettings?.['st-card-creator']?.heartScore || sceneFillOn(ctx);
    const bars = st ? statsHTML(st.s, st.r, { open: S.meterOpen, setting: S.statsSet, adult: st.adult, scoring, stage, esc }) : '';
    const by = (k) => notes.mine.includes(k) ? '<em class="dv-by" data-by="you">yours</em>' : notes.ai.includes(k) && notes[k] ? '<em class="dv-by" data-by="ai">AI</em>' : '';
    const auto = sceneFillOn(ctx);
    const hint = auto ? 'The AI fills this after her next reply. Type to set it yourself.' : 'Type to set it yourself.';
    /* an empty mood or bond shows what the stage already knows (her line's tag, Card Creator's bars) greyed out */
    const field = (k, label, max, guess) => `<label class="dv-note-row"><span>${label}${by(k)}</span><input id="duet-note-${k}" data-note="${k}" type="text" maxlength="${max}" value="${esc(notes[k] || '')}" placeholder="${esc(guess || (auto ? 'AI fills this' : '–'))}" aria-label="${label}"></label>`;
    const fill = auto ? `<button type="button" class="dv-fill" data-act="scene-fill"${S.fillBusy ? ' disabled' : ''}>${S.fillBusy ? 'Reading the scene…' : '↻ Read the scene now'}</button>` : '';
    return `<header class="dv-ih"><b>${esc(name)}</b><span id="duet-game-bond">${relNow.icon} ${esc(relNow.label)}</span></header>
<div class="dv-ib">
${featureOn(prefs(), 'youfig') ? youCard(ctx) : ''}
${relHTML({ rel, open: S.relOpen, esc })}
<section class="dv-isec"><h4 data-g="◐">Scene ${by('scene')}</h4><textarea id="duet-note-scene" data-note="scene" rows="3" maxlength="200" placeholder="${hint}" aria-label="Scene">${esc(notes.scene || '')}</textarea>${fill}</section>
<section class="dv-isec"><h4 data-g="💗">Right now</h4><div class="dv-ibox">${field('mood', 'Mood', 40, mood)}${field('bond', 'Vibe', 48, stage)}${bars}</div></section>
<section class="dv-isec"><h4 data-g="⚑">Quest ${by('quest')}</h4><input id="duet-note-quest" data-note="quest" type="text" maxlength="160" value="${esc(notes.quest || '')}" placeholder="${auto ? 'No quest yet. The AI picks one up from the chat, or write one.' : 'No quest yet. Write one; it stays with this chat.'}" aria-label="Quest for this chat"></section>
<section class="dv-isec"><h4 data-g="#">Stats</h4><dl class="dv-istage"><dt>Your lines</dt><dd>${mine}</dd><dt>Her lines</dt><dd>${hers}</dd><dt>Tokens</dt><dd>${tokens ? `≈${tokens}` : '–'}</dd></dl></section>
</div>`;
}

function renderGame() {
    const host = document.getElementById('duet-game');
    if (!host) return;
    const ctx = getCtx();
    const on = habitOn(ctx);
    host.hidden = !on || prefs().box.noInfo;
    if (host.hidden) return;
    if (host.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;   /* never under her typing */
    const ch = activeChar(ctx);
    const html = gameHTML(ctx, ch);
    if (html === S.gameSig) return;
    S.gameSig = html;
    host.innerHTML = html;
}

function saveNote(key, value) {
    const ctx = getCtx();
    if (!ctx.chatMetadata || !SCENE_FIELDS.some(([k]) => k === key)) return;
    const n = sceneNotes(ctx);
    const text = String(value || '').trim();
    n[key] = text;
    n.ai = n.ai.filter((k) => k !== key);
    n.mine = n.mine.filter((k) => k !== key);
    if (text) n.mine.push(key);
    if (key === 'quest') delete ctx.chatMetadata.duet_quest;
    ctx.saveMetadata?.();
    S.gameSig = '';
    renderGame();
}

/* "Scene: …" lines from the model. Markdown, quotes and "none" are dropped; a field it leaves out keeps its old value. */
function parseNotes(raw) {
    const out = {};
    for (const line of afterThinking(raw).split(/\n+/)) {
        const m = line.match(/^[\s*_#>-]*(scene|mood|quest|bond)[\s*_]*[:：]\s*(.+)$/i);
        if (!m) continue;
        const key = m[1].toLowerCase();
        const max = SCENE_FIELDS.find(([k]) => k === key)[1];
        const value = m[2].replace(/[*_]+/g, '').replace(/^["“'`]+|["”'`]+$/g, '').trim();
        if (!value || /^(none|n\/a|unknown|-+)\.?$/i.test(value) || key in out) continue;
        out[key] = value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
    }
    return out;
}

/* One quiet ask to whatever SillyTavern is connected to. It reads the chat SillyTavern already sends and
   fills the fields you have not typed in yourself. auto: after her reply, so it stays silent when it cannot run. */
function fillScene(auto) {
    if (S.fillDone) return S.fillDone;
    S.fillDone = readScene(auto).finally(() => { S.fillDone = null; });
    return S.fillDone;
}

async function readScene(auto) {
    const ctx = getCtx();
    if (!sceneFillOn(ctx)) return;
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    if (!chat.some((m) => m && !m.is_system)) {
        if (!auto) toast('info', 'Nothing has been said yet, so there is no scene to read.');
        return;
    }
    if (typeof ctx.generateQuietPrompt !== 'function') {
        if (!auto) toast('warning', 'This SillyTavern build has no quiet prompt, so the AI cannot fill the panel.');
        return;
    }
    if (!connected(ctx)) {
        if (!auto) toast('info', 'Connect an API in SillyTavern first. The scene notes use that connection.');
        return;
    }
    const notes = sceneNotes(ctx);
    const open = SCENE_FIELDS.map(([k]) => k).filter((k) => !notes.mine.includes(k));
    /* her stats are scored in the same ask, once for each reply */
    const st = featureOn(prefs(), 'stats') ? herStats(activeChar(ctx)) : null;
    const turn = `${ctx.chatId}|${chat.length}`;
    const last = chat[chat.length - 1];
    const ask = auto && st && last && !last.is_user && !last.is_system && st.r.turn !== turn ? askFor(st.s, st.adult, !!ctx.extensionSettings?.['st-card-creator']?.heartScore) : [];
    if (!open.length && notes.rel?.by === 'you' && !ask.length) {
        if (!auto) toast('info', 'You set every field yourself. Empty one and the AI fills it.');
        return;
    }
    const you = personaName(ctx);
    const her = activeChar(ctx)?.name || ctx.name2 || 'her';
    const known = SCENE_FIELDS.map(([k]) => notes[k] ? `${k[0].toUpperCase()}${k.slice(1)}: ${notes[k]}` : '').filter(Boolean).join('\n');
    const prompt = `Pause the roleplay. Do not continue the story. Write the stage notes for what is going on right now between ${her} and ${you}, from the conversation so far.${known ? `\nThe notes so far (keep what still holds, change what moved on):\n${known}` : ''}
Answer with exactly these ${ask.length ? 'six' : 'five'} lines and nothing else:
Scene: where they are and what is happening, one sentence under 20 words
Mood: ${her}'s mood right now, one or two words
Quest: what ${you} is after in this scene, under 12 words
Bond: where ${her} and ${you} stand with each other, two to four words
Status: the one that fits best from this list: Strangers, Friends, Close friends, Crushing, Dating, In love, Married, Rivals, Complicated, Exes${askLine(ask, you, her)}`;
    const chatId = ctx.chatId;
    S.fillBusy = true;
    S.gameSig = '';
    renderGame();
    try {
        const raw = await quietAnswer(ctx, prompt, ask.length ? 260 : 180);
        const got = parseNotes(raw);
        const guess = statusFromWords((afterThinking(raw).match(/^[\s*_#>-]*status[\s*_]*[:：]\s*(.+)$/im) || [])[1]);
        const now = getCtx();
        if (now.chatId !== chatId) return;   /* she switched chats while the model was reading */
        if (ask.length && getCtx().chatId === chatId) {
            const moves = readMoves(afterThinking(raw), ask);
            if (Object.keys(moves).length && applyMoves(st.s, st.r, moves, turn)) { savePrefs(); applyStats(); }
        }
        const n = sceneNotes(now);
        const filled = open.filter((k) => got[k]);
        if (guess) n.rel = { ...(n.rel || {}), guess };
        if (!filled.length && !guess) {
            if (!auto) toast('warning', 'The AI answered, but not in the lines the panel reads. Try again.');
            return;
        }
        for (const k of filled) {
            if (n.mine.includes(k)) continue;   /* typed while it was reading */
            n[k] = got[k];
            if (!n.ai.includes(k)) n.ai.push(k);
        }
        n.at = (Array.isArray(now.chat) ? now.chat : []).length;
        now.saveMetadata?.();
    } catch (e) {
        console.warn('[st-duet-stage] scene notes', e);
        if (!auto) toast('error', 'The scene notes could not reach the AI connection.');
    } finally {
        S.fillBusy = false;
        S.gameSig = '';
        renderGame();
    }
}

function paintAv(node, url, label) {
    if (!node) return;
    if (url) {
        node.textContent = '';
        node.style.backgroundImage = `url("${url.replace(/"/g, '')}")`;
    } else {
        node.style.backgroundImage = '';
        node.textContent = String(label || '?').slice(0, 1).toUpperCase();
    }
}

function renderRecent() {
    const host = document.getElementById('duet-recent');
    if (!host) return;
    const ctx = getCtx();
    const list = [...(ctx.characters || [])].filter(Boolean).sort((a, b) => (b.date_last_chat || 0) - (a.date_last_chat || 0)).slice(0, 4);
    const now = activeChar(ctx);
    host.replaceChildren();
    for (const ch of list) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dv-recent-btn';
        btn.dataset.act = 'pick-char';
        btn.dataset.avatar = ch.avatar || '';
        btn.dataset.duetTip = ch.name || 'Character';
        btn.setAttribute('aria-label', ch.name || 'Character');
        btn.setAttribute('aria-pressed', String(!!now && now.avatar === ch.avatar));
        const img = document.createElement('img');
        img.alt = '';
        img.src = thumb('avatar', ch.avatar);
        const cap = document.createElement('span');
        cap.textContent = ch.name || '?';
        btn.append(img, cap);
        host.append(btn);
    }
}

function renderComposerState() {
    const ctx = getCtx();
    const busy = S.busy && !S.quiet;
    const send = document.getElementById('duet-send');
    const stop = document.getElementById('duet-stop');
    const cont = document.getElementById('duet-continue');
    const reroll = document.getElementById('duet-reroll');
    const mic = document.getElementById('duet-mic');
    if (send) send.hidden = busy;
    if (stop) stop.hidden = !busy;
    if (cont) cont.disabled = busy || S.innerBusy;
    if (reroll) reroll.disabled = busy || !lastSpeakerIsChar(ctx);
    if (mic) mic.classList.toggle('is-on', S.listening);
    document.getElementById('duet-composer')?.classList.toggle('is-busy', busy);
    const count = document.getElementById('duet-count');
    if (count) {
        const size = sizeOf(ctx, activeChar(ctx), ctx.chatMetadata?.duet_memory);
        count.hidden = !activeChar(ctx) && !ctx.groupId;
        count.dataset.lvl = size.pct >= 85 ? 'hi' : size.pct >= 60 ? 'mid' : 'low';
        const label = `≈${short(size.total)}`;
        if (count.firstElementChild.textContent !== label) count.firstElementChild.textContent = label;
        count.querySelector('u').style.width = `${Math.max(3, size.pct)}%`;
    }
    const calm = document.getElementById('duet-calm');
    if (calm) calm.setAttribute('aria-pressed', String(!!prefs().calm));
    const type = document.getElementById('duet-sug-type');
    if (type && document.activeElement !== type) type.value = prefs().sugType;
    const sugBtn = document.getElementById('duet-sug-btn');
    if (sugBtn) sugBtn.disabled = busy || S.sugBusy || !lastSpeakerIsChar(ctx);
    renderSug();
    paintBox();
}

const SUG_TYPES = [
    ['spicy', 'Spicy', 'charged, close and flirty; frank and adult, explicit only if the scene already is'],
    ['romance', 'Romance', 'tender and relationship-first: what she means to you, a pet name, asking for her time or touch'],
    ['soft', 'Soft', 'soft and eager to please: asking instead of telling, shy, quick to give in'],
    ['even', 'Even', 'companion-like: one warm, one flirty, one that moves the story'],
    ['bold', 'Bold', 'confident and leading: takes charge, teases back, sets a clear boundary'],
    ['playful', 'Playful', 'playful: a joke, a dare, flirty nonsense'],
    ['informative', 'Informative', 'useful and curious: a clarifying question, asking her to explain, the next practical step'],
    ['controversial', 'Controversial', 'provocative: pushes back, asks the uncomfortable question, takes the opposite view'],
];

function sugKeyOf(ctx) {
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const last = chat[chat.length - 1];
    return `${ctx.chatId || ''}|${chat.length}|${last?.swipe_id ?? ''}|${String(last?.mes || '').length}`;
}

/* A thinking model (Qwen 3, GLM) can hand back its scratch work with the answer when SillyTavern does not
   strip it. Keep what follows the thinking. If the reply was cut off mid-thought, keep nothing. */
function afterThinking(raw) {
    const text = String(raw || '');
    const lower = text.toLowerCase();
    const shut = lower.lastIndexOf('</think>');
    if (shut >= 0) return text.slice(shut + '</think>'.length);
    const open = lower.indexOf('<think>');
    return open >= 0 ? text.slice(0, open) : text;
}

/* A thinking model can spend the whole allowance on its scratch work and hand back nothing (GLM always
   thinks). An empty answer is asked again once with room to think. While the same connection is up, later
   asks go straight to the roomy one. 2000 covers the 1800 that Duet Staging gives GLM on Featherless. */
const THINK_ROOM = 2000;

async function quietAnswer(ctx, quietPrompt, short) {
    const ask = async (responseLength) => afterThinking(await ctx.generateQuietPrompt({ quietPrompt, skipWIAN: true, responseLength })).trim();
    const link = String(ctx.onlineStatus || '');
    if (S.thinkFor === link) return ask(THINK_ROOM);
    const first = await ask(short);
    if (first) return first;
    const again = await ask(THINK_ROOM);
    if (again) S.thinkFor = link;
    return again;
}

function parseSug(raw) {
    return afterThinking(raw)
        .split(/\n+/)
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/^[^:\n]{1,24}:\s+/, '').replace(/^["“'`]+|["”'`]+$/g, '').trim())
        .filter((line) => line.length > 1 && line.length <= 180)
        .slice(0, 3);
}

/* the look and the tools, as saved */
function paintBox() {
    const b = prefs().box;
    const scene = document.getElementById('duet-scene');
    const form = document.getElementById('duet-composer');
    if (!scene || !form) return;
    scene.dataset.bubbles = b.bubbles;
    scene.dataset.tint = b.typing.color ? 'on' : 'off';
    scene.classList.toggle('is-glow', b.glow);
    scene.classList.toggle('is-short', b.short);
    scene.classList.toggle('is-tucked', b.tucked);
    scene.classList.toggle('is-noinfo', b.noInfo);
    form.classList.toggle('tools-open', b.tools);
    document.getElementById('duet-tools-btn')?.setAttribute('aria-expanded', String(b.tools));
    document.getElementById('duet-short-btn')?.setAttribute('aria-pressed', String(b.short));
    document.getElementById('duet-info-btn')?.setAttribute('aria-pressed', String(!b.noInfo));
    for (const id of ['duet-fig-l', 'duet-fig-r']) { const f = document.getElementById(id); if (f) f.dataset.move = b.loop.move; }
    const bg = document.getElementById('duet-bg');
    if (bg) {
        const url = b.bg ? `url("/backgrounds/${encodeURIComponent(b.bg)}")` : '';
        if (bg.dataset.url !== url) { bg.dataset.url = url; bg.style.backgroundImage = url; }
        bg.style.opacity = b.bg ? String(b.bgA) : '0';
    }
    if (b.tucked) {
        const chat = getCtx().chat;
        const last = Array.isArray(chat) ? chat[chat.length - 1] : null;
        const line = document.querySelector('#duet-untuck span');
        if (line) line.textContent = last ? String(mesText(last)).replace(/[*_~`]/g, '').slice(0, 80) : '';
    }
}

/* ---------------- Mix ---------------- */

const mixAdult = () => { const h = herStats(activeChar(getCtx())); return h ? h.adult : true; };
const mixOn = () => featureOn(prefs(), 'mix') && !!activeChar(getCtx()) && mixAdult();
/* both sides are saved with the chat. A new chat starts clean */
function myMix() {
    const meta = getCtx().chatMetadata;
    const m = mixOf(meta);
    if (meta) meta.duet_mix = m;
    return m;
}
function mixPane() {
    const ctx = getCtx();
    return mixHTML(myMix(), { side: S.mixSide || 'her', her: activeChar(ctx)?.name || 'She', adult: mixAdult(), own: prefs().box.mixOwn, note: S.mixNote || '', esc });
}
function applyMix() {
    const ctx = getCtx();
    if (typeof ctx.setExtensionPrompt !== 'function') return;
    ctx.setExtensionPrompt('st-duet-stage-mix', mixOn() ? mixPrompt(mixOf(ctx.chatMetadata), { her: activeChar(ctx).name, you: personaName(ctx), own: prefs().box.mixOwn }) : '', 1, 1, false, 0);
}
function renderMix() {
    const host = document.getElementById('duet-mixrow');
    if (!host) return;
    const ctx = getCtx();
    const m = mixOf(ctx.chatMetadata);
    const html = mixOn() && mixCount(m) ? chipsHTML(m, { her: String(activeChar(ctx).name).split(' ')[0], own: prefs().box.mixOwn, esc }) : '';
    if (host._sig !== html) { host._sig = html; host.innerHTML = html; host.hidden = !html; }
}
function mixDone(note = '') {
    S.mixNote = note;
    getCtx().saveMetadata?.();
    applyMix();
    renderMix();
    if (S.pop.kind === 'mix') { const p = document.getElementById('duet-pop'); const at = p?.scrollTop || 0; renderPop(); if (p) p.scrollTop = at; }
}

function renderPop() {
    const host = document.getElementById('duet-pop');
    if (!host) return;
    const kind = S.pop.kind;
    host.hidden = !kind;
    document.querySelectorAll('#duet-vn [data-pop]').forEach((n) => n.setAttribute('aria-expanded', String(n.dataset.pop === kind)));
    if (!kind) { host.innerHTML = ''; return; }
    const ctx = getCtx();
    const ch = activeChar(ctx);
    host.innerHTML = popHTML(kind, {
        box: prefs().box, textScale: Number(hooks.settings().textScale) || 1, esc, bgs: S.pop.bgs, idles: S.pop.idles,
        idle: prefs().box.idle[ch?.avatar] || '', out: prefs().box.loop.out[ch?.avatar] || [], now: document.getElementById('duet-fig-r')?.dataset.pic || '', sign: kind === 'idle' ? signNow()[1] : '', size: sizeOf(ctx, ch, ctx.chatMetadata?.duet_memory), thumb: (f) => thumb('bg', f), mix: kind === 'mix' ? mixPane() : '',
    });
}

async function openPop(kind) {
    S.pop.kind = S.pop.kind === kind ? '' : kind;
    if (kind === 'bg') S.pop.bgs = null;
    if (kind === 'idle') S.pop.idles = null;
    renderPop();
    if (!S.pop.kind) return;
    if (kind === 'bg') {
        let list = [];
        try {
            const res = await fetch('/api/backgrounds/all', { method: 'POST', headers: jsonHeaders(), body: '{}' });
            const data = res.ok ? await res.json() : null;
            list = (Array.isArray(data) ? data : data?.images || []).map((x) => (typeof x === 'string' ? x : x?.filename || x?.name)).filter(Boolean);
        } catch (e) { console.warn('[st-duet-stage] backgrounds', e); }
        S.pop.bgs = list;
    } else if (kind === 'idle') {
        const ch = activeChar(getCtx());
        const pack = ch ? await loadSprites(ch) : { list: [] };
        const clips = new Set(idleClips(ch, pack));
        const pool = pack.list.filter((s) => clips.has(s.path) || NEUTRAL.includes(String(s.label).toLowerCase()));
        const clean = [];
        for (const s of pool) if (!(await isBoxed(s.path))) clean.push(s);
        const moving = new Set(await movingOnly(clean.map((s) => s.path)));
        const films = await herVideos(ch, [...moving]);
        const list = moving.size || films.length ? [...clean.filter((s) => moving.has(s.path)), ...films.map((path) => ({ path }))] : clean;
        clean.splice(0, clean.length, ...list.map((s) => ({ ...s, name: moveName(s.path, FEELINGS, ch?.name) })));
        S.pop.idles = clean;
    } else return;
    if (S.pop.kind === kind) renderPop();
}

function lastHerLine() {
    const chat = getCtx().chat;
    return Array.isArray(chat) ? mesText([...chat].reverse().find((m) => m && !m.is_user && !m.is_system)) : '';
}

function boxChange(el) {
    const b = prefs().box;
    const k = el.dataset.box;
    if (k === 'text') { hooks.settings().textScale = Number(el.value); hooks.applyLayout(); }
    else if (k === 'glow') b.glow = el.checked;
    else if (k === 'typeOn') { b.typing.on = el.checked; typist.finish(); S.logSig = ''; renderLog(); }
    else if (k === 'typeSpeed') b.typing.speed = Number(el.value);
    else if (k === 'typeStyle') { b.typing.style = el.value; S.logSig = ''; renderLog(); }
    else if (k === 'mixLose') { myMix().lose = el.checked; mixDone(); return; }
    else if (k === 'typeColor') { b.typing.color = el.checked; S.logSig = ''; renderLog(); }
    else if (k === 'autoSend') { b.autosend.on = el.checked; b.autosend.asked = true; auto.poke(true); }
    else if (k === 'autoSecs') { b.autosend.secs = Number(el.value); const out = document.getElementById('duet-auto-secs'); if (out) out.textContent = `${b.autosend.secs} s`; }
    else if (k === 'loopOn') { b.loop.on = el.checked; renderSprites().catch(() => {}); }
    else if (k === 'loopStay') b.loop.stay = Number(el.value);
    else if (k === 'bgA') b.bgA = Number(el.value);
    else if (k === 'auto') b.voice.auto = el.checked;
    else if (k === 'actions') b.voice.actions = el.checked;
    else if (k === 'voice') b.voice.name = el.value;
    else if (k === 'rate') b.voice.rate = Number(el.value);
    savePrefs();
    paintBox();
}

function flipBox(key) {
    const b = prefs().box;
    b[key] = !b[key];
    savePrefs();
    S.gameSig = '';
    renderGame();
    paintBox();
    place(true);
}

function renderSug() {
    const box = document.getElementById('duet-sug');
    if (!box) return;
    const ctx = getCtx();
    if (S.sug.length && (S.sugKey !== sugKeyOf(ctx) || !featureOn(prefs(), 'suggest'))) S.sug = [];
    S.sugShown = S.sug.length ? S.sug : choiceIdeas(ctx);
    const html = !featureOn(prefs(), 'suggest') ? '' : S.sugBusy
        ? '<span class="wait">Thinking of replies…</span>'
        : S.sugShown.map((text, i) => `<button type="button" data-act="use-sug" data-i="${i}">${esc(text)}</button>`).join('');
    if (box.dataset.sig !== html) {
        box.dataset.sig = html;
        box.innerHTML = html;
    }
    box.hidden = !html;
}

async function suggest(auto) {
    if (S.fillDone) await S.fillDone;   /* one quiet ask at a time */
    const ctx = getCtx();
    if (!featureOn(prefs(), 'suggest')) return;
    if (S.sugBusy || S.busy) return;
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const last = chat[chat.length - 1];
    if (!last || last.is_user || last.is_system) {
        if (!auto) toast('info', 'Suggestions answer her latest line. She has not spoken last.');
        return;
    }
    if (typeof ctx.generateQuietPrompt !== 'function') {
        if (!auto) toast('warning', 'This SillyTavern build has no quiet prompt, so it cannot suggest replies.');
        return;
    }
    if (!connected(ctx)) {
        if (!auto) toast('info', 'Connect an API in SillyTavern first. Suggestions use that connection.');
        return;
    }
    if (auto && choicesOn(ctx)) return;      /* Choices already makes ideas for this line */
    S.sugBusy = true;
    renderComposerState();
    await whenFree();
    const talk = getCtx();
    if (S.busy || !lastSpeakerIsChar(talk)) { S.sugBusy = false; renderComposerState(); return; }
    const you = personaName(ctx);
    const her = last.name || ctx.name2 || 'her';
    const past = (S.sugPast || []).slice(-9);
    const type = SUG_TYPES.find((t) => t[0] === prefs().sugType) || SUG_TYPES[0];
    const key = sugKeyOf(talk);
    S.sug = [];
    renderComposerState();
    try {
        const raw = await quietAnswer(ctx, `Pause the roleplay. Write three different short replies that ${you} could say next, answering ${her}'s latest line. Style: ${type[2]}. Each reply is one sentence under 18 words, in ${you}'s own voice, first person.${mixOn() ? mixVoice(mixOf(talk.chatMetadata), { her, you, own: prefs().box.mixOwn }) : ''} Output only the three replies, one per line. No numbering, no quotes, no names, no commentary.${past.length ? ` They must be new, nothing like these: ${past.join(' / ')}` : ''}`, 140);
        const list = cleanIdeas(parseSug(raw), { said: yourLines(talk), max: 3 });
        if (sugKeyOf(getCtx()) !== key) return;   /* the chat moved on while the model was thinking */
        if (!list.length) {
            if (!auto) toast('warning', 'No suggestions came back. Try again, or pick another reply type.');
            return;
        }
        S.sug = list;
        S.sugPast = [...past, ...list];
        S.sugKey = key;
    } catch (e) {
        console.warn('[st-duet-stage] suggest', e);
        if (!auto) toast('error', 'Suggestions could not reach the AI connection.');
    } finally {
        S.sugBusy = false;
        renderComposerState();
    }
}

function useSug(i) {
    const text = (S.sugShown || S.sug)[Number(i)];
    const ta = document.getElementById('duet-ta');
    if (!text || !ta) return;
    auto.poke(true);
    ta.value = text;
    ta.focus();
}

function logHTML() {
    const ctx = getCtx();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const them = activeChar(ctx);
    if (!them && !ctx.groupId) {
        return `<div class="dv-empty"><b>Duet Staging</b><p>A one-on-one visual novel chat. Your character stands on the left, theirs on the right, and the dialogue runs between them. Open Cast and pick a SillyTavern character to load the stage.</p></div>`;
    }
    if (!chat.length) {
        return `<div class="dv-empty"><b>${esc(them?.name || ctx.name2 || 'Chat')}</b><p>No lines yet. Say something, or press Continue and SillyTavern will ask the connected model to begin.</p></div>`;
    }
    const start = Math.max(0, chat.length - Math.max(120, S.logShow));
    const parts = [];
    if (start > 0) {
        parts.push(`<button type="button" class="dv-earlier" data-act="earlier">↑ Earlier lines (${start})</button>`);
    }
    for (let i = start; i < chat.length; i++) {
        parts.push(turnHTML(chat[i], i, i === chat.length - 1));
    }
    if (S.busy && !S.quiet) {
        const last = chat[chat.length - 1];
        const waiting = !last || last.is_user;
        if (waiting) parts.push(`<article class="dv-turn them pending"><div class="bubble"><b>${esc(them?.name || ctx.name2 || 'Them')}</b><p class="wait" aria-label="typing"><i></i><i></i><i></i></p></div></article>`);
    }
    return parts.join('');
}

function turnHTML(message, index, isLast) {
    if (!message) return '';
    const kind = message.is_system ? 'sys' : (message.is_user ? 'you' : 'them');
    const name = message.name || (kind === 'you' ? personaName(getCtx()) : (getCtx().name2 || 'Them'));
    const text = mesText(message);
    const inner = message.extra?.duet_inner ? `<i class="inner">${esc(message.extra.duet_inner)}</i>` : '';
    let swipe = '';
    if (isLast && kind === 'them' && Array.isArray(message.swipes) && message.swipes.length > 1) {
        const at = (typeof message.swipe_id === 'number' ? message.swipe_id : 0) + 1;
        swipe = `<span class="swipes"><button type="button" data-act="swipe-left" data-duet-tip="Previous reply">‹</button><span>${at}/${message.swipes.length}</span><button type="button" data-act="swipe-right" data-duet-tip="Next reply">›</button></span>`;
    }
    const live = isLast ? ' data-live="1"' : '';
    const emo = kind === 'them' ? herEmoji(text) : '';
    return `<article class="dv-turn ${kind}"${live}><div class="bubble"><b>${esc(name)}</b><div class="body">${kind === 'them' ? dress(formatMes(text, message, index), text) : formatMes(text, message, index)}</div>${emo ? `<span class="dv-emo" aria-hidden="true">${emo}</span>` : ''}${inner}${swipe}</div></article>`;
}

function renderLog() {
    const log = document.getElementById('duet-log');
    if (!log) return;
    const html = logHTML();
    if (html === S.logSig) { typeAlong(log, false); return; }
    if (S.logEnd) { S.logEnd = false; S.stick = true; }
    S.logSig = html;
    log.innerHTML = html;
    typeAlong(log, true);
    keepDown();
    logEdge();
}

/* ---------------- she types live ---------------- */

const typist = makeTypist({ settings: () => prefs().box.typing, onStep: () => keepDown(), onDone: () => { keepDown(); logEdge(); } });

function typingStyle() {
    const ch = activeChar(getCtx());
    const card = [ch?.data?.description || ch?.description, ch?.data?.personality || ch?.personality].filter(Boolean).join('\n');
    return styleFor(card, prefs().box.typing.style);
}

/* more life in their lines: emoji between sentences and color on big words. Only what you see; the saved line stays as it is */
function dress(html, text) {
    const t = prefs().box.typing;
    const more = sprinkle(html, { mood: moodIn(text) || heartsOf(activeChar(getCtx()))?.emo || '', style: typingStyle(), amount: t.emoji });
    return t.color ? tint(more) : more;
}

function herEmoji(text) {
    return prefs().box.typing.emoji !== 'none' ? emojiFor(text, moodIn(text) || heartsOf(activeChar(getCtx()))?.emo || '', typingStyle()) : '';
}

function typingAllowed() {
    return prefs().box.typing.on && !document.hidden && !prefs().box.tucked && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function armTyping(type) {
    typist.finish();
    S.arm = null;
    if (!typingAllowed() || type === 'impersonate') return;
    const chat = Array.isArray(getCtx().chat) ? getCtx().chat : [];
    const last = chat[chat.length - 1];
    const hers = !!last && !last.is_user && !last.is_system;
    const shown = document.querySelector('#duet-log .dv-turn.them[data-live] .body')?.textContent.length || 0;
    S.arm = { old: hers ? mesText(last) : null, idx: hers ? chat.length - 1 : -1, from: hers && type === 'continue' ? shown : 0, ended: false };
}

function typeAlong(log, redrawn) {
    const chat = Array.isArray(getCtx().chat) ? getCtx().chat : [];
    const last = chat[chat.length - 1];
    if (!last || last.is_user || last.is_system) return;
    const text = mesText(last);
    const body = log.querySelector('.dv-turn.them[data-live] .body');
    if (!body) return;
    if (typist.live) { if (redrawn) typist.attach(body, herEmoji(text)); return; }
    const arm = S.arm;
    if (!arm || !text.trim() || text.trim() === '...' || (arm.idx === chat.length - 1 && text === arm.old)) return;
    S.arm = null;
    typist.begin(body, { from: arm.from, style: typingStyle(), seed: `${chat.length}|${last.swipe_id || 0}|${last.send_date || ''}`, emoji: herEmoji(text) });
    if (arm.ended) typist.end();
}

/* while you are at the newest line, the chat stays there when pictures, fonts or panels change its size */
function keepDown() {
    const log = document.getElementById('duet-log');
    if (log && S.stick && log.scrollHeight - log.scrollTop - log.clientHeight > 1) log.scrollTop = log.scrollHeight;
}

/* reading back: another 80 lines above, with the line you were on staying put */
function olderLines() {
    const log = document.getElementById('duet-log');
    const total = (getCtx().chat || []).length;
    if (!log || total <= Math.max(120, S.logShow)) return;
    const fromEnd = log.scrollHeight - log.scrollTop;
    S.stick = false;
    S.logShow = Math.max(120, S.logShow) + 80;
    S.logSig = '';
    renderLog();
    log.scrollTop = log.scrollHeight - fromEnd;
}

function logEdge() {
    const log = document.getElementById('duet-log');
    const down = document.getElementById('duet-down');
    if (log && down) down.hidden = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
}

let spriteToken = 0;

async function renderSprites() {
    const ctx = getCtx();
    /* while she is typing she holds her pose; the new one comes once, with the finished line */
    const who = activeChar(ctx)?.avatar || '';
    if (S.busy && !S.quiet && S.figFor === who) return;
    const token = ++spriteToken;
    const s = prefs();
    const right = activeChar(ctx);
    const leftChar = s.leftAvatar ? charByAvatar(ctx, s.leftAvatar) : null;
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const lastYou = [...chat].reverse().find((m) => m && m.is_user);
    const lastThem = [...chat].reverse().find((m) => m && !m.is_user && !m.is_system);
    await paintFigure('duet-fig-l', leftChar, {
        fallbackName: personaName(ctx),
        fallbackUrl: leftChar ? '' : thumb('persona', currentPersonaKey(ctx)),
        full: leftChar ? `/characters/${encodeURIComponent(leftChar.avatar)}` : (currentPersonaKey(ctx) ? `/User Avatars/${encodeURIComponent(currentPersonaKey(ctx))}` : ''),
        mood: moodIn(mesText(lastYou)),
        expression: null,
    }, token);
    const expression = expressionNow();
    const tag = moodIn(mesText(lastThem));
    const box = prefs().box;
    const turn = chat.filter((m) => m && !m.is_user && !m.is_system).length;
    const felt = tag ? tag !== 'neutral' : !!expression.label && !NEUTRAL.includes(expression.label);
    idle.meet(who);
    idle.feel({ count: turn, look: `${tag}|${expression.label}`, sure: !!tag, stay: felt ? box.loop.stay : 0 });
    const phase = !box.loop.on || !habitOn(ctx) ? 'feel' : idle.phase();
    S.idlePhase = phase;
    await paintFigure('duet-fig-r', right, {
        fallbackName: right?.name || '',
        fallbackUrl: right ? thumb('avatar', right.avatar) : '',
        full: right?.avatar ? `/characters/${encodeURIComponent(right.avatar)}` : '',
        idlePin: right ? box.idle[right.avatar] || '' : '',
        phase,
        calm: s.calm,
        loops: box.loop.on,
        out: right ? box.loop.out[right.avatar] || [] : [],
        pin: right ? prefs().pins[right.avatar] || '' : '',
        mood: tag,
        expression,
        idle: habitOn(ctx),
        turn,
    }, token);
    /* a still expression is only a quick look before she moves again */
    const fig = document.getElementById('duet-fig-r');
    if (phase === 'feel' && box.loop.on && fig && token === spriteToken && !S.herLoop) idle.brief(4500);
    S.figFor = who;
    paintSign();
    place();
}

/* Her own looping clips: sprite files that pass IDLE_CLIP, plus the ST-folder clips Card Creator wired into companion_stage.media */
function idleClips(ch, pack) {
    const out = pack.list.filter((s) => IDLE_CLIP.test(String(s.path).split('?')[0].split('/').pop())).map((s) => s.path);
    const media = ch?.data?.extensions?.companion_stage?.media;
    if (Array.isArray(media)) {
        for (const m of media) {
            const url = String(m?.url || '');
            if ((m?.type || 'idle') === 'idle' && m?.kind !== 'video' && url.startsWith('/characters/') && !out.includes(url)) out.push(url);
        }
    }
    return out;
}

/* the mood a clip's file name carries: "desire-flirty-cycle.gif" is flirty, "joy-wave-idle.gif" is happy, "neutral-chat-idle.gif" neutral */
function moodOfClip(path) {
    const words = fileStem(path).split(/[-_ .]+/);
    for (const w of words) {
        if (MOODS.includes(w)) return w;
        if (MOOD_ALIAS[w]) return MOOD_ALIAS[w];
    }
    return '';
}

const idle = makeIdle();

/* one word for a feeling, whichever list it came from */
const moodWord = (x) => MOOD_ALIAS[x] || FEELING_MOOD[x] || x || '';
function clipMood(path) {
    const first = fileStem(path).split(/[-_ .]+/)[0];
    return FEELINGS.has(first) ? moodWord(first) : moodOfClip(path);
}

/* Once a second: back to the loop when a feeling has had its moment, and on to the next clip when this one has had its turn */
function idleTick() {
    const box = prefs().box;
    const fig = document.getElementById('duet-fig-r');
    if (!fig || document.hidden || !box.loop.on || !habitOn(getCtx()) || S.busy && !S.quiet) return;
    const now = Date.now();
    fig.classList.toggle('is-listening', now - (S.typedAt || 0) < 3500);
    if (typist.live) idle.hold();
    idle.tick();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const phase = idle.phase();
    if (phase !== S.idlePhase || (phase === 'rest' && !still && idle.due())) {
        renderSprites().catch((e) => console.warn('[st-duet-stage] idle', e));
    } else if (phase === 'rest' && !still && !isMoving(fig.dataset.pic) && box.loop.move !== 'still' && now > (S.fidgetAt || 0)) {
        if (S.fidgetAt) fidget(fig);
        S.fidgetAt = now + 40000 + Math.random() * 40000;
    }
}

/* the video loops in her SillyTavern gallery that are not already in her pictures as a moving clip */
async function herVideos(ch, clips) {
    if (!ch) return [];
    const names = [...new Set([ch.name, String(ch.avatar || '').replace(/\.[^.]+$/, '')].filter(Boolean))];
    return newVideos(await galleryVideos(names, jsonHeaders()), clips, { feel: moodWord, who: ch.name });
}

/* the sign under her: is she moving, and if not, why not */
function signNow() {
    const ch = activeChar(getCtx());
    const fig = document.getElementById('duet-fig-r');
    const pic = fig?.dataset.pic || '';
    return signOf({
        pic: S.herLoop || isVideo(pic) || /\.gif$/i.test(pic) ? pic : '', moves: S.moves || 0, pinned: !!prefs().pins[ch?.avatar], loops: prefs().box.loop.on,
        calm: prefs().calm, noMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, name: moveName(pic, FEELINGS, ch?.name),
    });
}
function paintSign() {
    const el = document.getElementById('duet-sign');
    if (!el) return;
    const on = habitOn(getCtx()) && featureOn(prefs(), 'sprites') && !!activeChar(getCtx());
    const [state, words] = on ? signNow() : ['', ''];
    if (el.hidden === on) el.hidden = !on;
    if (el.dataset.state !== state) el.dataset.state = state;
    if (el.textContent !== words) el.textContent = words;
    const line = document.querySelector('#duet-pop .dv-now');
    if (line && line.textContent !== words) line.textContent = words;
}

/* you tapped her: a small hop, and one of her brighter clips or pictures for a moment */
async function tapHer() {
    const ctx = getCtx();
    const ch = activeChar(ctx);
    const fig = document.getElementById('duet-fig-r');
    if (!ch || !fig) return;
    hop(fig);
    const box = prefs().box;
    if (prefs().calm) return;
    if (!box.loop.on || !habitOn(ctx) || prefs().pins[ch.avatar] || S.busy || !featureOn(prefs(), 'sprites')) return;
    const pack = await loadSprites(ch);
    const out = box.loop.out[ch.avatar] || [];
    const bright = ['happy', 'smug', 'flirty', 'flustered', 'surprised'];
    const fits = (p) => bright.includes(clipMood(p)) && !out.includes(bare(p)) && !idle.isBad(p) && bare(p) !== fig.dataset.pic;
    const clips = [...await movingOnly(idleClips(ch, pack)), ...await herVideos(ch, idleClips(ch, pack))].filter(fits);
    let pool = clips.length ? clips : pack.list.map((x) => x.path).filter(fits);
    while (pool.length) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (!featureOn(prefs(), 'cleanpics') || !(await isBoxed(pick))) { idle.touch(pick, clips.length ? 7500 : 4000); break; }
        pool = pool.filter((p) => p !== pick);
    }
    await renderSprites();
}

/* her clip for this mood, else her neutral clips, else any of her clips; the line count steps through a pool */
function pickIdleClip(clips, mood, turn) {
    if (!clips.length) return '';
    const byMood = mood ? clips.filter((c) => moodOfClip(c) === mood) : [];
    const calm = clips.filter((c) => !moodOfClip(c) || moodOfClip(c) === 'neutral');
    const pool = byMood.length ? byMood : (calm.length ? calm : clips);
    return pool[(Number(turn) || 0) % pool.length];
}

async function paintFigure(id, ch, opts, token) {
    const fig = document.getElementById(id);
    if (!fig || token !== spriteToken) return;
    const name = ch?.name || opts.fallbackName || '';
    let url = '';
    let sprite = false;
    let loop = false;
    if (ch && featureOn(prefs(), 'sprites')) {
        const all = await loadSprites(ch);
        if (token !== spriteToken) return;
        const pack = { folder: all.folder, list: all.list.filter((s) => !idle.isBad(s.path)) };
        /* on the talk layout a neutral ST expression gives way to her idle clips */
        const pinned = opts.pin && pack.list.find((s) => String(s.path).split('?')[0] === opts.pin);
        if (pinned) { url = pinned.path; sprite = true; }
        const tidy = !pinned && featureOn(prefs(), 'cleanpics');
        const named = opts.idle ? idleClips(ch, pack).filter((c) => !idle.isBad(c)) : [];
        const moving = opts.loops ? [...await movingOnly(named), ...await herVideos(ch, named)].filter((c) => !idle.isBad(c)) : [];
        if (token !== spriteToken) return;
        /* someone with moving clips never rests on a still, not even one picked before those clips came */
        const clips = moving.length ? moving.filter((c) => !(opts.out || []).includes(bare(c))) : named;
        const pose = moving.length ? moving.find((c) => bare(c) === opts.idlePin) : opts.idlePin && pack.list.find((s) => bare(s.path) === opts.idlePin)?.path;
        const chosen = pose ? { path: pose } : null;
        S.moves = moving.length;
        if (!url && opts.phase === 'act' && !idle.isBad(idle.actPath())) { url = idle.actPath(); sprite = !!url; loop = isMoving(url); }
        if (!url && opts.phase === 'rest') {
            /* between messages: the pose you chose, or the next clip of her loop */
            if (chosen) url = chosen.path;
            else if (opts.loops) {
                /* Calm: one gentle clip that goes on and on. Otherwise the next one when this one has had its turn */
                const mix = mixFor(moving.length ? (clips.length ? clips : moving) : [], { feeling: moodWord(String(opts.expression?.label || '') || opts.mood), moodOf: clipMood, quiet: opts.calm });
                const wait = opts.calm ? 1e9 : dwell(prefs().box.loop.pace, { alone: Date.now() - (S.stirred || 0) > 45000 });
                url = idle.clip(mix, wait);
                while (url && tidy && await isBoxed(url)) { idle.drop(url); url = idle.clip(mix, wait); }
                if (token !== spriteToken) return;
            }
            if (url) { sprite = true; loop = true; }
        }
        /* a feeling: her moving clip for exactly that comes first, then one with the same mood, and only then a still */
        const felt = String(opts.expression?.label || '').toLowerCase();
        const feltWord = felt && !NEUTRAL.includes(felt) ? felt : opts.mood;
        if (!url && moving.length && feltWord) {
            const exact = clips.filter((c) => fileStem(c).split(/[-_ .]+/)[0] === feltWord);
            const near = clips.filter((c) => clipMood(c) === moodWord(feltWord));
            const own = exact.length ? exact : near;
            for (let i = 0; i < own.length && !url; i++) {
                const c = own[(opts.turn + i) % own.length];
                if (!tidy || !(await isBoxed(c))) { url = c; sprite = true; loop = true; }
            }
            if (token !== spriteToken) return;
        }
        const label = String(opts.expression?.label || '');
        const expressive = !(opts.idle && (!label || NEUTRAL.includes(label)));
        if (!url && expressive && opts.expression?.src && !idle.isBad(opts.expression.src) && pack.folder && opts.expression.src.toLowerCase().includes(`/characters/${pack.folder.toLowerCase()}/`)) {
            url = opts.expression.src;
            sprite = true;
        }
        if (!url && expressive && label) {
            url = bestSprite(pack.list, label);
            sprite = !!url;
        }
        if (url && tidy && !loop) {
            url = await tidyPick(url, pack.list);
            if (token !== spriteToken) return;
            sprite = !!url;
        }
        /* an idle pose you chose stands in for all her idle clips, so a tap on one always shows */
        const clip = url || !opts.idle ? '' : chosen ? chosen.path : pickIdleClip(clips, opts.mood, opts.turn);
        if (clip && (chosen || !opts.mood || moodOfClip(clip) === opts.mood)) {
            url = clip;
            sprite = true;
            loop = true;
        }
        if (!url && opts.mood) {
            url = bestSprite(pack.list, opts.mood);
            if (url && tidy) {
                url = await tidyPick(url, pack.list);
                if (token !== spriteToken) return;
            }
            sprite = !!url;
        }
        if (!url && clip) {
            url = clip;
            sprite = true;
            loop = true;
        }
        if (!url) {
            for (const label of NEUTRAL) {
                url = bestSprite(pack.list, label);
                if (url) { sprite = true; break; }
            }
        }
    }
    if (id === 'duet-fig-r') S.herLoop = loop && isMoving(url);
    const small = opts.fallbackUrl || (ch ? thumb('avatar', ch.avatar) : '');
    if (!url) url = opts.full || small;
    showPicture(fig, {
        url, name, sprite, idle: loop, fallback: small,
        /* a picture that was moved away: forget it and show the next one, never an empty stage */
        gone: sprite && id === 'duet-fig-r' && !idle.isBad(url) ? () => { idle.drop(url); spriteLists.clear(); renderSprites().catch((e) => console.warn('[st-duet-stage] idle', e)); } : null,
    });
}

/* ---------------- chat actions ---------------- */

/* what happens after the run you started ended without a line: keep what is needed to try once more */
function noteFail(type) {
    if (S.stopped) return;      /* you pressed Stop: that is not a failure */
    S.fail = { type };
    paintWork();
}

async function tryAgain() {
    const { type } = S.fail || {};
    S.fail = null;
    paintWork();
    if (type === 'unsent') { await send(); return; }
    if (type === 'swipe' || type === 'regenerate') { await reroll(); return; }
    await continueChat();
}

async function send() {
    const ctx = getCtx();
    if (S.busy || S.queued) return;
    if (!activeChar(ctx) && !ctx.groupId) {
        toast('info', 'Pick a character in Cast first.');
        openDrawer('cast');
        return;
    }
    const ta = document.getElementById('duet-ta');
    const text = String(ta?.value || '');
    if (!text.trim()) {
        toast('info', 'Write a line, or press Continue.');
        return;
    }
    auto.cancel();
    S.fail = null;
    if (ta) ta.value = '';
    const giveBack = () => { if (ta && !ta.value.trim()) ta.value = text; };
    const room = ctx.chatId;
    /* a background ask is running: SillyTavern would mix the two up, so this waits for it */
    if (stGenerating()) {
        S.queued = true;
        paintWork();
        await whenFree();
        S.queued = false;
        if (getCtx().chatId !== room || S.busy || stGenerating()) { giveBack(); S.fail = getCtx().chatId === room ? { type: 'unsent' } : null; paintWork(); return; }
    }
    const box = document.getElementById('send_textarea');
    if (box) {
        box.value = text;
        box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const lines = (ctx.chat || []).length;
    S.sending = true;
    S.stopped = false;
    paintWork();
    try {
        await getCtx().generate('normal');
        /* not connected, or refused: SillyTavern leaves the line in its own box and says nothing here */
        if (box && box.value === text && !text.trim().startsWith('/') && getCtx().chatId === room && (getCtx().chat || []).length === lines) {
            box.value = '';
            giveBack();
            noteFail('unsent');
        }
    } catch (e) {
        console.warn('[st-duet-stage] generate', e);
        /* your line is already in the chat: only her answer is missing, so trying again must not send the line twice */
        const landed = (getCtx().chat || []).slice(lines).some((m) => m?.is_user);
        if (!landed) giveBack();
        noteFail(landed ? 'normal' : 'unsent');
    } finally {
        S.sending = false;
        paintWork();
    }
    scheduleRender();
}

async function continueChat() {
    const ctx = getCtx();
    if (S.busy) return;
    if (!activeChar(ctx) && !ctx.groupId) {
        toast('info', 'Pick a character in Cast first.');
        return;
    }
    try {
        if (lastSpeakerIsChar(ctx)) await ctx.generate('continue');
        else await ctx.generate('normal');
    } catch (e) {
        console.warn('[st-duet-stage] continue', e);
        noteFail('normal');
    }
}

async function reroll() {
    const ctx = getCtx();
    if (S.busy) return;
    if (!lastSpeakerIsChar(ctx)) {
        toast('info', 'Reroll needs her last line. Continue asks her to speak.');
        return;
    }
    try {
        if (typeof ctx.swipe?.right === 'function') await ctx.swipe.right();
        else await ctx.generate('swipe');
    } catch (e) {
        console.warn('[st-duet-stage] reroll', e);
        noteFail('swipe');
    }
}

function stop() {
    try {
        getCtx().stopGeneration?.();
    } catch (e) {
        console.warn('[st-duet-stage] stop', e);
    }
}

async function swipe(dir) {
    const ctx = getCtx();
    try {
        if (dir === 'left' && typeof ctx.swipe?.left === 'function') await ctx.swipe.left();
        else if (typeof ctx.swipe?.right === 'function') await ctx.swipe.right();
    } catch (e) {
        console.warn('[st-duet-stage] swipe', e);
    }
    scheduleRender();
}

/* ---------------- the working sign and auto-send ---------------- */

const auto = makeAutoSend();

function paintWork() {
    const now = document.getElementById('duet-work-now');
    if (!now) return;
    const ctx = getCtx();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const last = chat[chat.length - 1];
    const main = (S.busy && S.mainRun) || S.sending;
    const got = main && !!S.run && !!last && !last.is_user && (chat.length > S.run.n || mesText(last) !== S.run.text) && !!mesText(last).trim() && mesText(last).trim() !== '...';
    const name = String(activeChar(ctx)?.name || ctx.name2 || 'She').split(' ')[0];
    const is = workingOf({
        fail: S.fail, queued: S.queued, main, text: got, typing: typist.live, quiet: stGenerating() || (S.quiet && !!(S.sugBusy || S.fillBusy || S.innerBusy)),
        what: S.sugBusy ? 'Writing reply ideas for you' : S.fillBusy ? 'Reading the scene' : S.innerBusy ? 'Listening to her inner voice' : '', name,
    });
    const state = is?.[0] || '';
    if (state !== S.workState) { S.workState = state; S.workSince = Date.now(); }
    const secs = Math.floor((Date.now() - (S.workSince || 0)) / 1000);
    const count = is && secs >= 5 && ['thinking', 'queued', 'helper'].includes(state) ? `<small>${secs} s</small>` : '';
    const icon = state === 'typing' ? '<i class="dots"><u></u><u></u><u></u></i>' : state === 'failed' ? '<i>⚠️</i>' : `<i class="bloom">${'<u></u>'.repeat(6)}</i>`;
    const html = !is ? '' : state === 'failed'
        ? `<span class="dv-pill" data-state="failed"><button type="button" data-act="work">${icon}<b>${esc(is[1])}</b></button><button type="button" data-act="work-close" aria-label="Close">✕</button></span>`
        : `<span class="dv-pill" data-state="${state}">${icon}<b>${esc(is[1])}</b></span>`;
    if (S.workSig !== html) { S.workSig = html; now.innerHTML = html; }
    const pill = now.firstElementChild;
    const tick = pill?.querySelector('small');
    if (pill && count && !tick) pill.insertAdjacentHTML('beforeend', count);
    else if (tick && tick.outerHTML !== count) { if (count) tick.textContent = `${secs} s`; else tick.remove(); }
}

function autoTick() {
    paintWork();
    renderMix();
    const out = document.getElementById('duet-work-auto');
    const ta = document.getElementById('duet-ta');
    if (!out || !ta) return;
    const a = prefs().box.autosend;
    const left = auto.look({
        on: a.on, secs: a.secs, text: ta.value, busy: S.busy || S.queued || S.sending || typist.live, listening: S.listening,
        hidden: document.hidden || !document.hasFocus() || !!prefs().box.tucked || ta.offsetParent === null,
    });
    let html = '';
    if (left === 0) send().catch((e) => console.warn('[st-duet-stage] auto-send', e));
    else if (left !== null && left <= 10) html = `<span class="dv-pill" data-state="count"><b>Sending in ${left}</b><button type="button" data-act="auto-cancel">Cancel</button></span>`;
    else if (!a.on && !a.asked && auto.waited() > 15 && ta.value.trim()) html = '<span class="dv-pill" data-state="offer"><b>Send by itself after a quiet minute?</b><button type="button" data-act="auto-yes">Turn on</button><button type="button" data-act="auto-no" aria-label="No thanks">✕</button></span>';
    if (S.autoSig !== html) { S.autoSig = html; out.innerHTML = html; }
}

/* ---------------- drawers ---------------- */

function openDrawer(name, side) {
    if (side === 'l' || side === 'r') S.castSide = side;
    if (name && GATED.has(name) && !featureOn(prefs(), name)) {
        toast('info', 'That feature is off. Turn it on under Settings.');
        return;
    }
    if (S.drawer === name) {
        closeDrawer();
        return;
    }
    S.drawer = name || '';
    if (name === 'updates' && prefs().seenNews !== NEWS[0].v) { prefs().seenNews = NEWS[0].v; savePrefs(); }
    S.drawerDirty = true;
    renderDrawer();
    renderChrome();
}

function closeDrawer() {
    S.drawer = '';
    const drawer = document.getElementById('duet-drawer');
    if (drawer) {
        drawer.hidden = true;
        drawer.innerHTML = '';
    }
    renderChrome();
}

function renderDrawer() {
    const drawer = document.getElementById('duet-drawer');
    if (!drawer) return;
    if (!S.drawer) {
        drawer.hidden = true;
        return;
    }
    if (!S.drawerDirty) return;
    const active = document.activeElement;
    const restore = active && drawer.contains(active) && active.id
        ? { id: active.id, start: active.selectionStart, end: active.selectionEnd }
        : null;
    drawer.hidden = false;
    drawer.innerHTML = `<div class="dv-drawer-head"><b>${esc(drawerTitle(S.drawer))}</b><button type="button" data-act="close-drawer" aria-label="Close">✕</button></div><div class="dv-drawer-body">${drawerBody(S.drawer)}</div>`;
    S.drawerDirty = false;
    if (restore?.id) {
        const el = document.getElementById(restore.id);
        if (el) {
            el.focus();
            try { el.setSelectionRange(restore.start, restore.end); } catch { /* not text */ }
        }
    }
}

function drawerTitle(kind) {
    switch (kind) {
        case 'chats': return 'Chats';
        case 'cast': return 'Cast';
        case 'card': return 'Card';
        case 'memory': return 'Memory';
        case 'library': return 'Library';
        case 'subl': return 'Subliminals';
        case 'inner': return 'Inner voice';
        case 'solo': return 'Solo Stage';
        case 'more': return 'More';
        case 'settings': return 'Settings';
        case 'experimental': return 'Experimental';
        case 'updates': return 'What\'s new';
        case 'drive': return 'Drive';
        case 'mirror': return 'Mirror';
        default: return 'Duet';
    }
}

function drawerBody(kind) {
    switch (kind) {
        case 'chats': return chatsHTML();
        case 'cast': return castHTML();
        case 'card': return cardHTML();
        case 'memory': return memoryHTML();
        case 'library': return libraryHTML();
        case 'subl': return sublHTML();
        case 'inner': return innerHTML();
        case 'solo': return soloHTML();
        case 'more': return moreHTML();
        case 'settings': return settingsHTML();
        case 'experimental': return experimentalHTML();
        case 'updates': return newsHTML(esc);
        case 'drive': return driveHTML();
        case 'mirror': return mirrorHTML();
        default: return '';
    }
}

function chatsHTML() {
    const ctx = getCtx();
    const ch = activeChar(ctx);
    if (!ch) return '<p class="dv-note">Pick a character first. A new chat is theirs.</p>';
    return `<p class="dv-note">Chats are SillyTavern's own files for ${esc(ch.name)}.</p>
<button type="button" class="primary" data-act="new-chat">Start a new chat</button>
<div id="duet-chat-list" class="dv-list"><p class="dv-note">Loading chats…</p></div>`;
}

async function fillChatList() {
    const host = document.getElementById('duet-chat-list');
    if (!host || S.drawer !== 'chats') return;
    const ctx = getCtx();
    const ch = activeChar(ctx);
    if (!ch?.avatar) return;
    try {
        const res = await fetch('/api/characters/chats', {
            method: 'POST',
            headers: jsonHeaders(),
            body: JSON.stringify({ avatar_url: ch.avatar, simple: true }),
        });
        const data = await res.json();
        const files = Array.isArray(data) ? data : [];
        if (!files.length) {
            host.innerHTML = '<p class="dv-note">No saved chats yet.</p>';
            return;
        }
        const current = ch.chat || '';
        host.innerHTML = files.slice().reverse().map((f) => {
            const name = f.file_name || '';
            const on = name === current ? ' aria-pressed="true"' : '';
            return `<button type="button" data-act="open-chat" data-file="${esc(name)}"${on}>${esc(name.replace(/\.jsonl$/, ''))}</button>`;
        }).join('');
    } catch (e) {
        console.warn('[st-duet-stage] chats', e);
        host.innerHTML = '<p class="dv-note">Could not read the chat list.</p>';
    }
}

const unnamed = (name) => !String(name || '').trim() || /^\[unnamed persona\]$/i.test(String(name).trim());

function castHTML() {
    const ctx = getCtx();
    const side = S.castSide === 'l' ? 'l' : 'r';
    const q = S.castQ.trim().toLowerCase();
    const youOn = side === 'l' ? ' aria-pressed="true"' : '';
    const themOn = side === 'r' ? ' aria-pressed="true"' : '';
    let grid = '';
    if (side === 'l') {
        const map = personaMap(ctx);
        const personas = Object.entries(map).filter(([key, name]) => !q || String(name).toLowerCase().includes(q) || key.toLowerCase().includes(q))
            .sort((a, b) => Number(unnamed(a[1])) - Number(unnamed(b[1])));   /* the ones with a name first */
        const current = currentPersonaKey(ctx);
        grid = personas.map(([key, name]) => {
            const on = key === current ? ' aria-pressed="true"' : '';
            return `<button type="button" class="dv-tile" data-act="pick-persona" data-key="${esc(key)}"${on}><img alt="" src="${esc(thumb('persona', key))}"><b>${esc(unnamed(name) ? 'No name yet' : name)}</b><small>you</small></button>`;
        }).join('') || '<p class="dv-note">No personas yet. Create one below, or make one in SillyTavern\'s persona panel.</p>';
        const stand = prefs().leftAvatar;
        const cards = (ctx.characters || []).filter((ch) => ch && (!q || String(ch.name || '').toLowerCase().includes(q)));
        grid += `<h4>Stand-in card</h4><p class="dv-note">Optional. A character card can stand on the left. Lines still send as your persona.</p>`;
        grid += `<button type="button" class="dv-tile" data-act="pick-left" data-avatar="" ${stand ? '' : 'aria-pressed="true"'}><b>Persona only</b><small>no stand-in</small></button>`;
        grid += cards.slice(0, 60).map((ch) => {
            const on = ch.avatar === stand ? ' aria-pressed="true"' : '';
            return `<button type="button" class="dv-tile" data-act="pick-left" data-avatar="${esc(ch.avatar)}"${on}><img alt="" src="${esc(thumb('avatar', ch.avatar))}"><b>${esc(ch.name)}</b></button>`;
        }).join('');
    } else {
        grid = castGridHTML({ ctx, prefs: prefs().castFolders, ui: S.cast, q, current: activeChar(ctx)?.avatar || '', esc, thumb });
        if (!(ctx.characters || []).length) grid = '<p class="dv-note">No characters yet. Create or import one below.</p>';
        if (ctx.groupId) grid = `<p class="dv-note">This is a group chat. Choosing a character opens their one-on-one chat. The stage currently shows the last speaker.</p>${grid}`;
    }
    return `<div class="dv-seg">
      <button type="button" data-act="cast-side" data-side="l"${youOn}>You · left</button>
      <button type="button" data-act="cast-side" data-side="r"${themOn}>Them · right</button>
    </div>
    <input id="duet-cast-q" type="search" placeholder="Search" value="${esc(S.castQ)}" aria-label="Search the cast">
    ${side === 'l' ? `<div class="dv-grid">${grid}</div>` : `<div class="dv-castwrap">${grid}</div>`}
    <details class="dv-more"${S.cast.addOpen ? ' open' : ''} id="duet-cast-add"><summary>➕ Make or import someone</summary>
    <form class="dv-create" data-act-form="create-char">
      <input id="duet-new-name" type="text" placeholder="New character name" aria-label="New character name">
      <button type="button" class="primary" data-act="create-char">Create character</button>
    </form>
    <form class="dv-create">
      <input id="duet-new-persona" type="text" placeholder="New persona name" aria-label="New persona name">
      <button type="button" data-act="create-persona">Create persona</button>
    </form>
    <label class="dv-file">Import a card (PNG or JSON)
      <input id="duet-import" type="file" accept=".png,.json,.yaml,.yml,.charx,.byaf,image/png,application/json">
    </label></details>`;
}

function cardHTML() {
    const ch = activeChar(getCtx());
    if (!ch) return '<p class="dv-note">Pick their character in Cast. The card editor writes that SillyTavern character.</p>';
    const tags = Array.isArray(ch.tags) ? ch.tags.join(', ') : (ch.data?.tags || []).join?.(', ') || '';
    const world = ch.data?.extensions?.world || '';
    const hers = memoryList(`layer="her" avatar="${esc(ch.avatar)}"`);
    return `${hers}${hers ? '<h4>Her card</h4>' : ''}<p class="dv-note">Editing ${esc(ch.name)}. Save writes the SillyTavern card. Lorebooks still open from SillyTavern.</p>
<label>Name<input id="duet-card-name" type="text" value="${esc(ch.name || '')}"></label>
<label>Description<textarea id="duet-card-description" rows="5">${esc(field(ch, 'description'))}</textarea></label>
<label>Personality<textarea id="duet-card-personality" rows="4">${esc(field(ch, 'personality'))}</textarea></label>
<label>Scenario<textarea id="duet-card-scenario" rows="3">${esc(field(ch, 'scenario'))}</textarea></label>
<label>First message<textarea id="duet-card-first" rows="4">${esc(field(ch, 'first_mes'))}</textarea></label>
<label>Example dialogue<textarea id="duet-card-example" rows="4">${esc(field(ch, 'mes_example'))}</textarea></label>
<label>System prompt<textarea id="duet-card-system" rows="3">${esc(field(ch, 'system_prompt'))}</textarea></label>
<label>Post-history instructions<textarea id="duet-card-post" rows="3">${esc(field(ch, 'post_history_instructions'))}</textarea></label>
<label>Creator notes<textarea id="duet-card-notes" rows="3">${esc(field(ch, 'creator_notes'))}</textarea></label>
<label>Tags<input id="duet-card-tags" type="text" value="${esc(tags)}"></label>
<p class="dv-note">${world ? `Lorebook: ${esc(world)}. ` : ''}Character books and world info stay in SillyTavern's own editors.</p>
<button type="button" class="primary" data-act="save-card">Save card</button>`;
}

/* Duet Agents 1.1.0 brings its own memory list as an element. Without that helper nothing extra shows */
const memoryList = (attrs) => (customElements.get('duet-memory') ? `<duet-memory ${attrs}></duet-memory>` : '');

function memoryHTML() {
    const ctx = getCtx();
    const all = memoryList('layer="user"');
    if (!activeChar(ctx) && !ctx.groupId) return all || '<p class="dv-note">Open a chat first. Memory is stored in that chat.</p>';
    const mem = ctx.chatMetadata?.duet_memory || '';
    const note = ctx.chatMetadata?.note_prompt || '';
    return `${all}${all ? '<h4>Notes for this chat only</h4>' : ''}<p class="dv-note">Duet memory is saved in this chat and added to the prompt SillyTavern sends. The author's note is SillyTavern's own note.</p>
<label>What she remembers<textarea id="duet-mem" rows="6">${esc(mem)}</textarea></label>
<label>Author's note<textarea id="duet-note" rows="4">${esc(note)}</textarea></label>
<button type="button" class="primary" data-act="save-memory">Save memory</button>`;
}

function libraryHTML() {
    const ch = activeChar(getCtx());
    const names = catalogCastNames();
    const pending = catalogEntries();
    const preview = pending.slice(0, 8).map((item) => {
        const who = Array.isArray(item.chars) && item.chars.length ? ` · ${item.chars.join(', ')}` : '';
        return `<p class="dv-note">${esc(item.label || item.name)}${esc(who)}</p>`;
    }).join('');
    return `<div id="duet-lib"><p class="dv-note">${ch ? `Getting ${esc(ch.name)}'s pictures…` : 'No character selected yet.'}</p></div>
<details class="dv-more"><summary>➕ Add pictures</summary>
<p class="dv-note">${ch ? `They go to ${esc(ch.name)}, just as you upload them.` : 'Pick a character to file pictures on them.'}</p>
<label class="dv-file">Add pictures, original size
  <input id="duet-sprite-files" type="file" accept="image/*" multiple>
</label>
<label class="dv-file">One picture
  <input id="duet-sprite-file" type="file" accept="image/*">
</label>
<input id="duet-sprite-label" type="text" placeholder="Feeling for the one picture, e.g. happy" aria-label="Sprite label">
<button type="button" data-act="upload-sprite">Add the one picture</button>
</details>
<details class="dv-more"><summary>📥 Import cards and names</summary>
<label class="dv-file">Import cards (PNG or JSON)
  <input id="duet-import-cards" type="file" accept=".png,.json,.yaml,.yml,.charx,.byaf,image/png,application/json" multiple>
</label>
<button type="button" data-act="import-catalog">Import cast names from the Claude library</button>
<p class="dv-note">${names.length} cast names in the Claude index (${esc(names.join(', '))}). ${pending.length} picture names, and no image files in that index. Pictures come from this upload or from Drive, unchanged.</p>
${preview}${pending.length > 8 ? `<p class="dv-note">And ${pending.length - 8} more names.</p>` : ''}
</details>`;
}

async function fillLibrary() {
    const host = document.getElementById('duet-lib');
    if (!host || S.drawer !== 'library') return;
    const ch = activeChar(getCtx());
    if (!ch) {
        host.innerHTML = '<p class="dv-note">No character selected, so there is no sprite folder to list yet.</p>';
        return;
    }
    const pack = await loadSprites(ch);
    if (!pack.list.length) {
        host.innerHTML = '<p class="dv-note">No expression sprites yet. Add one, or drop images in her sprites folder in SillyTavern.</p>';
        return;
    }
    host.innerHTML = shelfHTML({ list: pack.list, filter: S.lib.filter, pin: prefs().pins[ch.avatar] || '', editing: S.lib.edit, esc, base: fileBase });
}

function wear(path) {
    const ch = activeChar(getCtx());
    if (!ch) return;
    if (path) prefs().pins[ch.avatar] = path;
    else delete prefs().pins[ch.avatar];
    savePrefs();
    fillLibrary().catch(() => {});
    renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
}

function sublHTML() {
    const s = prefs().subl;
    return `<p class="dv-note">Short lines drift across the stage. They stay in this browser, in the extension's SillyTavern settings. Off until you turn them on.</p>
<label class="check"><input id="duet-subl-on" type="checkbox" ${s.on ? 'checked' : ''}> On</label>
<label>Lines, one per line<textarea id="duet-subl-phrases" rows="5">${esc(s.sublPhrases || s.phrases || '')}</textarea></label>
<label>Every <output id="duet-subl-every-out">${s.everyS}</output>s
  <input id="duet-subl-every" type="range" min="2" max="30" step="1" value="${s.everyS}">
</label>
<label>Strength
  <input id="duet-subl-alpha" type="range" min="0.12" max="0.8" step="0.02" value="${s.alpha}">
</label>
<button type="button" class="primary" data-act="save-subl">Save subliminals</button>`;
}

function innerHTML() {
    const ctx = getCtx();
    const ch = activeChar(ctx);
    if (!ch) return '<p class="dv-note">Pick someone to talk to first.</p>';
    const rec = prefs().inner.byAvatar[ch.avatar] || { now: '', thoughts: '' };
    return `<p class="dv-note">${esc(ch.name)}'s asides. Lines you write drift behind her. Ask the model uses SillyTavern's quiet prompt on the connected AI and stores the thought on her last line. It does not spend anything by itself.</p>
<label class="check"><input id="duet-inner-on" type="checkbox" ${prefs().inner.on ? 'checked' : ''}> Drift thoughts on the stage</label>
<label>What's happening<input id="duet-inner-now" type="text" value="${esc(rec.now || '')}"></label>
<label>Thoughts, one per line<textarea id="duet-inner-thoughts" rows="5">${esc(rec.thoughts || '')}</textarea></label>
<button type="button" class="primary" data-act="save-inner">Save lines</button>
<button type="button" data-act="ask-inner" ${S.innerBusy ? 'disabled' : ''}>Ask the model what she's thinking</button>`;
}

function soloHTML() {
    const on = prefs().solo;
    return `<p class="dv-note">Solo Stage in the Claude artifact was a separate ledger page (mood, gauges, growth) that lived in that page's own storage. That page is not part of SillyTavern.</p>
<p class="dv-note">Here, Solo Stage hides your side and leaves her alone with this same chat.</p>
<label class="check"><input id="duet-solo" type="checkbox" ${on ? 'checked' : ''}> Solo view</label>`;
}

function moreHTML() {
    return `<div class="dv-list">
<button type="button" data-act="nav" data-nav="settings">Settings</button>
<button type="button" data-act="nav" data-nav="experimental">Experimental</button>
<button type="button" data-act="nav" data-nav="drive" data-feature="drive">Drive</button>
<button type="button" data-act="nav" data-nav="mirror" data-feature="mirror">Mirror</button>
<a href="https://github.com/Daleah666/SillyTavern-Card-Creator" target="_blank" rel="noopener">Character card extension</a>
</div>
<p class="dv-note">The masks button on the SillyTavern column still opens the side panel other extensions use.</p>`;
}

function featuresSettingsHTML() {
    return `<div class="duet-features">${FEATURES.map((feature) => `<label class="check"><input type="checkbox" data-feature-toggle="${feature.id}" ${featureOn(prefs(), feature.id) ? 'checked' : ''}> ${esc(feature.label)}<small>${esc(feature.blurb)}</small></label>`).join('')}</div>`;
}

function settingsHTML() {
    const s = prefs();
    const dock = s.dock || 'middle';
    return `<p class="dv-note">Each switch is independent. Turning one off leaves SillyTavern and the other features alone. The same switches are in SillyTavern's extension settings.</p>
${featuresSettingsHTML()}
<label>SillyTavern column dock
      <select id="duet-set-dock2">
        <option value="middle" ${dock === 'middle' ? 'selected' : ''}>Middle</option>
        <option value="left" ${dock === 'left' ? 'selected' : ''}>Left</option>
        <option value="right" ${dock === 'right' ? 'selected' : ''}>Right</option>
      </select>
    </label>
<label class="check"><input id="duet-set-column" type="checkbox" ${s.stowed ? '' : 'checked'}> Show the SillyTavern chat column</label>
<label class="check"><input id="duet-set-turns" type="checkbox" ${s.standTurns === false ? '' : 'checked'}> She turns around when a menu opens</label>
<label class="check"><input id="duet-set-sugauto" type="checkbox" ${s.sugAuto ? 'checked' : ''}> Suggest three replies after every line she says</label>
<p class="dv-note">Off, the ✨ button under the box asks for them when you want them. On, each of her lines costs one extra short call to your AI connection. The list beside Reroll sets their style.</p>
<p class="dv-note">Ctrl+wheel over the column, or over the stage log, scales message text. Drag the column edge to resize it. Stow still tucks it away.</p>
<p class="dv-note">Text scale ${esc(s.textScale || 1)}. Column width ${esc(s.width || 640)}px.</p>`;
}

function experimentalHTML() {
    return `<p class="dv-note">These Claude-artifact pieces are not wired up, because they talked to Claude, Drive, or a private hub:</p>
<ul class="dv-note">
<li>Picture and clip maker, Grok handoff, cut-outs</li>
<li>The agent ladder</li>
<li>The Solo Stage ledger (mood gauges and growth charts)</li>
<li>Desktop notifications and the muse visit physics</li>
</ul>
<p class="dv-note">Sprites, cards, chats, memory and generation use SillyTavern instead.</p>`;
}

function driveHTML() {
    if (!featureOn(prefs(), 'drive')) return '<p class="dv-note">Drive sync is off. Turn it on under Settings. Nothing is sent.</p>';
    const bag = hydrateDrive(prefs());
    const signed = driveSignedIn(bag);
    return `<p class="dv-note">Save and load cast, cards, memory, the sprite library and subliminals. Pictures already in Drive are imported at their original size. This works from a local SillyTavern and from the sandbox, because it uses the browser, not a file on one computer.</p>
<p class="dv-note">No secret is kept in the extension. The client ID and the token stay in SillyTavern settings for this browser.</p>
<label>Google OAuth client ID
  <input id="duet-drive-client" type="text" autocomplete="off" spellcheck="false" value="${esc(bag.clientId || '')}" placeholder="Public client ID, not a secret">
</label>
<p class="dv-note">Redirect URI to allow on that client: <code>${esc(redirectUri())}</code></p>
<p id="duet-drive-status" class="dv-note">${signed ? 'Signed in on this browser.' : 'Not signed in yet.'}</p>
<button type="button" class="primary" data-act="drive-signin">Sign in</button>
<button type="button" data-act="drive-signin-here">Sign in here</button>
<button type="button" data-act="drive-signout" ${signed ? '' : 'disabled'}>Sign out</button>
<button type="button" data-act="drive-save" ${signed ? '' : 'disabled'}>Save to Drive</button>
<button type="button" data-act="drive-load" ${signed ? '' : 'disabled'}>Load from Drive</button>`;
}

function mirrorHTML() {
    return `<p class="dv-note">Mirroring another Duet Stage browser session needed the Claude hub. It is not available here. This stage always shows the chat SillyTavern has open.</p>`;
}

/* ---------------- persistence actions ---------------- */

function syncForm(ch) {
    if (!ch) return;
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el && 'value' in el) el.value = value == null ? '' : String(value);
    };
    set('character_name_pole', ch.name);
    set('description_textarea', field(ch, 'description'));
    set('personality_textarea', field(ch, 'personality'));
    set('scenario_pole', field(ch, 'scenario'));
    set('firstmessage_textarea', field(ch, 'first_mes'));
    set('mes_example_textarea', field(ch, 'mes_example'));
    set('creator_notes_textarea', field(ch, 'creator_notes') || ch.creatorcomment || '');
    set('system_prompt_textarea', field(ch, 'system_prompt'));
    set('post_history_instructions_textarea', field(ch, 'post_history_instructions'));
    set('creator_textarea', field(ch, 'creator'));
    set('character_version_textarea', field(ch, 'character_version'));
    const tags = Array.isArray(ch.tags) ? ch.tags.join(', ') : '';
    set('tags_textarea', tags);
    set('avatar_url_pole', ch.avatar || '');
    set('selected_chat_pole', ch.chat || '');
    set('create_date_pole', ch.create_date || '');
    set('character_world', ch.data?.extensions?.world || '');
    set('depth_prompt_prompt', ch.data?.extensions?.depth_prompt?.prompt || '');
    set('depth_prompt_depth', ch.data?.extensions?.depth_prompt?.depth ?? 4);
    set('depth_prompt_role', ch.data?.extensions?.depth_prompt?.role || 'system');
    const talk = document.getElementById('talkativeness_slider');
    if (talk) talk.value = String(ch.talkativeness ?? ch.data?.extensions?.talkativeness ?? 0.5);
    const jsonEl = document.getElementById('character_json_data');
    if (jsonEl) {
        try { jsonEl.value = JSON.stringify(ch); } catch { jsonEl.value = ''; }
    }
}

async function pickCharacter(avatar) {
    const ctx = getCtx();
    const index = (ctx.characters || []).findIndex((ch) => ch && ch.avatar === avatar);
    if (index < 0) {
        toast('warning', 'That character is not in SillyTavern\'s list.');
        return;
    }
    syncForm(ctx.characters[index]);
    await ctx.selectCharacterById(index);
    scheduleRender();
}

async function createCharacter() {
    const input = document.getElementById('duet-new-name');
    const name = String(input?.value || '').trim();
    if (!name) {
        toast('info', 'Type a name for the new character.');
        return;
    }
    const fd = new FormData();
    fd.set('ch_name', name);
    fd.set('description', '');
    fd.set('personality', '');
    fd.set('scenario', '');
    fd.set('first_mes', `*${name} steps into the light.*`);
    fd.set('mes_example', '');
    fd.set('fav', 'false');
    fd.set('talkativeness', '0.5');
    const res = await fetch('/api/characters/create', { method: 'POST', headers: formHeaders(), body: fd });
    if (!res.ok) {
        toast('error', 'SillyTavern did not create that character.');
        return;
    }
    const avatar = `${(await res.text()).trim()}.png`.replace(/\.png\.png$/, '.png');
    await getCtx().getCharacters?.();
    if (S.castSide === 'l') {
        prefs().leftAvatar = avatar;
        savePrefs();
        toast('success', `${name} is standing on your side.`);
    } else {
        await pickCharacter(avatar);
        toast('success', `${name} is on stage.`);
    }
    S.drawerDirty = true;
    renderDrawer();
    scheduleRender();
}

async function importCard(file, select = true) {
    if (!file) return '';
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const fd = new FormData();
    fd.set('avatar', file, file.name);
    fd.set('file_type', ext);
    fd.set('user_name', getCtx().name1 || 'User');
    const res = await fetch('/api/characters/import', { method: 'POST', headers: formHeaders(), body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error || !data.file_name) {
        if (select) toast('error', 'That card did not import.');
        return '';
    }
    const avatar = data.file_name.endsWith('.png') ? data.file_name : `${data.file_name}.png`;
    await getCtx().getCharacters?.();
    if (select) {
        if (S.castSide === 'l') {
            prefs().leftAvatar = avatar;
            savePrefs();
        } else {
            await pickCharacter(avatar);
        }
        toast('success', 'Card imported.');
        S.drawerDirty = true;
        renderDrawer();
    }
    return avatar;
}

async function createPersona() {
    const name = String(document.getElementById('duet-new-persona')?.value || '').replace(/"/g, '').trim();
    if (!name) {
        toast('info', 'Type a persona name.');
        return;
    }
    const ctx = getCtx();
    try {
        const result = await ctx.executeSlashCommandsWithOptions?.(`/persona-create name="${name}" select=true`);
        const pipe = result && (result.pipe || result.pipeText);
        if (pipe) prefs().personaKey = String(pipe).trim();
        savePrefs();
        toast('success', `${name} is your persona now.`);
    } catch (e) {
        console.warn('[st-duet-stage] persona', e);
        toast('error', 'Could not create that persona.');
    }
    S.drawerDirty = true;
    renderDrawer();
    scheduleRender();
}

async function pickPersona(key) {
    const ctx = getCtx();
    const name = personaMap(ctx)[key] || key;
    prefs().personaKey = key;
    savePrefs();
    try {
        await ctx.executeSlashCommandsWithOptions?.(`/persona-set mode=lookup "${String(name).replace(/"/g, '')}"`);
    } catch (e) {
        console.warn('[st-duet-stage] persona-set', e);
        toast('warning', 'The persona was remembered here, but SillyTavern did not switch to it.');
    }
    scheduleRender();
    S.drawerDirty = true;
    renderDrawer();
}

async function saveCard() {
    const ctx = getCtx();
    const ch = activeChar(ctx);
    if (!ch?.avatar) return;
    const read = (id) => document.getElementById(id)?.value ?? '';
    const name = read('duet-card-name').trim();
    if (!name) {
        toast('info', 'The card needs a name.');
        return;
    }
    const tags = read('duet-card-tags').split(',').map((t) => t.trim()).filter(Boolean);
    const fd = new FormData();
    fd.set('ch_name', name);
    fd.set('description', read('duet-card-description'));
    fd.set('personality', read('duet-card-personality'));
    fd.set('scenario', read('duet-card-scenario'));
    fd.set('first_mes', read('duet-card-first'));
    fd.set('mes_example', read('duet-card-example'));
    fd.set('system_prompt', read('duet-card-system'));
    fd.set('post_history_instructions', read('duet-card-post'));
    fd.set('creator_notes', read('duet-card-notes'));
    fd.set('tags', tags.join(', '));
    fd.set('creator', String(field(ch, 'creator') || ''));
    fd.set('character_version', String(field(ch, 'character_version') || ''));
    fd.set('talkativeness', String(ch.talkativeness ?? ch.data?.extensions?.talkativeness ?? 0.5));
    fd.set('fav', (ch.fav || ch.data?.extensions?.fav) ? 'true' : 'false');
    fd.set('avatar_url', ch.avatar);
    fd.set('chat', ch.chat || '');
    fd.set('create_date', ch.create_date || '');
    fd.set('world', ch.data?.extensions?.world || '');
    fd.set('depth_prompt_prompt', ch.data?.extensions?.depth_prompt?.prompt || '');
    fd.set('depth_prompt_depth', String(ch.data?.extensions?.depth_prompt?.depth ?? 4));
    fd.set('depth_prompt_role', ch.data?.extensions?.depth_prompt?.role || 'system');
    try { fd.set('json_data', JSON.stringify(ch)); } catch { /* card still saves the fields above */ }
    try { if (ch.data?.extensions) fd.set('extensions', JSON.stringify(ch.data.extensions)); } catch { /* skip */ }
    const greetings = Array.isArray(ch.data?.alternate_greetings) ? ch.data.alternate_greetings : [];
    for (const greeting of greetings) fd.append('alternate_greetings', greeting);
    const res = await fetch('/api/characters/edit', { method: 'POST', headers: formHeaders(), body: fd });
    if (!res.ok) {
        toast('error', 'The card did not save.');
        return;
    }
    await ctx.getOneCharacter?.(ch.avatar);
    const fresh = charByAvatar(getCtx(), ch.avatar) || ch;
    fresh.name = name;
    syncForm(fresh);
    toast('success', 'Card saved.');
    scheduleRender();
}

function saveMemory() {
    const ctx = getCtx();
    if (!ctx.chatMetadata) {
        toast('info', 'Open a chat first.');
        return;
    }
    const mem = document.getElementById('duet-mem');
    const note = document.getElementById('duet-note');
    if (mem) ctx.chatMetadata.duet_memory = mem.value;
    if (note) ctx.chatMetadata.note_prompt = note.value;
    prefs().memoryBank = memoryRows();
    savePrefs();
    applyMemory();
    ctx.saveMetadata?.();
    toast('success', 'Memory saved in this chat.');
}

/* only a status you picked reaches her prompt, never a guess */
function applyRel() {
    const ctx = getCtx();
    if (typeof ctx.setExtensionPrompt !== 'function') return;
    const her = activeChar(ctx)?.name || ctx.name2 || 'She';
    const on = habitOn(ctx) && ctx.chatMetadata;
    ctx.setExtensionPrompt('st-duet-stage-rel', on ? relPrompt(ctx.chatMetadata.duet_scene, her, personaName(ctx)) : '', 0, 0, false, 0);
}

function setRel(id) {
    const ctx = getCtx();
    if (!ctx.chatMetadata) { toast('info', 'Open a chat first.'); return; }
    const n = sceneNotes(ctx);
    const guess = n.rel?.guess;
    n.rel = id ? { id, by: 'you', ...(guess ? { guess } : {}) } : (guess ? { guess } : {});
    S.relOpen = false;
    ctx.saveMetadata?.();
    applyRel();
    S.gameSig = '';
    renderGame();
}

function applyMemory() {
    const ctx = getCtx();
    if (typeof ctx.setExtensionPrompt !== 'function') return;
    if (!featureOn(prefs(), 'memory')) {
        ctx.setExtensionPrompt('st-duet-stage-memory', '', 0, 0, false, 0);
        return;
    }
    const mem = String(ctx.chatMetadata?.duet_memory || '').trim();
    ctx.setExtensionPrompt('st-duet-stage-memory', mem ? `[Duet memory]\n${mem}` : '', 0, 0, false, 0);
}

function saveSubl() {
    const s = prefs().subl;
    s.on = !!document.getElementById('duet-subl-on')?.checked;
    s.phrases = document.getElementById('duet-subl-phrases')?.value || '';
    s.everyS = Number(document.getElementById('duet-subl-every')?.value || s.everyS);
    s.alpha = Number(document.getElementById('duet-subl-alpha')?.value || s.alpha);
    prefs();
    savePrefs();
    toast('success', s.on ? 'Subliminals are on.' : 'Subliminals saved.');
}

function saveInner() {
    const ch = activeChar(getCtx());
    if (!ch?.avatar) return;
    const bucket = prefs().inner;
    bucket.on = !!document.getElementById('duet-inner-on')?.checked;
    bucket.byAvatar[ch.avatar] = {
        now: document.getElementById('duet-inner-now')?.value || '',
        thoughts: document.getElementById('duet-inner-thoughts')?.value || '',
    };
    savePrefs();
    toast('success', 'Inner voice saved for her.');
}

async function askInner() {
    if (!featureOn(prefs(), 'inner')) return;
    const ctx = getCtx();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    let idx = -1;
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i] && !chat[i].is_user && !chat[i].is_system) { idx = i; break; }
    }
    if (idx < 0) {
        toast('info', 'She has not spoken yet.');
        return;
    }
    if (typeof ctx.generateQuietPrompt !== 'function') {
        toast('warning', 'This SillyTavern build has no quiet prompt. Inner thoughts you type still drift.');
        return;
    }
    if (!connected(ctx)) {
        toast('info', 'Connect an API in SillyTavern first. Ask the model uses that connection.');
        return;
    }
    const name = chat[idx].name || ctx.name2 || 'She';
    S.innerBusy = true;
    renderComposerState();
    try {
        const clean = await quietAnswer(ctx, `Write ${name}'s private inner thought about what just happened. One or two sentences, first person, no quotes, no asterisks.\n\nLatest line:\n${mesText(chat[idx]).slice(0, 1200)}`, 80);
        if (!clean) {
            toast('warning', 'No inner thought came back.');
            return;
        }
        chat[idx].extra = { ...(chat[idx].extra || {}), duet_inner: clean };
        const ch = activeChar(ctx);
        if (ch?.avatar) {
            const rec = prefs().inner.byAvatar[ch.avatar] || { now: '', thoughts: '' };
            rec.thoughts = [clean, rec.thoughts].filter(Boolean).join('\n');
            prefs().inner.byAvatar[ch.avatar] = rec;
            savePrefs();
        }
        await ctx.saveChat?.();
        toast('success', 'Inner thought saved on her last line.');
        S.drawerDirty = true;
        S.logSig = '';
        scheduleRender();
        renderDrawer();
    } catch (e) {
        console.warn('[st-duet-stage] inner', e);
        toast('error', 'Inner voice could not reach the AI connection.');
    } finally {
        S.innerBusy = false;
        renderComposerState();
    }
}

async function postSprite(file, folder, label) {
    const original = originalImage(file, file.name);
    const fd = new FormData();
    fd.set('avatar', original, original.name || fileNameOf('', label));
    fd.set('label', label);
    fd.set('name', folder);
    fd.set('spriteName', label);
    const res = await fetch('/api/sprites/upload', { method: 'POST', headers: formHeaders(), body: fd });
    if (!res.ok) throw new Error('upload');
    spriteLists.clear();
    return original.size;
}

async function uploadSprite() {
    if (!featureOn(prefs(), 'library')) return;
    const ch = activeChar(getCtx());
    const file = document.getElementById('duet-sprite-file')?.files?.[0];
    if (!ch || !file) {
        toast('info', 'Choose an image first.');
        return;
    }
    const folder = spriteFolders(ch)[0];
    if (!folder) return;
    const label = String(document.getElementById('duet-sprite-label')?.value || labelFromName(file.name) || 'neutral').trim();
    try {
        await postSprite(file, folder, label);
    } catch (e) {
        console.warn('[st-duet-stage] sprite', e);
        toast('error', 'The sprite did not upload.');
        return;
    }
    toast('success', `Added ${label} at its original size.`);
    fillLibrary().catch((e) => console.warn('[st-duet-stage] library', e));
    scheduleRender();
}

async function deleteSprite(label, spriteName) {
    const ch = activeChar(getCtx());
    const folder = spriteFolders(ch)[0];
    if (!folder || !label) return;
    const res = await fetch('/api/sprites/delete', {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ name: folder, label, spriteName: spriteName || label }),
    });
    if (!res.ok) {
        toast('error', 'Could not delete that sprite.');
        return;
    }
    spriteLists.clear();
    fillLibrary().catch(() => {});
    scheduleRender();
}

async function newChat() {
    const ctx = getCtx();
    if (!activeChar(ctx)) {
        toast('info', 'Pick a character first.');
        return;
    }
    syncForm(activeChar(ctx));
    try {
        await ctx.executeSlashCommandsWithOptions?.('/newchat');
        toast('success', 'New chat.');
    } catch (e) {
        console.warn('[st-duet-stage] newchat', e);
        toast('error', 'Could not start a new chat.');
    }
    scheduleRender();
    setTimeout(() => fillChatList(), 400);
}

async function openChat(file) {
    const ctx = getCtx();
    const ch = activeChar(ctx);
    if (!ch || !file || typeof ctx.openCharacterChat !== 'function') return;
    syncForm(ch);
    try {
        await ctx.openCharacterChat(file);
    } catch (e) {
        console.warn('[st-duet-stage] open chat', e);
        toast('error', 'Could not open that chat.');
    }
    applyMemory();
    scheduleRender();
}

function showColumn(on) {
    hooks.setStowed(!on);
}

function toggleMic() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) {
        toast('info', 'This browser has no speech recognition. Type the line instead. Reading her lines aloud stays in SillyTavern\'s own voice extensions.');
        return;
    }
    if (S.listening && recognition) {
        recognition.stop();
        return;
    }
    recognition = new Rec();
    recognition.lang = document.documentElement.lang || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    const ta = document.getElementById('duet-ta');
    const base = ta ? ta.value : '';
    recognition.onstart = () => { S.listening = true; renderComposerState(); };
    recognition.onend = () => { S.listening = false; renderComposerState(); };
    recognition.onerror = () => {
        S.listening = false;
        renderComposerState();
        toast('warning', 'The microphone did not start.');
    };
    recognition.onresult = (ev) => {
        auto.poke(true);
        let said = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) said += ev.results[i][0].transcript;
        if (ta) ta.value = `${base}${base && said ? ' ' : ''}${said}`;
    };
    try {
        recognition.start();
    } catch (e) {
        console.warn('[st-duet-stage] mic', e);
        toast('warning', 'The microphone did not start.');
    }
}

function museSay() {
    const say = document.getElementById('duet-muse-say');
    if (!say) return;
    say.hidden = false;
    say.textContent = 'Picture making lived on Claude. I just keep you company here.';
    clearTimeout(museSay._t);
    museSay._t = setTimeout(() => { say.hidden = true; }, 4200);
}

function linesOf(text) {
    return String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
}

function tickOverlays() {
    idleTick();
    paintSign();
    renderSug();
    tidyChoices(getCtx(), savePrefs);
    const s = prefs();
    const subl = document.getElementById('duet-subl');
    const drift = document.getElementById('duet-drift');
    const now = Date.now();
    if (subl) {
        const lines = linesOf(s.subl.phrases);
        const sublOn = featureOn(s, 'subl') && s.subl.on;
        if (sublOn && lines.length && now - (tickOverlays.sublAt || 0) > s.subl.everyS * 1000) {
            tickOverlays.sublAt = now;
            subl.hidden = false;
            subl.style.opacity = String(s.subl.alpha);
            subl.textContent = lines[Math.floor(Math.random() * lines.length)];
            clearTimeout(tickOverlays.sublHide);
            tickOverlays.sublHide = setTimeout(() => { subl.hidden = true; }, Math.min(2200, s.subl.everyS * 400));
        }
        if (!sublOn) subl.hidden = true;
    }
    if (drift) {
        const ch = activeChar(getCtx());
        const rec = ch?.avatar ? s.inner.byAvatar[ch.avatar] : null;
        const lines = linesOf([rec?.now, rec?.thoughts].filter(Boolean).join('\n'));
        const innerOn = featureOn(s, 'inner') && s.inner.on;
        if (innerOn && lines.length && now - (tickOverlays.driftAt || 0) > 9000) {
            tickOverlays.driftAt = now;
            drift.hidden = false;
            drift.textContent = lines[Math.floor(Math.random() * lines.length)];
            clearTimeout(tickOverlays.driftHide);
            tickOverlays.driftHide = setTimeout(() => { drift.hidden = true; }, 3200);
        }
        if (!innerOn) drift.hidden = true;
    }
    renderGame();
}

function closeFind() {
    S.findQ = '';
    const input = document.getElementById('duet-search');
    const box = document.getElementById('duet-find');
    if (input) input.value = '';
    if (box) { box.hidden = true; box.innerHTML = ''; }
}

function renderFind(q) {
    const box = document.getElementById('duet-find');
    if (!box) return;
    const query = q.trim().toLowerCase();
    if (!query) { box.hidden = true; box.innerHTML = ''; return; }
    const ctx = getCtx();
    const panels = [
        ['chats', 'New chat'], ['cast', 'Cast'], ['card', 'Card'], ['memory', 'Memory'],
        ['library', 'Library'], ['subl', 'Subliminals'], ['inner', 'Inner voice'], ['solo', 'Solo Stage'],
        ['settings', 'Settings'],
    ].filter(([, label]) => label.toLowerCase().includes(query));
    const chars = (ctx.characters || []).filter((ch) => ch && String(ch.name || '').toLowerCase().includes(query)).slice(0, 8);
    const personas = Object.entries(personaMap(ctx)).filter(([, name]) => String(name).toLowerCase().includes(query)).slice(0, 6);
    const bits = [];
    for (const [id, label] of panels) bits.push(`<button type="button" data-act="nav" data-nav="${id}">${esc(label)}</button>`);
    for (const ch of chars) bits.push(`<button type="button" data-act="pick-char" data-avatar="${esc(ch.avatar)}">${esc(ch.name)}</button>`);
    for (const [key, name] of personas) bits.push(`<button type="button" data-act="pick-persona" data-key="${esc(key)}">${esc(name)} · persona</button>`);
    box.hidden = bits.length === 0;
    box.innerHTML = bits.join('') || '';
}

/* ---------------- library transfer and Drive ---------------- */

function hasName(name) {
    const want = String(name || '').trim().toLowerCase();
    if (!want) return false;
    return (getCtx().characters || []).some((ch) => ch && String(ch.name || '').trim().toLowerCase() === want);
}

function toCard(ch) {
    const data = ch.data && typeof ch.data === 'object' ? ch.data : {};
    const tags = Array.isArray(data.tags) ? data.tags : (Array.isArray(ch.tags) ? ch.tags : []);
    return {
        spec: 'chara_card_v2',
        spec_version: '2.0',
        data: {
            name: ch.name || data.name || '',
            description: field(ch, 'description'),
            personality: field(ch, 'personality'),
            scenario: field(ch, 'scenario'),
            first_mes: field(ch, 'first_mes'),
            mes_example: field(ch, 'mes_example'),
            creator_notes: field(ch, 'creator_notes') || ch.creatorcomment || '',
            system_prompt: field(ch, 'system_prompt'),
            post_history_instructions: field(ch, 'post_history_instructions'),
            tags,
            creator: field(ch, 'creator'),
            character_version: field(ch, 'character_version'),
            alternate_greetings: Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [],
            extensions: data.extensions && typeof data.extensions === 'object' ? data.extensions : {},
        },
    };
}

function memoryRows() {
    const ctx = getCtx();
    const rows = Array.isArray(prefs().memoryBank) ? prefs().memoryBank.slice() : [];
    const ch = activeChar(ctx);
    if (!ch || !ctx.chatMetadata) return rows.slice(0, 40);
    const row = {
        avatar: ch.avatar || '',
        name: ch.name || '',
        chat: ch.chat || '',
        duet_memory: String(ctx.chatMetadata.duet_memory || ''),
        note_prompt: String(ctx.chatMetadata.note_prompt || ''),
    };
    const key = `${row.avatar}::${row.chat}`;
    return [row, ...rows.filter((item) => `${item.avatar}::${item.chat}` !== key)].slice(0, 40);
}

async function ensureNamedCharacter(name) {
    const clean = String(name || '').trim();
    if (!clean || hasName(clean)) return false;
    const send = async (greeting) => {
        const fd = new FormData();
        fd.set('ch_name', clean);
        fd.set('description', '');
        fd.set('personality', '');
        fd.set('scenario', '');
        fd.set('first_mes', greeting);
        fd.set('mes_example', '');
        fd.set('fav', 'false');
        fd.set('talkativeness', '0.5');
        return fetch('/api/characters/create', { method: 'POST', headers: formHeaders(), body: fd });
    };
    let res = await send('');
    if (!res.ok) res = await send('.');
    return res.ok;
}

async function importOriginalSprite(file, characterName) {
    if (!featureOn(prefs(), 'library')) return 'off';
    const want = String(characterName || '').trim().toLowerCase();
    const ch = (getCtx().characters || []).find((item) => item && String(item.name || '').trim().toLowerCase() === want)
        || activeChar(getCtx());
    if (!ch) return 'no-character';
    const label = labelFromName(file.name);
    const pack = await loadSprites(ch);
    if (pack.list.some((sprite) => String(sprite.label || '').toLowerCase() === label.toLowerCase())) return 'exists';
    const folder = spriteFolders(ch)[0] || ch.name;
    if (!folder) return 'no-character';
    await postSprite(file, folder, label);
    return 'added';
}

async function importLocalImages(fileList) {
    if (!featureOn(prefs(), 'library')) return;
    const files = [...fileList].filter((file) => isImageName(file.name) || String(file.type || '').startsWith('image/'));
    let added = 0;
    let exists = 0;
    let failed = 0;
    for (const file of files) {
        const matched = characterForFile(file.name);
        if (matched) await ensureNamedCharacter(matched);
        await getCtx().getCharacters?.();
        try {
            const result = await importOriginalSprite(originalImage(file), matched);
            if (result === 'added') added += 1;
            else if (result === 'exists') exists += 1;
            else failed += 1;
        } catch (e) {
            failed += 1;
            console.warn('[st-duet-stage] import', file.name, e);
        }
    }
    toast('success', `${added} pictures added at original size. ${exists} already here. ${failed} not added.`);
    fillLibrary().catch((e) => console.warn('[st-duet-stage] library', e));
    scheduleRender();
}

async function importLocalCards(fileList) {
    let added = 0;
    for (const file of fileList) {
        const avatar = await importCard(file, false);
        if (avatar) added += 1;
    }
    await getCtx().getCharacters?.();
    toast(added ? 'success' : 'warning', added ? `${added} cards imported.` : 'No cards imported.');
    S.drawerDirty = true;
    renderDrawer();
    scheduleRender();
}

async function importCatalogCast() {
    if (!featureOn(prefs(), 'library') && !featureOn(prefs(), 'cast')) {
        toast('info', 'Turn Library or Cast on first.');
        return;
    }
    let created = 0;
    for (const name of catalogCastNames()) {
        if (await ensureNamedCharacter(name)) created += 1;
    }
    await getCtx().getCharacters?.();
    toast('success', created ? `${created} cast cards added from the Claude library index. No pictures were drawn.` : 'Those cast names are already in SillyTavern.');
    S.drawerDirty = true;
    renderDrawer();
    scheduleRender();
}

async function collectSnapshot() {
    const ctx = getCtx();
    const s = prefs();
    const characters = (ctx.characters || []).filter(Boolean);
    const spriteSources = [];
    if (featureOn(s, 'library')) {
        for (const ch of characters) {
            const pack = await loadSprites(ch);
            for (const sprite of pack.list) {
                spriteSources.push({
                    character: ch.name,
                    label: sprite.label,
                    path: sprite.path,
                    fileName: fileNameOf(sprite.path, sprite.label),
                });
            }
        }
    }
    return {
        savedAt: new Date().toISOString(),
        cast: {
            personaKey: s.personaKey || '',
            leftAvatar: s.leftAvatar || '',
            personas: Object.entries(personaMap(ctx)).map(([key, name]) => ({ key, name })),
            characters: characters.map((ch) => ({ name: ch.name, avatar: ch.avatar })),
        },
        cards: characters.map(toCard),
        memory: memoryRows(),
        subliminals: { on: !!s.subl.on, phrases: s.subl.phrases || '', everyS: s.subl.everyS, alpha: s.subl.alpha },
        inner: { on: !!s.inner.on, byAvatar: { ...(s.inner.byAvatar || {}) } },
        library: spriteSources.map(({ character, label, fileName }) => ({ character, label, fileName })),
        spriteSources,
    };
}

function driveStatus(text) {
    const status = document.getElementById('duet-drive-status');
    if (status) status.textContent = text;
}

function rememberClientId() {
    const input = document.getElementById('duet-drive-client');
    if (!input) return hydrateDrive(prefs());
    const bag = hydrateDrive(prefs());
    bag.clientId = input.value.trim();
    savePrefs();
    return bag;
}

async function driveSignIn(here) {
    if (!featureOn(prefs(), 'drive')) return;
    const bag = rememberClientId();
    try {
        if (here) {
            await beginSignInHere(bag);
            return;
        }
        await beginSignIn(bag);
        savePrefs();
        toast('success', 'Signed in to Google Drive.');
        S.drawerDirty = true;
        renderDrawer();
    } catch (e) {
        console.warn('[st-duet-stage] drive', e);
        const text = driveErrorText(e);
        driveStatus(text);
        toast('error', text);
    }
}

async function driveSave() {
    if (!featureOn(prefs(), 'drive')) return;
    const bag = rememberClientId();
    try {
        driveStatus('Saving…');
        const snapshot = await collectSnapshot();
        const files = [];
        for (const row of snapshot.spriteSources) {
            driveStatus(`Reading ${row.character} · ${row.label}`);
            const res = await fetch(row.path);
            if (!res.ok) continue;
            const blob = await res.blob();
            files.push({
                character: row.character,
                label: row.label,
                name: row.fileName,
                blob: originalImage(blob, row.fileName),
            });
        }
        const doc = buildHubDocument(snapshot);
        const result = await saveHub(bag, doc, files);
        savePrefs();
        driveStatus(`Saved. ${result.count} sprite file${result.count === 1 ? '' : 's'} uploaded at original size.`);
        toast('success', 'My Hub is saved on Drive.');
    } catch (e) {
        console.warn('[st-duet-stage] drive save', e);
        const text = driveErrorText(e);
        driveStatus(text);
        toast('error', text);
    }
}

async function applyHub(doc) {
    const s = prefs();
    if (doc.subliminals) {
        s.subl.on = !!doc.subliminals.on;
        s.subl.phrases = String(doc.subliminals.phrases || '');
        if (Number.isFinite(Number(doc.subliminals.everyS))) s.subl.everyS = Number(doc.subliminals.everyS);
        if (Number.isFinite(Number(doc.subliminals.alpha))) s.subl.alpha = Number(doc.subliminals.alpha);
    }
    if (doc.inner && typeof doc.inner === 'object') {
        s.inner.on = !!doc.inner.on;
        s.inner.byAvatar = doc.inner.byAvatar && typeof doc.inner.byAvatar === 'object' ? doc.inner.byAvatar : {};
    }
    if (Array.isArray(doc.memory)) s.memoryBank = doc.memory;
    prefs();
    let cards = 0;
    for (const card of doc.cards || []) {
        const name = card?.data?.name || '';
        if (!name || hasName(name)) continue;
        const file = new File([JSON.stringify(card)], `${name}.json`, { type: 'application/json' });
        if (await importCard(file, false)) cards += 1;
    }
    await getCtx().getCharacters?.();
    if (doc.cast) {
        if (doc.cast.personaKey) s.personaKey = String(doc.cast.personaKey);
        if (doc.cast.leftAvatar) s.leftAvatar = String(doc.cast.leftAvatar);
    }
    const ctx = getCtx();
    const ch = activeChar(ctx);
    const row = (doc.memory || []).find((item) => ch && item.avatar === ch.avatar && (!item.chat || item.chat === ch.chat));
    if (row && ctx.chatMetadata) {
        ctx.chatMetadata.duet_memory = row.duet_memory || '';
        if (row.note_prompt != null) ctx.chatMetadata.note_prompt = row.note_prompt;
        ctx.saveMetadata?.();
    }
    applyMemory();
    savePrefs();
    return cards;
}

async function importDrivePictures(files, doc) {
    if (!featureOn(prefs(), 'library')) return { added: 0, exists: 0, failed: 0 };
    const bag = hydrateDrive(prefs());
    let added = 0;
    let exists = 0;
    let failed = 0;
    for (const file of files) {
        if (!featureOn(prefs(), 'drive') || !featureOn(prefs(), 'library')) break;
        try {
            const blob = await downloadOriginal(bag, file.id);
            const named = originalImage(blob, file.name || 'sprite.png');
            let character = characterForFile(file.name);
            if (!character && doc) {
                const row = (doc.library || []).find((item) => item.driveFileId === file.id || item.fileName === file.name);
                if (row?.character) character = row.character;
            }
            if (character) await ensureNamedCharacter(character);
            await getCtx().getCharacters?.();
            const result = await importOriginalSprite(named, character);
            if (result === 'added') added += 1;
            else if (result === 'exists') exists += 1;
            else failed += 1;
        } catch (e) {
            failed += 1;
            console.warn('[st-duet-stage] drive picture', file?.name, e);
        }
        driveStatus(`Pictures: ${added} added, ${exists} already here, ${failed} failed. Original size kept.`);
    }
    return { added, exists, failed };
}

async function driveLoad() {
    if (!featureOn(prefs(), 'drive')) return;
    const bag = rememberClientId();
    try {
        driveStatus('Loading…');
        const { doc, folderId } = await loadHub(bag);
        let cards = 0;
        if (doc) cards = await applyHub(doc);
        let pictures = [];
        try {
            pictures = await listHubPictures(bag, folderId);
        } catch (e) {
            console.warn('[st-duet-stage] drive pictures', e);
        }
        const imported = await importDrivePictures(pictures, doc);
        savePrefs();
        const text = doc
            ? `Loaded the hub. ${cards} new cards. ${imported.added} pictures added at original size.`
            : `No hub file yet. ${imported.added} pictures added from Drive at original size.`;
        driveStatus(text);
        toast('success', text);
        S.drawerDirty = true;
        renderDrawer();
        scheduleRender();
    } catch (e) {
        console.warn('[st-duet-stage] drive load', e);
        const text = driveErrorText(e);
        driveStatus(text);
        toast('error', text);
    }
}

function applyFeatureChrome() {
    if (S.drawer && GATED.has(S.drawer) && !featureOn(prefs(), S.drawer)) closeDrawer();
    renderChrome();
    renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
    applyMemory();
    tickOverlays();
    if (S.drawer === 'settings' || S.drawer === 'library' || S.drawer === 'drive') {
        S.drawerDirty = true;
        renderDrawer();
    }
}

/* ---------------- events ---------------- */

const actions = {
    nav: (el) => openDrawer(el.dataset.nav || '', el.dataset.side),
    'close-drawer': () => closeDrawer(),
    'focus-find': () => document.getElementById('duet-search')?.focus(),
    'collapse-nav': () => {
        prefs().navCollapsed = !prefs().navCollapsed;
        savePrefs();
        hooks.applyLayout();
    },
    'show-column': () => showColumn(true),
    suggest: () => suggest(false),
    'scene-fill': () => fillScene(false),
    'use-sug': (el) => useSug(el.dataset.i),
    calm: () => {
        prefs().calm = !prefs().calm;
        savePrefs();
        renderChrome();
        renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
    },
    continue: () => continueChat(),
    reroll: () => reroll(),
    stop: () => stop(),
    mic: () => toggleMic(),
    muse: () => museSay(),
    earlier: () => olderLines(),
    'log-down': () => { const log = document.getElementById('duet-log'); if (log) { S.stick = true; keepDown(); } },
    'swipe-left': () => swipe('left'),
    'swipe-right': () => swipe('right'),
    'cast-side': (el) => { S.castSide = el.dataset.side === 'l' ? 'l' : 'r'; S.drawerDirty = true; renderDrawer(); },
    'pick-char': async (el) => { closeFind(); await pickCharacter(el.dataset.avatar || ''); },
    'pick-left': (el) => {
        prefs().leftAvatar = el.dataset.avatar || '';
        savePrefs();
        S.drawerDirty = true;
        renderDrawer();
        scheduleRender();
    },
    'pick-persona': async (el) => { closeFind(); await pickPersona(el.dataset.key || ''); },
    'create-char': () => createCharacter(),
    'create-persona': () => createPersona(),
    'save-card': () => saveCard(),
    'save-memory': () => saveMemory(),
    'save-subl': () => saveSubl(),
    'save-inner': () => saveInner(),
    'ask-inner': () => askInner(),
    'upload-sprite': () => uploadSprite(),
    'import-catalog': () => importCatalogCast(),
    'drive-signin': () => driveSignIn(false),
    'drive-signin-here': () => driveSignIn(true),
    'drive-signout': () => {
        signOutDrive(hydrateDrive(prefs()));
        savePrefs();
        toast('info', 'Signed out of Google Drive on this browser.');
        S.drawerDirty = true;
        renderDrawer();
    },
    'drive-save': () => driveSave(),
    'drive-load': () => driveLoad(),
    'delete-sprite': (el) => {
        /* two taps, because a deleted picture is gone for good */
        if (S.lib.sure !== el.dataset.file) {
            document.querySelectorAll('.dv-del.is-sure').forEach((b) => { b.classList.remove('is-sure'); b.textContent = 'Delete'; });
            S.lib.sure = el.dataset.file || '';
            el.classList.add('is-sure');
            el.textContent = 'Gone for good?';
            return undefined;
        }
        S.lib.sure = '';
        return deleteSprite(el.dataset.label || '', el.dataset.file || '');
    },
    'lib-filter': (el) => { S.lib.filter = el.dataset.feel || 'all'; return fillLibrary(); },
    'lib-edit': () => { S.lib.edit = !S.lib.edit; S.lib.sure = ''; return fillLibrary(); },
    'lib-wear': (el) => { if (!S.lib.edit) wear(el.dataset.path || ''); },
    'lib-follow': () => wear(''),
    pop: (el) => openPop(el.dataset.pop),
    'pop-close': () => { S.pop.kind = ''; renderPop(); },
    'box-tools': () => flipBox('tools'),
    'box-short': () => flipBox('short'),
    'box-tuck': () => { S.pop.kind = ''; renderPop(); flipBox('tucked'); },
    'toggle-info': () => flipBox('noInfo'),
    'voice-say': () => { if (!sayLine(lastHerLine(), prefs().box.voice)) toast('info', 'There is no line to read yet.'); },
    'voice-stop': () => hush(),
    'look-emoji': (el) => { prefs().box.typing.emoji = el.dataset.k; savePrefs(); S.logSig = ''; renderLog(); renderPop(); },
    work: () => { if (S.fail) tryAgain(); },
    'work-close': () => { S.fail = null; paintWork(); },
    'auto-cancel': () => { auto.cancel(); paintWork(); },
    'auto-yes': () => { Object.assign(prefs().box.autosend, { on: true, asked: true }); savePrefs(); auto.poke(true); paintWork(); },
    'auto-no': () => { prefs().box.autosend.asked = true; savePrefs(); paintWork(); },
    'look-bubbles': (el) => { prefs().box.bubbles = el.dataset.k; savePrefs(); paintBox(); renderPop(); },
    'bg-pick': (el) => { prefs().box.bg = el.dataset.file || ''; savePrefs(); paintBox(); renderPop(); },
    'idle-pick': (el) => {
        const who = activeChar(getCtx())?.avatar;
        if (!who) return;
        if (el.dataset.path) prefs().box.idle[who] = el.dataset.path; else delete prefs().box.idle[who];
        idle.rest();
        savePrefs();
        renderPop();
        renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
    },
    'mix-side': (el) => { S.mixSide = el.dataset.k; mixDone(); },
    'mix-flip': (el) => { flip(myMix(), el.dataset.side, el.dataset.id); mixDone(); },
    'mix-how': (el) => { const m = myMix(); const side = m[el.dataset.side]; side[el.dataset.id] = side[el.dataset.id] >= 3 ? 1 : (side[el.dataset.id] || 0) + 1; mixDone(); },
    'mix-lose': () => { const m = myMix(); m.lose = !m.lose; mixDone(); },
    'mix-clear': () => { const m = myMix(); m[S.mixSide || 'her'] = {}; mixDone(); },
    'mix-surprise': () => { const got = surprise(myMix(), { side: S.mixSide || 'her' }); mixDone(`🎲 ${got.map((o) => o.label).join(' + ')}. Tap again for another.`); },
    'mix-add': () => {
        const text = String(document.getElementById('duet-mix-own')?.value || '').trim().slice(0, 80);
        if (!text) return;
        if (!okOwn(text)) { mixDone('That one stays out: no school, and only adults.'); return; }
        const id = `own-${Date.now().toString(36)}`;
        prefs().box.mixOwn.push({ id, label: text });
        savePrefs();
        flip(myMix(), S.mixSide || 'her', id);
        mixDone(`✍️ Saved and on: ${text}`);
    },
    'mix-forget': (el) => {
        const b = prefs().box;
        b.mixOwn = b.mixOwn.filter((o) => o.id !== el.dataset.id);
        savePrefs();
        const m = myMix();
        delete m.her[el.dataset.id]; delete m.you[el.dataset.id];
        mixDone();
    },
    'stats-set': () => { S.statsSet = !S.statsSet; S.gameSig = ''; document.activeElement?.blur?.(); renderGame(); },
    meter: (el) => { S.meterOpen = S.meterOpen === el.dataset.k ? '' : el.dataset.k; S.gameSig = ''; renderGame(); },
    'move-play': (el) => { idle.touch(el.dataset.path, 20000); renderSprites().catch((e) => console.warn('[st-duet-stage] move', e)); setTimeout(renderPop, 700); },
    'loop-pace': (el) => { prefs().box.loop.pace = el.dataset.k; savePrefs(); renderPop(); },
    'loop-move': (el) => { prefs().box.loop.move = el.dataset.k; savePrefs(); paintBox(); renderPop(); },
    sign: () => {
        const who = activeChar(getCtx())?.avatar;
        const [state] = signNow();
        if (state === 'held' && prefs().pins[who]) { delete prefs().pins[who]; idle.rest(); }
        else if (state === 'held' && !prefs().box.loop.on) { prefs().box.loop.on = true; idle.rest(); }
        else { openPop('idle'); return; }
        savePrefs();
        renderSprites().catch((e) => console.warn('[st-duet-stage] sign', e));
    },
    'loop-out': (el) => {
        const who = activeChar(getCtx())?.avatar;
        if (!who) return;
        const all = prefs().box.loop.out;
        const now = new Set(all[who] || []);
        if (!now.delete(el.dataset.path)) now.add(el.dataset.path);
        if (now.size) all[who] = [...now]; else delete all[who];
        savePrefs();
        renderPop();
        renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
    },
    'rel-open': () => { S.relOpen = !S.relOpen; S.gameSig = ''; renderGame(); },
    'rel-pick': (el) => setRel(el.dataset.rel || ''),
    'rel-auto': () => setRel(''),
    'cast-picking': () => { S.cast.picking = !S.cast.picking; S.cast.picked.clear(); redrawCast(); },
    'cast-tick': (el) => {
        const a = el.dataset.avatar || '';
        if (S.cast.picked.has(a)) S.cast.picked.delete(a); else S.cast.picked.add(a);
        redrawCast();
    },
    'cast-sort': () => { const f = prefs().castFolders; f.sort = f.sort === 'name' ? 'recent' : 'name'; savePrefs(); redrawCast(); },
    'folder-make': () => newFolder([...S.cast.picked]),
    'folder-idea': (el) => {
        const idea = tidyIdeas(getCtx(), prefs().castFolders).find((g) => g.name === el.dataset.name);
        if (idea) newFolder(idea.avatars, idea.name);
    },
    'folder-open': (el) => { S.cast.open = el.dataset.id || ''; S.cast.sure = false; redrawCast(); },
    'folder-close': () => { S.cast.open = ''; S.cast.sure = false; redrawCast(); },
    'folder-color': (el) => { const t = openTag(); if (t) { t.color = el.dataset.color; saveFolders(); } },
    'folder-cover': (el) => { prefs().castFolders.covers[S.cast.open] = el.dataset.avatar; saveFolders(); },
    'folder-out': (el) => { takeOut(getCtx(), prefs().castFolders, el.dataset.avatar, S.cast.open); saveFolders(); },
    'folder-unfold': () => {
        if (!S.cast.sure) { S.cast.sure = true; redrawCast(); return; }
        unfold(getCtx(), prefs().castFolders, S.cast.open);
        S.cast.open = '';
        S.cast.sure = false;
        saveFolders();
    },
    'new-chat': () => newChat(),
    'open-chat': (el) => openChat(el.dataset.file || ''),
};

/* ---------------- cast folders ---------------- */

function redrawCast() {
    if (S.drawer !== 'cast') return;
    const body = document.querySelector('#duet-drawer');
    const top = body ? body.scrollTop : 0;
    S.drawerDirty = true;
    renderDrawer();
    if (body) body.scrollTop = top;
}

const openTag = () => tagsOf(getCtx()).find((t) => t.id === S.cast.open);

/* the folders are SillyTavern's tags, so they are saved with its settings and its own list is redrawn */
function saveFolders() {
    getCtx().saveSettingsDebounced?.();
    redrawCast();
    import('../../../../script.js').then((m) => m.printCharactersDebounced?.()).catch(() => { /* its list catches up on the next refresh */ });
}

function newFolder(avatars, name) {
    const tag = makeFolder(getCtx(), prefs().castFolders, avatars, name);
    if (!tag) return;
    S.cast.picking = false;
    S.cast.picked.clear();
    S.cast.open = tag.id;
    saveFolders();
    const box = document.getElementById('duet-folder-name');
    box?.focus();
    box?.select();
}

function castTarget(node) {
    const el = node?.closest?.('[data-folder], [data-cast], [data-drop]');
    if (!el || !el.closest('.dv-castwrap')) return null;
    if (el.dataset.cast && (el.dataset.cast === S.cast.drag || S.cast.open)) return null;
    return el;
}

function bindCastDrag(drawer) {
    const clear = () => drawer.querySelectorAll('.is-over').forEach((n) => n.classList.remove('is-over'));
    drawer.addEventListener('dragstart', (ev) => {
        const el = ev.target.closest?.('[data-cast]');
        if (!el) return;
        S.cast.drag = el.dataset.cast;
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', el.dataset.cast);
        el.classList.add('is-lifted');
    });
    drawer.addEventListener('dragover', (ev) => {
        if (!S.cast.drag) return;
        const el = castTarget(ev.target);
        clear();
        if (!el) return;
        ev.preventDefault();
        ev.stopPropagation();
        el.classList.add('is-over');
    });
    drawer.addEventListener('drop', (ev) => {
        if (!S.cast.drag) return;
        ev.preventDefault();
        ev.stopPropagation();   /* SillyTavern treats a drop on the page as a file import */
        const el = castTarget(ev.target);
        const who = S.cast.drag;
        S.cast.drag = '';
        clear();
        if (!el) return;
        if (el.dataset.folder) { putIn(getCtx(), who, el.dataset.folder); saveFolders(); }
        else if (el.dataset.drop) { takeOut(getCtx(), prefs().castFolders, who, S.cast.open); saveFolders(); }
        else newFolder([el.dataset.cast, who]);
    });
    drawer.addEventListener('dragend', () => { S.cast.drag = ''; clear(); drawer.querySelectorAll('.is-lifted').forEach((n) => n.classList.remove('is-lifted')); });
    drawer.addEventListener('toggle', (ev) => { if (ev.target.id === 'duet-cast-add') S.cast.addOpen = ev.target.open; }, true);
}

function onClick(ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || !document.getElementById('duet-vn')?.contains(el)) return;
    if (el.dataset.act === 'nav' && el.closest('#duet-find')) closeFind();
    const fn = actions[el.dataset.act];
    if (!fn) return;
    if (el.dataset.act !== 'mic') ev.preventDefault();
    Promise.resolve(fn(el, ev)).catch((e) => console.warn('[st-duet-stage] action', el.dataset.act, e));
}

/* Set the stats: the slider, the tick that shows a stat, and the overdrive tick */
function setStat(el) {
    const h = herStats(activeChar(getCtx()));
    if (!h) return;
    const { stat, statOn, statHot } = el.dataset;
    const put = (list, k, on) => { const i = list.indexOf(k); if (on && i < 0) list.push(k); if (!on && i >= 0) list.splice(i, 1); };
    if (statOn) put(h.s.off, statOn, !el.checked);
    else if (statHot) put(h.s.calm, statHot, !el.checked);
    else if (stat) {
        h.r.v[stat] = Number(el.value);
        delete h.r.moved[stat];
        const now = el.parentElement.querySelector('small');
        if (now) now.textContent = nowOf(stat, h.r.v[stat]);
        el.parentElement.classList.toggle('is-over', h.r.v[stat] > 100);
    }
}

function onChange(ev) {
    const id = ev.target?.id;
    if (id === 'duet-solo') {
        prefs().solo = !!ev.target.checked;
        ensureFeatures(prefs()).youfig = !prefs().solo;
        savePrefs();
        renderChrome();
    } else if (ev.target?.dataset?.note && ev.target.closest('#duet-game')) {
        saveNote(ev.target.dataset.note, ev.target.value);
    } else if (ev.target?.dataset?.stat || ev.target?.dataset?.statOn || ev.target?.dataset?.statHot) {
        setStat(ev.target);
        savePrefs();
        applyStats();
        if (!ev.target.dataset.stat) { S.gameSig = ''; ev.target.blur(); renderGame(); }
    } else if (id === 'duet-folder-name') {
        const t = openTag();
        const name = ev.target.value.trim();
        if (t && name) { t.name = name; saveFolders(); }
    } else if (id === 'duet-set-column') {
        showColumn(!!ev.target.checked);
    } else if (id === 'duet-sug-type') {
        prefs().sugType = ev.target.value;
        savePrefs();
        if (S.sug.length) suggest(false);
    } else if (id === 'duet-set-sugauto') {
        prefs().sugAuto = !!ev.target.checked;
        savePrefs();
    } else if (id === 'duet-set-turns') {
        prefs().standTurns = !!ev.target.checked;
        savePrefs();
        place(true);
    } else if (id === 'duet-set-dock2') {
        hooks.setDock(ev.target.value);
    } else if (id === 'duet-import') {
        const file = ev.target.files?.[0];
        importCard(file).catch((e) => console.warn('[st-duet-stage] import', e));
        ev.target.value = '';
    } else if (id === 'duet-import-cards') {
        importLocalCards(ev.target.files || []).catch((e) => console.warn('[st-duet-stage] cards', e));
        ev.target.value = '';
    } else if (id === 'duet-sprite-files') {
        importLocalImages(ev.target.files || []).catch((e) => console.warn('[st-duet-stage] pictures', e));
        ev.target.value = '';
    } else if (id === 'duet-drive-client') {
        rememberClientId();
    } else if (ev.target?.getAttribute?.('data-feature-toggle')) {
        const idName = ev.target.getAttribute('data-feature-toggle');
        setFeature(prefs(), idName, !!ev.target.checked);
        savePrefs();
        hooks.applyLayout();
        applyFeatureChrome();
    } else if (id === 'duet-subl-on' || id === 'duet-inner-on') {
        /* saved with the Save button; preview the toggle immediately */
        if (id === 'duet-subl-on') prefs().subl.on = !!ev.target.checked;
        if (id === 'duet-inner-on') prefs().inner.on = !!ev.target.checked;
        savePrefs();
    }
}

function onInput(ev) {
    const id = ev.target?.id;
    if (ev.target?.dataset?.box) { boxChange(ev.target); return; }
    if (id === 'duet-search') renderFind(ev.target.value);
    else if (id === 'duet-cast-q') {
        S.castQ = ev.target.value;
        S.drawerDirty = true;
        renderDrawer();
    } else if (id === 'duet-subl-every') {
        const out = document.getElementById('duet-subl-every-out');
        if (out) out.textContent = ev.target.value;
    }
}

const EVENT_KEYS = [
    'CHAT_CHANGED',
    'CHAT_LOADED',
    'MESSAGE_SENT',
    'MESSAGE_RECEIVED',
    'MESSAGE_SWIPED',
    'MESSAGE_UPDATED',
    'MESSAGE_DELETED',
    'MESSAGE_EDITED',
    'CHARACTER_EDITED',
    'CHARACTER_MESSAGE_RENDERED',
    'USER_MESSAGE_RENDERED',
    'GROUP_UPDATED',
    'GENERATION_STARTED',
    'GENERATION_ENDED',
    'GENERATION_STOPPED',
    'STREAM_TOKEN_RECEIVED',
];

function bindEvents() {
    if (S.bound) return;
    const ctx = getCtx();
    const es = ctx.eventSource;
    const types = ctx.eventTypes || ctx.event_types || {};
    if (!es || typeof es.on !== 'function') return;
    S.bound = true;
    for (const key of EVENT_KEYS) {
        const name = types[key];
        if (!name) continue;
        es.on(name, (...args) => onStageEvent(key, args));
    }
    document.addEventListener('keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K')) {
            ev.preventDefault();
            document.getElementById('duet-search')?.focus();
            return;
        }
    });
    bootWindows(() => {
        const find = document.getElementById('duet-find');
        if (S.pop.kind) { S.pop.kind = ''; renderPop(); return true; }
        if (find && !find.hidden) { closeFind(); return true; }
        if (S.drawer) { closeDrawer(); return true; }
        return false;
    });
    bootBackstage(ctx, () => featureOn(prefs(), 'backstage'));
    document.getElementById('duet-log')?.addEventListener('click', (ev) => { if (typist.live && ev.target.closest('.dv-turn.is-typing')) typist.finish(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) typist.finish(); });
    document.getElementById('duet-log')?.addEventListener('load', keepDown, true);
    document.fonts?.ready?.then(keepDown);
    window.addEventListener('resize', () => requestAnimationFrame(keepDown));
    setInterval(() => { if (!document.hidden) keepDown(); }, 450);
    /* only your own hand lets go of the newest line, not a panel that changes the chat's size */
    let touched = 0;
    for (const kind of ['wheel', 'pointerdown', 'touchmove', 'keydown']) document.getElementById('duet-log')?.addEventListener(kind, () => { touched = Date.now(); }, { passive: true });
    document.getElementById('duet-log')?.addEventListener('scroll', (ev) => {
        const atEnd = ev.target.scrollHeight - ev.target.scrollTop - ev.target.clientHeight < 120;
        if (atEnd) S.stick = true;
        else if (Date.now() - touched < 2000) S.stick = false;
        if (ev.target.scrollTop < 60 && ev.target.scrollHeight > ev.target.clientHeight + 60) olderLines();
        logEdge();
    }, { passive: true });
    document.getElementById('duet-log')?.addEventListener('wheel', (ev) => {
        if (!ev.ctrlKey) return;
        ev.preventDefault();
        const s = hooks.settings();
        const dir = ev.deltaY < 0 ? 1 : -1;
        const next = Math.round((Number(s.textScale) + dir * 0.05) * 100) / 100;
        s.textScale = Math.min(1.75, Math.max(0.7, next));
        hooks.saveSettings();
        hooks.applyLayout();
    }, { passive: false });
}

function stGenerating() {
    const stop = document.getElementById('mes_stop');
    return !!(stop && getComputedStyle(stop).display !== 'none');
}

/* one background ask at a time: two at once shorten each other's answers, and SillyTavern drops a Send in between */
async function whenFree(most = 60000) {
    const from = Date.now();
    while (stGenerating() && Date.now() - from < most) await new Promise((done) => setTimeout(done, 250));
}

/* "Send selected" in Choices clears its ideas and presses Send, which SillyTavern ignores while a background ask runs. Press it again once that ask is done */
function mindChoiceSend() {
    setTimeout(async () => {
        const ta = document.getElementById('send_textarea');
        const text = ta?.value || '';
        if (!text.trim() || !stGenerating()) return;
        toast('info', 'Sending it as soon as the AI is free.');
        await whenFree();
        if (ta.value === text) document.getElementById('send_but')?.click();
    }, 300);
}

function watchBusy() {
    clearTimeout(S.busyWatch);
    S.busyWatch = setTimeout(function look() {
        if (!stGenerating()) {
            S.busy = false;
            S.quiet = false;
            renderComposerState();
            scheduleRender();
            return;
        }
        S.busyWatch = setTimeout(look, 400);
    }, 700);
}

/* After her reply: the scene notes first, then the suggestions, one quiet ask at a time */
function afterHerReply() {
    const ctx = getCtx();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const last = chat[chat.length - 1];
    const hers = !!last && !last.is_user && !last.is_system;
    const sugAuto = !S.sugBusy && prefs().sugAuto;
    if (hers && prefs().box.voice.auto) sayLine(mesText(last), prefs().box.voice);
    if (!hers && !sugAuto) return;
    setTimeout(async () => {
        await whenFree();
        if (hers) await fillScene(true).catch((e) => console.warn('[st-duet-stage] scene notes', e));
        if (sugAuto) await suggest(true).catch((e) => console.warn('[st-duet-stage] suggest', e));
    }, 900);
}

function onStageEvent(key, args) {
    if (key === 'GENERATION_STARTED') {
        const type = args[0];
        if (args[2] === true) return;      /* a dry run only counts tokens */
        if (type === 'quiet') {
            S.quiet = true;
            return;
        }
        S.busy = true;
        S.quiet = false;
        S.mainRun = true;
        S.fail = null;
        applyStats();
        applyMix();
        S.stopped = false;
        {
            const chat = Array.isArray(getCtx().chat) ? getCtx().chat : [];
            const last = chat[chat.length - 1];
            S.run = { type, n: chat.length, text: last && !last.is_user ? mesText(last) : '', sid: type === 'swipe' ? last?.swipe_id : undefined };
        }
        armTyping(type);
        renderComposerState();
        scheduleRender();
        watchBusy();
        return;
    }
    if (key === 'GENERATION_ENDED' || key === 'GENERATION_STOPPED') {
        /* another extension's background ask can start before her reply has ended, so the first end after a real start is hers */
        const wasQuiet = !S.mainRun;
        if (key === 'GENERATION_ENDED') S.mainRun = false;
        clearTimeout(S.busyWatch);
        S.busy = false;
        if (wasQuiet) S.quiet = false;
        if (key === 'GENERATION_STOPPED') { S.arm = null; S.run = null; S.stopped = true; typist.finish(); }
        const run = S.run;
        if (!wasQuiet && key === 'GENERATION_ENDED' && run) setTimeout(() => {
            /* the run ended: a new line, or nothing at all? Another run or another chat makes the question moot */
            if (S.run !== run || S.busy) return;
            S.run = null;
            const chat = getCtx().chat || [];
            if (chat.length && !cameBack(run, chat, run.type)) noteFail(run.type);
        }, 700);
        if (!wasQuiet && key === 'GENERATION_ENDED') {
            typist.end();
            const arm = S.arm;
            if (arm) { arm.ended = true; setTimeout(() => { if (S.arm === arm) S.arm = null; }, 3000); }
        }
        scheduleRender();
        if (key === 'GENERATION_ENDED' && !wasQuiet) afterHerReply();
        return;
    }
    if (key === 'CHAT_CHANGED' || key === 'CHAT_LOADED') {
        S.arm = null;
        S.run = null;
        S.fail = null;
        S.sugPast = [];
        typist.finish();
        S.logShow = 120;
        S.logEnd = true;
        S.logSig = '';
        S.relOpen = false;
        applyMemory();
        applyRel();
        applyStats();
        S.mixNote = '';
        applyMix();
        renderMix();
        if (S.pop.kind === 'mix') renderPop();
    }
    scheduleRender();
}

function registerMenu() {
    const api = window.DuetStage;
    if (!api || api._vnMenu || typeof api.registerPanel !== 'function') return;
    api._vnMenu = true;
    const prev = api.refresh;
    api.refresh = () => {
        try { prev?.(); } catch (e) { console.warn('[st-duet-stage] refresh', e); }
        scheduleRender();
    };
    const items = [
        ['vn-chats', 'Chats', 'chats'],
        ['vn-cast', 'Cast', 'cast'],
        ['vn-card', 'Card', 'card'],
        ['vn-memory', 'Memory', 'memory'],
        ['vn-library', 'Library', 'library'],
    ];
    for (const [name, label, drawer] of items) {
        api.registerPanel(name, () => openDrawer(drawer), label);
    }
}

function migrateColumn() {
    const s = prefs();
    if (s.vnStageInit) return;
    s.vnStageInit = true;
    s.stowed = true;
    savePrefs();
    hooks.applyLayout();
}

function migrateLook() {
    const s = prefs();
    if (s.look022) return;
    s.look022 = true;
    s.solo = true;
    savePrefs();
}

export function bootVn(api) {
    Object.assign(hooks, api || {});
    if (window.DuetStage) window.DuetStage.onFeatures = () => applyFeatureChrome();
    mount();
    migrateColumn();
    migrateLook();
    registerMenu();
    bindEvents();
    applyMemory();
    applyRel();
    renderChrome();
    renderLog();
    renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e));
    clearInterval(S.overlayTimer);
    S.overlayTimer = setInterval(tickOverlays, 1000);
    const drawer = document.getElementById('duet-drawer');
    const obs = new MutationObserver(() => {
        if (S.drawer === 'chats') fillChatList();
        if (S.drawer === 'library') fillLibrary().catch((e) => console.warn('[st-duet-stage] library', e));
    });
    document.addEventListener('click', (ev) => { if (ev.target.closest?.('.st-choices-send-selected')) mindChoiceSend(); }, true);
    document.addEventListener('pointerdown', (ev) => {
        if (S.pop.kind && !ev.target.closest?.('#duet-pop, [data-pop]')) { S.pop.kind = ''; renderPop(); }
    }, true);
    if (drawer) { obs.observe(drawer, { childList: true }); bindCastDrag(drawer); }
    bootStand({
        prefs,
        save: savePrefs,
        on: () => featureOn(prefs(), 'stepaside') && habitOn(getCtx()) && document.body.classList.contains('st-duet-vn'),
        turns: () => prefs().standTurns !== false,
        you: () => featureOn(prefs(), 'youfig'),
        tap: () => tapHer().catch((e) => console.warn('[st-duet-stage] tap', e)),
    });
    S.stirred = Date.now();
    for (const kind of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(kind, () => { S.stirred = Date.now(); }, { capture: true, passive: true });
    document.getElementById('duet-ta')?.addEventListener('input', (ev) => { if (ev.isTrusted) { S.typedAt = Date.now(); auto.poke(true); } });
    document.getElementById('duet-game')?.addEventListener('input', (ev) => { if (ev.target?.dataset?.stat) setStat(ev.target); });
    for (const kind of ['pointerdown', 'keydown']) document.getElementById('duet-composer')?.addEventListener(kind, () => auto.poke());
    setInterval(autoTick, 500);
    /* SillyTavern settles on her expression a moment after the line lands. Follow it then, not at the next click */
    const holder = document.getElementById('expression-holder');
    if (holder) new MutationObserver(() => {
        clearTimeout(S.faceTimer);
        S.faceTimer = setTimeout(() => renderSprites().catch((e) => console.warn('[st-duet-stage] sprite', e)), 180);
    }).observe(holder, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
    hooks.applyLayout();
    applyFeatureChrome();
}
