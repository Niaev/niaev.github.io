const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cleanWithCaret,
  yGlyphValue,
  yGlyph,
  cleanYCode,
  Y_CODE,
  tGlyph,
  cleanTCode,
  T_CODE,
  placeVisualGlyphs,
  renderVisualCode,
  cleanCry2,
  parseCry2Codes,
  cry2Encrypt,
  cry2Decrypt,
  fnv1a,
  verifyCry2Secret
} = require('../public/js/ciphers.js');

test('yGlyphValue maps space, lowercase, digits and uppercase per Y Code spec', () => {
  assert.equal(yGlyphValue(' '), 0);
  assert.equal(yGlyphValue('a'), 8);
  assert.equal(yGlyphValue('e'), 12);
  assert.equal(yGlyphValue('i'), 16);
  assert.equal(yGlyphValue('z'), 33);
  assert.equal(yGlyphValue('0'), 40);
  assert.equal(yGlyphValue('9'), 49);
  assert.equal(yGlyphValue('A'), 72);
  assert.equal(yGlyphValue('Z'), 97);
});

test('Y Code places "aei" with circled a between i above and e below', () => {
  const { placements, bounds } = placeVisualGlyphs('aei', yGlyph);
  assert.deepEqual(
    placements.map(({ char, x, y }) => [char, x, y]),
    [['a', 0, 0], ['e', 0, 1], ['i', 0, -1]]
  );
  assert.deepEqual(bounds, { left: 0, right: 0, top: -1, bottom: 1 });

  const { viewBox, markup } = renderVisualCode('aei', Y_CODE);
  assert.equal(viewBox, '-20 -52 40 104');
  assert.ok(markup.startsWith(Y_CODE.start));
});

test('renderVisualCode returns empty markup for an empty message', () => {
  assert.deepEqual(renderVisualCode('', Y_CODE), {
    viewBox: '-20 -20 40 40',
    markup: ''
  });
});

test('cleanYCode keeps ASCII alphanumerics and spaces only', () => {
  assert.equal(cleanYCode('Olá, Y-Code 2026!'), 'Ol YCode 2026');
});

test('tGlyph maps all four edge directions and dot patterns', () => {
  assert.deepEqual(tGlyph(' ').step, [1, 0]);
  assert.deepEqual(tGlyph('g').step, [0, 1]);
  assert.deepEqual(tGlyph('n').step, [0, -1]);
  assert.deepEqual(tGlyph('u').step, [-1, 0]);
  assert.deepEqual(tGlyph('.').step, [-1, 0]);
  assert.match(tGlyph(' ').mark, /M13 2h1v12h-1zM7 7h2v2h-2z/);
  assert.match(tGlyph('.').mark, /M2 2h1v12H2zM7 4h2v2h-2zM4 7h2v2h-2zM10 7h2v2h-2zM7 10h2v2h-2z/);
});

test('T Code lays out "abc" rightward and renders boxed start marker', () => {
  const { placements } = placeVisualGlyphs('abc', tGlyph);
  assert.deepEqual(
    placements.map(({ char, x, y }) => [char, x, y]),
    [['a', 0, 0], ['b', 1, 0], ['c', 2, 0]]
  );

  const { viewBox, markup } = renderVisualCode('abc', T_CODE);
  assert.equal(viewBox, '-20 -20 104 40');
  assert.ok(markup.startsWith(T_CODE.start));
});

test('T Code skips already occupied squares when laying out "t code is fun"', () => {
  const { placements } = placeVisualGlyphs('t code is fun', tGlyph);
  const visited = new Set(placements.map(({ x, y }) => `${x},${y}`));
  assert.equal(visited.size, 't code is fun'.length);
  assert.deepEqual(placements[0].x, 0);
  assert.deepEqual(placements[0].y, 0);
  // 't' steps up (0, -1), ' ' steps right (1, -1), 'c' steps right (2, -1).
  assert.deepEqual(
    placements.slice(0, 4).map(({ char, x, y }) => [char, x, y]),
    [['t', 0, 0], [' ', 0, -1], ['c', 1, -1], ['o', 2, -1]]
  );
});

test('cleanTCode lowercases letters and drops unsupported characters', () => {
  assert.equal(cleanTCode('T-Code 2.0!'), 'tcode .');
});

test('cry2-web matches known-answer encryption and decryption vectors', () => {
  assert.equal(cry2Encrypt('Olá, mundo', 'chave'), 'Mmá113$otnwk');
  assert.equal(cry2Decrypt('Mmá113$otnwk', 'chave'), 'Olá, mundo');
  assert.equal(cry2Encrypt('', 'chave'), '');
  assert.equal(cry2Encrypt('abc', ''), '');
  assert.equal(cry2Decrypt('', 'chave'), '');
  assert.equal(cry2Decrypt('abc', ''), '');
});

test('parseCry2Codes decodes 3-digit overflow codes alongside alphabet indices', () => {
  const codes = parseCry2Codes('Mmá113$otnwk');
  assert.equal(codes.length, 10);
  assert.equal(codes[3], 113);
});

test('cry2-web round-trips accented Portuguese text and punctuation', () => {
  const plaintext = 'São Paulo, ação & café?';
  const key = 'niaev';
  const ciphertext = cry2Encrypt(plaintext, key);
  assert.equal(cry2Decrypt(ciphertext, key), plaintext);
});

test('cleanCry2 filters digits unless ciphertext mode allows them', () => {
  assert.equal(cleanCry2('Mmá113$otnwk', false), 'Mmá$otnwk');
  assert.equal(cleanCry2('Mmá113$otnwk', true), 'Mmá113$otnwk');
});

test('CH 00 secret verifies with carrier key "fiatlux"', () => {
  const solved = verifyCry2Secret('fiatlux');
  assert.equal(solved.solved, true);
  assert.equal(solved.decoded, 'The light shines in the darkness, and darkness never won.');
  assert.equal(fnv1a(solved.decoded), 806143141);

  const wrong = verifyCry2Secret('wrongkey');
  assert.equal(wrong.solved, false);
});

test('cleanWithCaret keeps the caret aligned after stripping invalid characters', () => {
  assert.deepEqual(
    cleanWithCaret('ab!#cd?e', 5, cleanYCode),
    { value: 'abcde', caret: 3 }
  );
});
