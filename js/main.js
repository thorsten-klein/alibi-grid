// App start and screens: home, campaign, game.

import { CAMPAIGNS } from './levels.js';
import { THEMES, themeById, themeRules, ruleText, blockingSet, tradeById, GLYPHS } from './themes.js';
import { loadLevel, saveLevel, levelKey, isClosed, savedLevels, getSetting, setSetting } from './storage.js';
import { FLOOR_CELLS, floorName, el, decodeData, encodeData, showDialog, icon, logo, difficultyBadge, windowLine, sofaPairs, iconPicture, zoomIcon, SVG_NS } from './ui.js';
import { makeLevel, SIZES, FACT_KINDS, DIFFICULTY, difficultyIndex } from './generator.js';
import { encodeLevel, decodeLevel } from './levelCodec.js';
import { RULES } from './rules.js';
import { renderGame, showHelp } from './game.js';

const app = document.getElementById('app');

// E-book readers: html.eink turns all animations off (see CSS). Most of them
// can only be told by the browser name; PocketBook says that its screen is fast.
// Kindle Fire is a tablet with a normal screen.
if (/pocketbook|kindle(?! fire)|kobo|tolino/i.test(navigator.userAgent) || window.matchMedia('(update: slow)').matches) {
  document.documentElement.classList.add('eink');
}

const RULE_LABEL = {
  ranks: '👑 Ranks', trades: '🏹 Trades', glyphs: '🌙 Seals', sea: '🌊 Sea', bandits: '⭐ Bandits',
  distance: '↔️ Keep distance', fullhouse: '🏠 Full house', couples: '💞 Couples', parity: '⚖️ Even & odd',
  river: '🏞️ River', tasks: '🧰 Tasks',
};

// Campaign cases by group, in order: [{ g, items: [[level, index], ...] }].
// g: index into DIFFICULTY, or 'extra' for extra cases (older cases that fit no group).
// Heading of a group on the campaign screen, and its label on the home screen.
const groupTitle = g => (g === 'extra' ? 'Additional Extra Levels' : DIFFICULTY[g].name);
const groupLabel = g => (g === 'extra' ? 'Additional' : DIFFICULTY[g].name);

function groupsOf(levels) {
  const out = [];
  levels.forEach((lv, i) => {
    const g = lv.extra ? 'extra' : lv.group;
    if (!out.length || out.at(-1).g !== g) out.push({ g, items: [] });
    out.at(-1).items.push([lv, i]);
  });
  return out;
}


// ---- player-made cases ----

// One line per rule for the rule cards.
const RULE_SHORT = {
  ranks: 'Nobles stand in a 👑 court room. Commoners never do. Knights can go anywhere.',
  trades: 'A work spot only takes a person with the matching trade, like a 🏹 hunter.',
  glyphs: 'On a 🌙 moon seal the person is alone in the room. On a ☀️ sun seal they are not.',
  sea: 'The 🌊 sea is not a room: anyone in it is alone. Each ship is its own room.',
  bandits: 'Some people are hidden bandits. You know how many. No bandit is in a ⭐ room.',
  distance: 'No two people in one room touch, not even at a corner of their cells.',
  fullhouse: 'Every room holds at least one person. No room stays empty.',
  couples: 'Some people come in 💞 couples. A couple stands diagonally next to each other, in the same room.',
  parity: 'Some rooms are marked even or odd: that is how many people they hold.',
  river: 'A river winds across the board. You know how many people stand on each side of it.',
  tasks: 'Hidden tasks, like "2 hunters, 1 gatherer". Whoever stands on a 🏹 hunter spot is a hunter.',
};

const RULE_NAME = {
  ranks: 'Ranks', trades: 'Trades', glyphs: 'Seals', sea: 'Sea', bandits: 'Bandits',
  distance: 'Keep distance', fullhouse: 'Full house', couples: 'Couples', parity: 'Even & odd',
  river: 'River', tasks: 'Tasks',
};

// Theme for a rule set: the campaign with exactly these rules, else the Time Rift.
function themeFor(rules) {
  if (!rules.length) {
    const vanilla = THEMES.filter(t => !themeRules(t).length);
    return vanilla[Math.floor(Math.random() * vanilla.length)];
  }
  if (rules.length === 1) return THEMES.find(t => !t.mix && themeRules(t).join() === rules[0]) || themeById('rift');
  return themeById('rift');
}

