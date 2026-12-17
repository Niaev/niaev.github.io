(function initDarknessNeverWonModule() {
  const LIGHT_APPEAR_DELAY_MS = 900;
  const FLASH_DELAY_MS = 1650;
  const REVEAL_DELAY_MS = 1800;
  const REDUCED_MOTION_REVEAL_DELAY_MS = 350;
  const ACHIEVEMENT_DELAY_AFTER_REVEAL_MS = 1000;

  function getSanctuaryTimeline(reducedMotion) {
    if (reducedMotion) {
      return {
        pointAtMs: null,
        flashAtMs: null,
        revealAtMs: REDUCED_MOTION_REVEAL_DELAY_MS,
        achievementAtMs: REDUCED_MOTION_REVEAL_DELAY_MS + ACHIEVEMENT_DELAY_AFTER_REVEAL_MS
      };
    }
    return {
      pointAtMs: LIGHT_APPEAR_DELAY_MS,
      flashAtMs: FLASH_DELAY_MS,
      revealAtMs: REVEAL_DELAY_MS,
      achievementAtMs: REVEAL_DELAY_MS + ACHIEVEMENT_DELAY_AFTER_REVEAL_MS
    };
  }

  function setupInfoDialog() {
    const infoBtn = document.querySelector('#sanctuary-info-btn');
    const infoDialog = document.querySelector('#sanctuary-info-dialog');
    if (!infoBtn || !infoDialog?.showModal) return;

    infoBtn.addEventListener('click', () => {
      if (!infoDialog.open) infoDialog.showModal();
    });
    infoDialog.addEventListener('click', event => {
      if (event.target === infoDialog) infoDialog.close();
    });
  }

  function runSequence() {
    setupInfoDialog();
    const pointEl = document.querySelector('#light-point');
    const flashEl = document.querySelector('#light-flash');
    const revealEl = document.querySelector('#sanctuary-reveal');
    const canvas = document.querySelector('#crucifix-canvas');
    if (!revealEl) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
    const timeline = getSanctuaryTimeline(reducedMotion);

    if (timeline.pointAtMs !== null && pointEl) {
      setTimeout(() => {
        pointEl.classList.add('is-growing');
      }, timeline.pointAtMs);
    }

    if (timeline.flashAtMs !== null && flashEl) {
      setTimeout(() => {
        flashEl.classList.add('is-flashing');
      }, timeline.flashAtMs);
    }

    setTimeout(() => {
      revealEl.classList.add('is-shown');
      const ctrl = window.NiaevHolograms?.registerCanvas?.(canvas);
      if (ctrl) {
        ctrl.inView = true;
        ctrl.resize();
        ctrl.syncLoop();
      }
    }, timeline.revealAtMs);

    setTimeout(() => {
      document.dispatchEvent(new CustomEvent('niaev:secret-found', {
        detail: { id: 'darkness-never-won' }
      }));
    }, timeline.achievementAtMs);
  }

  const exportsObject = {
    LIGHT_APPEAR_DELAY_MS,
    FLASH_DELAY_MS,
    REVEAL_DELAY_MS,
    REDUCED_MOTION_REVEAL_DELAY_MS,
    ACHIEVEMENT_DELAY_AFTER_REVEAL_MS,
    getSanctuaryTimeline
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runSequence, { once: true });
    } else {
      runSequence();
    }
  }
}());
