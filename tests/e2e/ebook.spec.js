// E-book readers: no animations, no big soft shadows, and pictures drawn only near the screen.

import { test, expect } from './fixtures.js';

const READER = 'Mozilla/5.0 (Linux) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 PocketBook/635';
const FIRE = 'Mozilla/5.0 (Linux; Android 11; Kindle Fire) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Elements that move or would move on a change.
const moving = page => page.evaluate(() => [...document.querySelectorAll('body *')].filter(e =>
  [null, '::before', '::after'].some(part => {
    const s = getComputedStyle(e, part);
    return s.animationName !== 'none' || Number.parseFloat(s.transitionDuration) > 0;
  })).length);

// Different pictures of the page within about 2 seconds (1 = nothing moves).
async function pictures(page) {
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    seen.add((await page.screenshot({ animations: 'allow' })).toString('base64'));
    await page.waitForTimeout(300);
  }
  return seen.size;
}

const shadow = (page, selector) => page.locator(selector).first().evaluate(e => getComputedStyle(e).boxShadow);

test.describe('e-book reader', () => {
  test.use({ userAgent: READER });

  test('nothing moves on the home screen', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.hero-logo')).toHaveCSS('filter', 'none');
    expect(await moving(page)).toBe(0);
    expect(await pictures(page)).toBe(1);
    await page.locator('.campaign-card').first().hover();
    expect(await shadow(page, '.campaign-card')).toBe('none');
    await expect(page.locator('.campaign-card').first()).toHaveCSS('transform', 'none');
  });

  test('nothing moves in a case and in the case maker', async ({ page }) => {
    await page.goto('/index.html#/c/manor/0');
    await expect(page.locator('.board-frame').first()).toBeVisible();
    expect(await moving(page)).toBe(0);
    expect(await shadow(page, '.zoom-box button')).toBe('none');
    expect(await shadow(page, '#dialog')).toBe('none');
    await page.getByRole('button', { name: 'Help' }).click();
    expect(await page.locator('#dialog').evaluate(e => getComputedStyle(e, '::backdrop').backdropFilter)).toBe('none');
    await page.keyboard.press('Escape');
    await page.goto('/index.html#/make');
    await expect(page.locator('.btn.generate')).toBeVisible();
    expect(await moving(page)).toBe(0);
    expect(await shadow(page, '.btn.generate')).toBe('none');
  });
});

test('a campaign draws its pictures only near the screen, with our own icons', async ({ page }) => {
  await page.goto('/index.html#/c/manor');
  const thumbs = page.locator('.case-thumb');
  await expect(thumbs.first().locator('image').first()).toBeAttached();
  await expect(thumbs.last().locator('*')).toHaveCount(0);
  await thumbs.last().scrollIntoViewIfNeeded();
  await expect(thumbs.last().locator('.thumb-frame')).toBeAttached();
  await expect(page.locator('.campaign-icon .emoji-icon')).toHaveAttribute('src', /^art\/icons\/[\da-f-]+\.webp$/);
  await expect(page.locator('#app')).not.toContainText(/\p{Emoji_Presentation}/u);
});

test.describe('Kindle Fire tablet', () => {
  test.use({ userAgent: FIRE });

  test('keeps the animations', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.hero-logo')).toBeVisible();
    expect(await moving(page)).toBeGreaterThan(0);
  });
});

test('other browsers keep the animations', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('.hero-logo')).toBeVisible();
  expect(await moving(page)).toBeGreaterThan(0);
  expect(await pictures(page)).toBeGreaterThan(1);
});