// Rules of a game link: a campaign case or a player-made case.
function rulesFromLink(text) {
  const hash = String(text).trim().split('#')[1];
  if (!hash) return null;
  const [path] = hash.replace(/^\/?/, '').split('?');
  const parts = path.split('/');
  if (parts[0] === 'c') {
    const c = CAMPAIGNS.find(x => x.theme === parts[1]);
    const raw = c?.levels[Number(parts[2])];
    const kinds = l => [...new Set((l.facts || []).map(([t]) => t))];
    if (raw) return { rules: raw.rules || [], facts: kinds(raw), size: raw.size };
    if (c) return { rules: themeRules(themeById(parts[1])), facts: [], size: null };
  }
  if (parts[0] === 'x') {
    const data = decodeData(parts[1] || '');
    if (data?.l) return { rules: data.l.rules || [], facts: [...new Set((data.l.facts || []).map(([t]) => t))], size: data.l.size };
  }
  return null;
}

// A small picture of a case, drawn like the board: rooms, walls, striped blocked
// cells, objects on white tiles, marks, doors and windows.
// It starts empty and is drawn when it comes near the screen: a campaign has up to
// 185 of them, too many at once for an e-reader.
function caseThumb(theme, lv) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lv.size} ${lv.size}`);
  svg.setAttribute('class', 'case-thumb');
  svg.setAttribute('aria-hidden', 'true');
  thumbWork.set(svg, () => drawThumb(svg, theme, lv));
  thumbWatch.observe(svg);
  return svg;
}

const thumbWork = new WeakMap(); // empty picture -> draws it
const thumbWatch = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    thumbWatch.unobserve(target);
    thumbWork.get(target)();
  }
}, { rootMargin: '600px' });

let thumbIds = 0;
function drawThumb(svg, theme, lv) {
  const level = decodeLevel(theme, lv);
  const blocking = blockingSet(theme);
  const add = svgAdder(svg);
  // Stripes for blocked cells, as on the board.
  const stripes = `thumb-stripes-${thumbIds++}`;
  const defs = add('defs', {});
  const pat = add('pattern', { id: stripes, width: 0.16, height: 0.16, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)', parent: defs });
  add('rect', { x: 0.11, y: 0, width: 0.05, height: 0.16, class: 'thumb-stripe', parent: pat });
  thumbFloor(add, theme, level, blocking, stripes);
  thumbDoorsAndWindows(add, level);
  thumbObjects(add, theme, level, sofaPairs(theme, level, blocking));
  thumbTags(add, level);
  return svg;
}

// add(tag, attrs): a new SVG node in attrs.parent (else in svg).
function svgAdder(svg) {
  return (tag, { parent = svg, ...attrs }) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  };
}

// Floor of each room (striped where blocked), then the walls between rooms.
// One shape per room, not per cell: fewer elements.
function thumbFloor(add, theme, level, blocking, stripes) {
  const n = level.size;
  const floors = new Map(); // room -> path
  let walls = '', blocked = '';
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, k = level.rooms[i];
    const cell = `M${c} ${r}h1v1h-1z`;
    floors.set(k, (floors.get(k) || '') + cell);
    if (level.objects[i] && blocking.has(level.objects[i])) blocked += cell;
    if (c < n - 1 && k !== level.rooms[i + 1]) walls += `M${c + 1} ${r}v1`;
    if (r < n - 1 && k !== level.rooms[i + n]) walls += `M${c} ${r + 1}h1`;
  }
  // Each room has its painted floor, as on the board. Two rooms can share one.
  const painted = new Map(); // floor name -> id of its pattern
  for (const [k, d] of floors) {
    const name = floorName(theme, level, k);
    if (!painted.has(name)) {
      const id = `${stripes}-${name}`;
      const pat = add('pattern', { id, width: FLOOR_CELLS, height: FLOOR_CELLS, patternUnits: 'userSpaceOnUse' });
      add('image', { href: `art/floors/small/${name}.webp`, width: FLOOR_CELLS, height: FLOOR_CELLS, parent: pat });
      painted.set(name, id);
    }
    add('path', { d, fill: `url(#${painted.get(name)})`, class: 'thumb-room' });
  }
  add('path', { d: blocked, fill: `url(#${stripes})` });
  add('path', { d: walls, class: 'thumb-wall' });
  add('rect', { x: 0, y: 0, width: n, height: n, class: 'thumb-frame' });
}

