// Default size: the board is as big as fits, with the tools still on screen.
// Max mode: only the title, the board, the tools, Submit and Clues fill the window.

import { test, expect } from './fixtures.js';
import { caseLink, seedStorage } from './helpers.js';
import { CAMPAIGNS } from '../../js/levels.js';

const LINK = caseLink('../fixtures/manor-medium-3.json', 'manor');
const max = page => page.getByRole('button', { name: 'Maximize board' });
const normal = page => page.getByRole('button', { name: 'Normal size' });
const width = async page => (await page.locator('.board-frame').last().boundingBox()).width;

async function expectToolsVisible(page) {
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('.segmented')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const [name, w, h] of [['desktop', 1280, 720], ['big desktop', 1920, 1080], ['phone', 390, 800], ['e-reader', 1072, 1448]]) {
  test(`the tools stay on screen: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(LINK);
    await expectToolsVisible(page);
    const { side, head, frame, button, tools, row, title, fab } = await page.evaluate(() => {
      const box = q => document.querySelector(q).getBoundingClientRect().toJSON();
      return { side: box('.board-side'), head: box('.board-head'), frame: box('.board-frame'), button: box('.zoom-max'),
        tools: box('.segmented'), row: box('.tools'), title: box('.case-campaign + h1'), fab: document.querySelector('.clues-fab').offsetHeight };
    });
    // The board uses all the space: its full width, or down to the bottom edge
    // (landscape) or to the tools (portrait).
    const landscape = w > h;
    const end = landscape ? h - 8 : row.top - 14;
    const above = head.top - side.top, below = end - frame.bottom;
    expect(frame.width > side.width - 4 || below < 4).toBe(true);
    // Landscape: the title is in the top bar and the tools are on the right, so the board starts right below the bar.
    if (landscape) {
      expect(side.top).toBeLessThan(90);
      expect(tools.left).toBeGreaterThan(side.right);
      expect(title.bottom).toBeLessThan(side.top);
    } else expect(Math.abs(tools.bottom - (h - fab - 24))).toBeLessThan(4);
    // It stands in the middle.
    expect(Math.abs((frame.left - side.left) - (side.right - frame.right))).toBeLessThan(2);
    expect(Math.abs(below - above)).toBeLessThan(4);
    // The button is at the top right corner of the board.
    expect(Math.abs(button.right - frame.right)).toBeLessThan(2);
    expect(frame.top - button.bottom).toBeLessThan(12);
    // The Clues button does not cover the tools.
    if (fab) expect(tools.bottom).toBeLessThanOrEqual((await page.locator('.clues-fab').boundingBox()).y);
  });
}

test('another size is kept; Reset in the options brings the default back', async ({ page }) => {
  await page.goto(LINK);
  const full = await width(page);
  await page.getByRole('button', { name: 'Smaller board' }).click();
  const small = await width(page);
  expect(small).toBeLessThan(full);
  await page.reload();
  expect(await width(page)).toBeCloseTo(small, 0);
  await page.getByRole('button', { name: '↺ Reset' }).click();
  expect(await width(page)).toBeCloseTo(full, 0);
  // It follows the window.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 1000, height: 600 });
  await expect.poll(() => width(page)).toBeLessThan(full);
  await expectToolsVisible(page);
});

const box = (page, q) => page.locator(q).boundingBox();

// Everything is on screen, nothing overlaps, and the board is in the middle.
async function expectMaxMode(page) {
  const { width: w, height: h } = page.viewportSize();
  const frame = await box(page, '.max-scroll .board-frame'), button = await box(page, '.max-on .zoom-max');
  const hint = await box(page, '.case-hint'), zoom = await box(page, '.max-on .zoom-box'), title = await box(page, '.case-head h1');
  const tools = await box(page, '.segmented'), undo = await box(page, '.action-row'), submit = await box(page, '.tools .submit'), fab = await box(page, '.clues-fab');
  const parts = [title, hint, frame, zoom, button, undo, tools, submit, fab];
  parts.forEach((a, k) => {
    expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(w);
    expect(a.y + a.height).toBeLessThanOrEqual(h);
    for (const b of parts.slice(k + 1)) {
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
  });
  const view = await box(page, '.max-scroll');
  expect(Math.abs(frame.x + frame.width / 2 - view.x - view.width / 2)).toBeLessThan(2);
  expect(Math.abs(frame.y + frame.height / 2 - view.y - view.height / 2)).toBeLessThan(2);
  if (w / h >= 4 / 3) {
    // Landscape: full height, everything else on the right.
    expect(frame.height).toBeGreaterThan(h - 24);
    for (const part of [title, zoom, tools, submit, fab]) expect(part.x).toBeGreaterThanOrEqual(view.x + view.width);
  } else expect(tools.y).toBeGreaterThan(frame.y + frame.height);
  expect(button.x + button.width).toBeGreaterThan(w - 12);
  expect(button.x - zoom.x - zoom.width).toBeLessThan(12); // zoom buttons right next to it
  expect(await page.locator('.max-scroll').evaluate(e => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)).toBe(true);
}

for (const [name, w, h] of [['desktop', 1280, 720], ['phone', 390, 800], ['small phone', 360, 640], ['phone on its side', 800, 390], ['e-reader', 1072, 1448]]) {
  test(`max mode: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(LINK);
    const before = await width(page);
    await max(page).click();
    await expectMaxMode(page);
    // Undo, Redo and Get hints share one row.
    const [undo, redo, hints] = await page.locator('.action-row .btn').evaluateAll(all => all.map(e => e.getBoundingClientRect().toJSON()));
    expect(undo.right).toBeLessThan(redo.left);
    expect(redo.right).toBeLessThan(hints.left);
    expect(hints.top).toBeCloseTo(undo.top, 0);
    // Its edges line up with the tool switch below.
    const tools = await box(page, '.segmented');
    expect(undo.left).toBeCloseTo(tools.x, 0);
    expect(hints.right).toBeCloseTo(tools.x + tools.width, 0);
    expect(hints.right).toBeLessThanOrEqual(w);
    await page.locator('.tools .get-hints').click();
    await expect(page.locator('#dialog')).toContainText('Hints');
    await page.keyboard.press('Escape'); // closes only the dialog
    await expect(normal(page)).toBeVisible();
    // The clues show only in landscape.
    await expect(page.locator('.side')).toBeVisible({ visible: w / h >= 4 / 3 });
    for (const q of ['.tool-help', '.options', '.room-legend']) await expect(page.locator(q).first()).toBeHidden();
    await normal(page).click();
    expect(await width(page)).toBeCloseTo(before, 0);
  });
}

