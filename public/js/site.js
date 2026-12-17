(function initSiteModule() {
  const SECTION_THRESHOLD_PX = 110;
  const BOTTOM_TARGET_TOP_PX = 65;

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

    function markSection() {
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
      const sectionTops = sections.map(section => section.getBoundingClientRect().top);
      const targetIndex = links.findIndex(link => link.hash === location.hash);
      const index = selectActiveSectionIndex(sectionTops, { atBottom, targetIndex });
      const active = links[index];
      if (!active || active.hasAttribute('aria-current')) return;
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
      active.setAttribute('aria-current', 'location');
    }

    window.addEventListener('scroll', markSection, { passive: true });
    window.addEventListener('resize', markSection);
    window.addEventListener('hashchange', markSection);
    markSection();
  }

  const exportsObject = { selectActiveSectionIndex };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const vhs = document.querySelector('#vhs');
    const menu = document.querySelector('#menu');
    const nav = document.querySelector('nav');
    const links = nav ? [...nav.querySelectorAll('a')] : [];
    const sections = links.map(link => document.querySelector(link.hash));

    setupVhsToggle(root, vhs, window.localStorage);
    setupMobileMenu(menu, nav, links);
    setupSectionTracking(root, nav, links, sections);
  }
}());