// Doors in the walls between rooms, windows in the outer wall.
function thumbDoorsAndWindows(add, level) {
  const n = level.size;
  for (const [i, j] of level.doors) {
    const r = Math.floor(i / n), c = i % n;
    const [x1, y1, x2, y2] = j === i + 1 ? [c + 1, r + 0.22, c + 1, r + 0.78] : [c + 0.22, r + 1, c + 0.78, r + 1];
    add('line', { x1, y1, x2, y2, class: 'thumb-door-gap' });
    add('line', { x1, y1, x2, y2, class: 'thumb-door' });
  }
  for (const [i, side] of level.windows) {
    const [x1, y1, x2, y2] = windowLine(side, Math.floor(i / n), i % n, n, 0.08);
    add('line', { x1, y1, x2, y2, class: 'thumb-window' });
    add('line', { x1, y1, x2, y2, class: 'thumb-window-glass' });
  }
}

// An icon with its middle at (x, y).
function thumbIcon(add, emoji, x, y, size) {
  add('image', { href: iconPicture(emoji), x: x - size / 2, y: y - size / 2, width: size, height: size });
}

// Objects on raised white tiles.
function thumbObjects(add, theme, level, pairOf) {
  const n = level.size;
  for (let i = 0; i < n * n; i++) {
    const o = level.objects[i];
    if (!o || pairOf.get(i) === 'skip') continue;
    const r = Math.floor(i / n), c = i % n, pair = pairOf.get(i);
    const w = pair === 'h' ? 1.74 : 0.74, h = pair === 'v' ? 1.74 : 0.74;
    add('rect', { x: c + 0.13, y: r + 0.18, width: w, height: h, rx: 0.16, class: 'thumb-tile-shadow' });
    add('rect', { x: c + 0.13, y: r + 0.13, width: w, height: h, rx: 0.16, class: 'thumb-tile' });
    thumbIcon(add, theme.objects[o].icon, c + 0.13 + w / 2, r + 0.13 + h / 2, 0.58);
  }
}

// Marks of the special rules: seals, work spots and task spots.
function thumbTags(add, level) {
  const n = level.size;
  (level.tags || []).forEach((tag, i) => {
    if (!tag) return;
    const r = Math.floor(i / n), c = i % n;
    const work = tag.startsWith('t:') || tag.startsWith('k:');
    if (work) add('rect', { x: c + 0.16, y: r + 0.16, width: 0.68, height: 0.68, rx: 0.14, class: 'thumb-work' });
    else add('circle', { cx: c + 0.5, cy: r + 0.5, r: 0.34, class: 'thumb-seal' });
    thumbIcon(add, (work ? tradeById(tag.slice(2)) : GLYPHS[tag]).icon, c + 0.5, r + 0.5, 0.46);
  });
}

// A big green tick that covers a whole case card.
const caseTick = () => el('img.case-tick', { src: 'art/solved.webp', alt: 'Solved', draggable: false });

// Short hash, so each player-made case keeps its own progress.
function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.codePointAt(i)) >>> 0;
  return h.toString(36);
}

// Case fact kinds for the cards on the maker screen.
const FACT_CARDS = {
  onCount: ['🪑 On an object', 'How many people sat or lay on one kind of object, like "Only one person was sitting on a chair."'],
  nextCount: ['👋 Next to an object', 'How many people stood right next to one kind of object in their room, like a piano.'],
  roomCount: ['🚪 In a room', 'How many people were in one room, like "Nobody was in the Library."'],
  furniture: ['🛋️ On furniture', 'How many people stood or sat on any object at all.'],
  edge: ['🧱 Outer wall', 'How many people stood along the outer wall of the board.'],
  corner: ['📐 Room corners', 'How many people stood in a corner of their room.'],
  doorCount: ['🚪 Doors', 'How many people stood in front of a door.'],
  windowCount: ['🪟 Windows', 'How many people stood in front of a window.'],
  alone: ['🧍 Alone', 'How many people were alone in their room.'],
  emptyRooms: ['🏚️ Empty rooms', 'How many rooms nobody was in.'],
  touch: ['🤝 Touching', 'How many pairs of people in one room touched at a corner.'],
  apart: ['🎭 Apart', 'No two people of the same rank (or trade) were in the same room. Needs Ranks or Trades.'],
};

// A selectable card with a hidden checkbox. `set` holds the chosen ids.
function choiceCard(id, title, text, set, key) {
  const input = el('input', {
    type: 'checkbox', checked: set.has(id),
    onchange: () => { input.checked ? set.add(id) : set.delete(id); setSetting(key, [...set]); },
  });
  return { id, input, node: el('label.rule-card', {}, input, el('span.rule-card-title', {}, title), el('span.rule-card-text', {}, text)) };
}

