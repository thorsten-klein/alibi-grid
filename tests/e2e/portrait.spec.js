// Portrait screens: a floating button opens the clues in a dialog.
// "Embed in screen" is off here (see embed-clues.spec.js for on).

import { test, expect } from './fixtures.js';
import { caseLink, seedStorage } from './helpers.js';

const LINK = caseLink('../fixtures/manor-medium-3.json', 'manor');
const fab = page => page.locator('.clues-fab');
const dialog = page => page.locator('#dialog');
const card = (page, k = 0) => dialog(page).locator('li.person').nth(k);
const mid = b => [b.x + b.width / 2, b.y + b.height / 2];

test.beforeEach(({ page }) => seedStorage(page, { settings: { embedClues: false } }));

test.describe('portrait', () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test.beforeEach(async ({ page }) => {
    await page.goto(LINK);
    await expect(fab(page)).toBeInViewport();
  });

  test('the rules are in a dialog, not above the board', async ({ page }) => {
    await expect(page.locator('.side')).toBeHidden();
    await expect(page.locator('.board-frame')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await fab(page).click();
    await expect(dialog(page).locator('li.person')).toHaveCount(6);
    // It opens again at the same place, and × stays in view.
    await dialog(page).evaluate(d => { d.scrollTop = 150; });
    await page.waitForTimeout(100);
    await expect(dialog(page).locator('.dialog-x')).toBeInViewport({ ratio: 1 });
    await dialog(page).locator('.dialog-x').click();
    await expect(dialog(page)).toBeHidden();
    await fab(page).click();
    expect(await dialog(page).evaluate(d => d.scrollTop)).toBe(150);
  });

  test('a tap on a person selects them; the next tap on a cell notes them', async ({ page }) => {
    await fab(page).click();
    await card(page).locator('.person-head').click();
    await expect(dialog(page)).toBeHidden();
    await page.waitForTimeout(450);
    const free = page.locator('button.cell[data-i="5"]');
    await free.click();
    await expect(free.locator('.mini')).toHaveCount(1);
  });

  test('a double tap does not write on the board', async ({ page }) => {
    await fab(page).click();
    await card(page, 2).locator('.person-head').dblclick();
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator('.board .mini, .note-cell .mini')).toHaveCount(0);
  });

  test('keyboard and clue links close the dialog too', async ({ page }) => {
    await fab(page).click();
    await card(page).locator('.person-head').press('Tab');
    await expect(dialog(page)).toBeVisible();
    await card(page).locator('.person-head').press('Enter');
    await expect(dialog(page)).toBeHidden();
    await fab(page).click();
    await dialog(page).locator('.person .ref').first().click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.locator('button.cell.hl').first()).toBeVisible();
  });

  test('the magnifier opens the board of that person', async ({ page }) => {
    await fab(page).click();
    await card(page).locator('.person-zoom').click();
    await expect(dialog(page).locator('.person-board-wrap')).toBeVisible();
    await expect(dialog(page)).not.toHaveClass(/clues-dialog/);
  });

  test('drag a person out of the dialog onto the board', async ({ page }) => {
    const cell = page.locator('button.cell[data-i="5"]');
    const target = mid(await cell.boundingBox());
    await fab(page).click();
    await page.mouse.move(...mid(await card(page).locator('.token').first().boundingBox()));
    await page.mouse.down();
    await page.mouse.move(200, 300, { steps: 4 });
    await expect(dialog(page)).toBeHidden();
    await page.mouse.move(...target, { steps: 4 });
    await page.mouse.up();
    await expect(cell.locator('.mini')).toHaveCount(1);
    await expect(page.locator('.flash.show')).toBeInViewport();
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });

  test('drag a person out of the dialog with a finger', async ({ page }) => {
    await page.goto(LINK);
    const cell = page.locator('button.cell[data-i="5"]');
    const [tx, ty] = mid(await cell.boundingBox());
    await fab(page).tap();
    const [x, y] = mid(await card(page).locator('.token').first().boundingBox());
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.length ? [{ x: at[0], y: at[1] }] : [] });
    await touch('touchStart', x, y);
    for (let k = 1; k <= 8; k++) await touch('touchMove', x + (tx - x) * k / 8, y + (ty - y) * k / 8);
    await expect(dialog(page)).toBeHidden();
    await touch('touchEnd');
    await expect(cell.locator('.mini')).toHaveCount(1);
  });
});

test('big portrait screen: also the button', async ({ page }) => {
  await page.setViewportSize({ width: 1072, height: 1448 });
  await page.goto(LINK);
  await expect(fab(page)).toBeInViewport();
  await expect(page.locator('.side')).toBeHidden();
  // The board uses the width of the screen.
  expect((await page.locator('.board').first().boundingBox()).width).toBeGreaterThan(750);
});

test('landscape: rules next to the board; only the button when they do not fit', async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 1400 });
  await page.goto(LINK);
  await expect(page.locator('.side')).toBeVisible();
  await expect(fab(page)).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(fab(page)).toBeInViewport();
  await expect(page.locator('.side')).toBeHidden(); // only in the dialog now
  await fab(page).click();
  await expect(dialog(page).locator('.facts-box')).toBeVisible();
  expect(await dialog(page).evaluate(d => d.scrollHeight <= d.clientHeight)).toBe(true); // all rules at once
});

test('small phone: the hint stays, the story makes room for the board', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(LINK);
  await expect(page.locator('.case-hint')).toBeVisible();
  await expect(page.locator('.story')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 1000 });
  await expect(page.locator('.story')).toBeVisible();
});

test('phone on its side: the rules get smaller to fit; a tap on plain text keeps the dialog open', async ({ page }) => {
  await page.setViewportSize({ width: 863, height: 360 });
  await page.goto(LINK);
  await fab(page).click();
  const zoom = await dialog(page).locator('.clues-view').evaluate(e => Number(e.style.zoom));
  expect(zoom).toBeLessThan(0.95);
  expect(zoom).toBeGreaterThanOrEqual(0.7);
  await dialog(page).getByRole('heading', { name: 'People' }).click();
  await expect(dialog(page)).toBeVisible();
});

test('phone: the second row of the top bar is on the right', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(LINK);
  const at = q => page.locator(q).first().evaluate(e => e.getBoundingClientRect().toJSON());
  const full = await at('.topbar .fs'), submit = await at('.topbar .submit');
  expect(submit.top).toBeGreaterThanOrEqual(full.bottom);
  expect(submit.right).toBeCloseTo(full.right, 0);
  // Its buttons have text, and all fit in one row.
  const texts = page.locator('.topbar .btn-text');
  await expect(texts).toHaveText(['Share', 'Help', 'Reset …']);
  for (const text of await texts.all()) await expect(text).toBeVisible();
  expect((await at('.topbar .btn:has(.btn-text)')).top).toBeCloseTo(submit.top, 0);
});
