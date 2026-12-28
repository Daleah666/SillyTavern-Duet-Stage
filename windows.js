/**
 * Windows that can always be closed.
 * The stage shares the screen with panels from Del's other extensions. This keeps their corners apart, so no ✕ is
 * ever under something else, gives the Card Creator window the ✕ it hides, and makes Esc close the top window.
 */

const shown = (el) => {
    if (!el || el.hidden) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 40 && r.right > 0 && r.left < innerWidth ? r : null;
};
const q = (s) => document.querySelector(s);
const wide = (s) => Math.round(shown(q(s))?.width || 0);

/* Where the docks leave room: --duet-l for the stage, --duet-dock-r for her drawer, --duet-pill-r for the Chat pill */
export function planRoom({ width, dockL, notes, dockR, panel, drawer }) {
    const roomy = width > 1000;
    const beside = roomy && width >= 1700 && dockL > 0 && notes > 0;
    const left = !roomy ? 0 : beside ? dockL + notes : Math.max(dockL, notes);
    /* no room for the drawer beside the right dock: the dock waits until the drawer is closed */
    const wait = drawer && dockR > 0 && width - left - dockR < 760;
    const right = wait ? 0 : dockR;
    const taken = right + panel + (drawer ? 456 : 0);
    return { left, beside, right, wait, pill: Math.min(taken + 18, Math.max(18, width - 270)), hidePill: drawer && width - taken < 300 };
}

let last = '';
export function tidyWindows() {
    if (!document.body.classList.contains('st-duet-vn')) return;
    const root = document.documentElement;
    const panel = q('#duet-side-panel');
    const tabs = q('#stcc-tabs');
    if (tabs && panel?.contains(tabs) && !tabs.querySelector('.duet-sp-x')) {
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'duet-sp-x';
        x.textContent = '✕ Close';
        x.setAttribute('aria-label', 'Close this window');
        x.addEventListener('click', (ev) => { ev.stopPropagation(); q('#duet-sp-close')?.click(); });
        tabs.append(x);
    }
    const waiting = document.body.classList.contains('duet-dock-waits');
    const dockR = q('#stcc-dock-right');
    const input = {
        width: innerWidth,
        dockL: wide('#stcc-dock-left'),
        notes: wide('#ssp-info'),
        dockR: waiting && dockR && !dockR.hidden ? parseFloat(dockR.style.width) || 360 : wide('#stcc-dock-right'),
        panel: document.body.classList.contains('duet-panel-open') ? parseFloat(getComputedStyle(root).getPropertyValue('--duet-panel-w')) || 0 : 0,
        drawer: !!shown(q('#duet-drawer')),
    };
    const sig = JSON.stringify(input);
    if (sig === last) return;
    last = sig;
    const p = planRoom(input);
    root.style.setProperty('--duet-l', `${p.left}px`);
    root.style.setProperty('--duet-notes-l', `${p.beside ? input.dockL : 0}px`);
    root.style.setProperty('--duet-dock-r', `${p.right}px`);
    root.style.setProperty('--duet-pill-r', `${p.pill}px`);
    document.body.classList.toggle('duet-shifted', p.left > 0);
    document.body.classList.toggle('duet-dock-waits', p.wait);
    document.body.classList.toggle('duet-pill-off', p.hidePill);
}

/* top to bottom: how the windows are stacked on her screen. [window, its own close button] */
const STACK = [
    ['#dpb', '[aria-label^="Close" i], [title^="Close" i]'],
    ['#duet-lib-panel.open', '#duet-lib-close'],
    ['#duet-imagegen-dialog', '[aria-label^="Close" i], [title^="Close" i], .fa-xmark'],
    ['#duet-side-panel.open', '#duet-sp-close'],
    ['.drawer-content.openDrawer:not(.pinnedOpen)', ''],
    ['.ssp-kink-mix', '[aria-label^="Close" i], [title^="Close" i], [title^="Hide" i], .fa-xmark'],
];
const DOCKS = [['#stcc-dock-right', '.stcc-x'], ['#stcc-dock-left', '.stcc-x'], ['#ssp-info', '.ssp-info-toggle']];

function shut([win, x]) {
    const el = [...document.querySelectorAll(win)].find(shown);
    if (!el) return false;
    const btn = x ? el.querySelector(x) : el.closest('.drawer')?.querySelector('.drawer-toggle');
    if (!btn) return false;
    btn.click();
    return true;
}

/* own: closes the stage's own pop-up, drawer or search, and says whether it did */
export function bootWindows(own) {
    document.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape' || ev.isComposing || ev.defaultPrevented) return;
        if (!document.body.classList.contains('st-duet-vn') || q('dialog[open]')) return;
        if (!(STACK.some(shut) || own() || DOCKS.some(shut))) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        setTimeout(tidyWindows, 40);
    }, true);
    const soon = () => { setTimeout(tidyWindows, 20); setTimeout(tidyWindows, 300); };
    document.addEventListener('click', soon, true);
    window.addEventListener('resize', tidyWindows);
    setInterval(() => { if (!document.hidden) tidyWindows(); }, 450);
    tidyWindows();
}
