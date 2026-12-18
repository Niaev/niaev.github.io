const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  selectActiveSectionIndex,
  channelState,
  channelRotationDelay,
  shouldAutoRotate
} = require('../public/js/site.js');

test('selectActiveSectionIndex picks the last section above the viewport threshold', () => {
  assert.equal(selectActiveSectionIndex([0, 620, 1400, 2100]), 0);
  assert.equal(selectActiveSectionIndex([-700, 80, 900, 1600]), 1);
  assert.equal(selectActiveSectionIndex([-1500, -700, 110, 800]), 2);
  assert.equal(selectActiveSectionIndex([200, 600]), -1);
});

test('selectActiveSectionIndex handles tall screens at the bottom of the page', () => {
  assert.equal(
    selectActiveSectionIndex([-1800, -1000, -200, 120, 420], { atBottom: true, targetIndex: 3 }),
    3
  );
  assert.equal(
    selectActiveSectionIndex([-1800, -1000, -200, 40, 420], { atBottom: true, targetIndex: 3 }),
    4
  );
  assert.equal(
    selectActiveSectionIndex([-1800, -1000, -200, 120, 420], { atBottom: true, targetIndex: -1 }),
    4
  );
});

test('channelState returns metadata for São Paulo and Cantareira channels', () => {
  assert.deepEqual(channelState(false), {
    countryside: false,
    label: 'CH 01 · São Paulo',
    title: 'Switch to Serra da Cantareira'
  });
  assert.deepEqual(channelState(true), {
    countryside: true,
    label: 'CH 02 · Cantareira',
    title: 'Switch to São Paulo'
  });
});

test('channelRotationDelay scales random values into the 6–10 second window', () => {
  assert.equal(channelRotationDelay(0), 6000);
  assert.equal(channelRotationDelay(0.5), 8000);
  assert.equal(channelRotationDelay(0.999), 9996);
});

test('shouldAutoRotate requires motion allowed, rotation active, image ready, in view and visible', () => {
  const active = { reducedMotion: false, rotating: true, ready: true, inView: true, hidden: false };
  assert.equal(shouldAutoRotate(active), true);
  assert.equal(shouldAutoRotate({ ...active, reducedMotion: true }), false);
  assert.equal(shouldAutoRotate({ ...active, rotating: false }), false);
  assert.equal(shouldAutoRotate({ ...active, ready: false }), false);
  assert.equal(shouldAutoRotate({ ...active, inView: false }), false);
  assert.equal(shouldAutoRotate({ ...active, hidden: true }), false);
});

test('project card links open in a new tab with rel="noopener noreferrer"', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const projectLinks = [...html.matchAll(/<h3><a\s+([^>]+)>/g)].map(match => match[1]);
  assert.equal(projectLinks.length, 6);
  for (const attrs of projectLinks) {
    assert.match(attrs, /target="_blank"/);
    assert.match(attrs, /rel="noopener noreferrer"/);
  }
});

test('touch devices disable stretched project card overlay and enlarge cipher button targets', () => {
  const siteCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'site.css'), 'utf8');
  const holoCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'holograms.css'), 'utf8');
  assert.match(siteCss, /@media \(hover: none\), \(pointer: coarse\)\s*\{[\s\S]*?\.cards h3 a::after\s*\{\s*content:\s*none\s*\}/);
  assert.match(siteCss, /h3 a::after\s*\{[^}]*z-index:\s*1/);
  assert.match(siteCss, /\.try-code\s*\{[^}]*z-index:\s*3/);
  assert.match(holoCss, /\.holo-corner\s*\{[^}]*z-index:\s*3/);
});
