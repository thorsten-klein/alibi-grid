// QR codes. The expected pictures (as a hash) were read back with a QR reader.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrCode } from '../../js/qr.js';

const picture = cells => createHash('sha256').update(cells.map(r => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16);

test('QR codes of short, long and the longest texts', () => {
  for (const [text, size, hash] of [
    ['Köln', 21, '555a32efdb67d869'],
    ['https://example.org/#/c/manor/0', 25, '7293135bf64875ad'],
    ['a'.repeat(300), 61, 'e5730483955f773f'],
    ['b'.repeat(2953), 177, '35daf6d8ef70e7c1'],
  ]) {
    const cells = qrCode(text);
    assert.equal(cells.length, size);
    assert.equal(picture(cells), hash);
  }
});

test('no QR code for a text that is too long', () => {
  assert.equal(qrCode('c'.repeat(2954)), null);
});
