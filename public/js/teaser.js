(function initTeaserModule() {
  const TEASER_STEPS = [
    { shape: 'jequitiba', text: 'loading...' },
    { shape: 'araucaria', text: 'receiving signal from São Paulo...' },
    { shape: 'laptop', text: 'shipping websites...' },
    { shape: 'plot', text: 'processing data...' },
    { shape: 'controller', text: 'making some games for fun...' },
    { shape: 'lock', text: 'creating ciphers also for fun...' },
    { shape: 'code', text: 'and much more...' }
  ];

  const OUTRO_TEXT = 'niaev.github.io';
  const OUTRO_FINAL_TEXT = 'tiag0nes.com';
  const CIPHER_GLYPHS = '0123456789ABCDEF#?%░▓';

  const TIMINGS = {
    initialDelayMs: 320,
    tileExpandMs: 580,
    centerHoldMs: 420,
    tileSlideMs: 700,
    lineExpandMs: 460,
    typeCharMs: 46,
    outroTypeCharMs: 62,
    stepHoldMs: 2000,
    selectHoldMs: 200,
    glitchTotalMs: 340,
    glitchSwapAtMs: 160,
    postDeletePauseMs: 140,
    lineCollapseMs: 460,
    tileReturnMs: 700,
    tileShrinkMs: 560,
    preOutroPauseMs: 260,
    outroHoldMs: 2000,
    outroDecodeMs: 620,
    outroShutdownGlitchLeadMs: 120,
    tvPowerOffMs: 460,
    tvDotAtMs: 290,
    tvDotFadeMs: 420
  };

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function computeTileCenterOffset(itemWidth, tileWidth) {
    return Math.max(0, Math.round((itemWidth - tileWidth) / 2));
  }

  async function typeText(textEl, text, charMs) {
    textEl.textContent = '';
    for (let i = 1; i <= text.length; i++) {
      textEl.textContent = text.slice(0, i);
      await sleep(charMs);
    }
  }

  async function selectAndDeleteText(textEl, holdMs) {
    if (!textEl.textContent) return;
    textEl.classList.add('is-selected');
    await sleep(holdMs);
    textEl.textContent = '';
    textEl.classList.remove('is-selected');
  }

  function scrambleMorphFrame(fromText, toText, progress, randomFn = Math.random, glyphs = CIPHER_GLYPHS) {
    const clamped = Math.max(0, Math.min(1, progress));
    if (clamped >= 1) return toText;

    const fromLen = fromText.length;
    const toLen = toText.length;

    // First 30%: tape-seek scramble while interpolating length from source to target.
    // Remaining 70%: left-to-right cipher lock-in onto target text.
    if (clamped < 0.3) {
      const seekT = clamped / 0.3;
      const curLen = Math.max(1, Math.round(fromLen + (toLen - fromLen) * seekT));
      let out = '';
      for (let i = 0; i < curLen; i++) {
        const srcChar = fromText[i] || '';
        if (srcChar === ' ' || randomFn() > 0.25 + seekT * 0.72) {
          out += srcChar || glyphs[Math.floor(randomFn() * glyphs.length)];
        } else {
          out += glyphs[Math.floor(randomFn() * glyphs.length)];
        }
      }
      return out;
    }

    const decodeT = (clamped - 0.3) / 0.7;
    const locked = Math.floor(decodeT * toLen);
    let out = '';
    for (let i = 0; i < toLen; i++) {
      const ch = toText[i];
      if (i < locked || ch === ' ') {
        out += ch;
      } else {
        out += glyphs[Math.floor(randomFn() * glyphs.length)];
      }
    }
    return out;
  }

  function morphDecodeText(textEl, fromText, toText, durationMs, reducedMotion) {
    if (reducedMotion || durationMs <= 0) {
      textEl.textContent = toText;
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const start = performance.now();
      const step = now => {
        const progress = Math.min(1, (now - start) / durationMs);
        textEl.textContent = scrambleMorphFrame(fromText, toText, progress);
        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          textEl.textContent = toText;
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  function updateCenterOffset(itemEl, tileEl) {
    const itemWidth = itemEl.clientWidth;
    const tileWidth = tileEl.offsetWidth || 86;
    const dx = computeTileCenterOffset(itemWidth, tileWidth);
    itemEl.style.setProperty('--tile-center-x', `${dx}px`);
    return dx;
  }

  async function runTeaserSequence() {
    const root = document.documentElement;
    const crtEl = document.querySelector('#teaser-crt');
    const itemEl = document.querySelector('#teaser-item');
    const tileEl = document.querySelector('#teaser-tile');
    const canvasEl = document.querySelector('#teaser-canvas');
    const textEl = document.querySelector('#teaser-text');
    const cursorEl = document.querySelector('#teaser-cursor');
    const outroEl = document.querySelector('#teaser-outro');
    const outroTextEl = document.querySelector('#teaser-outro-text');
    const dotEl = document.querySelector('#teaser-dot');

    if (!crtEl || !itemEl || !tileEl || !canvasEl || !textEl || !outroEl || !outroTextEl) {
      return;
    }

    // Ensure VHS is on by default on this page.
    root.dataset.vhs = 'on';

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    const controller = window.NiaevHolograms?.registerCanvas?.(canvasEl) || null;
    if (controller) {
      controller.setShape(TEASER_STEPS[0].shape);
      controller.inView = true;
      controller.syncLoop();
    }

    updateCenterOffset(itemEl, tileEl);
    controller?.resize();
    const onResize = () => updateCenterOffset(itemEl, tileEl);
    window.addEventListener('resize', onResize, { passive: true });

    await sleep(TIMINGS.initialDelayMs);

    // 1. Collapse instantaneously to a point while invisible, then expand to normal size
    itemEl.dataset.phase = 'ready';
    void tileEl.offsetWidth;
    itemEl.dataset.phase = 'expand';
    itemEl.classList.add('tile-expanded');
    if (controller) {
      controller.inView = true;
      controller.syncLoop();
    }
    await sleep(TIMINGS.tileExpandMs);
    controller?.resize();
    await sleep(TIMINGS.centerHoldMs);

    // 2. Slide 3D hologram square to the full left with ease
    itemEl.dataset.phase = 'slide-left';
    itemEl.classList.add('tile-left');
    await sleep(TIMINGS.tileSlideMs);

    // 3. Expand ::before lateral steel-blue line from vertically centralized point
    //    while simultaneously typing the first terminal message ("loading...")
    itemEl.dataset.phase = 'active';
    itemEl.classList.add('line-open', 'terminal-visible');
    await Promise.all([
      sleep(TIMINGS.lineExpandMs),
      typeText(textEl, TEASER_STEPS[0].text, TIMINGS.typeCharMs)
    ]);
    await sleep(TIMINGS.stepHoldMs);

    // 4. Glitch + Shift+End delete + swap 3D object + type next message for each step
    for (let i = 1; i < TEASER_STEPS.length; i++) {
      const nextStep = TEASER_STEPS[i];

      if (!reducedMotion) {
        itemEl.classList.remove('is-glitching');
        void itemEl.offsetWidth;
        itemEl.classList.add('is-glitching');
        controller?.triggerPulse();
        controller?.triggerGlitch(TIMINGS.glitchTotalMs / 1000);
      }

      // Shift+End highlight -> Delete synced with mid-glitch shape swap
      textEl.classList.add('is-selected');
      await sleep(TIMINGS.glitchSwapAtMs);

      textEl.textContent = '';
      textEl.classList.remove('is-selected');
      if (controller) {
        controller.setShape(nextStep.shape);
        if (!reducedMotion) {
          controller.triggerGlitch(0.22);
        }
      } else {
        canvasEl.dataset.hologram = nextStep.shape;
      }

      await sleep(Math.max(0, TIMINGS.glitchTotalMs - TIMINGS.glitchSwapAtMs));
      itemEl.classList.remove('is-glitching');
      await sleep(TIMINGS.postDeletePauseMs);

      await typeText(textEl, nextStep.text, TIMINGS.typeCharMs);
      await sleep(TIMINGS.stepHoldMs);
    }

    // 5. Reverse cleanly (NO glitch): Shift+End delete -> collapse ::before line ->
    //    move 3D square back to middle -> shrink to single point and disappear
    itemEl.dataset.phase = 'reverse';
    await selectAndDeleteText(textEl, TIMINGS.selectHoldMs);
    cursorEl?.classList.add('is-hidden');
    itemEl.classList.remove('terminal-visible', 'line-open');
    await sleep(TIMINGS.lineCollapseMs);

    updateCenterOffset(itemEl, tileEl);
    itemEl.classList.remove('tile-left');
    await sleep(TIMINGS.tileReturnMs);

    itemEl.classList.remove('tile-expanded');
    await sleep(TIMINGS.tileShrinkMs);

    // 6. Centralized 'niaev.github.io' text typed with flashing terminal cursor, stays 2s,
    //    then tape-seek / cipher-decodes into 'tiag0nes.com' and stays 2s
    itemEl.dataset.phase = 'outro';
    itemEl.hidden = true;
    await sleep(TIMINGS.preOutroPauseMs);

    outroEl.hidden = false;
    await typeText(outroTextEl, OUTRO_TEXT, TIMINGS.outroTypeCharMs);
    await sleep(TIMINGS.outroHoldMs);

    if (!reducedMotion) {
      outroEl.classList.add('is-decoding');
    }
    await morphDecodeText(outroTextEl, OUTRO_TEXT, OUTRO_FINAL_TEXT, TIMINGS.outroDecodeMs, reducedMotion);
    outroEl.classList.remove('is-decoding');
    await sleep(TIMINGS.outroHoldMs);

    // 7. Shift+End highlight, then glitch (without deleting) as the old CRT TV shuts down
    itemEl.dataset.phase = 'power-off';
    outroTextEl.classList.add('is-selected');
    await sleep(TIMINGS.selectHoldMs);

    if (!reducedMotion) {
      outroEl.classList.add('is-glitching');
      await sleep(TIMINGS.outroShutdownGlitchLeadMs);
    }

    crtEl.classList.add('is-powering-off');
    if (!reducedMotion && dotEl) {
      setTimeout(() => {
        dotEl.classList.add('is-fading');
      }, TIMINGS.tvDotAtMs);
    }
    await sleep(TIMINGS.tvPowerOffMs);
    root.classList.add('tv-blank');
    if (!reducedMotion) {
      await sleep(TIMINGS.tvDotFadeMs);
    }
    window.removeEventListener('resize', onResize);
  }

  const exportsObject = {
    TEASER_STEPS,
    OUTRO_TEXT,
    OUTRO_FINAL_TEXT,
    CIPHER_GLYPHS,
    TIMINGS,
    computeTileCenterOffset,
    scrambleMorphFrame
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        runTeaserSequence();
      }, { once: true });
    } else {
      runTeaserSequence();
    }
  }
}());
