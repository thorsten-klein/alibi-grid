// Our own icons: every emoji in the code has a picture, and texts split at them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ICON_ART, iconKey, splitIcons } from '../../js/icons.js';

test('every emoji in the code has a picture', () => {
  const missing = new Set();
  for (const file of ['main', 'ui', 'game', 'themes', 'rules', 'hints', 'generator']) {
    const code = readFileSync(new URL(`../../js/${file}.js`, import.meta.url), 'utf8');
    for (const { text } of splitIcons(code)) for (const [sign] of (text || '').matchAll(/\p{Extended_Pictographic}/gu)) missing.add(sign);
  }
  assert.deepEqual([...missing], []);
});

test('splitIcons cuts a text into words and icons', () => {
  assert.deepEqual(splitIcons('no icon'), [{ text: 'no icon' }]);
  assert.deepEqual(splitIcons(''), []);
  assert.deepEqual(splitIcons('a ⚖️ b🏴‍☠️'), [{ text: 'a ' }, { icon: '⚖' }, { text: ' b' }, { icon: '🏴‍☠' }]);
  // A sign or an emoji without a picture stays text.
  assert.deepEqual(splitIcons('✎ Default'), [{ text: '✎ Default' }]);
  assert.deepEqual(splitIcons('a 🦄 b'), [{ text: 'a 🦄 b' }]);
  assert.ok(ICON_ART[iconKey('⚖️')]);
});