test('max mode: rules, notes, Escape, and a new window size', async ({ page }) => {
  await page.goto(LINK);
  await max(page).click();
  await page.locator('.clues-fab').click();
  await page.keyboard.press('Escape'); // closes only the dialog
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(normal(page)).toBeVisible();
  await page.locator('.clues-fab').click();
  await page.locator('#dialog .person-head').first().click();
  await page.waitForTimeout(450);
  const cell = page.locator('button.cell[data-i="5"]');
  await cell.click();
  await expect(cell.locator('.mini')).toHaveCount(1);
  await page.setViewportSize({ width: 600, height: 500 });
  await expect.poll(async () => (await box(page, '.board-frame')).width).toBeLessThan(400);
  await expectMaxMode(page);
  await page.keyboard.press('Escape');
  await expect(max(page)).toBeVisible();
});

test('max mode: zoom in scrolls the board in its own area; a move keeps the place', async ({ page }) => {
  await page.goto(LINK);
  await max(page).click();
  const fit = await width(page);
  const bigger = page.getByRole('button', { name: 'Bigger board' }), smaller = page.getByRole('button', { name: 'Smaller board' });
  for (let k = 0; k < 4; k++) await bigger.click();
  expect(await width(page) / fit).toBeCloseTo(1.75, 1);
  const top = () => page.locator('.max-scroll').evaluate(e => e.scrollTop);
  const at = await top();
  expect(at).toBeGreaterThan(20);
  await page.getByRole('button', { name: '✕ Cross out' }).click(); // draws the page again
  expect(await top()).toBe(at);
  await expect(page.locator('.tools .submit')).toBeInViewport({ ratio: 1 });
  while (await bigger.isEnabled()) await bigger.click();
  while (await smaller.isEnabled()) await smaller.click();
  expect(await width(page) / fit).toBeCloseTo(0.5, 1);
  // The normal view keeps its own size, and max mode starts with the whole board again.
  await normal(page).click();
  await max(page).click();
  expect(await width(page)).toBeCloseTo(fit, 0);
});

