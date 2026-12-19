const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  TEASER_STEPS,
  OUTRO_TEXT,
  OUTRO_FINAL_TEXT,
  TIMINGS,
  computeTileCenterOffset,
  scrambleMorphFrame
} = require('../public/js/teaser.js');
const { SHAPES } = require('../public/js/holograms.js');

test('TEASER_STEPS lists all 7 hologram stages and texts in exact order', () => {
  assert.deepEqual(TEASER_STEPS, [
    { shape: 'jequitiba', text: 'loading...' },
    { shape: 'araucaria', text: 'receiving signal from São Paulo...' },
    { shape: 'laptop', text: 'shipping websites...' },
    { shape: 'plot', text: 'processing data...' },
    { shape: 'controller', text: 'making some games for fun...' },
    { shape: 'lock', text: 'creating ciphers also for fun...' },
    { shape: 'code', text: 'and much more...' }
  ]);
  for (const step of TEASER_STEPS) {
    assert.ok(SHAPES[step.shape], `Expected hologram shape "${step.shape}" to exist in SHAPES`);
  }
  assert.equal(OUTRO_TEXT, 'niaev.github.io');
  assert.equal(OUTRO_FINAL_TEXT, 'tiag0nes.com');
  assert.equal(TIMINGS.stepHoldMs, 2000);
  assert.equal(TIMINGS.outroHoldMs, 2000);
});

test('scrambleMorphFrame transitions from niaev.github.io into tiag0nes.com', () => {
  const seekMid = scrambleMorphFrame(OUTRO_TEXT, OUTRO_FINAL_TEXT, 0.15, () => 0.1);
  assert.ok(seekMid.length <= OUTRO_TEXT.length && seekMid.length >= OUTRO_FINAL_TEXT.length);

  const decodeMid = scrambleMorphFrame(OUTRO_TEXT, OUTRO_FINAL_TEXT, 0.65, () => 0.2);
  assert.equal(decodeMid.length, OUTRO_FINAL_TEXT.length);
  assert.ok(decodeMid.startsWith('tiag0n'));

  assert.equal(scrambleMorphFrame(OUTRO_TEXT, OUTRO_FINAL_TEXT, 1), OUTRO_FINAL_TEXT);
});

test('computeTileCenterOffset centers the hologram square within the grid width', () => {
  assert.equal(computeTileCenterOffset(660, 86), 287);
  assert.equal(computeTileCenterOffset(320, 74), 123);
  assert.equal(computeTileCenterOffset(60, 86), 0);
});

test('teaser/index.html enables VHS by default, has no header, and wires teaser assets', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'teaser', 'index.html'), 'utf8');
  assert.match(html, /<html[^>]*data-vhs="on"/);
  assert.doesNotMatch(html, /<header[\s>]/i);
  assert.match(html, /href="\.\.\/public\/css\/teaser\.css"/);
  assert.match(html, /src="\.\.\/public\/js\/holograms\.js"/);
  assert.match(html, /src="\.\.\/public\/js\/teaser\.js"/);
  assert.match(html, /data-hologram="jequitiba"/);
});
