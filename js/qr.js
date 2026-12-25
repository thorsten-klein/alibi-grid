// Makes a QR code from a text (byte mode, error correction level L).
// Follows ISO/IEC 18004. It always uses mask 0: links look random enough for it.

// For each version (code size) 1 to 40: check bytes per block, and the number of blocks.
const QR_CHECK = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, ...new Array(14).fill(30)];
const QR_BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
const QR_FORMAT = 0x77c4; // level L and mask 0, with its check bits

// How many alignment marks stand in one row.
const alignCount = v => (v === 1 ? 0 : Math.floor(v / 7) + 2);

// All bytes (data and check) that fit in version v.
function qrBytes(v) {
  let bits = (16 * v + 128) * v + 64;
  const a = alignCount(v);
  if (a) bits -= (25 * a - 10) * a - 55;
  if (v >= 7) bits -= 36;
  return bits >> 3;
}

// Multiply in the number field of the check bytes.
function qrTimes(a, b) {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
  return out;
}

// The check bytes of one block (Reed-Solomon).
function checkBytes(data, count) {
  const factors = new Array(count).fill(0);
  factors[count - 1] = 1;
  let root = 1;
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) factors[j] = qrTimes(factors[j], root) ^ (factors[j + 1] || 0);
    root = qrTimes(root, 2);
  }
  const rest = new Array(count).fill(0);
  for (const byte of data) {
    const first = byte ^ rest.shift();
    rest.push(0);
    factors.forEach((f, i) => { rest[i] ^= qrTimes(f, first); });
  }
  return rest;
}

// The text as data bytes: mode, length, text, then filler up to `room`.
function dataBytes(text, v, room) {
  const halves = [4]; // half bytes; 4 is the byte mode
  for (let i = v < 10 ? 1 : 3; i >= 0; i--) halves.push((text.length >> (4 * i)) & 15);
  for (const byte of text) halves.push(byte >> 4, byte & 15);
  halves.push(0);
  const out = [];
  for (let i = 0; i < halves.length; i += 2) out.push(halves[i] * 16 + halves[i + 1]);
  let fill = 0xec;
  while (out.length < room) {
    out.push(fill);
    fill ^= 0xec ^ 0x11; // 0xec and 0x11 in turns
  }
  return out;
}

// Cut the data into blocks, add the check bytes, and mix the blocks byte by byte.
function mixBlocks(data, v) {
  const count = QR_BLOCKS[v - 1], check = QR_CHECK[v - 1], total = qrBytes(v);
  const long = total % count; // the last blocks hold one byte more
  const blocks = [];
  for (let i = 0, from = 0; i < count; i++) {
    const part = data.slice(from, from + Math.floor(total / count) - check + (i >= count - long ? 1 : 0));
    from += part.length;
    blocks.push([part, checkBytes(part, check)]);
  }
  const out = [];
  for (const k of [0, 1]) {
    const longest = blocks.at(-1)[k].length;
    for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b[k].length) out.push(b[k][i]);
  }
  return out;
}

// The fixed marks of version v. Cells for the data stay null.
function qrFrame(v) {
  const size = 17 + 4 * v;
  const cells = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (x, y, on) => { if (cells[y] && x >= 0 && x < size) cells[y][x] = !!on; };
  // Square rings around (x, y), out to `far`. light: the rings that stay light.
  const rings = (x, y, far, light) => {
    for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) set(x + dx, y + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) rings(x, y, 4, [2, 4]);
  // Alignment marks, not on the three corner marks.
  const n = alignCount(v), step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  const at = Array.from({ length: n }, (_, i) => (i ? size - 7 - (n - 1 - i) * step : 6));
  at.forEach((x, i) => at.forEach((y, j) => {
    if ((i || j) && (i || j < n - 1) && (j || i < n - 1)) rings(x, y, 2, [1]);
  }));
  // The format, twice.
  for (let i = 0; i < 15; i++) {
    const on = (QR_FORMAT >> i) & 1;
    if (i < 8) { set(8, i + (i > 5), on); set(size - 1 - i, 8, on); }
    else { set(i === 8 ? 7 : 14 - i, 8, on); set(8, size - 15 + i, on); }
  }
  set(8, size - 8, true);
  // The version, twice.
  if (v >= 7) {
    let rest = v;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >> 11) * 0x1f25);
    const bits = (v << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3), on = (bits >> i) & 1;
      set(a, b, on); set(b, a, on);
    }
  }
  return cells;
}

// All cells in the order of the data: pairs of columns, from the right, up and down in turns.
function dataPath(size) {
  const path = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--; // the column of the timing marks
    for (let i = 0; i < size; i++) {
      const y = up ? size - 1 - i : i;
      path.push([right, y], [right - 1, y]);
    }
  }
  return path;
}

// The QR code of a text: rows of true (dark) and false. Null when the text is too long.
export function qrCode(text) {
  const bytes = new TextEncoder().encode(text);
  const room = v => qrBytes(v) - QR_CHECK[v - 1] * QR_BLOCKS[v - 1];
  let v = 1;
  while (v <= 40 && bytes.length + (v < 10 ? 2 : 3) > room(v)) v++;
  if (v > 40) return null;
  const all = mixBlocks(dataBytes(bytes, v, room(v)), v);
  const cells = qrFrame(v);
  dataPath(cells.length).filter(([x, y]) => cells[y][x] === null).forEach(([x, y], k) => {
    const bit = (all[k >> 3] >> (7 - (k & 7))) & 1; // past the end: 0
    cells[y][x] = !!bit !== ((x + y) % 2 === 0);
  });
  return cells;
}
