const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  IDENTITY_NAMES,
  IDENTITY_TIMINGS,
  nextIdentityIndex,
  selectActiveSectionIndex,
  channelState,
  channelRotationDelay,
  shouldAutoRotate,
  nextGlitchDelay,
  glitchCounterFrame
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

test('nextGlitchDelay clamps random values into the requested interval', () => {
  assert.equal(nextGlitchDelay(0, 4200, 4800), 4200);
  assert.equal(nextGlitchDelay(0.5, 4200, 4800), 6600);
  assert.equal(nextGlitchDelay(1, 4200, 4800), 9000);
  assert.equal(nextGlitchDelay(-0.2, 3200, 4400), 3200);
});

test('glitchCounterFrame generates corrupted counter frames including hex whispers that differ from the real count', () => {
  const normal = glitchCounterFrame('42', () => 0.5);
  assert.equal(normal.length, 2);
  assert.notEqual(normal, '42');

  // Cryptic hex-whisper branch converts real numeric value to hex (42 -> 0x2A)
  const hexSeq = [0.25, 0.0];
  let hexIdx = 0;
  assert.equal(glitchCounterFrame('42', () => hexSeq[hexIdx++] ?? 0), '0x2A');

  // Even when random picks the exact same digits, fallback mutates the first character
  const zeroSeq = [0.5, 0, 0];
  let idx = 0;
  const mutated = glitchCounterFrame('00', () => zeroSeq[idx++] ?? 0);
  assert.notEqual(mutated, '00');

  // Surge branch adds +1 character
  const surge = glitchCounterFrame('7', () => 0.05);
  assert.equal(surge.length, 2);
});

const {
  STATIONS,
  findNearestStation,
  interpolateFreq,
  corruptString
} = require('../public/js/experience.js');

test('Experience radio helpers snap nearest station, interpolate frequency, and corrupt static text', () => {
  assert.equal(STATIONS.length, 4);
  assert.equal(findNearestStation(0.09).station.id, '2018');
  assert.equal(findNearestStation(0.92).station.id, '2024');
  assert.equal(findNearestStation(0.50).dist > 0.1, true);
  assert.equal(interpolateFreq(0.08), '2018.0');
  assert.equal(interpolateFreq(0.92), '2024.0');
  assert.equal(corruptString('Software engineer', 0), 'Software engineer');
  assert.notEqual(corruptString('Software engineer', 1, () => 0.1), 'Software engineer');
});

test('Contact, Skills, and unified Experience section (Radio View + Git Log) are live on index.html without motion-lab', () => {
  const homeHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const siteCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'site.css'), 'utf8');
  const holoCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'holograms.css'), 'utf8');
  const expCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'experience.css'), 'utf8');

  // Contact upgrade: floating neon email + static glitching [COPY] button
  assert.match(homeHtml, /class="email"[^>]*><span class="email-neon" data-text="tiago\.neiva@tutanota\.com">tiago\.neiva@tutanota\.com<\/span>/);
  assert.match(homeHtml, /class="copy-email"[^>]*data-copy-email="tiago\.neiva@tutanota\.com"/);
  assert.match(siteCss, /@keyframes email-float/);
  assert.match(siteCss, /\.email\s*\{[\s\S]*?animation:\s*email-float/);
  assert.match(siteCss, /\.copy-email\.is-glitching/);

  // Skills section continuous vertical bar fix & hover
  assert.match(holoCss, /\.skills\.skills-holo > div\s*\{[\s\S]*?grid-template-rows:\s*auto 1fr/);
  assert.match(holoCss, /\.skills\.skills-holo > div::before\s*\{[\s\S]*?grid-row:\s*1 \/ 3/);
  assert.match(holoCss, /\.skills\.skills-holo > div:hover::before/);

  // Experience section: Radio View & Git Log tabs, left knob, VHS-style Auto-scan, AI tag, aligned Git rail
  assert.match(homeHtml, /href="public\/css\/experience\.css"/);
  assert.match(homeHtml, /src="public\/js\/experience\.js"/);
  assert.match(homeHtml, /id="tab-radio"/);
  assert.match(homeHtml, /id="tab-git"/);
  assert.match(homeHtml, /id="panel-radio"/);
  assert.match(homeHtml, /id="panel-git"[^>]*hidden/);
  assert.ok(homeHtml.indexOf('id="tuner-knob"') < homeHtml.indexOf('id="freq-track"'), 'Rotary knob should sit to the left of the frequency band');
  assert.match(homeHtml, /id="tuner-autoscan"[^>]*aria-pressed="true"[\s\S]*?<span class="switch"><\/span>/);
  assert.match(homeHtml, /<details class="tuner-summary" id="tuner-summary">/);
  assert.match(homeHtml, /<span>Freelance<\/span><span>AI<\/span>/);
  assert.match(homeHtml, /\+pipelines \+migration \+freelance \+ai/);
  assert.match(expCss, /\.git-stream-track\s*\{[\s\S]*?left:\s*35px[\s\S]*?z-index:\s*1/);
  assert.match(expCss, /\.git-graph-cell\s*\{[\s\S]*?z-index:\s*2/);
  assert.match(expCss, /@keyframes tuner-box-glitch\s*\{[\s\S]*?border-color:\s*#42dbff/);

  // Temporary lab files removed
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'motion-lab')), false);
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'public', 'css', 'motion-lab.css')), false);
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'public', 'js', 'motion-lab.js')), false);
});

