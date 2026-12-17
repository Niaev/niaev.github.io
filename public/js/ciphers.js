(function initCiphersModule(globalScope) {
  const Y_STEPS = [
    [0, 1], [-1, 1], [-1, 0], [-1, -1],
    [0, -1], [1, -1], [1, 0], [1, 1]
  ];
  const Y_DOT_COORDS = [[-6, -6], [6, -6], [0, 10], [0, 0]];
  const GRID_STEP = 32;
  const VIEWBOX_PADDING = 20;

  function cleanWithCaret(value, selectionStart, cleanFn) {
    const start = selectionStart ?? value.length;
    return {
      value: cleanFn(value),
      caret: cleanFn(value.slice(0, start)).length
    };
  }

  // https://github.com/Niaev/y-code/blob/master/SPECIFICATION.md
  function yGlyphValue(char) {
    if (char === ' ') return 0;
    if (/\d/.test(char)) return 40 + Number(char);
    const letter = char.toLowerCase().charCodeAt(0) - 97;
    return 8 + letter + (char === char.toUpperCase() ? 64 : 0);
  }

  function yGlyph(char) {
    const value = yGlyphValue(char);
    const direction = value % 8;
    // Each higher bit corresponds to one dot, from the left branch to the junction.
    const dots = Y_DOT_COORDS
      .map(([cx, cy], i) => (value & (8 << i)
        ? `<circle cx="${cx}" cy="${cy}" r="2" fill="currentColor" stroke="none"/>`
        : ''))
      .join('');
    return {
      step: Y_STEPS[direction],
      mark: `<g transform="rotate(${direction * 45})"><path d="M-6 -6 0 0 6 -6M0 0V10"/>${dots}</g>`
    };
  }

  function cleanYCode(text) {
    return text.replace(/[^a-zA-Z0-9 ]/g, '');
  }

  const Y_CODE = Object.freeze({
    title: 'Y Code',
    example: 'niaev',
    secret: 'Christ saves',
    instructions: 'Start at the circle. Follow each stem to the next square, skipping symbols you’ve already read.',
    hint: 'Up to 24 letters (A–Z, a–z), digits and spaces.',
    alphabet: 'https://github.com/Niaev/y-code/blob/master/SPECIFICATION.md#alphabet',
    clean: cleanYCode,
    start: '<circle r="14" stroke-width="0.8"/>',
    glyph: yGlyph
  });

  // https://github.com/Niaev/t-code/tree/master/imgs/alphabet
  // Four edges × seven dot patterns. Coordinates on the original 16px grid.
  const T_ALPHABET = ' abcdefghijklmnopqrstuvwxyz.';
  const T_EDGES = [
    { step: [1, 0], bar: 'M13 2h1v12h-1z' },
    { step: [0, 1], bar: 'M2 13h12v1H2z' },
    { step: [0, -1], bar: 'M2 2h12v1H2z' },
    { step: [-1, 0], bar: 'M2 2h1v12H2z' }
  ];
  const T_DOTS = [
    [[7, 7]],
    [[5, 7], [9, 7]],
    [[7, 5], [7, 9]],
    [[7, 5], [4, 9], [10, 9]],
    [[4, 5], [10, 5], [7, 9]],
    [[5, 5], [9, 5], [5, 9], [9, 9]],
    [[7, 4], [4, 7], [10, 7], [7, 10]]
  ];

  function tGlyph(char) {
    const index = T_ALPHABET.indexOf(char);
    const { step, bar } = T_EDGES[Math.floor(index / 7)];
    const dots = T_DOTS[index % 7].map(([x, y]) => `M${x} ${y}h2v2h-2z`).join('');
    return {
      step,
      mark: `<path transform="translate(-16 -16) scale(2)" fill="currentColor" stroke="none" d="${bar}${dots}"/>`
    };
  }

  function cleanTCode(text) {
    return text.toLowerCase().replace(/[^a-z. ]/g, '');
  }

  const T_CODE = Object.freeze({
    title: 'T Code',
    example: 't code is fun',
    secret: 'from dust to the moon.',
    instructions: 'Start at the boxed symbol. The bar points to the next square. Skip any symbols you’ve already read.',
    hint: 'Up to 24 letters (a–z), spaces and periods. Letters are converted to lowercase.',
    alphabet: 'https://github.com/Niaev/t-code#alphabet',
    clean: cleanTCode,
    start: '<rect x="-15" y="-15" width="30" height="30" stroke-width="2"/>',
    glyph: tGlyph
  });

  function placeVisualGlyphs(message, glyphFn) {
    let x = 0;
    let y = 0;
    let left = 0;
    let right = 0;
    let top = 0;
    let bottom = 0;
    const occupied = new Set();
    const placements = [];

    for (const char of message) {
      const { step: [dx, dy], mark } = glyphFn(char);
      placements.push({ char, x, y, mark });
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      occupied.add(`${x},${y}`);
      do {
        x += dx;
        y += dy;
      } while (occupied.has(`${x},${y}`));
    }

    return { placements, bounds: { left, right, top, bottom } };
  }

  function renderVisualCode(message, code) {
    const { placements, bounds: { left, right, top, bottom } } = placeVisualGlyphs(message, code.glyph);
    const viewBox = [
      left * GRID_STEP - VIEWBOX_PADDING,
      top * GRID_STEP - VIEWBOX_PADDING,
      (right - left) * GRID_STEP + VIEWBOX_PADDING * 2,
      (bottom - top) * GRID_STEP + VIEWBOX_PADDING * 2
    ].join(' ');
    if (!message) {
      return { viewBox, markup: '' };
    }
    const glyphs = placements
      .map(({ x, y, mark }) => `<g transform="translate(${x * GRID_STEP} ${y * GRID_STEP})">${mark}</g>`)
      .join('');
    return { viewBox, markup: code.start + glyphs };
  }

  const api = {
    cleanWithCaret,
    yGlyphValue,
    yGlyph,
    cleanYCode,
    Y_CODE,
    tGlyph,
    cleanTCode,
    T_CODE,
    placeVisualGlyphs,
    renderVisualCode
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.NiaevCiphers = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : window));
