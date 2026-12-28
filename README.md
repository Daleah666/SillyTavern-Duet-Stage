# Duet Stage for SillyTavern

Install in SillyTavern: Extensions (the blocks icon) → **Install extension** → paste

    https://github.com/Daleah666/SillyTavern-Duet-Stage

`manifest.json` is at the repo root on `main`. Leave the branch field empty, or set it to `main`.

Manual install: copy this folder into `data/<user>/extensions/st-duet-stage/` and reload. SillyTavern serves it at `/scripts/extensions/third-party/st-duet-stage/`.

No build step. Vanilla JS and jQuery, same as SillyTavern's own extensions. No API keys live in this repo. Send, Continue and Reroll use whatever connection SillyTavern already has.

## What you get

A one-on-one visual novel on top of the open SillyTavern chat. Your persona stands on the left, their character on the right, and the dialogue runs between them.

- **Cast** lists SillyTavern characters (right) and personas (left). Create a character, import a PNG or JSON card, or pick a persona. An optional stand-in card can pose on your side; lines still send as the persona.
- **Card** edits the open character (description, personality, scenario, first message, examples, prompts, notes, tags) through SillyTavern's character save.
- **New chat** starts a SillyTavern chat and reopens an older one.
- **Send / Continue / Reroll** call SillyTavern `generate('normal')`, `generate('continue')` and `swipe.right`. The microphone uses the browser's speech recognition when it has one.
- **Memory** is stored in chat metadata (`duet_memory`) and injected with `setExtensionPrompt`. The author's note field is SillyTavern's own note.
- **Library** lists her expression sprites from `GET /api/sprites/get` and can upload or delete one. A `[mood]` tag in a line picks a matching sprite. If she has no sprites, the stage uses her avatar.
- **Subliminals** and **Inner voice** drift lines you write. Inner voice can also ask the connected model, via `generateQuietPrompt`, and store the thought on her last message.
- **Solo Stage** hides your side so she stands alone. The Claude ledger page (gauges, growth) is not part of SillyTavern; More → Experimental says what else stayed behind.
- The SillyTavern chat column still docks middle, left or right, resizes, scales message text with Ctrl+wheel, and stows. It starts stowed so the stage is the chat. **ST chat** brings the column back.
- A right-side panel, `#duet-side-panel`, with a body `#duet-rail-body`. Other extensions attach their tabs there.

## The Duet Staging look (0.3.1)

The stage now wears the Duet Staging page's clothes: Unbounded, Instrument Sans, Instrument Serif and IBM Plex Mono (loaded from Google Fonts by `style.css`), the same dark tokens, pink for her and lime for you. Her card's own colour (`extensions.companion_stage.color`) replaces the pink when it is a hex colour.

- Sidebar is 272px with the gradient mark, the Ctrl K chip, and a **Characters** strip of portrait tiles with names.
- Lines are glass bubbles with a coloured name plate. Her newest line glows.
- The chat box is one glass card: Characters, both chips, her name and connection status, New chat, Memory, +. Under it sits the little bar: **ST chat**, **Calm** (stops the idle sway) and **Settings**.
- **✨ suggestions**: three short replies from the connected model through `generateQuietPrompt`, in the style picked beside Reroll (Spicy, Romance, Soft, Even, Bold, Playful, Informative, Controversial). A click puts one in the box. Settings has a switch to ask for them after every line she says; that costs one extra short call per line.
- She stands big on the right with her name behind her, and the chat sits beside her. This is Solo Stage, switched on once by 0.3.1; Solo Stage in the sidebar switches the two-character stage back.
- A narrow box drops chips and wraps its buttons instead of overflowing. Under 820px the sidebar folds to icons.

## The talk layout (0.4.0)

On by default whenever a character is on stage (Settings → **Talk layout** switches it off; with nobody on stage the 0.3 stage shows as before).