test('IDENTITY_NAMES cycles niaev -> tiag0nes -> Tiago Andrade and wires both hero and header', () => {
  assert.deepEqual(IDENTITY_NAMES, ['niaev', 'tiag0nes', 'Tiago Andrade']);
  assert.equal(nextIdentityIndex(0), 1);
  assert.equal(nextIdentityIndex(1), 2);
  assert.equal(nextIdentityIndex(2), 0);
  assert.ok(IDENTITY_TIMINGS.holdMs > 0);
  assert.ok(IDENTITY_TIMINGS.selectHoldMs > 0);
  assert.ok(IDENTITY_TIMINGS.postDeletePauseMs > 0);
  assert.ok(IDENTITY_TIMINGS.typeCharMs > 0);

  const homeHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const siteCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'site.css'), 'utf8');

  // Both header brand and hero h1 have synchronized identity-text targets
  assert.match(homeHtml, /<a class="brand"[^>]*>[\s\S]*?<span class="identity-text" data-identity-text aria-hidden="true">niaev<\/span><span class="brand-cursor" aria-hidden="true">_<\/span><\/a>/);
  assert.match(homeHtml, /<h1 id="name"[^>]*><span class="identity-text" data-identity-text aria-hidden="true">niaev<\/span><\/h1>/);
  assert.match(siteCss, /\.identity-text\.is-selected\s*\{[\s\S]*?background:\s*#255a82/);
  assert.match(siteCss, /\.brand \.brand-cursor\s*\{/);

  // Subpage headers use the same brand markup
  for (const relPath of ['achievements/index.html', 'sample/index.html', 'darkness-never-won/index.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
    assert.match(html, /<a class="brand"[^>]*>[\s\S]*?<span class="identity-text" data-identity-text aria-hidden="true">niaev<\/span><span class="brand-cursor" aria-hidden="true">_<\/span><\/a>/);
  }
});

test('mobile CSS scales section titles above card headings and compacts the radio tuner view', () => {
  const siteCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'site.css'), 'utf8');
  const expCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'experience.css'), 'utf8');

  // Mobile h2 should have a clear minimum floor well above h3 (1.18rem)
  const mobileSiteBlock = siteCss.slice(siteCss.indexOf('@media (max-width: 740px)'));
  const h2Match = mobileSiteBlock.match(/h2\s*\{\s*font-size:\s*clamp\(([0-9.]+)rem/);
  assert.ok(h2Match, 'Expected mobile h2 clamp rule');
  assert.ok(Number(h2Match[1]) >= 1.5, `Expected mobile h2 min >= 1.5rem, got ${h2Match[1]}rem`);

  // Mobile radio view compacts knob, frequency track, and big year readout
  const mobileExpBlock = expCss.slice(expCss.indexOf('@media (max-width: 780px)'));
  assert.match(mobileExpBlock, /\.tuner-knob\s*\{[^}]*height:\s*60px/);
  assert.match(mobileExpBlock, /\.freq-track\s*\{[^}]*height:\s*48px/);
  assert.match(mobileExpBlock, /\.tuner-year-big\s*\{[^}]*font-size:\s*clamp\(/);
});
