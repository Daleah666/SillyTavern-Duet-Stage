/**
 * What the coding helper may do on this PC. Every step it wants to take comes through decide().
 * Answers: allow (goes ahead), ask (you get a card), deny (never happens).
 */
import path from 'node:path';
import { offLimits } from './offlimits.mjs';

const win = process.platform === 'win32';
const norm = (p) => { const r = path.resolve(p).replace(/[\\/]+$/, ''); return win ? r.toLowerCase() : r; };
export const inside = (child, parent) => { const c = norm(child), p = norm(parent); return c === p || c.startsWith(p + path.sep); };

/** Places nobody gets to code in, whatever is asked. The PC's own list of folders comes on top (offlimits.mjs). */
const NEVER_WORDS = [/[\\/]vrchat([\\/]|$)/i, /secrets\.json/i, /[\\/]\.ssh([\\/]|$)/i, /\.credentials\.json/i, /[\\/]\.claude\.json/i];

/** Settings files that could switch these rules off the next time a job starts. */
const TOUCHY_FILE = /(^|[\\/])(\.claude|\.git|\.opencode|\.vscode)([\\/]|$)|(^|[\\/])(opencode\.jsonc?|\.mcp\.json)$/i;

/** Commands that always get a card, even after "yes to everything in this job". */
const SPICY = [
    /\b(rm|rmdir|rd|del|erase|unlink|shred|remove-item|ri|clear-content)\b/i,
    /\b(format|diskpart|mkfs|dd|cipher|takeown|icacls|attrib|bcdedit)\b/i,
    /\b(shutdown|restart-computer|stop-computer|logoff|taskkill|stop-process|kill|pkill)\b/i,
    /\b(reg|regedit|setx|schtasks|sc|netsh|new-service|set-executionpolicy|register-scheduledtask)\b/i,
    /\b(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|start-bitstransfer|bitsadmin|certutil|ssh|scp|ftp)\b/i,
    /\b(iex|invoke-expression|encodedcommand|frombase64string)\b|-enc\b/i,
    /\bgit\s+(push|reset|clean|checkout|restore|rebase|config|remote)\b/i,
    /\b(npm|pnpm|yarn|bun)\s+(i|install|add|publish|login|exec|x|ci|uninstall|remove)\b|\b(npx|bunx|pnpx|winget|choco|scoop)\b/i,
    /\bpip3?\s+(install|uninstall)\b|-m\s+pip\b|\b(uv|conda|cargo|gem|go)\s+(add|install|get|pip)\b/i,
    /\b(runas|sudo|gh|docker|wsl)\b/i,
];
const OUTSIDE = /(^|[\s"'=(])([a-z]:[\\/]|\\\\|~[\\/]|\.\.[\\/]|\/(?!dev\/null)[a-z]+\/)|%[a-z_()]+%|\$(home|env:|\{?home)/i;

export function commandNeedsCard(command, folder) {
    const text = String(command || '');
    if (SPICY.some((r) => r.test(text))) return true;
    // Its own folder written out in full is fine. Any other place on the PC gets a card.
    const variants = [folder, folder.replace(/\\/g, '/'), folder.replace(/\\/g, '\\\\')];
    let rest = text;
    for (const v of variants) rest = rest.split(v).join('.');
    return OUTSIDE.test(rest);
}

export function folderProblem(folder, { stRoot, home, list }) {
    const off = offLimits(list);
    if (!off.ok) return off.why;
    if (!folder || !path.isAbsolute(folder)) return 'Pick a folder first.';
    const f = path.resolve(folder);
    if (NEVER_WORDS.some((r) => r.test(f + path.sep)) || off.touches(f) || off.holds(f)) return 'That folder is off limits for coding.';
    if (path.dirname(f) === f) return 'That is a whole drive. Pick one project folder.';
    if (home && (inside(home, f))) return 'That is too big. Pick one project folder inside it.';
    const env = [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData, process.env.APPDATA, process.env.LOCALAPPDATA].filter(Boolean);
    if (env.some((e) => inside(f, e) || inside(e, f))) return 'That is a Windows folder. Pick one of your own.';
    if (stRoot && (inside(f, stRoot) || inside(stRoot, f))) return 'That is SillyTavern itself. Pick another folder so it can\'t break.';
    return '';
}

const FILE_TOOLS = { Read: 'read', Glob: 'read', Grep: 'read', LS: 'read', NotebookRead: 'read', Write: 'edit', Edit: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit', read: 'read', glob: 'read', grep: 'read', list: 'read', lsp: 'read', edit: 'edit', write: 'edit', patch: 'edit', apply_patch: 'edit' };
const SHELL = new Set(['Bash', 'PowerShell', 'Shell', 'Monitor', 'bash', 'shell']);
const HARMLESS = new Set(['TodoWrite', 'TodoRead', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'TaskOutput', 'TaskStop', 'KillShell', 'BashOutput', 'ToolSearch', 'Agent', 'Task', 'Skill', 'EnterPlanMode', 'ExitPlanMode', 'todowrite', 'todoread', 'task', 'skill', 'doom_loop']);
const WEB = new Set(['WebFetch', 'WebSearch', 'webfetch', 'websearch', 'codesearch']);

/**
 * job: { folder, mode: 'build'|'talk', auto: boolean }
 * step: { tool, paths: string[], command: string, text: string (what it wants to write) }
 */
export function decide(job, step, list) {
    const { tool } = step;
    const off = offLimits(list);
    if (!off.ok) return ['deny', off.why];
    const paths = (step.paths || []).filter(Boolean).map((p) => path.resolve(job.folder, p.replace(/^~(?=[\\/]|$)/, () => process.env.USERPROFILE || process.env.HOME || '~')));
    if (paths.some((p) => NEVER_WORDS.some((r) => r.test(p + path.sep)) || off.touches(p) || off.named(p))) return ['deny', 'That place is off limits.'];
    // A program that names one of those folders could reach it once it runs, so it is not even written.
    if (off.named(step.text) || off.named(step.command)) return ['deny', 'That names a place that is off limits.'];
    if (SHELL.has(tool)) {
        if (job.mode === 'talk') return ['deny', 'This is a talk-only job. Explain instead of running anything.'];
        if (NEVER_WORDS.some((r) => r.test(step.command || ''))) return ['deny', 'That command touches a place that is off limits.'];
        if (commandNeedsCard(step.command, job.folder)) return ['ask', 'spicy'];
        return job.auto ? ['allow'] : ['ask', 'run'];
    }
    const kind = FILE_TOOLS[tool];
    if (kind) {
        if (paths.some((p) => !inside(p, job.folder))) return ['deny', `Stay inside the project folder: ${job.folder}`];
        if (kind === 'edit') {
            if (job.mode === 'talk') return ['deny', 'This is a talk-only job. Explain the change instead of making it.'];
            if (!paths.length) return ['ask', 'spicy'];
            if (paths.some((p) => TOUCHY_FILE.test(path.relative(job.folder, p)))) return ['ask', 'spicy'];
        }
        return ['allow'];
    }
    if (HARMLESS.has(tool)) return ['allow'];
    if (WEB.has(tool)) return ['ask', 'web'];
    if (tool === 'external_directory') return ['deny', `Stay inside the project folder: ${job.folder}`];
    return ['ask', 'spicy'];
}
