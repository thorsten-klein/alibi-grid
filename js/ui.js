// Small DOM helpers.

import { DIFFICULTY, difficultyIndex } from './generator.js';
import { ICON_ART, ICON_SHADES, iconKey, splitIcons } from './icons.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';

// Props and children that el() leaves out.
const isEmpty = v => v === undefined || v === null || v === false;

// Set one prop: an event (on…), a style object, a DOM property or an attribute.
function setProp(node, k, v) {
  if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
  else if (k === 'style' && typeof v === 'object') {
    // setProperty also works for custom properties like --n. Names are in CSS form (font-size).
    for (const [name, val] of Object.entries(v)) node.style.setProperty(name, val);
  }
  else if (k in node && k !== 'list') node[k] = v;
  else node.setAttribute(k, v);
}

// Each picture is in the page once, as a <symbol> in a hidden svg. All places reuse it.
let art = null;
const artIds = new Map(); // icon key -> '#id' of its symbol
// The link to the picture of an emoji. Adds the picture on its first use.
export function iconRef(emoji) {
  const key = iconKey(emoji);
  if (!artIds.has(key)) {
    if (!art) {
      art = document.createElementNS(SVG_NS, 'svg');
      art.setAttribute('class', 'icon-art');
      art.setAttribute('aria-hidden', 'true');
      art.innerHTML = `<defs>${ICON_SHADES}</defs>`;
      document.body.append(art);
    }
    const symbol = document.createElementNS(SVG_NS, 'symbol');
    symbol.id = `art-${artIds.size}`;
    for (const [k, v] of Object.entries({
      viewBox: '0 0 24 24', fill: 'none', stroke: '#33271f', 'stroke-width': 0.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    })) symbol.setAttribute(k, v);
    symbol.innerHTML = ICON_ART[key];
    art.append(symbol);
    artIds.set(key, `#${symbol.id}`);
  }
  return artIds.get(key);
}

// Our own picture for an emoji, as big as the text around it.
function emojiIcon(key) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'emoji-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', iconRef(key));
  svg.append(use);
  return svg;
}

// Children for el(): emojis in a text become pictures.
const withIcons = c => (typeof c === 'string' ? splitIcons(c).map(x => x.text ?? emojiIcon(x.icon)) : [c]);

// el('div.card', { onclick }, child, 'text', ...)
export function el(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) if (!isEmpty(v)) setProp(node, k, v);
  for (const c of children.flat()) if (!isEmpty(c)) node.append(...withIcons(c));
  return node;
}

// Show a modal. buttons: [{ label, value, primary }]. Resolves with the value.
export function showDialog({ title, body, buttons = [{ label: 'OK', value: true, primary: true }], wide, stack = false }) {
  const dlg = document.getElementById('dialog');
  // The browser sends "close" a bit late. If the last dialog still waits for it, finish that one now.
  dlg.dispatchEvent(new Event('close'));
  // wide: true for a wide dialog, 'x' for an extra wide one.
  dlg.classList.toggle('wide', !!wide);
  dlg.classList.toggle('xwide', wide === 'x');
  const form = dlg.querySelector('form');
  form.replaceChildren(
    // Close button in the top right corner of every dialog.
    el('button.dialog-x', { type: 'button', title: 'Close', 'aria-label': 'Close', onclick: () => dlg.close('') }, '×'),
    el('h2', {}, title),
    ...(Array.isArray(body) ? body.flat(Infinity) : [body]).filter(x => x !== null && x !== undefined && x !== false),
    el(`div.dialog-buttons${stack ? '.stack' : ''}`, {}, buttons.map(b =>
      el(`button.btn${b.primary ? '.primary' : ''}${b.cls || ''}`, { value: String(b.value) }, b.label))),
  );
  dlg.returnValue = '';
  // A click on the backdrop closes the dialog. Not right after opening:
  // the second click of a double-click would close it at once.
  const openedAt = Date.now();
  dlg.onclick = e => { if (e.target === dlg && Date.now() - openedAt > 500) dlg.close(''); };
  // The second click of the double-click that opened this dialog would land inside it.
  // Ignore it (click count 2 or more, right after opening), so it picks nothing.
  const swallow = e => { if (e.detail > 1 && Date.now() - openedAt < 700) { e.stopPropagation(); e.preventDefault(); } };
  // Its press would also select text: block that too, and clear any selection.
  const noSelect = e => { if (e.detail > 1 && Date.now() - openedAt < 700) e.preventDefault(); };
  dlg.addEventListener('click', swallow, true);
  dlg.addEventListener('mousedown', noSelect, true);
  dlg.addEventListener('dblclick', noSelect, true);
  setTimeout(() => window.getSelection()?.removeAllRanges(), 0);
  dlg.showModal();
  return new Promise(resolve => {
    const onClose = () => {
      if (dlg.open) return; // the late "close" of the dialog before this one
      dlg.removeEventListener('close', onClose);
      dlg.removeEventListener('click', swallow, true);
      dlg.removeEventListener('mousedown', noSelect, true);
      dlg.removeEventListener('dblclick', noSelect, true);
      const hit = buttons.find(b => String(b.value) === dlg.returnValue);
      resolve(hit ? hit.value : null);
    };
    dlg.addEventListener('close', onClose);
  });
}