function drawMaker() {
  const chosen = new Set(getSetting('makerRules', []).filter(r => RULES.includes(r)));
  const chosenFacts = new Set(getSetting('makerFacts', []).filter(f => FACT_KINDS.includes(f)));
  let size = getSetting('makerSize', 8);
  // Seconds the generator may search before it gives up.
  let timeout = Number(getSetting('makerTimeout', 30)) || 30;
  const timeoutInput = el('input', {
    type: 'number', min: 5, max: 600, step: 5, value: timeout, 'aria-label': 'Time limit in seconds',
    onchange: e => {
      timeout = Math.min(600, Math.max(5, Math.round(Number(e.target.value)) || 30));
      e.target.value = timeout;
      setSetting('makerTimeout', timeout);
    },
  });
  const status = el('p.maker-status', { role: 'status' });
  const boxes = RULES.map(r => choiceCard(r, RULE_LABEL[r], RULE_SHORT[r], chosen, 'makerRules'));
  const factBoxes = FACT_KINDS.map(f => choiceCard(f, FACT_CARDS[f][0], FACT_CARDS[f][1], chosenFacts, 'makerFacts'));
  const sizeSelect = el('select', {
    'aria-label': 'Board size',
    onchange: e => { size = Number(e.target.value); setSetting('makerSize', size); },
  }, SIZES.map(n => el('option', { value: n, selected: n === size }, `${n} × ${n}`)));
  // Difficulty: a range of levels, picked with two handles on one slider.
  const top = DIFFICULTY.length - 1;
  const saved = getSetting('makerDifficulty', [0, 1]);
  let range = [0, 1].map(k => Math.min(top, Math.max(0, Number(saved[k]) || 0))).sort((a, b) => a - b);
  const handles = [0, 1].map(k => el('input', {
    type: 'range', min: 0, max: top, step: 1, value: range[k],
    'aria-label': k ? 'Hardest level' : 'Easiest level',
    oninput: e => {
      const v = Number(e.target.value);
      // The handles can not pass each other.
      range[k] = k ? Math.max(v, range[0]) : Math.min(v, range[1]);
      e.target.value = range[k];
      setSetting('makerDifficulty', range);
      drawRange();
    },
  }));
  const fill = el('span.range-fill');
  function drawRange() {
    const [a, b] = range;
    fill.style.left = `${(a / top) * 100}%`;
    fill.style.width = `${((b - a) / top) * 100}%`;
    // Screen readers say the level name, not the number.
    handles.forEach((h, k) => { h.value = range[k]; h.setAttribute('aria-valuetext', DIFFICULTY[range[k]].name); });
  }
  drawRange();
  const difficultyBox = el('div.maker-difficulty', {},
    el('span.maker-label', {}, 'Difficulty'),
    el('div.range', {}, el('span.range-track', {}, fill), ...handles),
    el('div.range-ticks', { 'aria-hidden': 'true' }, DIFFICULTY.map(d => el('span', {}, d.name))));
  const sync = () => {
    drawRange();
    boxes.forEach(b => { b.input.checked = chosen.has(b.id); });
    factBoxes.forEach(b => { b.input.checked = chosenFacts.has(b.id); });
    sizeSelect.value = String(size);
  };

  async function importRules() {
    const field = el('textarea.import-field', { rows: 3, placeholder: 'Paste a game link here…' });
    const err = el('p.maker-error', { role: 'alert' });
    let result = null;
    const apply = el('button.btn.primary', {
      type: 'button',
      onclick: () => {
        result = rulesFromLink(field.value);
        if (!result) { err.textContent = 'This is not a link to an Alibi Grid case.'; return; }
        document.getElementById('dialog').close('');
      },
    }, 'Apply');
    await showDialog({
      title: 'Import from other game',
      body: [el('p', {}, 'Paste the link of another case. Its board size, special rules and kinds of case facts are copied.'), field, err,
        el('div.dialog-buttons', {}, apply)],
      buttons: [{ label: 'Cancel', value: false }],
    });
    if (!result) return;
    chosen.clear();
    result.rules.forEach(r => chosen.add(r));
    chosenFacts.clear();
    result.facts.forEach(f => chosenFacts.add(f));
    if (result.size) size = result.size;
    setSetting('makerRules', [...chosen]);
    setSetting('makerFacts', [...chosenFacts]);
    setSetting('makerSize', size);
    sync();
    const parts = [
      result.rules.length ? `rules: ${result.rules.map(r => RULE_NAME[r]).join(', ')}` : 'no special rules',
      result.facts.length ? `facts: ${result.facts.map(f => FACT_CARDS[f][0].replace(/^\S+ /, '')).join(', ')}` : 'no case facts',
    ];
    status.textContent = `Copied ${parts.join('; ')}.`;
  }

  // Pick 1 or 2 random cards in one section (half the time each), only from picks that can work.
  function randomPick(set, ids, key, ok) {
    const size = 1 + Math.floor(Math.random() * 2);
    const picks = size === 1 ? ids.map(a => [a]) : ids.flatMap((a, k) => ids.slice(k + 1).map(b => [a, b]));
    const good = picks.filter(ok);
    const pick = good[Math.floor(Math.random() * good.length)];
    set.clear();
    pick.forEach(id => set.add(id));
    setSetting(key, [...set]);
    sync();
  }
  const randomRules = () => randomPick(chosen, RULES, 'makerRules', pick => !(pick.includes('distance') && pick.includes('couples')));
  const randomFacts = () => randomPick(chosenFacts, FACT_KINDS, 'makerFacts',
    pick => !pick.includes('apart') || chosen.has('ranks') || chosen.has('trades'));
  const sectionHead = (title, onRandom) => el('div.section-head', {},
    el('h2.maker-section', {}, title),
    el('button.btn.small', { type: 'button', onclick: onRandom, title: `Pick 1 or 2 random ${title.toLowerCase()}` }, '🎲 Random'));

  // Stays in the bottom right corner while the page scrolls.
  const go = el('button.btn.success.generate', {
    type: 'button',
    onclick: () => {
      const rules = RULES.filter(r => chosen.has(r));
      const facts = FACT_KINDS.filter(f => chosenFacts.has(f));
      if (rules.includes('distance') && rules.includes('couples')) {
        status.textContent = 'Keep distance and Couples do not go together: a couple always touches at a corner.';
        return;
      }
      if (facts.includes('apart') && !rules.includes('ranks') && !rules.includes('trades')) {
        status.textContent = 'The "Apart" fact needs the Ranks or the Trades rule.';
        return;
      }
      const theme = themeFor(rules);
      go.disabled = true;
      status.textContent = `Building your case… This can take up to ${timeout} seconds.`;
      // Let the page paint before the work starts.
      setTimeout(() => {
        try {
          const seed = Math.floor(Math.random() * 2 ** 31);
          // Tries from the easiest group, the most tries and the step budget from the hardest.
          const tries = { ...DIFFICULTY[range[1]], min: DIFFICULTY[range[0]].min };
          const level = makeLevel(theme, size, seed, rules, facts, { tries, timeLimit: timeout * 1000 });
          const data = encodeData({ t: theme.id, l: encodeLevel(theme, level) });
          location.hash = `#/x/${data}`;
        } catch {
          status.textContent = `No case found in ${timeout} seconds. Try a longer time limit, another difficulty, a bigger board, fewer rules or fewer facts.`;
          go.disabled = false;
        }
      }, 30);
    },
  }, 'Generate');

  return el('section.maker', {},
    el('div.maker-head', {},
      el('h1', {}, '🛠️ Make your own case'),
      el('button.btn', { type: 'button', onclick: importRules }, 'Import from other game')),
    el('p.lede', {}, 'Every case has exactly one solution and can be solved step by step. Each rule and fact you pick is needed to solve it.'),
    el('h2.maker-section', {}, 'Board settings'),
    el('label.maker-size', {}, el('span', {}, 'Board size'), sizeSelect),
    difficultyBox,
    el('label.maker-size.maker-time', {}, el('span', {}, 'Time limit for board generation:'), timeoutInput, el('span', {}, 'seconds')),
    sectionHead('Special rules', randomRules),
    el('div.maker-rules', { role: 'group', 'aria-label': 'Special rules' }, boxes.map(b => b.node)),
    sectionHead('Case facts', randomFacts),
    el('p.hint', {}, 'Each fact you pick shows up at least once in the case. Pick none for a case without facts.'),
    el('div.maker-rules', { role: 'group', 'aria-label': 'Case facts' }, factBoxes.map(b => b.node)),
    go,
    status);
}

