const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SHAPES,
  UPCOMING_SECRETS,
  DEFAULT_SPIN_SPEED,
  getShapeGeometry,
  rotatePoint,
  projectPoint,
  faceNormal,
  resolvePalette,
  renderHologramFrame
} = require('../public/js/holograms.js');

const ALL_SHAPE_NAMES = [
  'cube',
  'pyramid',
  'question',
  'laptop',
  'controller',
  'lock',
  'circuit',
  'code',
  'database',
  'plot',
  'gear',
  'server',
  'robot',
  'jequitiba',
  'araucaria',
  'coin',
  'parish',
  'zombie-hand',
  'trophy',
  'crucifix',
  'medal'
];

function createMockCtx() {
  const calls = [];
  const noop = name => (...args) => calls.push([name, ...args]);
  return {
    calls,
    clearRect: noop('clearRect'),
    save: noop('save'),
    restore: noop('restore'),
    beginPath: noop('beginPath'),
    closePath: noop('closePath'),
    moveTo: noop('moveTo'),
    lineTo: noop('lineTo'),
    arc: noop('arc'),
    clip: noop('clip'),
    fill: noop('fill'),
    stroke: noop('stroke'),
    fillRect: noop('fillRect'),
    setLineDash: noop('setLineDash'),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createLinearGradient: () => ({ addColorStop: () => {} })
  };
}

test('all 21 hologram geometries have valid indices, non-degenerate unit normals, and metadata', () => {
  assert.equal(Object.keys(SHAPES).length, ALL_SHAPE_NAMES.length);
  assert.ok(DEFAULT_SPIN_SPEED >= 1.2);

  for (const name of ALL_SHAPE_NAMES) {
    const shape = getShapeGeometry(name);
    assert.equal(shape.name, name);
    assert.ok(typeof shape.label === 'string' && shape.label.length > 0);
    assert.ok(typeof shape.summary === 'string' && shape.summary.length > 0);
    assert.ok(shape.vertices.length >= 5);
    assert.ok(shape.faces.length >= 5);
    assert.ok(shape.edges.length >= 8);
    assert.ok(shape.defaultAngles.rx > 0, `${name} should use an up-downwards positive rx tilt`);

    for (const face of shape.faces) {
      assert.ok(face.indices.length >= 3);
      for (const idx of face.indices) {
        assert.ok(idx >= 0 && idx < shape.vertices.length, `${name} face index out of bounds: ${idx}`);
      }
      const n = faceNormal(shape.vertices, face.indices);
      const mag = Math.hypot(n[0], n[1], n[2]);
      assert.ok(Math.abs(mag - 1) < 1e-6, `${name} face normal not unit length`);
    }

    for (const edge of shape.edges) {
      assert.ok(edge.a >= 0 && edge.a < shape.vertices.length);
      assert.ok(edge.b >= 0 && edge.b < shape.vertices.length);
      assert.notEqual(edge.a, edge.b);
    }

    for (const nodeIdx of shape.nodes) {
      assert.ok(nodeIdx >= 0 && nodeIdx < shape.vertices.length, `${name} node index out of bounds`);
    }
  }
});

test('extruded ribbon shapes (question, code, gear) have consistent outward front/back Z normals', () => {
  // Question mark: 8 ribbon segments
  const q = SHAPES.question;
  for (let i = 0; i < 8; i++) {
    assert.ok(faceNormal(q.vertices, q.faces[i * 4].indices)[2] > 0.99);
    assert.ok(faceNormal(q.vertices, q.faces[i * 4 + 1].indices)[2] < -0.99);
  }

  // Gear: 32 closed ring segments (8 teeth x 4 steps)
  const g = SHAPES.gear;
  for (let i = 0; i < 32; i++) {
    assert.ok(faceNormal(g.vertices, g.faces[i * 4].indices)[2] > 0.99, `gear front ${i}`);
    assert.ok(faceNormal(g.vertices, g.faces[i * 4 + 1].indices)[2] < -0.99, `gear back ${i}`);
  }

  // Code chevrons: first 2 segments are "<"
  const c = SHAPES.code;
  for (let i = 0; i < 2; i++) {
    assert.ok(faceNormal(c.vertices, c.faces[i * 4].indices)[2] > 0.99, `code < front ${i}`);
    assert.ok(faceNormal(c.vertices, c.faces[i * 4 + 1].indices)[2] < -0.99, `code < back ${i}`);
  }

  // Database cylinder: face 0 is top cap (+Y), face 1 is bottom cap (-Y)
  const db = SHAPES.database;
  assert.ok(faceNormal(db.vertices, db.faces[0].indices)[1] > 0.99);
  assert.ok(faceNormal(db.vertices, db.faces[1].indices)[1] < -0.99);

  // Coin disc: face 0 is obverse (+Z), face 1 is reverse (-Z)
  const coin = SHAPES.coin;
  assert.ok(faceNormal(coin.vertices, coin.faces[0].indices)[2] > 0.99);
  assert.ok(faceNormal(coin.vertices, coin.faces[1].indices)[2] < -0.99);

  // Medal disc: face 0 is obverse (+Z), face 1 is reverse (-Z)
  const medal = SHAPES.medal;
  assert.ok(faceNormal(medal.vertices, medal.faces[0].indices)[2] > 0.99);
  assert.ok(faceNormal(medal.vertices, medal.faces[1].indices)[2] < -0.99);
});

