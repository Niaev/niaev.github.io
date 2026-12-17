(function initHologramsModule() {
  const DEFAULT_CAMERA_Z = 3.7;
  const DEFAULT_FOV_SCALE = 1.24;
  const DEFAULT_SPIN_SPEED = 1.3; // Lively 1.8x cadence chosen during preview

  function vecSub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function vecCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function vecLength(v) {
    return Math.hypot(v[0], v[1], v[2]);
  }

  function vecNormalize(v) {
    const len = vecLength(v);
    if (len < 1e-9) return [0, 0, 1];
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function rotatePoint(point, rx, ry, rz) {
    let [x, y, z] = point;

    // Rotate around Y (turntable spin)
    if (ry) {
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      x = x1;
      z = z1;
    }

    // Rotate around X (positive rx tilts the top toward the viewer = up-downwards look angle)
    if (rx) {
      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const y2 = y * cx - z * sx;
      const z2 = y * sx + z * cx;
      y = y2;
      z = z2;
    }

    // Rotate around Z (roll)
    if (rz) {
      const cz = Math.cos(rz);
      const sz = Math.sin(rz);
      const x3 = x * cz - y * sz;
      const y3 = x * sz + y * cz;
      x = x3;
      y = y3;
    }

    return [x, y, z];
  }

  function projectPoint(point, width, height, { cameraZ = DEFAULT_CAMERA_Z, fovScale = DEFAULT_FOV_SCALE } = {}) {
    const [x, y, z] = point;
    const denom = Math.max(0.5, cameraZ - z);
    const scale = (Math.min(width, height) * 0.5 * fovScale * cameraZ) / denom;
    return {
      x: width * 0.5 + x * scale * 0.36,
      y: height * 0.5 - y * scale * 0.36,
      z,
      scale: scale / Math.min(width, height)
    };
  }

  function faceNormal(vertices, indices) {
    const a = vertices[indices[0]];
    const b = vertices[indices[1]];
    const c = vertices[indices[2]];
    return vecNormalize(vecCross(vecSub(b, a), vecSub(c, a)));
  }

  function packEdgeKey(a, b) {
    return a < b ? (a << 12) | b : (b << 12) | a;
  }

  function finalizeShape(shape) {
    // Precompute integer edge keys once to avoid string allocations during rendering
    for (const edge of shape.edges) {
      edge.key = packEdgeKey(edge.a, edge.b);
    }
    return shape;
  }

  function addBox(vertices, faces, edges, {
    cx = 0, cy = 0, cz = 0,
    sx, sy, sz,
    rx = 0, ry = 0, rz = 0,
    group = 'outer'
  }) {
    const base = vertices.length;
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;

    const local = [
      [-hx, -hy, hz],
      [hx, -hy, hz],
      [hx, hy, hz],
      [-hx, hy, hz],
      [-hx, -hy, -hz],
      [hx, -hy, -hz],
      [hx, hy, -hz],
      [-hx, hy, -hz]
    ];

    for (const pt of local) {
      const r = (rx || ry || rz) ? rotatePoint(pt, rx, ry, rz) : pt;
      vertices.push([r[0] + cx, r[1] + cy, r[2] + cz]);
    }

    const boxFaces = [
      [0, 1, 2, 3],
      [5, 4, 7, 6],
      [1, 5, 6, 2],
      [4, 0, 3, 7],
      [3, 2, 6, 7],
      [4, 5, 1, 0]
    ];
    for (const f of boxFaces) {
      faces.push({ indices: f.map(i => base + i), group });
    }

    const boxEdges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    for (const [a, b] of boxEdges) {
      edges.push({ a: base + a, b: base + b, group });
    }

    return base;
  }

  function addRibbon(vertices, faces, edges, outerPts, innerPts, depth, {
    closed = false,
    group = 'outer',
    innerStrutGroup = 'inner',
    outerStruts = null,
    innerStruts = null,
    zOffset = 0
  } = {}) {
    const n = outerPts.length;
    const base = vertices.length;

    for (const [x, y] of outerPts) vertices.push([x, y, zOffset + depth]);
    for (const [x, y] of innerPts) vertices.push([x, y, zOffset + depth]);
    for (const [x, y] of outerPts) vertices.push([x, y, zOffset - depth]);
    for (const [x, y] of innerPts) vertices.push([x, y, zOffset - depth]);

    const fO = i => base + (i % n);
    const fI = i => base + n + (i % n);
    const bO = i => base + 2 * n + (i % n);
    const bI = i => base + 3 * n + (i % n);

    const segCount = closed ? n : n - 1;
    for (let i = 0; i < segCount; i++) {
      const next = (i + 1) % n;
      faces.push({ indices: [fO(i), fI(i), fI(next), fO(next)], group });
      faces.push({ indices: [bO(i), bO(next), bI(next), bI(i)], group });
      faces.push({ indices: [fO(i), fO(next), bO(next), bO(i)], group });
      faces.push({ indices: [fI(i), bI(i), bI(next), fI(next)], group });

      edges.push({ a: fO(i), b: fO(next), group });
      edges.push({ a: fI(i), b: fI(next), group });
      edges.push({ a: bO(i), b: bO(next), group });
      edges.push({ a: bI(i), b: bI(next), group });
    }

    if (!closed) {
      faces.push({ indices: [fO(0), bO(0), bI(0), fI(0)], group });
      faces.push({ indices: [fO(n - 1), fI(n - 1), bI(n - 1), bO(n - 1)], group });

      edges.push({ a: fO(0), b: fI(0), group });
      edges.push({ a: bO(0), b: bI(0), group });
      edges.push({ a: fO(n - 1), b: fI(n - 1), group });
      edges.push({ a: bO(n - 1), b: bI(n - 1), group });
    }

    const oStruts = outerStruts || Array.from({ length: n }, (_, i) => i);
    const iStruts = innerStruts || Array.from({ length: n }, (_, i) => i);
    for (const i of oStruts) edges.push({ a: fO(i), b: bO(i), group });
    for (const i of iStruts) edges.push({ a: fI(i), b: bI(i), group: innerStrutGroup });

    return { base, fO, fI, bO, bI };
  }

  function addFrustum(vertices, faces, edges, {
    cx = 0, cz = 0,
    yBot, yTop,
    rBot, rTop,
    segments = 6,
    capBot = true,
    capTop = true,
    drawBotRing = true,
    drawTopRing = true,
    ribStep = 1,
    group = 'outer',
    ribGroup = 'outer'
  }) {
    const base = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([cx + Math.cos(theta) * rBot, yBot, cz - Math.sin(theta) * rBot]);
    }
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([cx + Math.cos(theta) * rTop, yTop, cz - Math.sin(theta) * rTop]);
    }

    const bot = i => base + (i % segments);
    const top = i => base + segments + (i % segments);

    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      faces.push({ indices: [bot(i), bot(next), top(next), top(i)], group });
    }
    if (capTop) {
      faces.push({
        indices: Array.from({ length: segments }, (_, i) => top(i)),
        group
      });
    }
    if (capBot) {
      faces.push({
        indices: Array.from({ length: segments }, (_, i) => bot((segments - i) % segments)),
        group
      });
    }

    if (drawBotRing) {
      for (let i = 0; i < segments; i++) {
        edges.push({ a: bot(i), b: bot(i + 1), group });
      }
    }
    if (drawTopRing) {
      for (let i = 0; i < segments; i++) {
        edges.push({ a: top(i), b: top(i + 1), group });
      }
    }
    if (ribStep > 0) {
      for (let i = 0; i < segments; i += ribStep) {
        edges.push({ a: bot(i), b: top(i), group: ribGroup });
      }
    }

    return { base, bot, top };
  }

  function addLimb(vertices, faces, edges, p0, p1, r0, r1, group = 'outer', { capTop = false } = {}) {
    const dir = vecNormalize(vecSub(p1, p0));
    const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = vecNormalize(vecCross(dir, ref));
    const v = vecCross(dir, u);
    const base = vertices.length;

    const dirs = [
      u,
      v,
      [-u[0], -u[1], -u[2]],
      [-v[0], -v[1], -v[2]]
    ];
    for (const d of dirs) {
      vertices.push([p0[0] + d[0] * r0, p0[1] + d[1] * r0, p0[2] + d[2] * r0]);
    }
    for (const d of dirs) {
      vertices.push([p1[0] + d[0] * r1, p1[1] + d[1] * r1, p1[2] + d[2] * r1]);
    }

    const bot = i => base + (i % 4);
    const top = i => base + 4 + (i % 4);

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      faces.push({ indices: [bot(i), bot(next), top(next), top(i)], group });
    }
    if (capTop) {
      faces.push({ indices: [top(0), top(1), top(2), top(3)], group });
      for (let i = 0; i < 4; i++) {
        edges.push({ a: top(i), b: top(i + 1), group });
      }
    }
    edges.push({ a: bot(0), b: top(0), group });
    edges.push({ a: bot(2), b: top(2), group });
    edges.push({ a: bot(1), b: top(1), group: 'inner' });
    edges.push({ a: bot(3), b: top(3), group: 'inner' });
    return base;
  }

  function addGableRoof(vertices, faces, edges, {
    cx = 0, cz = 0,
    yBase, yPeak,
    sx, sz,
    group = 'outer'
  }) {
    const base = vertices.length;
    const hx = sx * 0.5;
    const hz = sz * 0.5;

    vertices.push(
      [cx - hx, yBase, cz + hz],
      [cx + hx, yBase, cz + hz],
      [cx, yPeak, cz + hz],
      [cx - hx, yBase, cz - hz],
      [cx + hx, yBase, cz - hz],
      [cx, yPeak, cz - hz]
    );

    const roofFaces = [
      [0, 1, 2],
      [4, 3, 5],
      [1, 4, 5, 2],
      [3, 0, 2, 5],
      [3, 4, 1, 0]
    ];
    for (const f of roofFaces) {
      faces.push({ indices: f.map(i => base + i), group });
    }

    const roofEdges = [
      [0, 1], [1, 2], [2, 0],
      [3, 4], [4, 5], [5, 3],
      [0, 3], [1, 4], [2, 5]
    ];
    for (const [a, b] of roofEdges) {
      edges.push({ a: base + a, b: base + b, group });
    }

    return base;
  }

  function addSpire(vertices, faces, edges, {
    cx = 0, cz = 0,
    yBase, yApex,
    sx, sz,
    group = 'outer'
  }) {
    const base = vertices.length;
    const hx = sx * 0.5;
    const hz = sz * 0.5;

    vertices.push(
      [cx, yApex, cz],
      [cx - hx, yBase, cz + hz],
      [cx + hx, yBase, cz + hz],
      [cx + hx, yBase, cz - hz],
      [cx - hx, yBase, cz - hz]
    );

    const spireFaces = [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 4],
      [0, 4, 1],
      [1, 4, 3, 2]
    ];
    for (const f of spireFaces) {
      faces.push({ indices: f.map(i => base + i), group });
    }

    const spireEdges = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [1, 2], [2, 3], [3, 4], [4, 1]
    ];
    for (const [a, b] of spireEdges) {
      edges.push({ a: base + a, b: base + b, group });
    }

    return base;
  }

  function addCanopyPuff(vertices, faces, edges, {
    cx, cy, cz,
    rMid,
    height,
    segments = 6,
    group = 'outer',
    topGroup = 'outer'
  }) {
    const yBot = cy - height * 0.44;
    const yMid = cy + height * 0.04;
    const yTop = cy + height * 0.56;
    const rBot = rMid * 0.64;
    const rTop = rMid * 0.52;

    const lower = addFrustum(vertices, faces, edges, {
      cx, cz, yBot, yTop: yMid, rBot, rTop: rMid,
      segments, capBot: true, capTop: false,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group, ribGroup: 'inner'
    });
    const upper = addFrustum(vertices, faces, edges, {
      cx, cz, yBot: yMid, yTop, rBot: rMid, rTop,
      segments, capBot: false, capTop: true,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: topGroup, ribGroup: group
    });

    return { lower, upper };
  }

  function addAraucariaTuft(vertices, faces, edges, {
    cx, cy, cz,
    rMid,
    height,
    segments = 5,
    group = 'outer',
    topGroup = 'outer'
  }) {
    // Upward-cupped chalice rosette characteristic of Araucaria angustifolia branch tips
    const yBot = cy - height * 0.45;
    const yMid = cy + height * 0.20;
    const yTop = cy + height * 0.55;
    const rBot = rMid * 0.42;
    const rTop = rMid * 0.78;

    const lower = addFrustum(vertices, faces, edges, {
      cx, cz, yBot, yTop: yMid, rBot, rTop: rMid,
      segments, capBot: true, capTop: false,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group, ribGroup: 'inner'
    });
    const upper = addFrustum(vertices, faces, edges, {
      cx, cz, yBot: yMid, yTop, rBot: rMid, rTop,
      segments, capBot: false, capTop: true,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: topGroup, ribGroup: group
    });

    return { lower, upper };
  }

  function createCubeGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    addBox(vertices, faces, edges, { sx: 1.24, sy: 1.24, sz: 1.24, group: 'outer' });
    addBox(vertices, faces, edges, { sx: 0.56, sy: 0.56, sz: 0.56, group: 'inner' });

    return finalizeShape({
      name: 'cube',
      label: 'Cube',
      summary: 'Translucent holographic cube with a nested inner core.',
      vertices,
      faces,
      edges,
      nodes: [0, 1, 2, 3, 4, 5, 6, 7],
      baseY: -0.96,
      baseRadius: 0.72,
      defaultAngles: { rx: 0.40, ry: 0.62, rz: 0.06 }
    });
  }

  function createPyramidGeometry() {
    const b = 0.74;
    const baseY = -0.52;
    const apexY = 0.78;
    const midY = 0.04;
    const m = b * ((apexY - midY) / (apexY - baseY));

    const vertices = [
      [0, apexY, 0],
      [-b, baseY, b],
      [b, baseY, b],
      [b, baseY, -b],
      [-b, baseY, -b],
      [-m, midY, m],
      [m, midY, m],
      [m, midY, -m],
      [-m, midY, -m]
    ];

    const faces = [
      { indices: [0, 1, 2], group: 'outer' },
      { indices: [0, 2, 3], group: 'outer' },
      { indices: [0, 3, 4], group: 'outer' },
      { indices: [0, 4, 1], group: 'outer' },
      { indices: [1, 4, 3, 2], group: 'outer' },
      { indices: [5, 6, 7, 8], group: 'inner' }
    ];

    const edges = [
      { a: 0, b: 1, group: 'outer' },
      { a: 0, b: 2, group: 'outer' },
      { a: 0, b: 3, group: 'outer' },
      { a: 0, b: 4, group: 'outer' },
      { a: 1, b: 2, group: 'outer' },
      { a: 2, b: 3, group: 'outer' },
      { a: 3, b: 4, group: 'outer' },
      { a: 4, b: 1, group: 'outer' },
      { a: 5, b: 6, group: 'inner' },
      { a: 6, b: 7, group: 'inner' },
      { a: 7, b: 8, group: 'inner' },
      { a: 8, b: 5, group: 'inner' }
    ];

    return finalizeShape({
      name: 'pyramid',
      label: 'Pyramid',
      summary: 'Square-base pyramid with a floating internal horizon slice.',
      vertices,
      faces,
      edges,
      nodes: [0, 1, 2, 3, 4],
      baseY: -0.92,
      baseRadius: 0.78,
      defaultAngles: { rx: 0.34, ry: 0.54, rz: 0.04 }
    });
  }

  function createQuestionGeometry() {
    const outerPts = [
      [-0.54, 0.27],
      [-0.54, 0.60],
      [-0.31, 0.83],
      [0.31, 0.83],
      [0.54, 0.60],
      [0.54, 0.18],
      [0.31, -0.04],
      [0.15, -0.08],
      [0.15, -0.33]
    ];
    const innerPts = [
      [-0.24, 0.27],
      [-0.24, 0.50],
      [-0.18, 0.56],
      [0.18, 0.56],
      [0.24, 0.50],
      [0.24, 0.24],
      [0.12, 0.12],
      [-0.15, 0.04],
      [-0.15, -0.33]
    ];

    const vertices = [];
    const faces = [];
    const edges = [];
    const depth = 0.18;

    const { fO } = addRibbon(vertices, faces, edges, outerPts, innerPts, depth, {
      outerStruts: [0, 1, 2, 3, 4, 5, 6, 8],
      innerStruts: [0, 2, 3, 5, 7, 8]
    });

    const dotBase = addBox(vertices, faces, edges, {
      cx: 0,
      cy: -0.68,
      cz: 0,
      sx: 0.30,
      sy: 0.30,
      sz: depth * 2,
      group: 'dot'
    });

    return finalizeShape({
      name: 'question',
      label: 'Question Mark',
      summary: 'Extruded 3D mystery glyph modeled after upcoming.svg.',
      vertices,
      faces,
      edges,
      nodes: [fO(0), fO(2), fO(3), fO(5), fO(8), dotBase, dotBase + 2],
      baseY: -1.04,
      baseRadius: 0.64,
      defaultAngles: { rx: 0.20, ry: -0.46, rz: 0.02 }
    });
  }

  function createLaptopGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const baseIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.42, cz: 0.14,
      sx: 1.38, sy: 0.14, sz: 0.96,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.33, cz: 0.06,
      sx: 1.14, sy: 0.04, sz: 0.52,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.33, cz: 0.44,
      sx: 0.36, sy: 0.03, sz: 0.16,
      group: 'inner'
    });

    const lidTilt = -0.23;
    const lidIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.07, cz: -0.42,
      sx: 1.38, sy: 0.90, sz: 0.09,
      rx: lidTilt,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.08, cz: -0.37,
      sx: 1.14, sy: 0.66, sz: 0.03,
      rx: lidTilt,
      group: 'dot'
    });

    return finalizeShape({
      name: 'laptop',
      label: 'Retro Laptop',
      summary: 'Chunky 1990s clamshell terminal with an illuminated screen bezel.',
      vertices,
      faces,
      edges,
      nodes: [baseIdx, baseIdx + 1, lidIdx + 2, lidIdx + 3],
      baseY: -0.84,
      baseRadius: 0.86,
      defaultAngles: { rx: 0.34, ry: -0.56, rz: 0.03 }
    });
  }

  function createControllerGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const bodyIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: 0,
      sx: 1.54, sy: 0.72, sz: 0.28,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: 0.15,
      sx: 1.36, sy: 0.54, sz: 0.03,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: -0.44, cy: -0.02, cz: 0.19,
      sx: 0.13, sy: 0.36, sz: 0.08,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: -0.44, cy: -0.02, cz: 0.19,
      sx: 0.36, sy: 0.13, sz: 0.08,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: -0.07, cy: -0.10, cz: 0.18,
      sx: 0.12, sy: 0.05, sz: 0.05,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: 0.09, cy: -0.10, cz: 0.18,
      sx: 0.12, sy: 0.05, sz: 0.05,
      group: 'inner'
    });
    const bBtn = addBox(vertices, faces, edges, {
      cx: 0.32, cy: -0.06, cz: 0.19,
      sx: 0.16, sy: 0.16, sz: 0.08,
      group: 'dot'
    });
    const aBtn = addBox(vertices, faces, edges, {
      cx: 0.53, cy: 0.05, cz: 0.19,
      sx: 0.16, sy: 0.16, sz: 0.08,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.40, cz: 0,
      sx: 0.18, sy: 0.09, sz: 0.12,
      group: 'inner'
    });

    return finalizeShape({
      name: 'controller',
      label: 'Retro Controller',
      summary: 'Classic boxy 8-bit gamepad with D-pad and dual action buttons.',
      vertices,
      faces,
      edges,
      nodes: [bodyIdx, bodyIdx + 1, bodyIdx + 2, bodyIdx + 3, bBtn + 2, aBtn + 2],
      baseY: -0.78,
      baseRadius: 0.86,
      defaultAngles: { rx: 0.28, ry: 0.44, rz: 0.04 }
    });
  }

  function createLockGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const bodyIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.30, cz: 0,
      sx: 1.08, sy: 0.86, sz: 0.42,
      group: 'outer'
    });

    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.22, cz: 0.22,
      sx: 0.18, sy: 0.18, sz: 0.05,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.40, cz: 0.22,
      sx: 0.10, sy: 0.20, sz: 0.05,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.30, cz: -0.22,
      sx: 0.14, sy: 0.30, sz: 0.03,
      group: 'inner'
    });

    const outerArch = [
      [-0.38, 0.12],
      [-0.38, 0.62],
      [-0.20, 0.80],
      [0.20, 0.80],
      [0.38, 0.62],
      [0.38, 0.12]
    ];
    const innerArch = [
      [-0.21, 0.12],
      [-0.21, 0.54],
      [-0.12, 0.63],
      [0.12, 0.63],
      [0.21, 0.54],
      [0.21, 0.12]
    ];
    const { fO } = addRibbon(vertices, faces, edges, outerArch, innerArch, 0.11, {
      outerStruts: [0, 1, 2, 3, 4, 5],
      innerStruts: [0, 2, 3, 5]
    });

    return finalizeShape({
      name: 'lock',
      label: 'Cipher Padlock',
      summary: 'Armored padlock with arched shackle and glowing keyhole core.',
      vertices,
      faces,
      edges,
      nodes: [bodyIdx, bodyIdx + 1, bodyIdx + 2, bodyIdx + 3, fO(2), fO(3)],
      baseY: -0.96,
      baseRadius: 0.72,
      defaultAngles: { rx: 0.26, ry: 0.52, rz: 0.03 }
    });
  }

  function createCircuitGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const bodyIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: 0,
      sx: 0.94, sy: 0.24, sz: 0.94,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.13, cz: 0,
      sx: 0.46, sy: 0.05, sz: 0.46,
      group: 'inner'
    });
    const pin1 = addBox(vertices, faces, edges, {
      cx: -0.31, cy: 0.14, cz: 0.31,
      sx: 0.10, sy: 0.05, sz: 0.10,
      group: 'dot'
    });

    const offsets = [-0.28, 0, 0.28];
    for (const off of offsets) {
      addBox(vertices, faces, edges, { cx: off, cy: -0.02, cz: 0.58, sx: 0.09, sy: 0.07, sz: 0.22, group: 'outer' });
      addBox(vertices, faces, edges, { cx: off, cy: -0.02, cz: -0.58, sx: 0.09, sy: 0.07, sz: 0.22, group: 'outer' });
      addBox(vertices, faces, edges, { cx: 0.58, cy: -0.02, cz: off, sx: 0.22, sy: 0.07, sz: 0.09, group: 'outer' });
      addBox(vertices, faces, edges, { cx: -0.58, cy: -0.02, cz: off, sx: 0.22, sy: 0.07, sz: 0.09, group: 'outer' });
    }

    return finalizeShape({
      name: 'circuit',
      label: 'Microchip IC',
      summary: 'Square silicon IC package with pin-1 marker and 12 projecting leads.',
      vertices,
      faces,
      edges,
      nodes: [bodyIdx + 2, bodyIdx + 3, bodyIdx + 6, bodyIdx + 7, pin1 + 2],
      baseY: -0.68,
      baseRadius: 0.88,
      defaultAngles: { rx: 0.56, ry: 0.58, rz: 0.06 }
    });
  }

  function createCodeGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];
    const depth = 0.13;

    const leftOuter = [
      [-0.36, -0.50],
      [-0.90, 0.00],
      [-0.36, 0.50]
    ];
    const leftInner = [
      [-0.24, -0.36],
      [-0.63, 0.00],
      [-0.24, 0.36]
    ];
    const left = addRibbon(vertices, faces, edges, leftOuter, leftInner, depth);

    const slashIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: 0,
      sx: 0.16, sy: 1.08, sz: depth * 2,
      rz: -0.28,
      group: 'dot'
    });

    const rightOuter = [
      [0.36, 0.50],
      [0.90, 0.00],
      [0.36, -0.50]
    ];
    const rightInner = [
      [0.24, 0.36],
      [0.63, 0.00],
      [0.24, -0.36]
    ];
    const right = addRibbon(vertices, faces, edges, rightOuter, rightInner, depth);

    return finalizeShape({
      name: 'code',
      label: 'Code Tag </>',
      summary: 'Extruded 3D markup tag representing web architecture and UI code.',
      vertices,
      faces,
      edges,
      nodes: [left.fO(1), right.fO(1), slashIdx + 2, slashIdx + 0],
      baseY: -0.84,
      baseRadius: 0.86,
      defaultAngles: { rx: 0.20, ry: -0.44, rz: 0.02 }
    });
  }

  function createDatabaseGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const segments = 12;
    const radius = 0.64;
    const halfH = 0.66;
    const tiers = [halfH, 0.22, -0.22, -halfH];

    for (const y of tiers) {
      for (let i = 0; i < segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        vertices.push([Math.cos(theta) * radius, y, -Math.sin(theta) * radius]);
      }
    }

    const ring = (tierIdx, i) => tierIdx * segments + (i % segments);

    faces.push({
      indices: Array.from({ length: segments }, (_, i) => ring(0, i)),
      group: 'outer'
    });
    faces.push({
      indices: Array.from({ length: segments }, (_, i) => ring(3, (segments - i) % segments)),
      group: 'outer'
    });

    for (let t = 0; t < 3; t++) {
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        faces.push({
          indices: [ring(t + 1, i), ring(t + 1, next), ring(t, next), ring(t, i)],
          group: 'outer'
        });
      }
    }

    for (let t = 0; t < 4; t++) {
      const grp = (t === 0 || t === 3) ? 'outer' : 'dot';
      for (let i = 0; i < segments; i++) {
        edges.push({ a: ring(t, i), b: ring(t, i + 1), group: grp });
      }
    }

    for (let i = 0; i < segments; i += 2) {
      edges.push({ a: ring(0, i), b: ring(3, i), group: 'outer' });
    }

    const innerBase = vertices.length;
    const innerR = radius * 0.56;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * innerR, halfH + 0.01, -Math.sin(theta) * innerR]);
    }
    for (let i = 0; i < segments; i++) {
      edges.push({ a: innerBase + i, b: innerBase + ((i + 1) % segments), group: 'inner' });
    }

    return finalizeShape({
      name: 'database',
      label: 'Database Drum',
      summary: 'Three-tier schematic storage cylinder with glowing platter rings.',
      vertices,
      faces,
      edges,
      nodes: [ring(0, 0), ring(0, 3), ring(0, 6), ring(0, 9)],
      baseY: -0.96,
      baseRadius: 0.74,
      defaultAngles: { rx: 0.38, ry: 0.45, rz: 0.04 }
    });
  }

  function createPlotGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    addBox(vertices, faces, edges, {
      cx: 0.04, cy: -0.58, cz: 0,
      sx: 1.40, sy: 0.09, sz: 0.24,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: -0.61, cy: 0.04, cz: 0,
      sx: 0.09, sy: 1.32, sz: 0.24,
      group: 'outer'
    });

    const b1 = addBox(vertices, faces, edges, {
      cx: -0.25, cy: -0.32, cz: 0,
      sx: 0.22, sy: 0.44, sz: 0.24,
      group: 'outer'
    });
    const b2 = addBox(vertices, faces, edges, {
      cx: 0.11, cy: -0.14, cz: 0,
      sx: 0.22, sy: 0.80, sz: 0.24,
      group: 'outer'
    });
    const b3 = addBox(vertices, faces, edges, {
      cx: 0.47, cy: 0.06, cz: 0,
      sx: 0.22, sy: 1.20, sz: 0.24,
      group: 'outer'
    });

    const t0 = vertices.length;
    vertices.push([-0.25, 0.08, 0.14], [0.11, 0.44, 0.14], [0.47, 0.82, 0.14]);
    edges.push({ a: t0, b: t0 + 1, group: 'dot' });
    edges.push({ a: t0 + 1, b: t0 + 2, group: 'dot' });

    return finalizeShape({
      name: 'plot',
      label: 'Data Plot',
      summary: '3D bar chart and ascending trendline for analytics and modeling.',
      vertices,
      faces,
      edges,
      nodes: [t0, t0 + 1, t0 + 2, b1 + 2, b2 + 2, b3 + 2],
      baseY: -0.90,
      baseRadius: 0.82,
      defaultAngles: { rx: 0.26, ry: -0.46, rz: 0.02 }
    });
  }

  function createGearGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const teeth = 8;
    const rOuter = 0.80;
    const rRoot = 0.57;
    const rHole = 0.26;
    const outerPts = [];
    const innerPts = [];
    const outerStruts = [];

    for (let i = 0; i < teeth; i++) {
      const step = (Math.PI * 2) / teeth;
      const a0 = -(i * step);
      const profile = [
        [a0, rRoot],
        [a0 - step * 0.16, rOuter],
        [a0 - step * 0.46, rOuter],
        [a0 - step * 0.62, rRoot]
      ];
      for (let k = 0; k < profile.length; k++) {
        const [ang, r] = profile[k];
        const idx = outerPts.length;
        outerPts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
        innerPts.push([Math.cos(ang) * rHole, Math.sin(ang) * rHole]);
        if (k === 1 || k === 2) outerStruts.push(idx);
      }
    }

    const innerStruts = Array.from({ length: teeth }, (_, i) => i * 4);
    const { fO } = addRibbon(vertices, faces, edges, outerPts, innerPts, 0.15, {
      closed: true,
      outerStruts,
      innerStruts
    });

    const nodes = Array.from({ length: teeth }, (_, i) => fO(i * 4 + 1));

    return finalizeShape({
      name: 'gear',
      label: 'Automation Gear',
      summary: 'Eight-tooth extruded mechanical cog with hollow drive bore.',
      vertices,
      faces,
      edges,
      nodes,
      baseY: -0.98,
      baseRadius: 0.78,
      defaultAngles: { rx: 0.34, ry: 0.50, rz: 0.05 }
    });
  }

  function createServerGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const bayYs = [0.46, 0.00, -0.46];
    const bayIndices = [];

    for (const y of bayYs) {
      const idx = addBox(vertices, faces, edges, {
        cx: 0, cy: y, cz: 0,
        sx: 1.06, sy: 0.38, sz: 0.72,
        group: 'outer'
      });
      bayIndices.push(idx);

      addBox(vertices, faces, edges, {
        cx: -0.14, cy: y, cz: 0.37,
        sx: 0.54, sy: 0.09, sz: 0.03,
        group: 'inner'
      });
      addBox(vertices, faces, edges, {
        cx: 0.33, cy: y, cz: 0.37,
        sx: 0.11, sy: 0.11, sz: 0.04,
        group: 'dot'
      });
    }

    return finalizeShape({
      name: 'server',
      label: 'Server Rack',
      summary: 'Three-unit stacked server chassis with illuminated front status LEDs.',
      vertices,
      faces,
      edges,
      nodes: [bayIndices[0] + 2, bayIndices[0] + 3, bayIndices[2], bayIndices[2] + 1],
      baseY: -0.94,
      baseRadius: 0.76,
      defaultAngles: { rx: 0.28, ry: -0.52, rz: 0.03 }
    });
  }

  function createRobotGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const headIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.08, cz: 0,
      sx: 1.12, sy: 0.90, sz: 0.72,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: -0.63, cy: -0.08, cz: 0,
      sx: 0.14, sy: 0.30, sz: 0.24,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0.63, cy: -0.08, cz: 0,
      sx: 0.14, sy: 0.30, sz: 0.24,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.50, cz: 0,
      sx: 0.08, sy: 0.26, sz: 0.08,
      group: 'outer'
    });
    const tipIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.72, cz: 0,
      sx: 0.20, sy: 0.20, sz: 0.20,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: -0.26, cy: 0.07, cz: 0.38,
      sx: 0.20, sy: 0.20, sz: 0.06,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0.26, cy: 0.07, cz: 0.38,
      sx: 0.20, sy: 0.20, sz: 0.06,
      group: 'dot'
    });
    const mouthIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.26, cz: 0.38,
      sx: 0.62, sy: 0.14, sz: 0.05,
      group: 'inner'
    });
    const tickBase = vertices.length;
    vertices.push(
      [-0.11, -0.33, 0.41], [-0.11, -0.19, 0.41],
      [0.11, -0.33, 0.41], [0.11, -0.19, 0.41]
    );
    edges.push({ a: tickBase, b: tickBase + 1, group: 'inner' });
    edges.push({ a: tickBase + 2, b: tickBase + 3, group: 'inner' });

    return finalizeShape({
      name: 'robot',
      label: 'Robot Face',
      summary: 'Classic square robot head with glowing optics, grille, and antenna.',
      vertices,
      faces,
      edges,
      nodes: [headIdx + 2, headIdx + 3, tipIdx + 2, mouthIdx],
      baseY: -0.84,
      baseRadius: 0.76,
      defaultAngles: { rx: 0.22, ry: -0.40, rz: 0.03 }
    });
  }

  function createJequitibaGeometry() {
    // Monumental Brazilian Atlantic rainforest Jequitibá (Cariniana legalis):
    // flared buttress roots, tall columnar trunk, forked upper boughs, and a wide umbrella crown.
    const vertices = [];
    const faces = [];
    const edges = [];

    // Flared buttress root base gripping the ground
    const rootFlare = addFrustum(vertices, faces, edges, {
      yBot: -0.88, yTop: -0.66,
      rBot: 0.28, rTop: 0.13,
      segments: 6, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: false,
      ribStep: 1, group: 'outer', ribGroup: 'outer'
    });

    // Tall straight columnar trunk rising past center
    addFrustum(vertices, faces, edges, {
      yBot: -0.66, yTop: 0.12,
      rBot: 0.13, rTop: 0.095,
      segments: 6, capBot: false, capTop: false,
      drawBotRing: false, drawTopRing: false,
      ribStep: 2, group: 'outer', ribGroup: 'outer'
    });

    // Spreading Y-fork crown limbs reaching into the broad canopy lobes
    addLimb(vertices, faces, edges, [0, 0.04, 0], [-0.40, 0.36, 0.08], 0.075, 0.045, 'outer');
    addLimb(vertices, faces, edges, [0, 0.04, 0], [0.40, 0.34, -0.06], 0.075, 0.045, 'outer');
    addLimb(vertices, faces, edges, [0, 0.06, 0], [0.14, 0.36, 0.32], 0.065, 0.04, 'outer');
    addLimb(vertices, faces, edges, [0, 0.06, 0], [-0.14, 0.38, -0.34], 0.065, 0.04, 'outer');
    addLimb(vertices, faces, edges, [0, 0.08, 0], [0, 0.46, 0], 0.07, 0.045, 'outer');

    // Subtle asymmetric lower side bough (characteristic of emergent rainforest Jequitibás)
    addLimb(vertices, faces, edges, [0.06, -0.08, 0.02], [0.34, 0.04, 0.12], 0.045, 0.028, 'outer');

    // High central emergent umbrella crown
    const crown = addCanopyPuff(vertices, faces, edges, {
      cx: 0, cy: 0.62, cz: 0,
      rMid: 0.47, height: 0.44,
      segments: 6, group: 'outer', topGroup: 'dot'
    });

    // Four wide spreading perimeter foliage domes forming the broad flat-ish umbrella silhouette
    const leftLobe = addCanopyPuff(vertices, faces, edges, {
      cx: -0.48, cy: 0.45, cz: 0.10,
      rMid: 0.37, height: 0.32,
      segments: 6, group: 'outer', topGroup: 'outer'
    });
    const rightLobe = addCanopyPuff(vertices, faces, edges, {
      cx: 0.48, cy: 0.43, cz: -0.06,
      rMid: 0.37, height: 0.32,
      segments: 6, group: 'outer', topGroup: 'outer'
    });
    addCanopyPuff(vertices, faces, edges, {
      cx: 0.18, cy: 0.47, cz: 0.39,
      rMid: 0.33, height: 0.30,
      segments: 6, group: 'outer', topGroup: 'outer'
    });
    addCanopyPuff(vertices, faces, edges, {
      cx: -0.16, cy: 0.49, cz: -0.40,
      rMid: 0.34, height: 0.30,
      segments: 6, group: 'outer', topGroup: 'outer'
    });

    // Small lower side-bough foliage tuft
    addCanopyPuff(vertices, faces, edges, {
      cx: 0.38, cy: 0.11, cz: 0.14,
      rMid: 0.20, height: 0.17,
      segments: 6, group: 'outer', topGroup: 'outer'
    });

    return finalizeShape({
      name: 'jequitiba',
      label: 'Jequitibá',
      summary: 'Monumental Mata Atlântica giant and symbol tree of São Paulo, with flared roots and a wide umbrella crown.',
      vertices,
      faces,
      edges,
      nodes: [
        crown.upper.top(0), crown.upper.top(3),
        leftLobe.lower.top(3), rightLobe.lower.top(0),
        rootFlare.bot(0), rootFlare.bot(3)
      ],
      baseY: -0.96,
      baseRadius: 0.62,
      defaultAngles: { rx: 0.26, ry: -0.35, rz: 0.02 }
    });
  }

  function createAraucariaGeometry() {
    // Iconic Brazilian Araucária (Araucaria angustifolia):
    // tall straight cylindrical trunk with two radial whorls of upturned candelabra limbs
    // and flat-topped cupped needle tufts forming a broad chalice crown.
    const vertices = [];
    const faces = [];
    const edges = [];
    const nodes = [];

    // Modest base collar + tall ramrod-straight cylindrical trunk
    const rootBase = addFrustum(vertices, faces, edges, {
      yBot: -0.88, yTop: -0.72,
      rBot: 0.16, rTop: 0.10,
      segments: 6, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: false,
      ribStep: 2, group: 'outer', ribGroup: 'outer'
    });
    nodes.push(rootBase.bot(0), rootBase.bot(3));

    addFrustum(vertices, faces, edges, {
      yBot: -0.72, yTop: 0.56,
      rBot: 0.10, rTop: 0.065,
      segments: 6, capBot: false, capTop: false,
      drawBotRing: false, drawTopRing: false,
      ribStep: 2, group: 'outer', ribGroup: 'outer'
    });

    // Lower candelabra whorl: 5 long sweeping arms curving upward at the tips
    const lowerCount = 5;
    for (let i = 0; i < lowerCount; i++) {
      const ang = (i / lowerCount) * Math.PI * 2 + 0.18;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const start = [ca * 0.05, 0.24, sa * 0.05];
      const elbow = [ca * 0.54, 0.30, sa * 0.54];
      const tip = [ca * 0.70, 0.48, sa * 0.70];

      addLimb(vertices, faces, edges, start, elbow, 0.042, 0.030, 'outer');
      addLimb(vertices, faces, edges, elbow, tip, 0.030, 0.024, 'outer');

      const tuft = addAraucariaTuft(vertices, faces, edges, {
        cx: ca * 0.72, cy: 0.52, cz: sa * 0.72,
        rMid: 0.19, height: 0.17,
        segments: 5, group: 'outer', topGroup: 'outer'
      });
      nodes.push(tuft.upper.top(0));
    }

    // Upper candelabra whorl: 5 shorter interleaved arms rising into the flat-topped crown rim
    const upperCount = 5;
    for (let i = 0; i < upperCount; i++) {
      const ang = ((i + 0.5) / upperCount) * Math.PI * 2 + 0.18;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const start = [ca * 0.04, 0.42, sa * 0.04];
      const elbow = [ca * 0.33, 0.54, sa * 0.33];
      const tip = [ca * 0.45, 0.68, sa * 0.45];

      addLimb(vertices, faces, edges, start, elbow, 0.036, 0.026, 'outer');
      addLimb(vertices, faces, edges, elbow, tip, 0.026, 0.022, 'outer');

      const tuft = addAraucariaTuft(vertices, faces, edges, {
        cx: ca * 0.46, cy: 0.71, cz: sa * 0.46,
        rMid: 0.21, height: 0.18,
        segments: 5, group: 'outer', topGroup: 'dot'
      });
      if (i % 2 === 0) nodes.push(tuft.upper.top(0));
    }

    // Central terminal crown tuft completing the flat-topped chalice canopy
    const apexTuft = addAraucariaTuft(vertices, faces, edges, {
      cx: 0, cy: 0.75, cz: 0,
      rMid: 0.25, height: 0.18,
      segments: 6, group: 'outer', topGroup: 'dot'
    });
    nodes.push(apexTuft.upper.top(0), apexTuft.upper.top(3));

    return finalizeShape({
      name: 'araucaria',
      label: 'Araucária',
      summary: 'Iconic Brazilian candelabra pine with a straight columnar trunk and radial whorls of upturned needle tufts. Formerly known as pinheiro-de-são-paulo (São Paulo pine).',
      vertices,
      faces,
      edges,
      nodes,
      baseY: -0.96,
      baseRadius: 0.62,
      defaultAngles: { rx: 0.26, ry: 0.32, rz: 0.02 }
    });
  }

  function createCoinGeometry() {
    // Classic standing minted coin with reeded edge, raised rim borders,
    // obverse "1" numeral relief, and reverse diamond mint crest.
    const vertices = [];
    const faces = [];
    const edges = [];

    const segments = 16;
    const rOuter = 0.78;
    const rRim = 0.63;
    const halfT = 0.105;

    const frontBase = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rOuter, Math.sin(theta) * rOuter, halfT]);
    }
    const backBase = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rOuter, Math.sin(theta) * rOuter, -halfT]);
    }

    const f = i => frontBase + (i % segments);
    const b = i => backBase + (i % segments);

    // Front (+Z) and back (-Z) disc faces
    faces.push({
      indices: Array.from({ length: segments }, (_, i) => f(i)),
      group: 'outer'
    });
    faces.push({
      indices: Array.from({ length: segments }, (_, i) => b((segments - i) % segments)),
      group: 'outer'
    });

    // Cylindrical milled rim quads + perimeter & reeded edge ribs
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      faces.push({ indices: [f(i), b(i), b(next), f(next)], group: 'outer' });
      edges.push({ a: f(i), b: f(next), group: 'outer' });
      edges.push({ a: b(i), b: b(next), group: 'outer' });
      edges.push({ a: f(i), b: b(i), group: i % 2 === 0 ? 'outer' : 'inner' });
    }

    // Inner raised rim rings on both obverse and reverse faces
    const frontRim = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rRim, Math.sin(theta) * rRim, halfT + 0.015]);
    }
    const backRim = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rRim, Math.sin(theta) * rRim, -(halfT + 0.015)]);
    }
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      edges.push({ a: frontRim + i, b: frontRim + next, group: 'inner' });
      edges.push({ a: backRim + i, b: backRim + next, group: 'inner' });
    }

    // Obverse (+Z) embossed "1" denomination relief
    const stemIdx = addBox(vertices, faces, edges, {
      cx: 0.02, cy: 0.02, cz: halfT + 0.025,
      sx: 0.15, sy: 0.62, sz: 0.04,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: -0.09, cy: 0.22, cz: halfT + 0.025,
      sx: 0.18, sy: 0.11, sz: 0.04,
      rz: 0.52,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0.01, cy: -0.29, cz: halfT + 0.025,
      sx: 0.42, sy: 0.11, sz: 0.04,
      group: 'dot'
    });

    // Reverse (-Z) embossed mint diamond crest & inner boss
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: -(halfT + 0.022),
      sx: 0.42, sy: 0.42, sz: 0.036,
      rz: Math.PI / 4,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0, cz: -(halfT + 0.032),
      sx: 0.16, sy: 0.16, sz: 0.028,
      group: 'inner'
    });

    return finalizeShape({
      name: 'coin',
      label: 'Coin',
      summary: 'A coin! I wonder what material that coin is made of.',
      vertices,
      faces,
      edges,
      nodes: [f(0), f(4), f(8), f(12), stemIdx + 2, stemIdx + 3],
      baseY: -0.96,
      baseRadius: 0.72,
      defaultAngles: { rx: 0.22, ry: -0.48, rz: 0.03 }
    });
  }

  function createParishGeometry() {
    // Small village parish / chapel with gabled nave, rear sanctuary apse,
    // front bell tower with arched belfry openings, spire, and crowning cross.
    const vertices = [];
    const faces = [];
    const edges = [];

    // Stone plinth foundation
    const plinthIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.76, cz: -0.02,
      sx: 0.92, sy: 0.10, sz: 1.24,
      group: 'outer'
    });

    // Main nave body
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.45, cz: -0.06,
      sx: 0.74, sy: 0.52, sz: 0.90,
      group: 'outer'
    });

    // Pitched gabled roof over the nave
    const roofIdx = addGableRoof(vertices, faces, edges, {
      cx: 0, cz: -0.06,
      yBase: -0.19, yPeak: 0.16,
      sx: 0.84, sz: 0.96,
      group: 'outer'
    });

    // Rear sanctuary apse & lower gable
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.50, cz: -0.58,
      sx: 0.44, sy: 0.42, sz: 0.22,
      group: 'outer'
    });
    addGableRoof(vertices, faces, edges, {
      cx: 0, cz: -0.58,
      yBase: -0.29, yPeak: -0.12,
      sx: 0.48, sz: 0.24,
      group: 'outer'
    });

    // Front bell tower rising above the entrance facade
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.12, cz: 0.36,
      sx: 0.36, sy: 1.18, sz: 0.34,
      group: 'outer'
    });

    // Entrance portal & illuminated belfry arches
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.56, cz: 0.54,
      sx: 0.18, sy: 0.30, sz: 0.04,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.30, cz: 0.54,
      sx: 0.14, sy: 0.20, sz: 0.03,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.30, cz: 0.18,
      sx: 0.14, sy: 0.20, sz: 0.03,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: -0.19, cy: 0.30, cz: 0.36,
      sx: 0.03, sy: 0.20, sz: 0.14,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0.19, cy: 0.30, cz: 0.36,
      sx: 0.03, sy: 0.20, sz: 0.14,
      group: 'dot'
    });

    // Side lancet windows along both nave walls
    for (const zOff of [-0.26, 0.06]) {
      addBox(vertices, faces, edges, {
        cx: -0.38, cy: -0.42, cz: zOff,
        sx: 0.03, sy: 0.22, sz: 0.11,
        group: 'dot'
      });
      addBox(vertices, faces, edges, {
        cx: 0.38, cy: -0.42, cz: zOff,
        sx: 0.03, sy: 0.22, sz: 0.11,
        group: 'dot'
      });
    }

    // Steeple spire + glowing cross at the peak
    const spireIdx = addSpire(vertices, faces, edges, {
      cx: 0, cz: 0.36,
      yBase: 0.47, yApex: 0.78,
      sx: 0.40, sz: 0.38,
      group: 'outer'
    });
    const crossIdx = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.88, cz: 0.36,
      sx: 0.045, sy: 0.22, sz: 0.045,
      group: 'dot'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.91, cz: 0.36,
      sx: 0.16, sy: 0.042, sz: 0.045,
      group: 'dot'
    });

    return finalizeShape({
      name: 'parish',
      label: 'Small Parish',
      summary: '... a... parish?',
      vertices,
      faces,
      edges,
      nodes: [spireIdx, crossIdx + 2, roofIdx + 2, roofIdx + 5, plinthIdx, plinthIdx + 1],
      baseY: -0.92,
      baseRadius: 0.82,
      defaultAngles: { rx: 0.28, ry: -0.56, rz: 0.02 }
    });
  }

  function createZombieHandGeometry() {
    // Severed undead hand clawing upward: ragged wrist stump with exposed
    // radius/ulna bone stubs, gnarled palm, and five crooked curled fingers.
    const vertices = [];
    const faces = [];
    const edges = [];
    const nodes = [];

    // Ragged severed wrist stump
    const wrist = addFrustum(vertices, faces, edges, {
      cx: 0, cz: -0.04,
      yBot: -0.78, yTop: -0.44,
      rBot: 0.17, rTop: 0.21,
      segments: 6, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: true,
      ribStep: 1, group: 'outer', ribGroup: 'outer'
    });
    nodes.push(wrist.bot(0), wrist.bot(3));

    // Exposed severed forearm bone stubs (radius & ulna) jutting from the stump
    const radiusBone = addFrustum(vertices, faces, edges, {
      cx: -0.075, cz: -0.04,
      yBot: -0.94, yTop: -0.74,
      rBot: 0.055, rTop: 0.045,
      segments: 5, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: false,
      ribStep: 2, group: 'dot', ribGroup: 'dot'
    });
    const ulnaBone = addFrustum(vertices, faces, edges, {
      cx: 0.075, cz: -0.05,
      yBot: -0.89, yTop: -0.74,
      rBot: 0.048, rTop: 0.040,
      segments: 5, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: false,
      ribStep: 2, group: 'dot', ribGroup: 'dot'
    });
    nodes.push(radiusBone.bot(0), ulnaBone.bot(2));

    // Gnarled palm & bony knuckle ridge
    addBox(vertices, faces, edges, {
      cx: 0.01, cy: -0.18, cz: 0.00,
      sx: 0.62, sy: 0.54, sz: 0.20,
      rx: 0.10,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0.02, cy: 0.10, cz: 0.04,
      sx: 0.66, sy: 0.14, sz: 0.21,
      rx: 0.16,
      group: 'outer'
    });

    // Subtle internal metacarpal bone lines inside the translucent palm
    const metaBase = vertices.length;
    vertices.push(
      [0, -0.42, 0.01],
      [-0.22, 0.08, 0.04],
      [-0.06, 0.10, 0.04],
      [0.12, 0.09, 0.04],
      [0.26, 0.06, 0.03]
    );
    for (let i = 1; i <= 4; i++) {
      edges.push({ a: metaBase, b: metaBase + i, group: 'inner' });
    }

    // Five crooked, clawing undead fingers (each built from 3 articulated phalanges)
    const fingers = [
      // Thumb: splayed left, hooking inward
      [
        { p0: [-0.28, -0.26, 0.04], p1: [-0.56, -0.10, 0.18], r0: 0.080, r1: 0.064, group: 'outer' },
        { p0: [-0.56, -0.10, 0.18], p1: [-0.58, 0.12, 0.34], r0: 0.064, r1: 0.046, group: 'outer' },
        { p0: [-0.58, 0.12, 0.34], p1: [-0.44, 0.22, 0.44], r0: 0.046, r1: 0.024, group: 'dot', capTop: true }
      ],
      // Index finger
      [
        { p0: [-0.24, 0.14, 0.06], p1: [-0.31, 0.46, 0.12], r0: 0.068, r1: 0.056, group: 'outer' },
        { p0: [-0.31, 0.46, 0.12], p1: [-0.32, 0.69, 0.28], r0: 0.056, r1: 0.044, group: 'outer' },
        { p0: [-0.32, 0.69, 0.28], p1: [-0.27, 0.72, 0.46], r0: 0.044, r1: 0.024, group: 'dot', capTop: true }
      ],
      // Middle finger (tallest claw)
      [
        { p0: [-0.06, 0.16, 0.06], p1: [-0.07, 0.54, 0.10], r0: 0.072, r1: 0.058, group: 'outer' },
        { p0: [-0.07, 0.54, 0.10], p1: [-0.06, 0.80, 0.26], r0: 0.058, r1: 0.045, group: 'outer' },
        { p0: [-0.06, 0.80, 0.26], p1: [-0.04, 0.82, 0.45], r0: 0.045, r1: 0.024, group: 'dot', capTop: true }
      ],
      // Ring finger (twisted slightly inward)
      [
        { p0: [0.13, 0.14, 0.05], p1: [0.18, 0.46, 0.14], r0: 0.066, r1: 0.052, group: 'outer' },
        { p0: [0.18, 0.46, 0.14], p1: [0.16, 0.66, 0.31], r0: 0.052, r1: 0.040, group: 'outer' },
        { p0: [0.16, 0.66, 0.31], p1: [0.11, 0.62, 0.47], r0: 0.040, r1: 0.022, group: 'dot', capTop: true }
      ],
      // Pinky finger (splayed & crooked)
      [
        { p0: [0.29, 0.10, 0.03], p1: [0.42, 0.34, 0.12], r0: 0.056, r1: 0.044, group: 'outer' },
        { p0: [0.42, 0.34, 0.12], p1: [0.46, 0.49, 0.26], r0: 0.044, r1: 0.034, group: 'outer' },
        { p0: [0.46, 0.49, 0.26], p1: [0.39, 0.47, 0.39], r0: 0.034, r1: 0.020, group: 'dot', capTop: true }
      ]
    ];

    for (const segmentsList of fingers) {
      let tipBase = 0;
      for (const seg of segmentsList) {
        tipBase = addLimb(vertices, faces, edges, seg.p0, seg.p1, seg.r0, seg.r1, seg.group, { capTop: Boolean(seg.capTop) });
      }
      nodes.push(tipBase + 4);
    }

    return finalizeShape({
      name: 'zombie-hand',
      label: 'Severed Zombie Hand',
      summary: 'Zombie hand? Oh no, another zombie game?',
      vertices,
      faces,
      edges,
      nodes,
      baseY: -0.98,
      baseRadius: 0.68,
      defaultAngles: { rx: 0.22, ry: -0.42, rz: 0.04 }
    });
  }

  function createTrophyGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    // Stepped pedestal base + engraved front plaque
    const plinthLow = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.78, cz: 0,
      sx: 0.78, sy: 0.14, sz: 0.56,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.64, cz: 0,
      sx: 0.56, sy: 0.14, sz: 0.42,
      group: 'outer'
    });
    const plaque = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.78, cz: 0.295,
      sx: 0.42, sy: 0.08, sz: 0.03,
      group: 'dot'
    });

    // Tapered stem & collar
    addFrustum(vertices, faces, edges, {
      yBot: -0.57, yTop: -0.34,
      rBot: 0.18, rTop: 0.09,
      segments: 6, capBot: false, capTop: false,
      drawBotRing: true, drawTopRing: true,
      ribStep: 1, group: 'outer', ribGroup: 'inner'
    });
    addFrustum(vertices, faces, edges, {
      yBot: -0.34, yTop: -0.18,
      rBot: 0.09, rTop: 0.20,
      segments: 6, capBot: false, capTop: false,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: 'outer', ribGroup: 'inner'
    });

    // Chalice bowl (lower taper + flared upper rim)
    addFrustum(vertices, faces, edges, {
      yBot: -0.18, yTop: 0.26,
      rBot: 0.20, rTop: 0.46,
      segments: 8, capBot: true, capTop: false,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: 'outer', ribGroup: 'outer'
    });
    const cupTop = addFrustum(vertices, faces, edges, {
      yBot: 0.26, yTop: 0.66,
      rBot: 0.46, rTop: 0.54,
      segments: 8, capBot: false, capTop: true,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: 'outer', ribGroup: 'outer'
    });

    // Floating holographic star diamond nested in the cup mouth
    const core = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.56, cz: 0,
      sx: 0.20, sy: 0.20, sz: 0.20,
      rx: Math.PI / 4, rz: Math.PI / 4,
      group: 'dot'
    });

    // Symmetrical left & right chalice ear handles
    const handlePairs = [
      [[0.48, 0.54, 0], [0.76, 0.48, 0], 0.055, 0.048],
      [[0.76, 0.48, 0], [0.72, 0.16, 0], 0.048, 0.045],
      [[0.72, 0.16, 0], [0.36, 0.04, 0], 0.045, 0.050]
    ];
    for (const side of [1, -1]) {
      for (const [p0, p1, r0, r1] of handlePairs) {
        addLimb(
          vertices, faces, edges,
          [p0[0] * side, p0[1], p0[2]],
          [p1[0] * side, p1[1], p1[2]],
          r0, r1, 'outer'
        );
      }
    }

    return finalizeShape({
      name: 'trophy',
      label: 'Achievement Trophy',
      summary: 'Holographic chalice commemorating an uncovered secret.',
      vertices,
      faces,
      edges,
      nodes: [
        plinthLow, plinthLow + 1,
        plaque + 2,
        cupTop.top(0), cupTop.top(2), cupTop.top(4), cupTop.top(6),
        core + 2
      ],
      baseY: -0.98,
      baseRadius: 0.72,
      defaultAngles: { rx: 0.24, ry: 0.44, rz: 0.03 }
    });
  }

  function createCrucifixGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    // Latin cross beams (tall vertical stipes, raised horizontal patibulum)
    const stipes = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.02, cz: -0.02,
      sx: 0.21, sy: 2.12, sz: 0.14,
      group: 'outer'
    });
    const patibulum = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.48, cz: -0.02,
      sx: 1.38, sy: 0.19, sz: 0.14,
      group: 'outer'
    });

    // Titulus (INRI) plaque above the head & suppedaneum footrest
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.84, cz: 0.07,
      sx: 0.30, sy: 0.12, sz: 0.04,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: 0, cy: -0.60, cz: 0.09,
      sx: 0.20, sy: 0.06, sz: 0.12,
      group: 'inner'
    });

    // Corpus of Jesus on the front (+Z) face of the cross
    // Head (sculpted two-tier faceted form, gently inclined)
    addFrustum(vertices, faces, edges, {
      cx: 0.02, cz: 0.12,
      yBot: 0.54, yTop: 0.62,
      rBot: 0.068, rTop: 0.092,
      segments: 6, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: true,
      ribStep: 2, group: 'dot', ribGroup: 'dot'
    });
    const headTop = addFrustum(vertices, faces, edges, {
      cx: 0.02, cz: 0.12,
      yBot: 0.62, yTop: 0.72,
      rBot: 0.092, rTop: 0.066,
      segments: 6, capBot: false, capTop: true,
      drawBotRing: false, drawTopRing: true,
      ribStep: 2, group: 'dot', ribGroup: 'dot'
    });

    // Radiant nimbus / crown ring framing the head
    const haloBase = vertices.length;
    const haloSegments = 10;
    const haloRadius = 0.21;
    for (let i = 0; i < haloSegments; i++) {
      const theta = (i / haloSegments) * Math.PI * 2;
      vertices.push([
        0.01 + Math.cos(theta) * haloRadius,
        0.63 + Math.sin(theta) * haloRadius,
        0.06
      ]);
    }
    for (let i = 0; i < haloSegments; i++) {
      edges.push({ a: haloBase + i, b: haloBase + ((i + 1) % haloSegments), group: 'dot' });
    }

    // Neck & sculpted upper torso (ribcage)
    addLimb(vertices, faces, edges, [0.01, 0.55, 0.11], [0, 0.47, 0.11], 0.044, 0.054, 'dot');
    addFrustum(vertices, faces, edges, {
      cx: 0, cz: 0.11,
      yBot: 0.16, yTop: 0.47,
      rBot: 0.095, rTop: 0.145,
      segments: 6, capBot: false, capTop: true,
      drawBotRing: true, drawTopRing: true,
      ribStep: 2, group: 'dot', ribGroup: 'inner'
    });

    // Waist & draped perizonium (loincloth)
    addFrustum(vertices, faces, edges, {
      cx: 0, cz: 0.11,
      yBot: -0.08, yTop: 0.16,
      rBot: 0.125, rTop: 0.095,
      segments: 6, capBot: true, capTop: false,
      drawBotRing: true, drawTopRing: false,
      ribStep: 2, group: 'outer', ribGroup: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: 0.07, cy: -0.05, cz: 0.15,
      sx: 0.09, sy: 0.17, sz: 0.055,
      rz: -0.22,
      group: 'inner'
    });

    // Outstretched arms along the patibulum to nailed palms
    addLimb(vertices, faces, edges, [-0.13, 0.43, 0.11], [-0.36, 0.45, 0.10], 0.052, 0.044, 'dot');
    addLimb(vertices, faces, edges, [-0.36, 0.45, 0.10], [-0.57, 0.48, 0.08], 0.044, 0.036, 'dot', { capTop: true });
    const leftHand = addBox(vertices, faces, edges, {
      cx: -0.60, cy: 0.48, cz: 0.08,
      sx: 0.08, sy: 0.07, sz: 0.05,
      group: 'dot'
    });

    addLimb(vertices, faces, edges, [0.13, 0.43, 0.11], [0.36, 0.45, 0.10], 0.052, 0.044, 'dot');
    addLimb(vertices, faces, edges, [0.36, 0.45, 0.10], [0.57, 0.48, 0.08], 0.044, 0.036, 'dot', { capTop: true });
    const rightHand = addBox(vertices, faces, edges, {
      cx: 0.60, cy: 0.48, cz: 0.08,
      sx: 0.08, sy: 0.07, sz: 0.05,
      group: 'dot'
    });

    // Legs & crossed feet at the suppedaneum
    addLimb(vertices, faces, edges, [-0.055, -0.06, 0.11], [-0.048, -0.32, 0.155], 0.055, 0.045, 'dot');
    addLimb(vertices, faces, edges, [0.055, -0.06, 0.11], [0.048, -0.32, 0.155], 0.055, 0.045, 'dot');
    addLimb(vertices, faces, edges, [-0.048, -0.32, 0.155], [-0.018, -0.56, 0.11], 0.044, 0.033, 'dot', { capTop: true });
    addLimb(vertices, faces, edges, [0.048, -0.32, 0.155], [0.018, -0.56, 0.11], 0.044, 0.033, 'dot', { capTop: true });
    const feet = addBox(vertices, faces, edges, {
      cx: 0, cy: -0.56, cz: 0.12,
      sx: 0.09, sy: 0.07, sz: 0.09,
      group: 'dot'
    });

    return finalizeShape({
      name: 'crucifix',
      label: 'Latin Crucifix',
      summary: 'He died for our sins.',
      vertices,
      faces,
      edges,
      nodes: [
        stipes + 2, stipes + 3,
        patibulum, patibulum + 1,
        headTop.top(0),
        leftHand + 2, rightHand + 2,
        feet + 2
      ],
      baseY: -1.16,
      baseRadius: 0.72,
      defaultAngles: { rx: 0.12, ry: -0.22, rz: 0 }
    });
  }

  function createMedalGeometry() {
    const vertices = [];
    const faces = [];
    const edges = [];

    const segments = 12;
    const cy = -0.18;
    const rOuter = 0.56;
    const rRim = 0.44;
    const halfT = 0.085;

    const frontBase = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rOuter, cy + Math.sin(theta) * rOuter, halfT]);
    }
    const backBase = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rOuter, cy + Math.sin(theta) * rOuter, -halfT]);
    }

    const f = i => frontBase + (i % segments);
    const b = i => backBase + (i % segments);

    // Front (+Z) and back (-Z) medallion disc faces
    faces.push({
      indices: Array.from({ length: segments }, (_, i) => f(i)),
      group: 'outer'
    });
    faces.push({
      indices: Array.from({ length: segments }, (_, i) => b((segments - i) % segments)),
      group: 'outer'
    });

    // Cylindrical milled edge
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      faces.push({ indices: [f(i), b(i), b(next), f(next)], group: 'outer' });
      edges.push({ a: f(i), b: f(next), group: 'outer' });
      edges.push({ a: b(i), b: b(next), group: 'outer' });
      edges.push({ a: f(i), b: b(i), group: i % 2 === 0 ? 'outer' : 'inner' });
    }

    // Inner recessed bezel rings on front and back
    const frontRim = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rRim, cy + Math.sin(theta) * rRim, halfT + 0.014]);
    }
    const backRim = vertices.length;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      vertices.push([Math.cos(theta) * rRim, cy + Math.sin(theta) * rRim, -(halfT + 0.014)]);
    }
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      edges.push({ a: frontRim + i, b: frontRim + next, group: 'inner' });
      edges.push({ a: backRim + i, b: backRim + next, group: 'inner' });
    }

    // Raised 5-point star crest on both obverse (+Z) and reverse (-Z)
    const starTips = [];
    for (const side of [1, -1]) {
      const zStar = side * (halfT + 0.025);
      addBox(vertices, faces, edges, {
        cx: 0, cy, cz: zStar,
        sx: 0.14, sy: 0.14, sz: 0.04,
        rz: Math.PI / 4,
        group: 'dot'
      });
      for (let k = 0; k < 5; k++) {
        const theta = Math.PI / 2 + (k / 5) * Math.PI * 2;
        const tipX = Math.cos(theta) * 0.35;
        const tipY = cy + Math.sin(theta) * 0.35;
        const limbBase = addLimb(
          vertices, faces, edges,
          [0, cy, zStar],
          [tipX, tipY, zStar],
          0.068, 0.014, 'dot', { capTop: true }
        );
        if (side === 1) starTips.push(limbBase + 4);
      }
    }

    // Suspension clasp bar, V-ribbon drape, and top pin bar
    addBox(vertices, faces, edges, {
      cx: 0, cy: 0.44, cz: 0,
      sx: 0.40, sy: 0.08, sz: 0.11,
      group: 'outer'
    });
    addBox(vertices, faces, edges, {
      cx: -0.15, cy: 0.69, cz: 0,
      sx: 0.21, sy: 0.44, sz: 0.05,
      rz: 0.24,
      group: 'inner'
    });
    addBox(vertices, faces, edges, {
      cx: 0.15, cy: 0.69, cz: 0,
      sx: 0.21, sy: 0.44, sz: 0.05,
      rz: -0.24,
      group: 'inner'
    });
    const topBar = addBox(vertices, faces, edges, {
      cx: 0, cy: 0.91, cz: 0,
      sx: 0.62, sy: 0.08, sz: 0.09,
      group: 'outer'
    });

    return finalizeShape({
      name: 'medal',
      label: 'Completion Medal',
      summary: 'Awarded for uncovering every secret hidden across niaev.github.io.',
      vertices,
      faces,
      edges,
      nodes: [f(0), f(3), f(6), f(9), topBar + 2, topBar + 3, ...starTips],
      baseY: -0.96,
      baseRadius: 0.70,
      defaultAngles: { rx: 0.20, ry: 0.42, rz: 0.03 }
    });
  }

  const SHAPES = {
    cube: createCubeGeometry(),
    pyramid: createPyramidGeometry(),
    question: createQuestionGeometry(),
    laptop: createLaptopGeometry(),
    controller: createControllerGeometry(),
    lock: createLockGeometry(),
    circuit: createCircuitGeometry(),
    code: createCodeGeometry(),
    database: createDatabaseGeometry(),
    plot: createPlotGeometry(),
    gear: createGearGeometry(),
    server: createServerGeometry(),
    robot: createRobotGeometry(),
    jequitiba: createJequitibaGeometry(),
    araucaria: createAraucariaGeometry(),
    coin: createCoinGeometry(),
    parish: createParishGeometry(),
    'zombie-hand': createZombieHandGeometry(),
    trophy: createTrophyGeometry(),
    crucifix: createCrucifixGeometry(),
    medal: createMedalGeometry()
  };

  // Hidden preview-dialog secrets unlocked by pinging specific upcoming "?" holograms
  const UPCOMING_SECRETS = {
    numismatics: {
      pings: 47,
      shape: 'coin',
      context: 'Signal Intercepted · Upcoming Project',
      title: 'Coin',
      summary: 'A coin! I wonder what material that coin is made of.',
      stageTag: 'SECRET · COIN'
    },
    religious: {
      pings: 7,
      shape: 'parish',
      context: 'Signal Intercepted · Upcoming Project',
      title: 'Small Parish',
      summary: '... a... parish?',
      stageTag: 'SECRET · PARISH'
    },
    game: {
      pings: 5,
      shape: 'zombie-hand',
      context: 'Signal Intercepted · Upcoming Project',
      title: 'Severed Zombie Hand',
      summary: 'Zombie hand? Oh no, another zombie game?',
      stageTag: 'SECRET · ZOMBIE HAND'
    }
  };

  function getShapeGeometry(name) {
    return SHAPES[name] || SHAPES.cube;
  }

  function resolvePalette(tone) {
    if (tone === 'off') {
      return {
        faceFill: [56, 70, 80],
        innerFill: [44, 56, 64],
        frontEdge: 'rgba(112, 130, 144, 0.44)',
        frontGlowWide: 'rgba(60, 76, 88, 0.04)',
        frontGlowMid: 'rgba(72, 88, 100, 0.06)',
        backEdge: 'rgba(66, 80, 92, 0.22)',
        innerEdge: 'rgba(84, 100, 112, 0.26)',
        dotEdge: 'rgba(116, 134, 148, 0.36)',
        dotGlowWide: 'rgba(60, 76, 88, 0.04)',
        nodeColor: 'rgba(114, 132, 146, 0.30)',
        scanline: 'rgba(90, 108, 120, 0.04)',
        sweep: 'rgba(100, 120, 134, 0)',
        baseRing: 'rgba(80, 96, 108, 0.16)',
        pulseRing: 'rgba(100, 120, 134, 0.25)',
        unlit: true
      };
    }

    if (tone === 'gold') {
      return {
        faceFill: [244, 206, 126],
        innerFill: [255, 228, 168],
        frontEdge: '#fff4d6',
        frontGlowWide: 'rgba(255, 198, 92, 0.24)',
        frontGlowMid: 'rgba(255, 214, 126, 0.36)',
        backEdge: 'rgba(208, 164, 86, 0.38)',
        innerEdge: 'rgba(244, 198, 112, 0.62)',
        dotEdge: '#fffaf0',
        dotGlowWide: 'rgba(255, 218, 134, 0.34)',
        nodeColor: '#fff6de',
        scanline: 'rgba(255, 232, 178, 0.14)',
        sweep: 'rgba(255, 242, 204, 0.34)',
        baseRing: 'rgba(244, 198, 112, 0.34)',
        pulseRing: 'rgba(255, 222, 144, 0.85)'
      };
    }

    if (tone === 'radiant') {
      return {
        faceFill: [204, 236, 255],
        innerFill: [232, 246, 255],
        frontEdge: '#ffffff',
        frontGlowWide: 'rgba(168, 224, 255, 0.28)',
        frontGlowMid: 'rgba(210, 242, 255, 0.44)',
        backEdge: 'rgba(146, 206, 242, 0.42)',
        innerEdge: 'rgba(196, 234, 255, 0.66)',
        dotEdge: '#ffffff',
        dotGlowWide: 'rgba(220, 246, 255, 0.42)',
        nodeColor: '#ffffff',
        scanline: 'rgba(224, 246, 255, 0.12)',
        sweep: 'rgba(255, 255, 255, 0.36)',
        baseRing: 'rgba(184, 230, 255, 0.34)',
        pulseRing: 'rgba(232, 248, 255, 0.90)'
      };
    }

    if (tone === 'beacon') {
      return {
        faceFill: [148, 214, 250],
        innerFill: [255, 166, 128],
        frontEdge: '#eef8ff',
        frontGlowWide: 'rgba(122, 210, 255, 0.22)',
        frontGlowMid: 'rgba(122, 210, 255, 0.36)',
        backEdge: 'rgba(104, 184, 232, 0.40)',
        innerEdge: 'rgba(255, 148, 118, 0.72)',
        dotEdge: '#ffe5d6',
        dotGlowWide: 'rgba(255, 138, 107, 0.28)',
        nodeColor: '#ffd4c4',
        scanline: 'rgba(186, 234, 255, 0.16)',
        sweep: 'rgba(255, 206, 184, 0.34)',
        baseRing: 'rgba(255, 152, 122, 0.34)',
        pulseRing: 'rgba(255, 152, 122, 0.85)'
      };
    }

    return {
      faceFill: [139, 204, 244],
      innerFill: [180, 230, 255],
      frontEdge: '#e6f6ff',
      frontGlowWide: 'rgba(92, 196, 255, 0.22)',
      frontGlowMid: 'rgba(118, 212, 255, 0.34)',
      backEdge: 'rgba(92, 174, 224, 0.36)',
      innerEdge: 'rgba(139, 204, 244, 0.56)',
      dotEdge: '#f4fbff',
      dotGlowWide: 'rgba(130, 212, 255, 0.30)',
      nodeColor: '#f2fbff',
      scanline: 'rgba(190, 235, 255, 0.14)',
      sweep: 'rgba(220, 246, 255, 0.32)',
      baseRing: 'rgba(139, 204, 244, 0.32)',
      pulseRing: 'rgba(166, 225, 255, 0.85)'
    };
  }

  // Reusable scratch collections & scanline pattern cache to eliminate per-frame GC stalls
  const scratchFrontEdges = new Set();
  const scanlinePatterns = new WeakMap();

  function getScanlinePattern(ctx, color, pitch) {
    if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
    const key = `${color}|${pitch}`;
    let cache = scanlinePatterns.get(ctx);
    if (!cache) {
      cache = new Map();
      scanlinePatterns.set(ctx, cache);
    }
    if (cache.has(key)) return cache.get(key);

    const tile = document.createElement('canvas');
    tile.width = 1;
    tile.height = pitch;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    tctx.fillStyle = color;
    tctx.fillRect(0, 0, 1, 1);
    const pattern = ctx.createPattern(tile, 'repeat');
    cache.set(key, pattern);
    return pattern;
  }

  function renderHologramFrame(ctx, width, height, shape, state) {
    const {
      rx,
      ry,
      rz = 0,
      time = 0,
      vhs = false,
      reducedMotion = false,
      tone = 'ice',
      pulse = 0,
      hovered = false,
      showBase = true,
      glitchOffset = 0,
      fovScale = DEFAULT_FOV_SCALE
    } = state;

    const palette = resolvePalette(tone);
    const unlit = Boolean(palette.unlit);
    const minDim = Math.min(width, height);
    const compact = minDim <= 90;
    const bob = (reducedMotion || unlit) ? 0 : Math.sin(time * 2.1) * 0.04;

    ctx.clearRect(0, 0, width, height);
    ctx.save();

    if (showBase && !compact) {
      const ringSegments = 24;
      const ringTilt = rx * 0.45 + 0.16;
      const ringSpin = ry * 0.25;
      ctx.beginPath();
      for (let i = 0; i < ringSegments; i++) {
        const theta = (i / ringSegments) * Math.PI * 2;
        const rp = rotatePoint([
          Math.cos(theta) * shape.baseRadius,
          shape.baseY,
          Math.sin(theta) * shape.baseRadius
        ], ringTilt, ringSpin, 0);
        const pt = projectPoint(rp, width, height, { fovScale });
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.strokeStyle = palette.baseRing;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const centerBase = projectPoint(rotatePoint([0, shape.baseY, 0], ringTilt, 0, 0), width, height, { fovScale });
      const grad = ctx.createRadialGradient(
        centerBase.x, centerBase.y, 2,
        centerBase.x, centerBase.y - height * 0.18, width * 0.42
      );
      grad.addColorStop(0, tone === 'beacon' ? 'rgba(255, 145, 118, 0.16)' : 'rgba(110, 198, 248, 0.18)');
      grad.addColorStop(1, 'rgba(110, 198, 248, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Transform & project all vertices once, tracking tight 2D bounding box
    const verts = shape.vertices;
    const vLen = verts.length;
    const transformed = new Array(vLen);
    const projected = new Array(vLen);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cz = rz ? Math.cos(rz) : 1;
    const sz = rz ? Math.sin(rz) : 0;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const baseProj = minDim * 0.5 * fovScale * DEFAULT_CAMERA_Z * 0.36;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;

    for (let i = 0; i < vLen; i++) {
      const v = verts[i];
      const vx = v[0];
      const vy = v[1] + bob;
      const vz = v[2];

      const x1 = vx * cy + vz * sy;
      const z1 = -vx * sy + vz * cy;
      const y2 = vy * cx - z1 * sx;
      const z2 = vy * sx + z1 * cx;
      const x3 = rz ? (x1 * cz - y2 * sz) : x1;
      const y3 = rz ? (x1 * sz + y2 * cz) : y2;

      transformed[i] = [x3, y3, z2];
      const denom = DEFAULT_CAMERA_Z - z2 > 0.5 ? DEFAULT_CAMERA_Z - z2 : 0.5;
      const s = baseProj / denom;
      const px = halfW + x3 * s + glitchOffset;
      const py = halfH - y3 * s;
      projected[i] = { x: px, y: py, z: z2 };

      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    // Classify faces back-to-front and mark front-facing edges via packed integer keys
    const shapeFaces = shape.faces;
    const fLen = shapeFaces.length;
    const preparedFaces = new Array(fLen);
    scratchFrontEdges.clear();

    for (let i = 0; i < fLen; i++) {
      const face = shapeFaces[i];
      const ids = face.indices;
      const n = faceNormal(transformed, ids);
      let zSum = 0;
      for (let k = 0; k < ids.length; k++) zSum += transformed[ids[k]][2];
      preparedFaces[i] = {
        indices: ids,
        group: face.group,
        normalZ: n[2],
        depth: zSum / ids.length
      };
      if (n[2] >= -0.05) {
        for (let k = 0; k < ids.length; k++) {
          const a = ids[k];
          const b = ids[(k + 1) % ids.length];
          scratchFrontEdges.add(a < b ? (a << 12) | b : (b << 12) | a);
        }
      }
    }
    preparedFaces.sort((a, b) => a.depth - b.depth);

    // 1. Translucent Fresnel holographic faces
    const hoverBoost = hovered ? 0.06 : 0;
    const pulseBoost = pulse * 0.16;
    for (let i = 0; i < fLen; i++) {
      const face = preparedFaces[i];
      const isInner = face.group === 'inner';
      const isDot = face.group === 'dot';
      const front = face.normalZ > 0;
      const fresnel = 1 - Math.min(1, Math.abs(face.normalZ));
      const baseAlpha = isInner
        ? (front ? 0.10 : 0.04)
        : (front ? 0.11 + fresnel * 0.13 : 0.045 + fresnel * 0.05);
      const unlitScale = unlit ? 0.42 : 1;
      const alpha = Math.min(0.45, (baseAlpha + (unlit ? 0 : hoverBoost + pulseBoost) + (isDot && front ? 0.08 : 0)) * unlitScale);
      const rgb = isInner ? palette.innerFill : palette.faceFill;
      const ids = face.indices;

      ctx.beginPath();
      ctx.moveTo(projected[ids[0]].x, projected[ids[0]].y);
      for (let k = 1; k < ids.length; k++) {
        ctx.lineTo(projected[ids[k]].x, projected[ids[k]].y);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
      ctx.fill();
    }

    // 2. Clipped holographic scanlines + shimmer sweep (only on larger canvases, using cached pattern)
    if (!compact && maxX > minX && maxY > minY) {
      const bx = Math.max(0, Math.floor(minX));
      const by = Math.max(0, Math.floor(minY));
      const bw = Math.min(width - bx, Math.ceil(maxX - bx));
      const bh = Math.min(height - by, Math.ceil(maxY - by));

      if (bw > 2 && bh > 2) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < fLen; i++) {
          const face = preparedFaces[i];
          if (face.group === 'inner') continue;
          const ids = face.indices;
          ctx.moveTo(projected[ids[0]].x, projected[ids[0]].y);
          for (let k = 1; k < ids.length; k++) {
            ctx.lineTo(projected[ids[k]].x, projected[ids[k]].y);
          }
          ctx.closePath();
        }
        ctx.clip();

        const pattern = getScanlinePattern(ctx, palette.scanline, 4);
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(bx, by, bw, bh);
        } else {
          ctx.fillStyle = palette.scanline;
          for (let y = by; y < by + bh; y += 4) {
            ctx.fillRect(bx, y, bw, 1);
          }
        }

        if (!reducedMotion && !unlit) {
          const sweepProgress = (time * 0.38) % 1;
          const sweepY = by + bh * (1.15 - sweepProgress * 1.3);
          const bandH = Math.max(8, bh * 0.14);
          const sweepGrad = ctx.createLinearGradient(0, sweepY - bandH, 0, sweepY + bandH);
          sweepGrad.addColorStop(0, 'rgba(220, 246, 255, 0)');
          sweepGrad.addColorStop(0.5, palette.sweep);
          sweepGrad.addColorStop(1, 'rgba(220, 246, 255, 0)');
          ctx.fillStyle = sweepGrad;
          ctx.fillRect(bx, sweepY - bandH, bw, bandH * 2);
        }
        ctx.restore();
      }
    }

    // 3. Batched wireframe edge passes (zero shadowBlur -> ~30-50x faster than per-edge blurs)
    const baseStroke = compact ? 1.25 : Math.max(1.35, minDim * 0.0105);
    const shapeEdges = shape.edges;
    const eLen = shapeEdges.length;

    const innerList = [];
    const backList = [];
    const frontOuterList = [];
    const frontDotList = [];

    for (let i = 0; i < eLen; i++) {
      const edge = shapeEdges[i];
      if (edge.group === 'inner') {
        innerList.push(edge);
        continue;
      }
      const key = edge.key !== undefined ? edge.key : packEdgeKey(edge.a, edge.b);
      const isFront = scratchFrontEdges.has(key) || (transformed[edge.a][2] + transformed[edge.b][2]) > 0;
      if (!isFront) {
        backList.push(edge);
      } else if (edge.group === 'dot') {
        frontDotList.push(edge);
      } else {
        frontOuterList.push(edge);
      }
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceEdges = (list, dx = 0) => {
      ctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const pa = projected[list[i].a];
        const pb = projected[list[i].b];
        ctx.moveTo(pa.x + dx, pa.y);
        ctx.lineTo(pb.x + dx, pb.y);
      }
      ctx.stroke();
    };

    // Pass A: Rear occluded dashed edges
    if (backList.length) {
      ctx.setLineDash(compact ? [2, 3] : [4, 4]);
      ctx.lineWidth = Math.max(0.85, baseStroke * 0.72);
      ctx.strokeStyle = palette.backEdge;
      traceEdges(backList);
    }

    // Pass B: Inner structural dashed edges
    if (innerList.length) {
      ctx.setLineDash(compact ? [2, 2] : [3, 3]);
      ctx.lineWidth = Math.max(0.85, baseStroke * 0.72);
      ctx.strokeStyle = palette.innerEdge;
      traceEdges(innerList);
    }

    ctx.setLineDash([]);

    // Pass C: CRT chromatic split when VHS is enabled
    if (vhs && !unlit && (frontOuterList.length || frontDotList.length)) {
      const split = compact ? 1.15 : 1.7;
      ctx.lineWidth = Math.max(1, baseStroke * 0.85);
      ctx.strokeStyle = 'rgba(66, 219, 255, 0.42)';
      ctx.beginPath();
      for (let i = 0; i < frontOuterList.length; i++) {
        const pa = projected[frontOuterList[i].a];
        const pb = projected[frontOuterList[i].b];
        ctx.moveTo(pa.x - split, pa.y);
        ctx.lineTo(pb.x - split, pb.y);
      }
      for (let i = 0; i < frontDotList.length; i++) {
        const pa = projected[frontDotList[i].a];
        const pb = projected[frontDotList[i].b];
        ctx.moveTo(pa.x - split, pa.y);
        ctx.lineTo(pb.x - split, pb.y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 79, 66, 0.36)';
      ctx.beginPath();
      for (let i = 0; i < frontOuterList.length; i++) {
        const pa = projected[frontOuterList[i].a];
        const pb = projected[frontOuterList[i].b];
        ctx.moveTo(pa.x + split, pa.y);
        ctx.lineTo(pb.x + split, pb.y);
      }
      for (let i = 0; i < frontDotList.length; i++) {
        const pa = projected[frontDotList[i].a];
        const pb = projected[frontDotList[i].b];
        ctx.moveTo(pa.x + split, pa.y);
        ctx.lineTo(pb.x + split, pb.y);
      }
      ctx.stroke();
    }

    // Pass D & E: Batched soft phosphor glow + crisp incandescent front edges
    const strokeBoost = (hovered ? 0.25 : 0) + pulse * 0.45;
    if (frontOuterList.length) {
      ctx.lineWidth = (baseStroke + strokeBoost) * (compact ? 2.6 : 3.2);
      ctx.strokeStyle = palette.frontGlowWide;
      traceEdges(frontOuterList);

      if (!compact) {
        ctx.lineWidth = (baseStroke + strokeBoost) * 1.85;
        ctx.strokeStyle = palette.frontGlowMid;
        traceEdges(frontOuterList);
      }

      ctx.lineWidth = baseStroke + strokeBoost;
      ctx.strokeStyle = palette.frontEdge;
      traceEdges(frontOuterList);
    }

    if (frontDotList.length) {
      ctx.lineWidth = (baseStroke + strokeBoost) * (compact ? 2.7 : 3.3);
      ctx.strokeStyle = palette.dotGlowWide;
      traceEdges(frontDotList);

      ctx.lineWidth = baseStroke + strokeBoost;
      ctx.strokeStyle = palette.dotEdge;
      traceEdges(frontDotList);
    }

    // 4. Crisp technical vertex nodes on front-facing primary vertices
    const nodeRadius = compact ? 1.15 : 1.75;
    ctx.fillStyle = palette.nodeColor;
    ctx.beginPath();
    for (let i = 0; i < shape.nodes.length; i++) {
      const idx = shape.nodes[i];
      if (transformed[idx][2] < -0.15) continue;
      const pt = projected[idx];
      ctx.moveTo(pt.x + nodeRadius, pt.y);
      ctx.arc(pt.x, pt.y, nodeRadius, 0, Math.PI * 2);
    }
    ctx.fill();

    // 5. Click interaction ripple pulse
    if (pulse > 0.01) {
      const progress = 1 - pulse;
      const radius = minDim * (0.18 + progress * 0.32);
      ctx.beginPath();
      ctx.arc(halfW, halfH, radius, 0, Math.PI * 2);
      ctx.strokeStyle = palette.pulseRing;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = compact ? 1.25 : 1.75;
      ctx.stroke();
    }

    ctx.restore();
  }

  // Unified scheduler: one RAF loop, one IntersectionObserver, one VHS MutationObserver.
  // Automatically pauses background page holograms whenever any <dialog> is open.
  function createScheduler(root, motionQuery) {
    const controllers = new Set();
    const byCanvas = new WeakMap();
    let rafId = 0;
    let lastTs = 0;

    function getOpenDialog() {
      return document.querySelector('dialog[open]');
    }

    function shouldTickController(c, openDialog) {
      if (!c.inView || document.hidden) return false;
      if (c.canvas.offsetWidth === 0 || c.canvas.offsetHeight === 0) return false;
      if (c.isStatic()) return false;
      if (openDialog) {
        // Pause background holograms while any modal dialog is open,
        // except canvases inside the open dialog or explicitly marked always-active (e.g. toast).
        if (!openDialog.contains(c.canvas) && !c.alwaysActive) return false;
      } else if (c.dialog) {
        return false;
      }
      return !c.isReducedMotion() || c.pulse > 0.01 || c.dragging || c.hasForcedGlitch();
    }

    function step(ts) {
      rafId = 0;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const openDialog = getOpenDialog();
      let anyActive = false;

      for (const c of controllers) {
        if (shouldTickController(c, openDialog)) {
          c.tick(dt);
          if (shouldTickController(c, openDialog)) {
            anyActive = true;
          }
        }
      }

      if (anyActive) {
        rafId = requestAnimationFrame(step);
      } else {
        lastTs = 0;
      }
    }

    function sync() {
      const openDialog = getOpenDialog();
      let anyActive = false;
      for (const c of controllers) {
        if (shouldTickController(c, openDialog)) {
          anyActive = true;
        } else if (!c.dialog || openDialog === c.dialog) {
          c.draw();
        }
      }

      if (anyActive) {
        if (!rafId) {
          lastTs = 0;
          rafId = requestAnimationFrame(step);
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        lastTs = 0;
      }
    }

    const intersectionObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const c = byCanvas.get(entry.target);
        if (c) c.inView = entry.isIntersecting;
      }
      sync();
    });

    const vhsObserver = new MutationObserver(() => {
      for (const c of controllers) c.draw();
    });
    vhsObserver.observe(root, { attributes: true, attributeFilter: ['data-vhs'] });

    // Watch all dialogs' `open` attribute so opening any cipher or inspect dialog pauses background canvases
    const observedDialogs = new WeakSet();
    const dialogObserver = new MutationObserver(() => sync());
    const observeDialog = dlg => {
      if (!dlg || observedDialogs.has(dlg)) return;
      observedDialogs.add(dlg);
      dialogObserver.observe(dlg, { attributes: true, attributeFilter: ['open'] });
    };
    document.querySelectorAll('dialog').forEach(observeDialog);

    // Watch hero channel switches (.countryside) so channel-bound corner holograms wake/pause immediately
    const sceneEl = document.querySelector('.scene');
    if (sceneEl) {
      const sceneObserver = new MutationObserver(() => {
        for (const c of controllers) {
          if (c.canvas.closest('.hero')) c.resize();
        }
        sync();
      });
      sceneObserver.observe(sceneEl, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('visibilitychange', sync);
    motionQuery.addEventListener?.('change', sync);

    return {
      register(controller) {
        controllers.add(controller);
        byCanvas.set(controller.canvas, controller);
        if (controller.dialog) observeDialog(controller.dialog);
        intersectionObserver.observe(controller.canvas);
        sync();
      },
      unregister(controller) {
        controllers.delete(controller);
        byCanvas.delete(controller.canvas);
        intersectionObserver.unobserve(controller.canvas);
        sync();
      },
      sync
    };
  }

  function createHologramController(canvas, scheduler, motionQuery, options = {}) {
    let shapeName = options.shape || canvas.dataset.hologram || 'cube';
    let shape = getShapeGeometry(shapeName);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const root = document.documentElement;
    const alwaysActive = canvas.dataset.holoAlwaysActive === 'true';
    const dialog = alwaysActive ? null : canvas.closest('dialog');
    const interactive = canvas.dataset.interactive === 'drag';
    const showBase = canvas.dataset.base !== 'off';
    const fovScale = Number(canvas.dataset.scale) || DEFAULT_FOV_SCALE;

    let width = canvas.clientWidth || Number(canvas.getAttribute('width')) || 64;
    let height = canvas.clientHeight || Number(canvas.getAttribute('height')) || 64;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let rx = shape.defaultAngles.rx;
    let ry = shape.defaultAngles.ry;
    let rz = shape.defaultAngles.rz;
    const baseSpeed = Number(canvas.dataset.speed) || DEFAULT_SPIN_SPEED;
    let globalSpeedMultiplier = 1;
    let forcedReducedMotion = false;
    let staticPose = canvas.dataset.static === 'true' || canvas.dataset.tone === 'off';
    let tone = canvas.dataset.tone || root.dataset.holoTone || 'ice';
    let spinBoost = 0;
    let hovered = false;
    let lastPointer = null;
    let elapsed = 0;
    let glitchUntil = 0;
    let forcedGlitchUntil = 0;
    let nextGlitchAt = 3.5 + Math.random() * 4.5;

    const controller = {
      canvas,
      dialog,
      alwaysActive,
      inView: true,
      pulse: 0,
      dragging: false,
      get shape() { return shapeName; },
      isStatic() {
        return staticPose;
      },
      isReducedMotion() {
        return forcedReducedMotion || motionQuery.matches;
      },
      hasForcedGlitch() {
        return !controller.isReducedMotion() && elapsed < forcedGlitchUntil;
      },
      resize() {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        width = Math.max(24, Math.round(rect.width));
        height = Math.max(24, Math.round(rect.height));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        controller.draw();
      },
      draw() {
        if (dialog && !dialog.open) return;
        const reduced = controller.isReducedMotion();
        const vhs = root.dataset.vhs === 'on';
        const forceGlitch = !reduced && elapsed < forcedGlitchUntil;
        let glitchOffset = 0;
        if (!reduced && (forceGlitch || (vhs && elapsed < glitchUntil))) {
          const amp = forceGlitch ? 5.5 : (Math.min(width, height) <= 90 ? 1.4 : 2.5);
          glitchOffset = (Math.sin(elapsed * 115) > 0 ? 1 : -1) * amp;
        }

        renderHologramFrame(ctx, width, height, shape, {
          rx: reduced ? shape.defaultAngles.rx : rx,
          ry: reduced ? shape.defaultAngles.ry : ry,
          rz: reduced ? shape.defaultAngles.rz : rz,
          time: elapsed,
          vhs: vhs || forceGlitch,
          reducedMotion: reduced,
          tone,
          pulse: controller.pulse,
          hovered,
          showBase,
          glitchOffset,
          fovScale
        });
      },
      tick(dt) {
        const reduced = controller.isReducedMotion();
        if (!reduced) {
          elapsed += dt;
          if (!controller.dragging) {
            const speed = (baseSpeed * globalSpeedMultiplier) + spinBoost;
            ry += dt * speed;
            rx += (shape.defaultAngles.rx - rx) * Math.min(1, dt * 2.2);
            rz = shape.defaultAngles.rz + Math.sin(elapsed * 0.9) * 0.04;
          }
          spinBoost = Math.max(0, spinBoost - dt * 3.8);

          if (root.dataset.vhs === 'on' && elapsed >= nextGlitchAt) {
            glitchUntil = elapsed + 0.11;
            nextGlitchAt = elapsed + 4.2 + Math.random() * 5.2;
          }
        }

        if (controller.pulse > 0) {
          controller.pulse = Math.max(0, controller.pulse - dt * 1.9);
        }

        controller.draw();
      },
      triggerPulse() {
        controller.pulse = 1;
        if (!controller.isReducedMotion()) {
          spinBoost = 3.4;
          glitchUntil = elapsed + 0.16;
        }
        scheduler.sync();
      },
      triggerGlitch(duration = 0.38) {
        if (!controller.isReducedMotion()) {
          forcedGlitchUntil = Math.max(forcedGlitchUntil, elapsed + duration);
          spinBoost = Math.max(spinBoost, 5.2);
        }
        scheduler.sync();
      },
      setShape(nextShapeName) {
        shapeName = nextShapeName || 'cube';
        shape = getShapeGeometry(shapeName);
        canvas.dataset.hologram = shapeName;
        rx = shape.defaultAngles.rx;
        ry = shape.defaultAngles.ry;
        rz = shape.defaultAngles.rz;
        spinBoost = 0;
        controller.draw();
      },
      syncLoop() {
        scheduler.sync();
      },
      redraw() {
        controller.draw();
      },
      setTone(nextTone) {
        tone = nextTone || 'ice';
        staticPose = canvas.dataset.static === 'true' || tone === 'off';
        controller.draw();
        scheduler.sync();
      },
      setStatic(flag) {
        staticPose = Boolean(flag);
        controller.draw();
        scheduler.sync();
      },
      setSpeedMultiplier(multiplier) {
        globalSpeedMultiplier = multiplier;
        scheduler.sync();
      },
      setForcedReducedMotion(flag) {
        forcedReducedMotion = Boolean(flag);
        if (forcedReducedMotion) {
          rx = shape.defaultAngles.rx;
          ry = shape.defaultAngles.ry;
          rz = shape.defaultAngles.rz;
        }
        scheduler.sync();
      },
      resetPose() {
        rx = shape.defaultAngles.rx;
        ry = shape.defaultAngles.ry;
        rz = shape.defaultAngles.rz;
        controller.draw();
      }
    };

    const hoverTarget = canvas.closest('button, .holo-stage, .holo-trigger, .upcoming article, .skills div') || canvas;
    hoverTarget.addEventListener('pointerenter', () => {
      hovered = true;
      controller.draw();
    });
    hoverTarget.addEventListener('pointerleave', () => {
      hovered = false;
      controller.draw();
    });

    if (interactive) {
      canvas.addEventListener('pointerdown', event => {
        controller.dragging = true;
        lastPointer = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture?.(event.pointerId);
        scheduler.sync();
      });
      canvas.addEventListener('pointermove', event => {
        if (!controller.dragging || !lastPointer) return;
        const dx = event.clientX - lastPointer.x;
        const dy = event.clientY - lastPointer.y;
        lastPointer = { x: event.clientX, y: event.clientY };
        ry += dx * 0.015;
        rx = Math.max(-1.25, Math.min(1.25, rx + dy * 0.015));
        controller.draw();
      });
      const stopDrag = () => {
        if (!controller.dragging) return;
        controller.dragging = false;
        lastPointer = null;
        scheduler.sync();
      };
      canvas.addEventListener('pointerup', stopDrag);
      canvas.addEventListener('pointercancel', stopDrag);
    }

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => controller.resize());
      resizeObserver.observe(canvas);
    }

    controller.destroy = () => {
      resizeObserver?.disconnect();
      scheduler.unregister(controller);
    };

    controller.resize();
    scheduler.register(controller);
    return controller;
  }

  function setupInspectDialog(api) {
    const dialog = document.querySelector('#holo-dialog');
    if (!dialog) return null;

    const titleEl = dialog.querySelector('#holo-dialog-title');
    const contextEl = dialog.querySelector('#holo-dialog-context');
    const summaryEl = dialog.querySelector('#holo-dialog-summary');
    const stageTagEl = dialog.querySelector('#holo-dialog-tag');
    const canvas = dialog.querySelector('#holo-inspect-canvas');
    const pingBtn = dialog.querySelector('#holo-dialog-ping');
    const resetBtn = dialog.querySelector('#holo-dialog-reset');
    const controller = api.controllers.find(c => c.canvas === canvas);
    if (!controller) return null;

    const secretPings = new Map();
    let activeSecretKey = '';
    let activeSecretRevealed = false;
    let transitioning = false;
    let transitionTimers = [];

    function clearTransition() {
      transitionTimers.forEach(id => clearTimeout(id));
      transitionTimers = [];
      transitioning = false;
      dialog.classList.remove('holo-glitch-out', 'holo-glitch-in');
    }

    function applyDialogContent({ shape, context, title, summary, stageTag }) {
      const geom = getShapeGeometry(shape);
      if (titleEl) titleEl.textContent = title || geom.label;
      if (contextEl) {
        contextEl.textContent = context || '';
        contextEl.hidden = !context;
      }
      if (summaryEl) summaryEl.textContent = summary || geom.summary;
      if (stageTagEl) stageTagEl.textContent = stageTag || `INSPECT · ${geom.name.toUpperCase()}`;
      controller.setShape(geom.name);
      return geom;
    }

    function revealSecret(secretKey) {
      const secret = UPCOMING_SECRETS[secretKey];
      if (!secret || activeSecretRevealed || transitioning) return;

      const commitReveal = () => {
        activeSecretRevealed = true;
        secretPings.set(secretKey, 0);
        applyDialogContent({
          shape: secret.shape,
          context: secret.context,
          title: secret.title,
          summary: secret.summary,
          stageTag: secret.stageTag
        });
        dialog.classList.add('holo-secret-revealed');
        controller.triggerPulse();
        controller.triggerGlitch(0.22);
        document.dispatchEvent(new CustomEvent('niaev:holo-secret', {
          detail: { secretKey, shape: secret.shape }
        }));
      };

      if (controller.isReducedMotion()) {
        commitReveal();
        return;
      }

      clearTransition();
      transitioning = true;
      void dialog.offsetWidth;
      dialog.classList.add('holo-glitch-out');
      controller.triggerPulse();
      controller.triggerGlitch(0.46);

      const swapTimer = setTimeout(() => {
        if (!dialog.open) {
          clearTransition();
          return;
        }
        commitReveal();
        dialog.classList.remove('holo-glitch-out');
        void dialog.offsetWidth;
        dialog.classList.add('holo-glitch-in');
      }, 210);

      const finishTimer = setTimeout(() => {
        dialog.classList.remove('holo-glitch-in');
        transitioning = false;
        transitionTimers = [];
      }, 510);

      transitionTimers.push(swapTimer, finishTimer);
    }

    function openInspect({ shape = 'cube', context = '', title = '', summary = '', secret = '', tone = '' } = {}) {
      clearTransition();
      dialog.classList.remove('holo-secret-revealed');
      activeSecretKey = (secret && UPCOMING_SECRETS[secret]) ? secret : '';
      activeSecretRevealed = false;

      const geom = applyDialogContent({ shape, context, title, summary });
      controller.setTone(tone || document.documentElement.dataset.holoTone || 'ice');
      if (!dialog.open) {
        dialog.showModal();
      }
      controller.inView = true;
      controller.resize();
      controller.triggerPulse();
      controller.syncLoop();
      document.dispatchEvent(new CustomEvent('niaev:holo-inspect', {
        detail: { shape: geom.name, context, secret: activeSecretKey }
      }));
    }

    pingBtn?.addEventListener('click', () => {
      if (transitioning) return;
      if (activeSecretKey && !activeSecretRevealed) {
        const secret = UPCOMING_SECRETS[activeSecretKey];
        const nextCount = (secretPings.get(activeSecretKey) || 0) + 1;
        secretPings.set(activeSecretKey, nextCount);
        if (nextCount >= secret.pings) {
          revealSecret(activeSecretKey);
          return;
        }
        const remaining = secret.pings - nextCount;
        if (remaining <= 2 || (secret.pings >= 20 && nextCount % 10 === 0)) {
          controller.triggerGlitch(0.14);
        }
      }
      controller.triggerPulse();
    });
    resetBtn?.addEventListener('click', () => controller.resetPose());

    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      clearTransition();
      dialog.classList.remove('holo-secret-revealed');
      controller.syncLoop();
    });

    document.addEventListener('click', event => {
      const trigger = event.target?.closest?.('[data-holo-inspect]');
      if (!trigger || trigger.disabled || trigger.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      event.stopPropagation();

      const innerCanvas = trigger.querySelector('canvas[data-hologram]');
      const shape = trigger.dataset.holoInspect || innerCanvas?.dataset.hologram || 'cube';
      if (innerCanvas) api.pulseCanvas(innerCanvas);

      openInspect({
        shape,
        context: trigger.dataset.holoContext || '',
        title: trigger.dataset.holoTitle || '',
        summary: trigger.dataset.holoSummary || '',
        secret: trigger.dataset.holoSecret || '',
        tone: trigger.dataset.holoTone || ''
      });
    });

    return { dialog, openInspect, controller };
  }

  function initAllHolograms(container = document) {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scheduler = createScheduler(document.documentElement, motionQuery);
    const canvases = [...container.querySelectorAll('canvas[data-hologram]')];
    const controllers = canvases
      .map(canvas => createHologramController(canvas, scheduler, motionQuery))
      .filter(Boolean);

    const api = {
      controllers,
      openInspect: null,
      registerCanvas(canvas, options = {}) {
        if (!canvas) return null;
        const existing = controllers.find(c => c.canvas === canvas);
        if (existing) {
          existing.resize();
          scheduler.sync();
          return existing;
        }
        const ctrl = createHologramController(canvas, scheduler, motionQuery, options);
        if (ctrl) controllers.push(ctrl);
        return ctrl;
      },
      unregisterCanvas(canvas) {
        const idx = controllers.findIndex(c => c.canvas === canvas);
        if (idx === -1) return;
        const [ctrl] = controllers.splice(idx, 1);
        ctrl.destroy?.();
      },
      syncAll() {
        scheduler.sync();
      },
      setTone(tone) {
        controllers.forEach(c => {
          if (c.canvas.dataset.tone) return;
          c.setTone(tone);
        });
      },
      setSpeedMultiplier(multiplier) {
        controllers.forEach(c => c.setSpeedMultiplier(multiplier));
      },
      setForcedReducedMotion(flag) {
        controllers.forEach(c => c.setForcedReducedMotion(flag));
      },
      pulseAll() {
        controllers.forEach(c => c.triggerPulse());
      },
      pulseCanvas(canvas) {
        const match = controllers.find(c => c.canvas === canvas);
        match?.triggerPulse();
      }
    };

    const inspector = setupInspectDialog(api);
    if (inspector) {
      api.openInspect = inspector.openInspect;
    }

    if (typeof window !== 'undefined') {
      window.NiaevHolograms = api;
    }
    return api;
  }

  const exportsObject = {
    SHAPES,
    UPCOMING_SECRETS,
    DEFAULT_SPIN_SPEED,
    getShapeGeometry,
    rotatePoint,
    projectPoint,
    faceNormal,
    resolvePalette,
    renderHologramFrame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => initAllHolograms(document), { once: true });
    } else {
      initAllHolograms(document);
    }
  }
}());
