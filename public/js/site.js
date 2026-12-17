(function initSiteModule() {
  const SECTION_THRESHOLD_PX = 110;
  const BOTTOM_TARGET_TOP_PX = 65;
  const CHANNEL_MIN_DELAY_MS = 6000;
  const CHANNEL_DELAY_SPAN_MS = 4000;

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

  const exportsObject = {
    selectActiveSectionIndex,
    channelState,
    channelRotationDelay,
    shouldAutoRotate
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
  }
}());