test('UPCOMING_SECRETS maps numismatics, religious, and game slots to their thresholds and secret models', () => {
  assert.equal(UPCOMING_SECRETS.numismatics.pings, 47);
  assert.equal(UPCOMING_SECRETS.numismatics.shape, 'coin');
  assert.match(UPCOMING_SECRETS.numismatics.summary, /A coin! I wonder what material that coin is made of/);

  assert.equal(UPCOMING_SECRETS.religious.pings, 7);
  assert.equal(UPCOMING_SECRETS.religious.shape, 'parish');
  assert.equal(UPCOMING_SECRETS.religious.summary, '... a... parish?');

  assert.equal(UPCOMING_SECRETS.game.pings, 5);
  assert.equal(UPCOMING_SECRETS.game.shape, 'zombie-hand');
  assert.equal(UPCOMING_SECRETS.game.summary, 'Zombie hand? Oh no, another zombie game?');

  for (const secret of Object.values(UPCOMING_SECRETS)) {
    assert.ok(SHAPES[secret.shape], `secret shape ${secret.shape} should exist in SHAPES`);
  }
});

test('rotatePoint preserves distance from origin and applies right-handed rotations', () => {
  const pt = [0.6, -0.4, 0.7];
  const origLen = Math.hypot(...pt);
  const rotated = rotatePoint(pt, 0.5, 1.1, -0.3);
  const rotLen = Math.hypot(...rotated);
  assert.ok(Math.abs(origLen - rotLen) < 1e-9);

  const quarterY = rotatePoint([0, 0, 1], 0, Math.PI / 2, 0);
  assert.ok(Math.abs(quarterY[0] - 1) < 1e-9);
  assert.ok(Math.abs(quarterY[2]) < 1e-9);
});

test('projectPoint centers origin and scales closer vertices larger than farther ones', () => {
  const center = projectPoint([0, 0, 0], 200, 200);
  assert.equal(center.x, 100);
  assert.equal(center.y, 100);

  const near = projectPoint([0.5, 0, 0.8], 200, 200);
  const far = projectPoint([0.5, 0, -0.8], 200, 200);
  assert.ok(near.x > far.x, 'closer point should project farther from center');
  assert.ok(near.scale > far.scale);
});

test('resolvePalette returns distinct palettes for ice, beacon, off, gold, and radiant tones', () => {
  const ice = resolvePalette('ice');
  const beacon = resolvePalette('beacon');
  const off = resolvePalette('off');
  const gold = resolvePalette('gold');
  const radiant = resolvePalette('radiant');

  assert.notEqual(ice.innerEdge, beacon.innerEdge);
  assert.notEqual(ice.baseRing, beacon.baseRing);
  assert.equal(Boolean(off.unlit), true);
  assert.notEqual(gold.frontEdge, ice.frontEdge);
  assert.equal(radiant.frontEdge, '#ffffff');
});

test('renderHologramFrame draws all 21 shapes across VHS, tone, pulse, compact, and off modes', () => {
  for (const name of ALL_SHAPE_NAMES) {
    const shape = getShapeGeometry(name);
    for (const opts of [
      { width: 320, height: 278, vhs: true, tone: 'ice', pulse: 0.7, reducedMotion: false },
      { width: 60, height: 60, vhs: false, tone: 'beacon', pulse: 0, reducedMotion: true },
      { width: 76, height: 76, vhs: true, tone: 'off', pulse: 0, reducedMotion: true }
    ]) {
      const ctx = createMockCtx();
      renderHologramFrame(ctx, opts.width, opts.height, shape, {
        ...shape.defaultAngles,
        time: 1.25,
        vhs: opts.vhs,
        tone: opts.tone,
        pulse: opts.pulse,
        reducedMotion: opts.reducedMotion,
        showBase: opts.width > 78
      });
      assert.ok(ctx.calls.some(c => c[0] === 'clearRect'));
      assert.ok(ctx.calls.some(c => c[0] === 'fill'));
      const strokeCount = ctx.calls.filter(c => c[0] === 'stroke').length;
      assert.ok(strokeCount >= 1 && strokeCount <= 12, `${name} should batch edge strokes, got ${strokeCount}`);
    }
  }
});
