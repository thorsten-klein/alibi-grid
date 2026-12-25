// Saved progress: keyed by the fingerprint that js/levels.js holds for each case.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGNS } from '../../js/levels.js';
import { caseId } from '../../js/levelCodec.js';
import { levelKey } from '../../js/storage.js';

test('each case in js/levels.js holds its fingerprint', () => {
  for (const { theme, levels } of CAMPAIGNS) for (const lv of levels) {
    const { id, ...source } = lv;
    assert.equal(id, caseId(source));
    assert.equal(levelKey(theme, lv), `${theme}:${id}`);
  }
});