// How many of these cases are closed.
const closedCount = (theme, items, saved) => items.filter(([lv]) => isClosed(saved[levelKey(theme.id, lv)])).length;

// The painting of a campaign, like the cover of its box.
const scene = id => el('img.scene', { loading: 'lazy', src: `art/scenes/${id}.webp`, alt: '', width: 640, height: 320, draggable: false });

function renderHome() {
  const saved = savedLevels();
  document.title = 'Alibi Grid';
  app.replaceChildren(
    el('header.hero', {},
      logo('.hero-logo'),
      el('h1', {}, 'Alibi Grid'),
      el('p.lede', {}, 'Logic murder mysteries. Place every suspect. Find the one who was alone with the victim.'),
      el('button.btn', { onclick: showHelp }, 'How to play')),
    el('section.campaigns', {},
      THEMES.map(theme => {
        const levels = CAMPAIGNS.find(c => c.theme === theme.id).levels;
        return el('a.campaign-card', { href: `#/c/${theme.id}`, style: { '--h': theme.hue } },
          scene(theme.id),
          el('span.campaign-icon', { 'aria-hidden': 'true' }, theme.icon),
          el('span.campaign-text', {},
            el('strong', {}, theme.title),
            el('span', {}, theme.tagline),
            themeRules(theme).length ? el('span.rule-tags', {}, themeRules(theme).map(r => el('span.badge', {}, RULE_LABEL[r]))) : null),
          // One progress bar per difficulty group.
          el('span.progress-groups', {}, groupsOf(levels).map(({ g, items }) => {
            const done = closedCount(theme, items, saved);
            return el(`span.progress.d${g}`, {},
              el('small.progress-name', {}, groupLabel(g)),
              el('span.progress-bar', {}, el('span', { style: { width: `${(100 * done) / items.length}%` } })),
              el('small', {}, `${done} / ${items.length}`));
          })));
      }),
      // Opens the screen for player-made cases.
      el('a.campaign-card.custom-card', { href: '#/make', style: { '--h': 35 } },
        scene('custom'),
        el('span.campaign-icon', { 'aria-hidden': 'true' }, '🛠️'),
        el('span.campaign-text', {},
          el('strong', {}, 'Custom level…'),
          el('span', {}, 'Pick special rules and a board size. Get a fresh case.')))),
    el('footer.foot', {}, 'Every case has exactly one solution. No guessing needed.'),
  );
}

