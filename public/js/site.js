(function initSiteModule() {
  const SECTION_THRESHOLD_PX = 110;
  const BOTTOM_TARGET_TOP_PX = 65;
  const CHANNEL_MIN_DELAY_MS = 6000;
  const CHANNEL_DELAY_SPAN_MS = 4000;
  const IDENTITY_NAMES = ['niaev', 'tiag0nes', 'Tiago Andrade'];
  const IDENTITY_TIMINGS = {
    holdMs: 3200,
    selectHoldMs: 220,
    postDeletePauseMs: 180,
    typeCharMs: 65
  };

  function nextIdentityIndex(currentIndex, names = IDENTITY_NAMES) {
    if (!names.length) return 0;
    return (currentIndex + 1) % names.length;
  }

  function selectActiveSectionIndex(sectionTops, { atBottom = false, targetIndex = -1 } = {}) {
    let index = -1;
    for (let i = sectionTops.length - 1; i >= 0; i--) {
      if (sectionTops[i] <= SECTION_THRESHOLD_PX) {
        index = i;
        break;
      }
    }
    if (atBottom) {
      // Several sections can share the last scroll position on a tall screen.
      return targetIndex > 0 && sectionTops[targetIndex] >= BOTTOM_TARGET_TOP_PX
        ? targetIndex
        : sectionTops.length - 1;
    }
    return index;
  }

  function channelState(isCountryside) {
    return isCountryside
      ? {
          countryside: true,
          label: 'CH 02 · Cantareira',
          title: 'Switch to São Paulo'
        }
      : {
          countryside: false,
          label: 'CH 01 · São Paulo',
          title: 'Switch to Serra da Cantareira'
        };
  }

  function channelRotationDelay(randomValue) {
    return CHANNEL_MIN_DELAY_MS + randomValue * CHANNEL_DELAY_SPAN_MS;
  }

  function shouldAutoRotate({ reducedMotion, rotating, ready, inView, hidden }) {
    return !reducedMotion && rotating && ready && inView && !hidden;
  }

  function readVhsPreference(storage) {
    try {
      return storage.getItem('vhs') !== 'off';
    } catch {
      // Local storage is optional.
      return true;
    }
  }

  function writeVhsPreference(storage, value) {
    try {
      storage.setItem('vhs', value);
    } catch {
      // Keep the preference for this page only.
    }
  }

  function setupVhsToggle(root, button, storage) {
    if (!button) return;
    const applyState = enabled => {
      root.dataset.vhs = enabled ? 'on' : 'off';
      button.setAttribute('aria-pressed', String(enabled));
    };

    applyState(readVhsPreference(storage));
    button.hidden = false;
    button.addEventListener('click', () => {
      applyState(root.dataset.vhs !== 'on');
      writeVhsPreference(storage, root.dataset.vhs);
    });
  }

  function setupMobileMenu(menu, nav, links) {
    if (!menu || !nav || !links.length) return;
    const closeMenu = () => menu.setAttribute('aria-expanded', 'false');

    menu.hidden = false;
    menu.addEventListener('click', () => {
      const open = menu.getAttribute('aria-expanded') !== 'true';
      menu.setAttribute('aria-expanded', String(open));
      if (open) links[0].focus({ preventScroll: true });
    });
    document.addEventListener('click', event => {
      if (!menu.contains(event.target)) closeMenu();
    });
    document.addEventListener('focusin', event => {
      if (!nav.contains(event.target) && event.target !== menu) closeMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menu.focus();
      }
    });
  }

  function setupSectionTracking(root, nav, links, sections) {
    if (!nav || !links.length) return;

    function markSection(animate = true) {
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
      const sectionTops = sections.map(section => section.getBoundingClientRect().top);
      const targetIndex = links.findIndex(link => link.hash === location.hash);
      const index = selectActiveSectionIndex(sectionTops, { atBottom, targetIndex });
      const active = links[index];
      if (!active || active.hasAttribute('aria-current')) return;
      const previous = nav.querySelector('[aria-current]');
      previous?.removeAttribute('aria-current');
      previous?.classList.remove('glitching');
      active.setAttribute('aria-current', 'location');
      if (animate) {
        active.classList.remove('glitching');
        void active.offsetWidth;
        active.classList.add('glitching');
      }
    }

    const clearNavGlitch = event => {
      if (event.animationName === 'nav-glitch') event.target.classList.remove('glitching');
    };
    nav.addEventListener('animationend', clearNavGlitch);
    nav.addEventListener('animationcancel', clearNavGlitch);
    window.addEventListener('scroll', () => markSection(true), { passive: true });
    window.addEventListener('resize', () => markSection(false));
    window.addEventListener('hashchange', () => markSection(true));
    markSection(false);
  }

  function setupCoverTuner(root, vhsButton, mountains, nextRandom = Math.random) {
    // Channel 1 works without JavaScript. Enable the tuner unless channel 2 fails to load.
    if (!mountains || (mountains.complete && mountains.naturalWidth === 0)) return;

    const scene = document.querySelector('.scene');
    const beacon = document.querySelector('#beacon');
    const moon = document.querySelector('#moon');
    const tuner = document.querySelector('.tuner');
    const channel = document.querySelector('#channel');
    const play = document.querySelector('#autoplay');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let rotating = true;
    let inView = true;
    let ready = mountains.complete && mountains.naturalWidth > 0;
    let timer;

    function markReady() {
      if (ready || mountains.naturalWidth === 0) return;
      ready = true;
      schedule();
    }

    function changeChannel() {
      const next = channelState(!scene.classList.contains('countryside'));
      scene.classList.toggle('countryside', next.countryside);
      channel.querySelector('span').textContent = next.label;
      channel.title = next.title;
      if (!motion.matches && root.dataset.vhs === 'on') {
        scene.classList.remove('tuning');
        void scene.offsetWidth;
        scene.classList.add('tuning');
      }
    }

    function schedule() {
      clearTimeout(timer);
      const reducedMotion = motion.matches;
      play.hidden = reducedMotion;
      play.setAttribute('aria-label', rotating ? 'Pause channel rotation' : 'Resume channel rotation');
      play.querySelector('path').setAttribute('d', rotating ? 'M7 4v16M17 4v16' : 'M6 4v16l14-8z');
      if (shouldAutoRotate({ reducedMotion, rotating, ready, inView, hidden: document.hidden })) {
        timer = setTimeout(() => {
          if (!scene.matches(':focus-within') && !beacon?.matches(':hover') && !moon?.matches(':hover') && !document.querySelector('dialog[open]')) {
            changeChannel();
          }
          schedule();
        }, channelRotationDelay(nextRandom()));
      }
    }

    mountains.hidden = false;
    mountains.addEventListener('load', markReady, { once: true });
    mountains.addEventListener('error', () => {
      clearTimeout(timer);
      mountains.hidden = true;
      scene.classList.remove('countryside', 'tuning');
      tuner.hidden = true;
    }, { once: true });
    mountains.decode?.().then(markReady).catch(() => {
      // Fall back to the load event if decode() rejects on a hidden image.
    });

    scene.addEventListener('animationend', event => {
      if (event.animationName === 'snow') scene.classList.remove('tuning');
    });
    scene.addEventListener('animationcancel', event => {
      if (event.animationName === 'snow') scene.classList.remove('tuning');
    });
    channel.addEventListener('click', () => {
      rotating = false;
      changeChannel();
      schedule();
    });
    play.addEventListener('click', () => {
      rotating = !rotating;
      schedule();
    });
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    }).observe(scene);
    document.addEventListener('visibilitychange', schedule);
    motion.addEventListener?.('change', schedule);
    vhsButton?.addEventListener('click', () => {
      if (root.dataset.vhs !== 'on') scene.classList.remove('tuning');
    });
    tuner.hidden = false;
    schedule();
  }

  const EMAIL_GLITCH_MIN_MS = 4200;
  const EMAIL_GLITCH_SPAN_MS = 4800;
  const COUNTER_GLITCH_MIN_MS = 3200;
  const COUNTER_GLITCH_SPAN_MS = 4400;
  const COUNTER_GLITCH_GLYPHS = '01234567890123456789?#$░▓×';

  function nextGlitchDelay(randomValue, minMs = EMAIL_GLITCH_MIN_MS, spanMs = EMAIL_GLITCH_SPAN_MS) {
    return Math.round(minMs + Math.max(0, Math.min(0.999999, randomValue)) * spanMs);
  }

  function glitchCounterFrame(realText, randomFn = Math.random) {
    const base = String(realText ?? '0');
    const len = Math.max(1, base.length);
    const roll = randomFn();
    if (roll < 0.14) {
      // Brief extra-digit surge like a stuck odometer / overflow
      let out = '';
      for (let i = 0; i < len + 1; i++) {
        out += COUNTER_GLITCH_GLYPHS[Math.floor(randomFn() * COUNTER_GLITCH_GLYPHS.length)];
      }
      return out;
    }
    if (roll < 0.44) {
      // Cryptic hex-whisper burst (current value in hex or eerie channel static)
      const num = Number.parseInt(base, 10);
      const hexWhisper = Number.isNaN(num) ? '0x??' : `0x${num.toString(16).toUpperCase()}`;
      const whispers = [hexWhisper, hexWhisper, 'CH00', '??', `░${base}`, 'ERR'];
      const pick = whispers[Math.floor(randomFn() * whispers.length)];
      if (pick && pick !== base) return pick;
    }
    let out = '';
    for (let i = 0; i < len; i++) {
      out += COUNTER_GLITCH_GLYPHS[Math.floor(randomFn() * COUNTER_GLITCH_GLYPHS.length)];
    }
    if (out === base) {
      const alt = (Number.parseInt(base[0], 10) + 7) % 10;
      out = `${Number.isNaN(alt) ? '?' : alt}${out.slice(1)}`;
    }
    return out;
  }

  function setupContactGlitches(root, nextRandom = Math.random) {
    const contact = document.querySelector('#contact');
    const email = contact?.querySelector('.email');
    const counter = document.querySelector('#global-counter');
    const counterValue = document.querySelector('#global-counter-value');
    if (!email && (!counter || !counterValue)) return null;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let inView = true;
    let emailTimer = 0;
    let emailClearTimer = 0;
    let counterTimer = 0;
    let counterStepTimers = [];

    const isMotionAllowed = () => (
      !motion.matches &&
      root.dataset.reducedMotion !== 'sim' &&
      !document.hidden &&
      inView
    );

    function clearEmailGlitch() {
      clearTimeout(emailClearTimer);
      emailClearTimer = 0;
      email?.classList.remove('is-glitching', 'is-flickering');
    }

    function clearCounterGlitch() {
      counterStepTimers.forEach(id => clearTimeout(id));
      counterStepTimers = [];
      if (counterValue) {
        if (counterValue.dataset.realValue !== undefined) {
          counterValue.textContent = counterValue.dataset.realValue;
        }
        counterValue.classList.remove('is-glitching');
      }
      counter?.classList.remove('is-glitching');
    }

    function triggerEmailGlitch() {
      if (!email || !isMotionAllowed()) return;
      clearEmailGlitch();
      const cls = nextRandom() < 0.72 ? 'is-glitching' : 'is-flickering';
      void email.offsetWidth;
      email.classList.add(cls);
      emailClearTimer = setTimeout(() => {
        email.classList.remove('is-glitching', 'is-flickering');
        emailClearTimer = 0;
      }, cls === 'is-glitching' ? 320 : 250);
    }

    function triggerCounterGlitch() {
      if (!counter || !counterValue || counter.hidden || !isMotionAllowed()) return;
      clearCounterGlitch();
      if (counterValue.dataset.realValue === undefined) {
        counterValue.dataset.realValue = counterValue.textContent;
      }
      const frames = 4;
      const stepMs = 64;
      counter.classList.add('is-glitching');
      counterValue.classList.add('is-glitching');

      for (let i = 0; i < frames; i++) {
        const id = setTimeout(() => {
          const currentReal = counterValue.dataset.realValue ?? '0';
          counterValue.textContent = glitchCounterFrame(currentReal, nextRandom);
        }, i * stepMs);
        counterStepTimers.push(id);
      }

      const endId = setTimeout(() => {
        clearCounterGlitch();
      }, frames * stepMs + 24);
      counterStepTimers.push(endId);
    }

    function scheduleEmail() {
      clearTimeout(emailTimer);
      emailTimer = 0;
      if (!email || !isMotionAllowed()) {
        clearEmailGlitch();
        return;
      }
      emailTimer = setTimeout(() => {
        triggerEmailGlitch();
        scheduleEmail();
      }, nextGlitchDelay(nextRandom(), EMAIL_GLITCH_MIN_MS, EMAIL_GLITCH_SPAN_MS));
    }

    function scheduleCounter() {
      clearTimeout(counterTimer);
      counterTimer = 0;
      if (!counter || !counterValue || !isMotionAllowed()) {
        clearCounterGlitch();
        return;
      }
      counterTimer = setTimeout(() => {
        triggerCounterGlitch();
        scheduleCounter();
      }, nextGlitchDelay(nextRandom(), COUNTER_GLITCH_MIN_MS, COUNTER_GLITCH_SPAN_MS));
    }

    function sync() {
      scheduleEmail();
      scheduleCounter();
    }

    if (contact && typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        sync();
      }, { threshold: 0.05 }).observe(contact);
    }

    document.addEventListener('visibilitychange', sync);
    motion.addEventListener?.('change', sync);

    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(sync).observe(root, {
        attributes: true,
        attributeFilter: ['data-reduced-motion']
      });
    }

    sync();
    return { triggerEmailGlitch, triggerCounterGlitch, sync };
  }

  function setupCopyEmailButtons(root) {
    const buttons = [...document.querySelectorAll('.copy-email[data-copy-email]')];
    if (!buttons.length) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const fallbackCopy = text => {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore fallback failure in restricted contexts.
      }
      helper.remove();
    };

    buttons.forEach(button => {
      const defaultLabel = button.textContent || '[COPY]';
      let resetTimer = 0;
      let glitchTimer = 0;

      const fireButtonGlitch = () => {
        if (motion.matches || root.dataset.reducedMotion === 'sim') return;
        clearTimeout(glitchTimer);
        button.classList.remove('is-glitching');
        void button.offsetWidth;
        button.classList.add('is-glitching');
        glitchTimer = setTimeout(() => {
          button.classList.remove('is-glitching');
          glitchTimer = 0;
        }, 260);
      };

      button.hidden = false;
      button.addEventListener('click', async () => {
        const email = button.dataset.copyEmail || '';
        if (email) {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(email);
            } else {
              fallbackCopy(email);
            }
          } catch {
            fallbackCopy(email);
          }
        }

        clearTimeout(resetTimer);
        fireButtonGlitch();

        button.classList.add('is-copied');
        button.textContent = '[COPIED ✓]';
        resetTimer = setTimeout(() => {
          button.classList.remove('is-copied');
          button.textContent = defaultLabel;
          fireButtonGlitch();
        }, 1800);
      });
    });
  }

  function setupIdentityCycler(
    root,
    targets = [...document.querySelectorAll('[data-identity-text]')],
    timings = IDENTITY_TIMINGS,
    names = IDENTITY_NAMES
  ) {
    if (!targets.length || !names.length) return null;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let timerId = 0;
    let runId = 0;
    let index = 0;

    const isMotionAllowed = () => (
      !motion.matches &&
      root.dataset.reducedMotion !== 'sim' &&
      !document.hidden
    );

    const setAllText = text => {
      targets.forEach(el => {
        el.textContent = text;
      });
    };

    const setAllSelected = selected => {
      targets.forEach(el => {
        el.classList.toggle('is-selected', selected);
      });
    };

    function stop(resetToFirst = false) {
      runId += 1;
      clearTimeout(timerId);
      timerId = 0;
      setAllSelected(false);
      if (resetToFirst) {
        index = 0;
      }
      setAllText(names[index]);
    }

    function wait(ms, token, callback) {
      clearTimeout(timerId);
      timerId = setTimeout(() => {
        if (token !== runId || !isMotionAllowed()) return;
        callback();
      }, ms);
    }

    function runStep(token) {
      if (token !== runId || !isMotionAllowed()) return;
      wait(timings.holdMs, token, () => {
        // Shift+End highlight
        setAllSelected(true);
        wait(timings.selectHoldMs, token, () => {
          // Delete
          setAllSelected(false);
          setAllText('');
          index = nextIdentityIndex(index, names);
          const nextName = names[index];
          wait(timings.postDeletePauseMs, token, () => {
            let charPos = 0;
            const typeNext = () => {
              if (token !== runId || !isMotionAllowed()) return;
              charPos += 1;
              setAllText(nextName.slice(0, charPos));
              if (charPos < nextName.length) {
                wait(timings.typeCharMs, token, typeNext);
              } else {
                runStep(token);
              }
            };
            typeNext();
          });
        });
      });
    }

    function sync() {
      const reduced = motion.matches || root.dataset.reducedMotion === 'sim';
      if (reduced) {
        stop(true);
        return;
      }
      if (document.hidden) {
        stop(false);
        return;
      }
      if (!timerId) {
        runId += 1;
        setAllSelected(false);
        setAllText(names[index]);
        runStep(runId);
      }
    }

    document.addEventListener('visibilitychange', sync);
    motion.addEventListener?.('change', sync);

    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(sync).observe(root, {
        attributes: true,
        attributeFilter: ['data-reduced-motion']
      });
    }

    sync();
    return { sync, stop };
  }

  const exportsObject = {
    IDENTITY_NAMES,
    IDENTITY_TIMINGS,
    nextIdentityIndex,
    selectActiveSectionIndex,
    channelState,
    channelRotationDelay,
    shouldAutoRotate,
    nextGlitchDelay,
    glitchCounterFrame
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const vhs = document.querySelector('#vhs');
    const menu = document.querySelector('#menu');
    const nav = document.querySelector('nav');
    const links = nav ? [...nav.querySelectorAll('a')] : [];
    const trackedPairs = links
      .filter(link => link.hash && link.pathname === location.pathname)
      .map(link => [link, document.querySelector(link.hash)])
      .filter(([, section]) => Boolean(section));
    const trackedLinks = trackedPairs.map(([link]) => link);
    const sections = trackedPairs.map(([, section]) => section);
    const mountains = document.querySelector('#mountains');

    setupVhsToggle(root, vhs, window.localStorage);
    setupMobileMenu(menu, nav, links);
    setupSectionTracking(root, nav, trackedLinks, sections);
    setupCoverTuner(root, vhs, mountains);
    setupCopyEmailButtons(root);
    const identityCycler = setupIdentityCycler(root);
    const contactGlitches = setupContactGlitches(root);
    if (typeof window !== 'undefined') {
      window.NiaevSite = { ...exportsObject, contactGlitches, identityCycler };
    }
  }
}());