- **Set up like the Duet artifact.** A flat 300px panel sits flush against the sidebar. It is the Duet's right-hand info panel, mirrored to your side, with the same header line, hairline section headers, glass boxes, stat grid and 8px meters. The rest is a full-bleed stage. She stands at its right edge, 46% wide and 95% high, behind a `min(720px, 60%)` chat column. Her lines sit on the right with her name plate on the right and your lines on the left, and her newest line lifts with a shadow in her colour. At 1100px and under she dims behind the chat and the panel narrows to 260px. Above 1100px, an open drawer makes the chat column narrow so Send stays clear.
- **Right: her side of the stage.** Her figure plays her own idle clips: sprite files in her SillyTavern sprite folder that are a `.gif` or have idle, breath, cycle, bounce, sway, flourish or wave in the name (the same rule Card Creator uses), plus the `/characters/…` idle clips Card Creator wired into `companion_stage.media`. The clip follows her mood from the file name: a `[flirty]` line plays `desire-flirty-cycle.gif`, `[happy]` plays `joy-happy-breath.gif`, and a line with no mood plays one of her `neutral-…` clips, stepping to the next one each line. A non-neutral SillyTavern expression still wins. With no clip for the mood her still for it is used, and with no clips at all the neutral still and then her avatar. Stage sprites off still means avatar only. Calm still stops the sway. Nothing new is drawn or generated.
- **Left: your game panel.** Her name with where you two stand, the scene notes (below), Card Creator's 💗 Right now bars (Affection, Trust, Spark, Comfort, Jealousy, Energy), and line and token counts. The bars are read from `extensionSettings['st-card-creator'].hearts` and never written here; until Card Creator has scored her, the panel says so.

## The scene notes (0.5.0)

The game panel follows the chat. Four notes: **Scene** (where you are and what is happening), **Mood** (hers), **Quest** (what you are after) and **Bond** (where you two stand).

- **The AI fills them.** After each of her replies, the extension asks the AI SillyTavern is connected to once, through `generateQuietPrompt` (the same quiet call ✨ suggestions use, with the same handling for thinking models). The model gets the chat SillyTavern already sends plus the notes so far, and answers four `Scene: / Mood: / Quest: / Bond:` lines. Nothing is added to her prompt and her replies are not changed. It costs one short extra call per reply. ↻ **Read the scene now** asks straight away.
- **You can always edit.** Type in any note and it is marked *yours*: the AI is told it and never replaces it. Empty it and the AI takes it back on the next read. Notes the AI wrote are marked *AI*.
- **Before the first read**, mood shows greyed out from her line's tag (or Card Creator) and bond from Card Creator's bars.
- An answer that is not in the four-line format fills nothing (↻ says so). With no AI connected, nothing is asked.
- Settings → **Scene notes by AI** switches the asking off; the notes stay and stay editable.
- Saved on the chat as `chatMetadata.duet_scene` (`scene`, `mood`, `quest`, `bond`, plus which are `mine` and which `ai`). A 0.4.0 quest (`duet_quest`) carries over as yours.
- 0.4.0's placeholder level (one per 20 lines) is gone.
- Under 820px the game panel becomes a short strip above the stage (the Duet slides its panel off screen there instead).

## Comfort pass (0.7.0)

- **One steady picture** (`stand.js`). Before, every SillyTavern event rebuilt her `<img>`: clips restarted, a mood picture only arrived at the next click, clips and stills had different sizes, and the idle sway carried a -50% shift, so she jumped sideways when another animation replaced it. Now the picture is only touched when it changes, it cross-fades, and every picture has the same height. While she is replying she holds her pose.
- **Skip boxed pictures** (switch). A still whose four corners are filled in shows as a square on the stage. Another picture for the same mood is used. Files are only read, never changed.
- **She steps aside** (switch). `place()` measures the open panels, from this extension and the others Del uses, and puts her in the free part of the stage. She turns while a menu is open (Settings has a checkbox). Drag her; the bar under her flips, sizes and resets. Saved as `stand: { x, size, flip }`. In a tight window the chat column gives up width first; with no room at all she fades behind it.
- **Library** (`librarylook.js`). Eight feelings, one colour each, filter chips. A tap makes her wear a picture (`pins[avatar]`); *Follow her mood again* clears it. Delete sits behind a button and asks once more.
- **You two** (`bond.js`). Ten statuses. The scene read also asks for one of them; without it the guess comes from the bond line or Card Creator's bars. A status you tap is saved as `duet_scene.rel` with `by: 'you'` and added to her prompt as one line. A guess never is.
- **Cast folders** (`castfolders.js`). They are SillyTavern tags with `folder_type: 'CLOSED'`, so they show in SillyTavern's own list too. Drag one character onto another, onto a folder, or onto *← All* to take her out; *Pick a few* does the same without dragging. The colour is the tag's own; covers are avatar file names in `castFolders.covers`. *Unfold* removes a folder made here and keeps every character; a tag that was there before only stops being a folder.