// Screen for player-made cases. fromCase: the rules came from the last case.
function renderMaker(fromCase = false) {
  document.title = 'Custom level · Alibi Grid';
  const maker = drawMaker();
  app.replaceChildren(
    el('nav.topbar', {},
      el('a.btn.icon.back', { href: '#/', title: 'Back to all campaigns', 'aria-label': 'Back to all campaigns' }, icon('back')),
      el('a.topbar-title', { href: '#/', title: 'Main page' }, logo('.bar-logo'), 'Alibi Grid')),
    maker);
  if (fromCase) {
    maker.classList.add('flash-in');
    maker.querySelector('.maker-status').textContent = 'The board size, rules and facts of your last case are set. Change them if you like, then press Generate.';
  }
}

// Filters for the extra cases: one difficulty and one board size.
// -1 shows all. Difficulty: an index into DIFFICULTY. Size: the board size.
const sizesOf = items => [...new Set(items.map(([lv]) => lv.size))].sort((a, b) => a - b);
const extraPick = () => getSetting('extraFilter', -1);
// A size this campaign does not have shows all.
const sizePick = items => {
  const s = getSetting('extraSize', -1);
  return sizesOf(items).includes(s) ? s : -1;
};
const fitsDifficulty = (lv, d = extraPick()) => d < 0 || difficultyIndex(lv.tries) === d;
const fitsSize = (lv, s) => s < 0 || lv.size === s;
const shownExtra = (lv, items) => fitsDifficulty(lv) && fitsSize(lv, sizePick(items));
function extraFilter(items) {
  const size = sizePick(items);
  const button = (on, label, pick) => el(`button.chip.filter${on ? '.on' : ''}`, {
    type: 'button', 'aria-pressed': String(on),
    onclick: () => {
      pick();
      const y = window.scrollY;
      void route();
      window.scrollTo(0, y);
    },
  }, label);
  // Each count keeps the other filter.
  const bySize = items.filter(([lv]) => fitsSize(lv, size));
  const byDifficulty = items.filter(([lv]) => fitsDifficulty(lv));
  const level = (d, label) => button(extraPick() === d, `${label} (${bySize.filter(([lv]) => fitsDifficulty(lv, d)).length})`,
    () => setSetting('extraFilter', d));
  const sized = (s, label) => button(size === s, `${label} (${byDifficulty.filter(([lv]) => fitsSize(lv, s)).length})`,
    () => setSetting('extraSize', s));
  return [
    el('div.extra-filter', { role: 'group', 'aria-label': 'Show extra cases of one difficulty' },
      level(-1, 'All'), DIFFICULTY.map((d, k) => level(k, d.name))),
    el('div.size-filter', { role: 'group', 'aria-label': 'Show extra cases of one board size' },
      sized(-1, 'All sizes'), sizesOf(items).map(s => sized(s, `${s} × ${s}`))),
  ];
}