// Color for each person letter (A–L).
const PERSON_HUES = [0, 210, 120, 280, 35, 175, 330, 60, 250, 15, 145, 300];
export function personColor(letterIndex) {
  return `hsl(${PERSON_HUES[letterIndex % 12]} 65% 42%)`;
}

// Room hue: spread hues so neighbor rooms differ.
export function roomHue(theme, k) {
  return Math.round((theme.hue + k * 137.5) % 360);
}

// A magnifier with + (zoom in) or − (zoom out). For the board and the campaign.
export function zoomIcon(plus) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'zicon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<circle cx="10" cy="10" r="6.5"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="7" y1="10" x2="13" y2="10"/>${plus ? '<line x1="10" y1="7" x2="10" y2="13"/>' : ''}`;
  return svg;
}

// Line icons (stroke style).
const LINE_ICONS = {
  share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/>' +
    '<line x1="8.6" y1="10.6" x2="15.4" y2="7.4"/><line x1="8.6" y1="13.4" x2="15.4" y2="16.6"/>',
  fullscreen: '<polyline points="4 9 4 4 9 4"/><polyline points="15 4 20 4 20 9"/><polyline points="20 15 20 20 15 20"/><polyline points="9 20 4 20 4 15"/>',
  fullscreenExit: '<polyline points="9 4 9 9 4 9"/><polyline points="20 9 15 9 15 4"/><polyline points="15 20 15 15 20 15"/><polyline points="4 15 9 15 9 20"/>',
  expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  shrink: '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="21" y2="21"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  undo: '<polyline points="9 14 4 9 9 4"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<polyline points="15 14 20 9 15 4"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
};
export function icon(name) {
  const span = el('span.icon', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24">${LINE_ICONS[name]}</svg>`;
  return span;
}

// Copy text. Resolves true on success.
// The line of a window on side t, b, l or r of cell (r, c) on an n×n board, d from the edge.
export function windowLine(side, r, c, n, d) {
  if (side === 't') return [c + 0.2, d, c + 0.8, d];
  if (side === 'b') return [c + 0.2, n - d, c + 0.8, n - d];
  if (side === 'l') return [d, r + 0.2, d, r + 0.8];
  return [n - d, r + 0.2, n - d, r + 0.8];
}

// Two sofa (or bed) cells side by side in one room are drawn as one wide piece.
// Drawing only: for the rules each cell is still a sofa (or bed) cell.
// Returns cell -> 'h' or 'v' for the first cell of a piece, 'skip' for the second.
export function sofaPairs(theme, level, blocking) {
  const n = level.size;
  const pairable = id => ['🛋️', '🛏️'].includes(theme.objects[id]?.icon) && !blocking.has(id);
  const pairOf = new Map();
  for (const [dir, step] of [['h', 1], ['v', n]]) {
    for (let i = 0; i < n * n; i++) {
      const j = i + step;
      if (dir === 'h' && i % n === n - 1) continue;
      if (j >= n * n || pairOf.has(i) || pairOf.has(j)) continue;
      const o = level.objects[i];
      if (o && o === level.objects[j] && pairable(o) && level.rooms[i] === level.rooms[j]) { pairOf.set(i, dir); pairOf.set(j, 'skip'); }
    }
  }
  return pairOf;
}

// Copy text to the clipboard. False if the browser does not allow it.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// JSON <-> URL-safe base64.
export function encodeData(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  bytes.forEach(b => { bin += String.fromCodePoint(b); });
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/={1,2}$/, '');
}
export function decodeData(text) {
  try {
    let b64 = text.replaceAll('-', '+').replaceAll('_', '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.codePointAt(0))));
  } catch { return null; }
}

// App logo: a magnifying glass (handle to the left) with a puzzle piece in the lens.
const LOGO = `<svg viewBox="0 0 64 64" role="img" aria-label="Alibi Grid logo">
  <g class="lg-glass">
    <path class="lg-handle" d="M22.5 41.5 6 58"/>
    <circle class="lg-lens" cx="38" cy="26" r="21"/>
    <circle class="lg-shine" cx="38" cy="26" r="16.5"/>
  </g>
  <path class="lg-piece" transform="translate(12 0)" d="M14.5 14.5H21.4a4.6 4.6 0 1 1 9.2 0H37.5V21.4a4.6 4.6 0 1 1 0 9.2V37.5H30.6a4.6 4.6 0 1 0-9.2 0H14.5V30.6a4.6 4.6 0 1 0 0-9.2Z"/>
</svg>`;

// White sparkles on the glass frame and lens: [x, y, size, delay in s].
// They sit in their own group with the same motion as the glass,
// drawn above the puzzle piece.
const SPARKLES = [[51.5, 9.9, 6, 0], [18.3, 33.2, 4.5, 0.5], [45.2, 45.7, 3.8, 1], [30.8, 6.3, 3.4, 1.35], [29.5, 15.5, 3.6, 0.25], [47, 34, 3, 0.8], [45.5, 15, 2.4, 1.15]];
const star = ([x, y, r, d]) => `<path class="lg-spark" style="animation-delay:${d}s" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;

// `roomy` adds space and sparkles around it, so the moving glass is never cut off.
export function logo(cls, roomy = false) {
  const span = el(`span.logo${cls}`, { 'aria-hidden': 'true' });
  span.innerHTML = roomy
    ? LOGO.replace('viewBox="0 0 64 64"', 'viewBox="-12 -12 88 88"')
      .replace('</svg>', `<g class="lg-glass lg-sparks">${SPARKLES.map(star).join('')}</g></svg>`)
    : LOGO;
  return span;
}

// A colored badge for how hard a case is. The tooltip gives the exact number of tries.
// None when the hints can not solve the case step by step (tries -1).
// "what if" steps of a group, as text: "0", "1 to 2", "11 or more".
function triesRange(d) {
  if (d.max === Infinity) return `${d.min} or more`;
  return d.min === d.max ? String(d.min) : `${d.min} to ${d.max}`;
}

// A count with its word: "1 step", "2 steps".
const count = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;

// The limit of a group's step budget, as text.
const atMost = v => (v === Infinity ? 'no limit' : `at most ${v}`);

// Everything that sets the difficulty of a case, one line each.
// score: { hard, hardest, steps } (see caseScore in hints.js), or null when the
// hints can not work it out (a case that does not fit the rules).
export function difficultyLines(tries, score) {
  const d = DIFFICULTY[difficultyIndex(tries)];
  const triesLine = `${count(tries, '"what if" step')} in the hints (${d.name}: ${triesRange(d)})`;
  if (!score) return [triesLine, 'The hints can not work out the other steps of this case.'];
  return [
    triesLine,
    `${count(score.hard, 'hard step')} (${d.name}: ${atMost(d.hard)})`,
    `Hardest step: weight ${score.hardest} (${d.name}: ${atMost(d.hardest)})`,
    `${count(score.steps, 'step')} in all`,
    'Step weights: 1 simple, 2 room rules, 3 needs and counts, 4 line groups, 6 "what if"; ' +
      '+1 for each person beyond three. Hard: weight 3 or more, not counting "what if" steps.',
  ];
}

// Difficulty badge: the group name. The tooltip tells everything that sets it.
export function difficultyBadge(tries, score) {
  if (tries < 0) return null;
  const d = difficultyIndex(tries);
  const lines = difficultyLines(tries, score);
  return el(`span.difficulty.d${d}`, { title: `${DIFFICULTY[d].name}\n${lines.join('\n')}`, 'aria-label': `${DIFFICULTY[d].name}: ${lines.join('. ')}` }, DIFFICULTY[d].name);
}
