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
