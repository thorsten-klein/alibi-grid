// "Embed in screen" in the clues dialog: the clues stay on screen, and so does the Clues button.
// It is on by default.

import { test, expect } from './fixtures.js';
import { caseLink, seedStorage } from './helpers.js';

const LINK = caseLink('../fixtures/manor-medium-3.json', 'manor');
const fab = page => page.locator('.clues-fab');
const side = page => page.locator('.side');
const embed = page => page.locator('#dialog').getByRole('switch', { name: 'Embed in screen' });
const box = (page, q) => page.locator(q).first().boundingBox();

// Start with it off.
async function open(page, width, height) {
  await seedStorage(page, { settings: { embedClues: false } });
  await page.setViewportSize({ width, height });
  await page.goto(LINK);
  await expect(side(page)).toBeHidden();
}

async function toggleEmbed(page) {
  await fab(page).click();
  await embed(page).click();
  await expect(page.locator('#dialog')).toBeHidden();
}

for (const [name, w, h] of [['landscape', 1280, 600], ['portrait', 390, 800]]) {
  test(`on by default: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(LINK);
    await expect(side(page)).toBeVisible();
    await fab(page).click();
    await expect(embed(page)).toBeChecked();
  });
}

test('the board can still get bigger than the window is high', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto(LINK);
  const before = await box(page, '.board-frame');
  const bigger = page.getByRole('button', { name: 'Bigger board' });
  for (let k = 0; k < 3; k++) await bigger.click();
  const board = await box(page, '.board-frame'), clues = await box(page, '.side');
  expect(board.width).toBeGreaterThan(before.width * 1.2);
  expect(board.width).toBeGreaterThan(600);
  expect(clues.x).toBeGreaterThanOrEqual(board.x + board.width);
  expect(clues.width).toBeGreaterThanOrEqual(300);
});

for (const [name, w, h] of [['desktop', 1280, 600], ['phone on its side', 800, 390]]) {
  test(`landscape: the clues are next to the board: ${name}`, async ({ page }) => {
    await open(page, w, h);
    await fab(page).click();
    await expect(embed(page)).not.toBeChecked();
    // The slider is next to the heading.
    const head = await box(page, '#dialog h2'), slider = await embed(page).boundingBox();
    expect(slider.x).toBeGreaterThanOrEqual(head.x + head.width);
    expect(slider.y).toBeLessThan(head.y + head.height);
    await embed(page).click();
    await expect(side(page)).toBeVisible();
    await expect(fab(page)).toBeInViewport();
    const board = await box(page, '.board-frame'), clues = await box(page, '.side');
    expect(clues.x).toBeGreaterThanOrEqual(board.x + board.width);
    expect(clues.height).toBeGreaterThanOrEqual(150);
    // It is kept after a reload.
    await page.reload();
    await expect(side(page)).toBeVisible();
    // Off again.
    await fab(page).click();
    await expect(embed(page)).toBeChecked();
    await embed(page).click();
    await expect(side(page)).toBeHidden();
    await expect(fab(page)).toBeInViewport();
  });
}

test('the clues get the free width; the board keeps its size', async ({ page }) => {
  await open(page, 1280, 600);
  for (const max of [false, true]) {
    if (max) await page.getByRole('button', { name: 'Maximize board' }).click();
    const before = await box(page, '.board-frame');
    await toggleEmbed(page);
    const board = await box(page, '.board-frame'), clues = await box(page, '.side');
    expect(Math.abs(board.width - before.width)).toBeLessThan(2);
    expect(clues.width).toBeGreaterThan(560);
    // The people are in two columns.
    const lefts = await side(page).locator('li.person').evaluateAll(all => all.map(e => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(lefts).size).toBe(2);
    await toggleEmbed(page); // off again
  }
});

test('the clues keep their scroll place when a person is picked', async ({ page }) => {
  await open(page, 1000, 600);
  await toggleEmbed(page);
  const last = side(page).locator('li.person').last();
  await last.scrollIntoViewIfNeeded();
  const top = await side(page).evaluate(e => e.scrollTop);
  expect(top).toBeGreaterThan(0);
  await last.locator('.person-head').press('Enter'); // draws the page again
  await expect(last).toHaveClass(/sel/);
  expect(await side(page).evaluate(e => e.scrollTop)).toBeGreaterThanOrEqual(top);
});

test('portrait: the clues are below the tools', async ({ page }) => {
  await open(page, 390, 800);
  await toggleEmbed(page);
  await expect(side(page)).toBeVisible();
  await expect(fab(page)).toBeInViewport();
  const tools = await box(page, '.tools'), clues = await box(page, '.side'), more = await box(page, '.more');
  expect(clues.y).toBeGreaterThanOrEqual(tools.y + tools.height);
  expect(more.y).toBeGreaterThanOrEqual(clues.y + clues.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('max mode: the clues are between the title and the tools; not in portrait', async ({ page }) => {
  await open(page, 1280, 600);
  await page.getByRole('button', { name: 'Maximize board' }).click();
  await toggleEmbed(page);
  await expect(side(page)).toBeVisible();
  const head = await box(page, '.case-head'), clues = await box(page, '.side'), tools = await box(page, '.tools');
  expect(clues.y).toBeGreaterThanOrEqual(head.y + head.height);
  expect(clues.y + clues.height).toBeLessThanOrEqual(tools.y);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(side(page)).toBeHidden();
  await fab(page).click();
  await expect(page.locator('#dialog .embed-clues')).toBeHidden();
});

test('Reset in the options turns it on again', async ({ page }) => {
  await open(page, 1280, 600);
  await page.getByRole('button', { name: '↺ Reset' }).click();
  await expect(side(page)).toBeVisible();
});
