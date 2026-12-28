/**
 * What her bars mean, in plain words. The bars are Card Creator's (0 to 100). Each one shows a sentence on what you would notice
 * right now; a tap shows low, middle and high with a line she might say, and what moves it.
 * now: five sentences from low to high. say: what she might say at low, middle and high.
 */
export const METERS = {
    aff: {
        name: '💗 Sweet on you', was: 'Affection', is: 'how warm she talks to you',
        now: ['She keeps her distance.', 'She is polite, not warm yet.', 'She is fond of you.', "She's looking for excuses to be near you.", 'She adores you and shows it.'],
        say: ['"Oh. It\'s you."', '"Hey, good to see you."', '"I missed you. Sit closer."'],
        up: 'being kind and interested in her', down: 'being cold or brushing her off',
    },
    trust: {
        name: '🤝 Opens up', was: 'Trust', is: 'how much she tells you',
        now: ['She keeps things to herself.', 'She picks her words with care.', 'She is starting to tell you real things.', "She'd tell you a secret if you asked.", 'She tells you everything.'],
        say: ['"I\'d rather not say."', '"Okay, but don\'t laugh."', '"I\'ve never told anyone this."'],
        up: 'keeping your word and listening', down: 'lying, breaking a promise, pushing',
    },
    spark: {
        name: '✨ Flirty', was: 'Spark', is: 'how much she teases you',
        now: ['No teasing at all.', 'A small smile now and then.', 'She teases you a little.', 'She turns everything you say into a tease.', 'She flirts with every line.'],
        say: ['"Sounds nice."', '"Is that a compliment? Careful."', '"Say that again, slower."'],
        up: 'flirting she enjoys', down: 'killing the mood',
    },
    comfort: {
        name: '☁️ Cozy', was: 'Comfort', is: 'how much she is herself with you',
        now: ['She is stiff and careful.', 'She is still a bit shy.', 'She is at ease with you.', 'She says silly things without thinking twice.', 'She is completely herself.'],
        say: ['"Um. Is this okay?"', '"You can stay a while."', '"I\'m stealing your hoodie. No talking."'],
        up: 'soft, easy moments and patience', down: 'awkward or tense moments',
    },
    jeal: {
        name: '😾 Jealous', was: 'Jealousy', is: 'how she takes it when you mention someone else',
        now: ['Other people do not bother her.', 'She notices, and lets it go.', 'She asks who that was.', 'She wants to know who just texted you.', 'She makes sharp little remarks about anyone near you.'],
        say: ['"Have fun with them!"', '"Who\'s that, then?"', '"Cute. Does she know about me?"'],
        up: 'giving someone else your attention', down: 'reassuring her',
    },
    energy: {
        name: '⚡ Energy', was: 'Energy', is: 'how lively her lines are',
        now: ['She is worn out. Short, slow lines.', 'She is tired and soft.', 'She is awake and calm.', 'She is lively and chatty.', "She can't sit still."],
        say: ['"Mm. Five more minutes."', '"I\'m up for something easy."', '"Get up, we\'re going out!"'],
        up: 'only you, by hand in About her', down: 'one point with every scored reply',
    },
};
const level = (v) => (v <= 20 ? 0 : v <= 40 ? 1 : v <= 60 ? 2 : v <= 80 ? 3 : 4);
export const nowOf = (k, v) => METERS[k]?.now[level(Number(v) || 0)] || '';

/* one bar: its name and what you would notice right now */
export function meterHTML({ k, value, color, open, esc }) {
    const m = METERS[k];
    if (!m) return '';
    const step = value <= 33 ? 0 : value <= 66 ? 1 : 2;
    const rows = ['Low', 'Middle', 'High'].map((t, i) => `<li${i === step ? ' class="is-now"' : ''}><b>${t}${i === step ? ' · now' : ''}</b> ${esc(m.now[[0, 2, 4][i]])}<q>${esc(m.say[i].replace(/^"|"$/g, ''))}</q></li>`).join('');
    const more = open ? `<div class="dv-mean"><p>This is ${esc(m.is)}.${m.name.endsWith(m.was) ? '' : ` It was called ${esc(m.was)}.`}</p><ul>${rows}</ul><p><b>⬆ Goes up</b> ${esc(m.up)}</p><p><b>⬇ Goes down</b> ${esc(m.down)}</p></div>` : '';
    return `<div class="dv-meter${open ? ' is-open' : ''}" data-bar="${k}" data-value="${value}" style="--m:${color}"><button type="button" data-act="meter" data-k="${k}" aria-expanded="${!!open}"><span>${esc(m.name)}<small>${esc(nowOf(k, value))}</small></span><b aria-hidden="true">${open ? '▴' : '▾'}</b></button><i><s style="width:${value}%"></s></i>${more}</div>`;
}

/* who moves the bars, said once above them */
export function metersNote({ scoring, stage }) {
    return scoring
        ? `After each reply the AI reads your line and moves these a little. The first four make you two "${stage}". Tap one for more.`
        : `These move only when you set them: "Score every reply" is off in About her. The first four make you two "${stage}". Tap one for more.`;
}
