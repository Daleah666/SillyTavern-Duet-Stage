/* What's new: newest first, a few plain lines each. Add a block here with every version Del will notice. */
export const NEWS = [
    { v: '0.9.3', day: 'Dec 27, 2026', title: 'Coder travels along', lines: ['👩‍💻 Coder and the two new models join after the one last setup on the PC', '🔒 Coder won\'t run a job without the PC\'s own list of folders it must never touch'] },
    { v: '0.9.2', day: 'Dec 27, 2026', title: 'Your mods update by themselves', lines: ['📔 Memory: the characters notice and remember things on their own. Open it from the magic wand menu', '🔁 Memory and Photo Booth now travel with Duet Stage, so F5 brings their new versions', '📸 The new Photo Booth joins after one last setup on the PC. Until then yours keeps working', '🎛️ Each one has its own switch in Settings'] },
    { v: '0.9.1', day: 'Dec 27, 2026', title: 'Her moves, a working sign, and bars you can read', lines: ['🎬 Her moves, under the chat box: every moving clip she has. Tap one to play it on stage', '🟢 A small sign under her says if she is moving, and a tap wakes her', '🧘 Calm no longer freezes her', '📹 Video loops in her SillyTavern gallery play too', '💗 Her bars have plain names and say what you would notice right now. Tap one for more', '🌸 A sign above the chat box shows thinking, typing or "tap to try again"', '🎨 More color and emoji while they type. ✦ Look has the switches', '⏱ Send by itself after a quiet minute, if you switch it on', '💬 The ideas for her newest line show above your chat box and get sent'] },
    { v: '0.9.0', day: 'Dec 27, 2026', title: 'She keeps moving', lines: ['🔁 Her moving idles play as her default loop, one after another', '💗 A feeling or a tap takes over for a moment, then she goes back to the loop', '🧘 Idle pose has the pace, how she moves, and which clips are in her loop'] },
    { v: '0.8.0', day: 'Dec 27, 2026', title: 'She types live', lines: ['⌨️ She pauses, deletes, fixes typos and picks an emoji. Tap her bubble to skip', '✦ Look has the on/off switch, the speed and her typing style', '🎭 She acts on her feelings and no longer reads out her meters'] },
    { v: '0.7.3', day: 'Dec 27, 2026', title: 'Card creator closes too', lines: ['❌ The Card creator window closes with ✕ or Esc', '📜 The chat opens at the newest line, and very long words wrap'] },
    { v: '0.7.2', day: 'Dec 27, 2026', title: 'Windows close, chat scrolls', lines: ['❌ Every ✕ works again, and Esc closes the top window', '📜 You can scroll up through the whole chat', '🧍 Your own character stands on your side', '✨ This What\'s new list'] },
    { v: '0.7.1', day: 'Dec 27, 2026', title: 'New chat box', lines: ['🖌️ Her pictures, background, voice, look, idle pose', '📏 Short chat, tuck away, info panel, token meter', '💗 Duet Staging\'s glass and pink glow'] },
    { v: '0.7.0', day: 'Dec 27, 2026', title: 'She moves', lines: ['🚶 She steps aside for menus; drag, flip and resize her', '🖼️ One steady picture, no more jumping', '📁 Cast folders with colors and covers', '💞 You two: tap a status or let it guess', '🎨 Library sorted by feeling'] },
    { v: '0.5.0', day: 'Nov 17, 2026', title: 'The game panel follows the chat', lines: ['The AI fills in the scene, mood, quest and vibe after each reply. What you type stays yours'] },
    { v: '0.4.0', day: '', title: 'Talk layout', lines: ['Her on the right, the game panel on the left'] },
    { v: '0.3.3', day: '', title: 'Thinking models', lines: ['✨ suggestions work on models that think first'] },
    { v: '0.3.1', day: '', title: 'Duet Staging look', lines: ['✨ three suggested replies, and the live link with Duet Staging'] },
    { v: '0.3.0', day: '', title: 'Drive and switches', lines: ['Google Drive save and load, and a switch for every feature'] },
    { v: '0.2.0', day: '', title: 'The stage', lines: ['Cast, Card, chats, memory, library, subliminals, inner voice'] },
    { v: '0.1.1', day: '', title: 'First version', lines: ['Chat column, dock, text size, side panel'] },
];

export function newsHTML(esc) {
    const card = (n, i) => `<article class="dv-news${i === 0 ? ' is-new' : ''}"><header><b>${esc(n.title)}</b>${i === 0 ? '<em>Latest</em>' : ''}<small>${esc([n.day, n.v].filter(Boolean).join(' · '))}</small></header><ul>${n.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></article>`;
    return `${NEWS.slice(0, 3).map(card).join('')}<details class="dv-older"><summary>Older</summary>${NEWS.slice(3).map((n) => card(n, 9)).join('')}</details>`;
}