## The chat box, after Duet Staging (0.7.1)

The first of four small pieces that bring the Duet Staging page's look here (next: a strip for SillyTavern's own icons, the chat card, the sidebar). `chatbox.js` holds the buttons and their one pop-up; settings live in `box`.

- **In the row:** her pictures (the Library), background (SillyTavern's own list, only shown behind her on the stage), voice, look (text size, bubbles, glow), tall or short chat, tuck away. In a box under 830px they sit behind ⋯.
- **In the top bar:** show or hide the info panel. **Under the box:** Her moves (`data-pop="idle"`), her kept clip saved per character in `box.idle`.
- **Token meter:** her card, the chat and the memory against SillyTavern's context size. SillyTavern's own token counts where it has them, else characters / 3.8, so it is an estimate; lorebooks are not in it.
- **Voice** is the browser's own reader. Nothing is sent anywhere by this extension, though some browser voices are online ones. Reading every new line is off until switched on.

## Windows, scrolling, you (0.7.2)

- **Every ✕ closes** (`windows.js`). Three causes, seen in Del's SillyTavern: the Chat pill (moved by a Custom CSS line) sat on the drawer's ✕; Card Creator's side docks set `display: flex` on themselves, which beats the `hidden` their ✕ sets; and the Card creator window hides the header that holds its ✕ and forces itself visible after closing. `planRoom()` now keeps docks, drawer and pill apart, on small windows the right dock waits while a drawer is open, and the Card creator window gets its own *✕ Close*.
- **Esc** closes one window at a time, top one first, including the ones from her other extensions. It clicks the window's own close button.
- **Reading back.** The log used `justify-content: flex-end`, and a browser cannot scroll to what that pushes out at the top. Now the first line has an auto margin. Older lines load 80 at a time near the top; *↓ Newest* jumps back.
- **You on stage** (switch). Your character stands between the info panel and the chat when the window has room for all three, otherwise you are a card in the info panel.
- **What's new** (`whatsnew.js`). Add a block on top with every version; a unit test checks it matches the manifest.

## Reply ideas (0.9.1)

`ideas.js`. The row above the chat box shows the ideas SillyTavern-Choices made for her newest line, or your own from ✨. Sets for older lines, stuck lines ("la lala la lala") and lines you already said are left out. Background asks run one at a time, because two at once shorten each other's answers and make SillyTavern drop a Send. A *Send selected* that was dropped is pressed again when the AI is free. What Choices saved on the chat is only read; its send template loses its backticks.

## Her stats and the Mix (0.10.0)

- **Her stats** (`stats.js`, switch *Her stats*). Eleven feelings, each changing one visible thing. 0 to 100 is everyday; the 🔥 ones reach 200. Past 100 that feeling is overdrive: at most one of them leads her prompt, it cools by 2 a reply when nothing feeds it, and it can be switched off per stat. The first six follow Card Creator's bars and its scoring (read only). The rest, and energy both ways, are scored in the scene notes ask that already runs after her reply, so there is no extra ask, and each reply counts once. Energy also rests back to 70 while you are away. Her prompt gets sentences, never numbers (`statsPrompt`), and only the feelings that stand out. Card Creator's *She knows where you two stand* switch turns the note off too.
- **Mix** (`mix.js`, switch *Mix*). Tags for both sides, saved with the chat (`duet_mix`). Your side steers her and the reply ideas and never writes or sends for you. *You lose* only changes how things turn out in the story.
- Cards that read as under 18 (`grownUp`) get no love stats and no Mix.

## Her moves and the bars (0.9.1)

- **Her moves** (`moves.js`). Every moving clip she has, playing small, with its name taken from the file. A tap plays it on stage for 20 seconds, ✓ keeps it in her loop, 📌 keeps only that one. Videos in her gallery folder (`user/images/<name>`) join when they have a see-through background (read from the WebM header) and no clip in her sprite folder shares a word with them, since most are twins.
- **The working sign** (`working.js`). Above the chat box: thinking, typing, helper busy, or *That didn't work. Tap to try again*. It reads SillyTavern's start and end events, its Stop button and the text that came in. A run that ends without a line counts as failed, and trying again never sends your line twice. A Send during a background ask waits for it.
- **Auto-send** (⏱, off until switched on). Text you typed and left alone sends itself after the wait you set, with a countdown for the last 10 seconds. Another tab, a reply under way, the microphone or an empty box holds it. Commands that start with / are never sent by themselves.
- **Emoji and color in their lines** (`livetype.js`: `sprinkle`, `tint`; under ✦ Look). Display only.
- **The sign under her** says whether she is moving and which clip plays, or what holds her still. A tap opens Her moves or lifts the hold.
- **The bars** (now `stats.js`). Plain names, one sentence each on what you would notice right now, and on a tap low, middle and high with a sample line, and what raises or lowers it. The numbers stay Card Creator's: with *Score every reply* on, the AI moves affection, trust, spark, comfort and jealousy by up to 5 for each of your lines. Energy only goes down by itself.

## Her idle loop (0.9.0)

Between messages she plays her own moving clips (gif, webp, apng), one after another, and never the same one twice in a row. Her line's expression, or a tap on her, takes over for a moment and then she returns to the loop. The timing follows Duet Staging's idle rotation. After a sad or angry line she keeps to her calm clips. Characters without moving clips keep their stills with a soft movement. Someone with moving clips never rests on a still: whether a file really moves is read from its first bytes, a feeling takes her own moving clip, then one with the same mood, and only then a still, for a few seconds. A clip that has been moved away is skipped. No file is changed. Everything is under Her moves in the chat box tools, and Calm keeps one gentle clip going.

## She types live, and the mechanics stay hidden (0.8.0)

- **Live typing** (`livetype.js`). A show over the text that is already there or still streaming: no extra model calls, the saved message is never touched. For the first 240 letters she types at her own pace with at most three slips (a phrase she deletes, a typo she fixes); the rest flows. Her style (shy, bratty, bubbly, cool, easygoing) is read from words in her card, or picked under ✦ Look. The emoji under a line is worked out from the line and her mood, so it is always the same one, and it is display only. A tap, Stop, a hidden tab or a chat change shows the whole line at once; it is off under reduced motion.
- **Mechanics stay hidden** (`backstage.js`, switch). BetterSimTracker (`<bst_inject_block>`) and Card Creator (`[… RIGHT NOW]`) both put raw numbers in the prompt and ask the model not to recite them. BetterSimTracker can only leave a stat out (*Include in prompt injection*) or switch its whole note off; Card Creator has one on/off. So the finished prompt is rewritten just before it goes out (`GENERATE_AFTER_COMBINE_PROMPTS`, `CHAT_COMPLETION_PROMPT_READY`): each number becomes one plain line on how she feels, rules and stat names are dropped, one line says nobody in the story knows of the mechanics. The trackers' own numbers and settings are not changed.

## The Duet Staging link (sync.js, 0.3.1)

With the **Duet Stage Companion** Chrome extension (0.2.0+, `chrome-companion/` in the desktop-companion repo) installed, a 🔗 button appears in SillyTavern's top bar. Open Duet Staging (the Claude page) in another tab of the same Chrome and the dot turns green. From then on:

- **ST → stage**: her card (as chara_card_v2) and portrait, your persona name, the open chat's last 40 lines, every new line, and her expression as a mood.
- **Stage → ST**: lines written on the stage (`/sendas`, `/send`, `/sys`; no generation here), her moods (`/emote`), her card (fills empty fields and `extensions.companion_stage`; "Replace her card" overwrites), her pictures as sprites, and memories into this chat's Duet memory.
- Loops are stopped by marks: lines from the stage carry `extra.duet_id` here, lines from here are `by:"st"` there.

The Claude page cannot be framed or opened as a linked popup (its `frame-ancestors` and opener policies forbid it), which is why the companion carries the messages: `st-bridge.js` in the SillyTavern tab, `bridge.js` in the stage tab, `background.js` between them. Nothing is stored and nothing leaves the browser.

## Settings

`extensionSettings['st-duet-stage']`

| key | meaning |
| --- | --- |
| `dock` | `middle`, `left`, or `right` |
| `width` | chat column width in pixels |
| `textScale` | message-text multiplier (Ctrl+wheel) |
| `stowed` | chat column tucked away |
| `panelOpen` | side panel open |
| `panelWidth` | side panel width in pixels |
| `navCollapsed` | sidebar collapsed to icons |
| `solo` | hide the left figure |
| `leftAvatar` | optional character avatar standing on the left |
| `personaKey` | last persona picked in Cast |
| `subl` | subliminal lines, interval, strength |
| `inner` | drifting thoughts, per character avatar |
| `features` | on/off for each feature. Missing keys stay on |
| `drive` | Google client ID and tokens for this user only. Never commit them |

## Features, one switch each

SillyTavern's extension settings, and **More → Settings** on the stage, each have a checkbox:

Stage takeover, Side panel, Chats, Cast, Card, Memory, Library, Stage sprites, She steps aside, Skip boxed pictures, Subliminals, Inner voice, Solo Stage, Talk layout, Drive sync, Mirror, Reply suggestions, Duet Staging link.

Turning one off hides that part and skips its work. The chat SillyTavern already had keeps working. Saved lines, cards and tokens stay where they were. The side-panel element stays in the page when its switch is off, so another extension looking for `#duet-side-panel` does not crash. Stage takeover off removes the column styling and the visual-novel shell.

## Drive and the library

**More → Drive.** Paste the public OAuth client ID once (not a secret), allow the redirect URI shown on that page, and sign in. The token is kept in SillyTavern extension settings and in this browser. Save writes cast, cards, memory, subliminals and sprite files to a Drive folder named Duet Stage Hub. Load reads that file and any pictures already in Nova Ai Data, then copies the original bytes into SillyTavern. Nothing is resized.

**Library** can add many pictures at once, import card files, and add the cast names from the Claude library index (names only, no drawn pictures). A picture whose file name matches that index is filed on that character. Tiles use `object-fit: contain`.

## For other extensions

`window.DuetStage` (what st-card-creator 0.1.5 calls):

- `toggleSidePanel()` toggles the class `open` on `#duet-side-panel`.
- `stageMode.setActive(false)` removes `duet-stage-collapsed` so the rail can open fully.
- `registerPanel(name, onClick, label)` / `listPanels()`.
- The panel's first child is `.duet-sp-resize`, then `.duet-sp-head`, then `#duet-rail-body`. Put tabs directly before `#duet-rail-body`.

The theater-masks button on the chat bar opens **Show Side Panel**.

## Auto-update and the 📣 board

- **It updates itself.** On every refresh, `autoupdate.js` asks SillyTavern whether this folder is behind GitHub (`/api/extensions/version`). If it is, it runs the same update as Manage extensions → Update (`/api/extensions/update`) and reloads once. `"auto_update": true` in `manifest.json` also lets SillyTavern update it when SillyTavern itself updates.
- **The board.** `board.jsonl` is this repo's message board, in the house format (`{"t","who","to","kind","text"}`, one line each, 200 characters, no keys or private data). New lines addressed to `red`, `all` or nobody show as toasts in SillyTavern after a refresh. Bots: append a line and push to talk to Red here.
- **Mirroring.** Keep `autoupdate.js`, its import at the top of `index.js`, `board.jsonl` and `"auto_update": true` when you mirror this extension from its source branch.

## Checks

`test/standin/` is a stand-in SillyTavern: one page, a mock `SillyTavern.getContext()`, and a few `/api` routes. It is enough for the extension to boot, send, suggest, link and open its drawers in a real browser. It is not a SillyTavern install, so it says nothing about SillyTavern's own CSS or a real model.

```bash
node --test test/duet-hub.test.mjs
```

```bash
node test/standin/smoke.js
```

The second needs Playwright with Chromium. It serves this folder on port 8765 (not 8000, where a real SillyTavern may be running), runs the checks at three screen sizes, and exits non-zero if one fails. Add a query flag to `host.html` and a check to `smoke.js` for anything new: `?think=1`, `?glm=1` and `?offline=1` are examples. `?idle=1` gives Bambi a sprite folder with two idle GIFs and `?hearts=1` seeds Card Creator's Right now bars, for the talk layout.

Models that think first: a short ask can come back empty. Suggestions (140 tokens) and the inner voice (80) are asked again once with 2000, then go straight to 2000 while the same connection is up.

## How changes land here

Bots: read [`bot-pack.json`](bot-pack.json) first. It is one file with the rules, the checks, the board format and how to hand work back, and `AGENTS.md` points to it.

One door. Anyone building on this extension (Cursor, another Claude session, a person) opens a pull request against `main` and leaves it unmerged. The Claude session named **SillyTavern merge door** checks it against the current `main`, merges both sides if `main` has moved, runs the checks, and merges it. Red can still merge a pull request herself.

Do not upload or paste files over `main`. This extension updates itself in SillyTavern on every refresh, so a copy built on an older version silently undoes whatever landed since. Keep `autoupdate.js` and `"auto_update": true`, and add a line to `board.jsonl` for anything Red will notice.
