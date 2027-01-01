// Our own icons: every emoji in the code has a picture, and texts split at them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { ICONS, iconFile, iconKey, splitIcons } from '../../js/icons.js';
import { THEMES } from '../../js/themes.js';
import { floorName, floorStyle } from '../../js/ui.js';

const there = file => existsSync(new URL(`../../${file}`, import.meta.url));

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
  assert.ok(ICONS.has(iconKey('⚖️')));
});

test('every icon has its painted file, and no file is left over', () => {
  const files = [...ICONS].map(iconFile);
  assert.deepEqual(files.filter(f => !there(f)), []);
  assert.deepEqual(readdirSync(new URL('../../art/icons', import.meta.url)).filter(f => !files.includes(`art/icons/${f}`)), []);
});

test('every campaign has its painting, and every room its floor', () => {
  for (const theme of [...THEMES, { id: 'custom', floors: [] }]) assert.ok(there(`art/scenes/${theme.id}.webp`), theme.id);
  for (const theme of THEMES) {
    for (const size of [4, 5, 6]) {
      const level = { size, sea: 3 };
      const names = [...new Array(12).keys()].map(k => floorName(theme, level, k));
      assert.equal(names[3], 'sea-0');
      for (const name of names) assert.ok(there(`art/floors/${name}.webp`) && there(`art/floors/small/${name}.webp`), name);
      assert.ok(new Set(names.map(name => name.slice(-1))).size === 3, `${theme.id} has three color moods`);
    }
  }
  // Cells of one room show parts of one big picture.
  const at = i => floorStyle(THEMES[0], { size: 4 }, 0, i)['background-position'];
  assert.notEqual(at(0), at(1));
  assert.notEqual(at(0), at(4));
});