test('the campaign name opens the campaign screen, in max mode too', async ({ page }) => {
  await page.goto('/index.html#/c/manor/0');
  const name = page.locator('.case-campaign a');
  await name.click();
  await expect(page).toHaveURL(/#\/c\/manor$/);
  await expect(page.locator('.board-frame')).toHaveCount(0);
  await page.goto(LINK); // a player-made case
  await expect(page.locator('.case-campaign')).toHaveText('Blackwood Manor · made by you');
  await max(page).click();
  await name.click();
  await expect(page).toHaveURL(/#\/c\/manor$/);
  await expect(page.locator('.game')).toHaveCount(0);
});

for (const [name, w, h] of [['desktop', 1280, 720], ['phone', 390, 800], ['e-reader', 1072, 1448]]) {
  test(`max mode: big rules dialog in two columns, all on screen: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(LINK);
    await max(page).click();
    await page.locator('.clues-fab').click();
    const dlg = page.locator('#dialog');
    const b = await dlg.boundingBox();
    expect(b.width).toBeCloseTo(w * 0.9, 0);
    expect(b.height).toBeCloseTo(h * 0.9, 0);
    const lefts = await dlg.locator('li.person').evaluateAll(all => all.map(e => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(2);
    expect(await dlg.evaluate(e => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)).toBe(true);
    // Other dialogs keep their size.
    await dlg.locator('.dialog-x').click();
    await expect(dlg).not.toHaveClass(/clues-big/);
  });
}

test('Undo, Redo and Get hints are above the tools (not in the top bar), in max mode too', async ({ page }) => {
  await page.goto(LINK);
  const cell = page.locator('button.cell[data-i="5"]');
  await expect(page.locator('.topbar').getByRole('button', { name: /Undo|Redo|Get hints/ })).toHaveCount(0);
  const undo = page.locator('.tools').getByRole('button', { name: 'Undo' }), redo = page.locator('.tools').getByRole('button', { name: 'Redo' });
  for (const big of [false, true]) {
    if (big) await max(page).click();
    expect((await undo.boundingBox()).y).toBeLessThan((await box(page, '.segmented')).y);
    await page.getByRole('button', { name: '✕ Cross out' }).click();
    await cell.click();
    await expect(cell.locator('.mark')).toHaveCount(1);
    await undo.click();
    await expect(cell.locator('.mark')).toHaveCount(0);
    await redo.click();
    await expect(cell.locator('.mark')).toHaveCount(1);
    await undo.click();
  }
});

test('the hint always shows, in max mode the story when there is space', async ({ page }) => {
  await page.goto(LINK);
  await expect(page.locator('.case-hint')).toBeVisible();
  await max(page).click();
  await expect(page.locator('.case-hint')).toHaveText('Use the clues to work out where each person was and who murdered Victor.');
  await expect(page.locator('.story')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 560 }); // here the story would make the board smaller
  await expect(page.locator('.story')).toBeHidden();
  await expect(page.locator('.case-hint')).toBeInViewport({ ratio: 1 });
  await expectMaxMode(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.story')).toBeVisible();
});

test('max mode: submit a full board', async ({ page }) => {
  await page.goto(caseLink('../fixtures/manor-medium-3.json', 'manor', { pos: [5, 6, 14, 19, 27, 34] }));
  await max(page).click();
  expect(await page.locator('.topbar').evaluate(e => e.inert)).toBe(true); // the hidden top bar is off
  await page.locator('.tools .submit').click();
  await expect(page.locator('#dialog')).toBeVisible();
});

test('max mode in split view shows one board; another case starts in the normal view', async ({ page }) => {
  await page.goto(LINK);
  await page.getByText('Show separate board for placing').click();
  await max(page).last().click();
  await expect(page.locator('.board-frame.view-only')).toBeHidden();
  await expectMaxMode(page);
  await page.evaluate(() => { location.hash = '#/c/manor/0'; });
  await expect(page.locator('.case-campaign')).not.toContainText('made by you');
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.case-campaign')).not.toContainText('made by you');
  await expect(page.locator('.game.maxed')).toHaveCount(0);
});

test('turning the device moves the title between the top bar and the page', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 390 });
  await page.goto(LINK);
  const title = page.locator('.case-campaign + h1');
  await expect(page.locator('.topbar').locator(title)).toHaveCount(1);
  expect((await page.locator('.topbar').boundingBox()).height).toBeLessThan(66);
  expect(await title.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true); // nothing is cut off
  await expect(page.locator('.topbar-title')).toHaveText('Alibi Grid');
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('.case-head').locator(title)).toHaveCount(1);
  await expect(page.locator('.topbar').locator(title)).toHaveCount(0);
});

test('landscape: the longest title fits next to the buttons, and their texts show from 900 px', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 390 });
  await page.goto('/index.html#/c/manor/168');
  const title = page.locator('.bar-case h1');
  for (const [width, texts] of [[800, 0], [899, 0], [900, 3], [1000, 3], [1120, 3], [1121, 3]]) {
    await page.setViewportSize({ width, height: 390 });
    await expect(page.locator('.topbar .btn-text:visible')).toHaveCount(texts);
    expect(await title.evaluate(e => e.scrollWidth <= e.clientWidth), `${width} px`).toBe(true);
  }
});

for (const size of [{ width: 863, height: 360 }, { width: 915, height: 412 }]) {
  test.describe(`Pixel 7 on its side, ${size.width} × ${size.height}`, () => {
    test.use({ viewport: size, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });

    test('the whole board is on screen, also a big one', async ({ page }) => {
      for (const theme of ['manor', 'reef']) {
        const levels = CAMPAIGNS.find(c => c.theme === theme).levels;
        for (const n of [4, 8, 12]) {
          await page.goto(`/index.html#/c/${theme}/${levels.findIndex(l => l.size === n)}`);
          await expect(page.locator('.board-frame')).toHaveAttribute('data-zoom', 'zoom');
          await expect(page.locator('.bar-case h1 small')).toContainText(`${n} × ${n}`);
          const { bottom, scrollY, wide } = await page.evaluate(() => ({ bottom: document.querySelector('.board-frame').getBoundingClientRect().bottom,
            scrollY: window.scrollY, wide: document.documentElement.scrollWidth }));
          expect(scrollY).toBe(0);
          expect(bottom).toBeLessThanOrEqual(size.height);
          expect(bottom).toBeGreaterThan(size.height - 12); // and as big as possible
          expect(wide).toBe(size.width);
        }
      }
    });
  });
}

test('split view: both boards and the tools are on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto(LINK);
  await page.getByText('Show separate board for placing').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.board-frame')).toHaveCount(2);
  await expectToolsVisible(page);
});

test('phone on its side: the board is on top, the rules are behind the button', async ({ page }) => {
  await seedStorage(page, { settings: { embedClues: false } });
  await page.setViewportSize({ width: 800, height: 390 });
  await page.goto(LINK);
  await expect(page.locator('.side')).toBeHidden();
  await expect(page.locator('.clues-fab')).toBeInViewport();
  await expect(page.locator('.board-frame')).toBeInViewport();
});
