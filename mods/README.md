# Mods that ride along

These start from Duet Stage (`mods.js`), so one merge to `main` and one refresh updates them.

| Folder | What | Server helper |
|---|---|---|
| `st-duet-agents` | Memory and the backstage helper | none |
| `st-duet-photo-booth` | Photo Booth | `helpers/duet-photo-booth` |

- **This is their only home.** Change them here, on a branch, not in a kit or by copying into SillyTavern. Raise the version in the mod's own `manifest.json` every time.
- **Page files** (`st-duet-*`): live after a refresh.
- **Helper files** (`helpers/`): downloaded by the same refresh, live after SillyTavern is closed and opened again. When a page half needs a newer helper, raise the helper's `VERSION` and `needs` in `mods.js`. The page half then waits and asks for the restart.
- **Signpost, one time only.** `SillyTavern\plugins\duet-photo-booth\index.mjs` is a copy of the file in `helpers/signposts/`. It never changes again.
- **Hand-copied folders** with the same names are switched off, not deleted.
- **Way back:** revert the merge or the one commit. For Memory or Photo Booth alone, switch its mod off in Duet Stage's switches, or switch the old folder on in Manage extensions.
- This repo is public: no keys, chats, pictures or private details in here.