// The special rules of a campaign as a list. '' without rules
// (not null: replaceChildren would show it as the text "null").
function ruleList(theme) {
  const rules = themeRules(theme);
  if (!rules.length) return '';
  const items = rules.map(r => el('li', {}, ruleText(r)));
  if (theme.mix) items.unshift(el('li', {}, 'Each case mixes two or three of these special rules:'));
  return el('ul.rule-list', {}, items);
}

// A campaign case: 'solved' (closed), 'started' (someone placed) or 'new'.
function caseStatus(state) {
  if (isClosed(state)) return 'solved';
  return state?.pos?.some(x => x >= 0) ? 'started' : 'new';
}

// Zoom buttons for the top bar: one column of cases more (smaller) or less (bigger).
// Kept as the width of a card, so a turned phone gets a number of columns that fits.
function caseZoom(groups) {
  const MIN_CARD = 100, MAX_CARD = 620; // px
  const gap = () => Number.parseFloat(getComputedStyle(groups.querySelector('.cases')).columnGap);
  const columns = () => {
    const least = Number.parseFloat(getComputedStyle(groups).getPropertyValue('--card'));
    return Math.max(1, Math.floor((groups.clientWidth + gap()) / (least + gap())));
  };
  const cardWidth = count => Math.floor((groups.clientWidth + gap()) / count - gap());
  const setWidth = px => groups.style.setProperty('--card', `${px}px`);
  const change = step => {
    // The first case in view stays where it is.
    const items = [...groups.querySelectorAll('.case-item')];
    const above = items.filter(e => e.getBoundingClientRect().top < 0).length;
    const first = items[Math.min(above, items.length - 1)];
    const top = first.getBoundingClientRect().top;
    const px = cardWidth(columns() + step);
    setWidth(px);
    setSetting('cardWidth', px);
    update();
    window.scrollBy(0, first.getBoundingClientRect().top - top);
  };
  const button = (title, plus, step) => el('button', { type: 'button', title, 'aria-label': title, onclick: () => change(step) }, zoomIcon(plus));
  const zoomOut = button('Smaller cases', false, 1), zoomIn = button('Bigger cases', true, -1);
  function update() {
    const now = columns();
    zoomOut.disabled = cardWidth(now + 1) < MIN_CARD;
    zoomIn.disabled = now === 1 || cardWidth(now - 1) > MAX_CARD;
  }
  const kept = getSetting('cardWidth', null);
  if (kept) setWidth(kept);
  new ResizeObserver(update).observe(groups); // also calls it once at the start
  return el('div.case-zoom', { role: 'group', 'aria-label': 'Size of the cases' }, zoomOut, zoomIn);
}

function renderCampaign(theme) {
  const saved = savedLevels();
  const campaign = CAMPAIGNS.find(c => c.theme === theme.id);
  document.title = `${theme.title} · Alibi Grid`;
  // Cases grouped by difficulty: Beginner, Medium, Hard, Expert.
  // Each group folds open and shut. Folded groups are remembered per campaign.
  const groups = el('div.case-groups', {}, groupsOf(campaign.levels).map(({ g, items }) => el('details.case-group', {
    open: !getSetting('foldedGroups', {})[theme.id]?.includes(g),
    ontoggle: e => {
      const all = getSetting('foldedGroups', {});
      const mine = new Set(all[theme.id] || []);
      e.target.open ? mine.delete(g) : mine.add(g);
      setSetting('foldedGroups', { ...all, [theme.id]: [...mine] });
    },
  },
    el('summary.case-group-head', {},
      el('h2', {}, groupTitle(g)),
      el('span.case-group-info', {},
        `${closedCount(theme, items, saved)} / ${items.length} solved`)),
    // Extra cases have every difficulty and size: buttons show only one.
    g === 'extra' ? extraFilter(items) : '',
    el('ol.cases', {}, items.filter(([lv]) => g !== 'extra' || shownExtra(lv, items)).map(([lv, i]) => {
      const state = saved[levelKey(theme.id, lv)];
      const status = caseStatus(state);
      // A box in the corner closes (or opens) a case by hand. It sits next to the
      // card's link, not in it, so a tick does not open the case.
      const closeBox = el('input.case-close', {
        type: 'checkbox', checked: status === 'solved',
        title: status === 'solved' ? 'Closed. Untick to open it again.' : 'Tick to close this case',
        'aria-label': `Case ${items.findIndex(([, j]) => j === i) + 1} closed`,
        onchange: e => {
          // Tick: closed. Untick: open again, and the board is no longer locked.
          const old = loadLevel(levelKey(theme.id, lv)) || {};
          saveLevel(levelKey(theme.id, lv), { ...old, closed: e.target.checked, solved: e.target.checked && !!old.solved });
          const y = window.scrollY;
          renderCampaign(theme);
          window.scrollTo(0, y);
        },
      });
      return el('li.case-item', { style: { '--h': theme.hue } }, closeBox, el(`a.case-card.${status}`, { href: `#/c/${theme.id}/${i}`, style: { '--h': theme.hue } },
        caseThumb(theme, lv),
        el('span.case-num', {}, `Case ${items.findIndex(([, j]) => j === i) + 1}`),
        el('span.case-size', {}, `${lv.size} × ${lv.size} `, difficultyBadge(lv.tries, { hard: lv.hard, hardest: lv.hardest, steps: lv.steps })),
        el('span.case-victim', {}, `Victim: ${lv.people[lv.victim]}`),
        theme.mix ? el('span.case-victim', {}, lv.rules.map(r => RULE_LABEL[r]).join(' · ')) : null,
        status === 'started' ? el('span.case-status', {}, 'In progress') : null,
        // Solved cases get a big green tick over the whole card.
        status === 'solved' ? caseTick() : null));
    })))));
  app.replaceChildren(
    el('nav.topbar', {},
      el('a.btn.icon.back', { href: '#/', title: 'Back to all campaigns', 'aria-label': 'Back to all campaigns' }, icon('back')),
      el('a.topbar-title', { href: '#/', title: 'Main page' }, logo('.bar-logo'), 'Alibi Grid'),
      caseZoom(groups)),
    el('header.campaign-head', { style: { '--h': theme.hue } },
      scene(theme.id),
      el('span.campaign-icon.big', { 'aria-hidden': 'true' }, theme.icon),
      el('div', {}, el('h1', {}, theme.title), el('p.lede', {}, theme.tagline))),
    ruleList(theme),
    groups,
  );
}

// A shared board comes as ?b=<data>. Ask before it replaces the player's progress
// (key: where that progress is saved). Then drop ?b= from the address (hash).
// Returns the board to use, or null.
async function sharedBoard(query, key, hash) {
  const shared = decodeData(new URLSearchParams(query).get('b') || '');
  if (!shared || !Array.isArray(shared.pos)) return null;
  const mine = loadLevel(key);
  const busy = mine && (mine.pos?.some(x => x >= 0) || mine.marks?.length || Object.keys(mine.notes || {}).length);
  const use = !busy || await showDialog({
    title: 'Open shared board?',
    body: el('p', {}, 'This link holds a board for this case. It replaces your board here.'),
    buttons: [{ label: 'Keep mine', value: false }, { label: 'Use shared board', value: true, primary: true }],
  });
  history.replaceState(null, '', hash);
  return use ? { ...shared, solved: false } : null;
}

async function route() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'x') {
    const data = decodeData(parts[1] || '');
    const theme = data && themeById(data.t);
    if (theme && data.l) {
      const id = hashText(parts[1]);
      const use = await sharedBoard(query, `x:${id}`, `#/x/${parts[1]}`);
      return renderGame(app, theme, { theme: theme.id, levels: [data.l] }, 0, use, { id, data: parts[1] });
    }
  }
  if (parts[0] === 'c') {
    const theme = themeById(parts[1]);
    const campaign = CAMPAIGNS.find(c => c.theme === parts[1]);
    if (theme && campaign) {
      const i = Number(parts[2]);
      if (parts.length > 2 && campaign.levels[i]) {
        const use = await sharedBoard(query, levelKey(theme.id, campaign.levels[i]), `#/c/${theme.id}/${i}`);
        return renderGame(app, theme, campaign, i, use);
      }
      return renderCampaign(theme);
    }
  }
  if (parts[0] === 'make') return renderMaker(new URLSearchParams(query).get('from') === 'case');
  renderHome();
}

window.addEventListener('hashchange', route);
await route();
