(function initSampleLab() {
  if (typeof document === 'undefined') return;

  function wireLab() {
    const root = document.documentElement;
    const status = document.querySelector('#lab-status');
    const frameButtons = [...document.querySelectorAll('[data-set-frame]')];
    const toneButtons = [...document.querySelectorAll('[data-set-tone]')];
    const speedButtons = [...document.querySelectorAll('[data-set-speed]')];
    const cornerButtons = [...document.querySelectorAll('[data-set-corner]')];
    const reducedToggle = document.querySelector('#sim-reduced');
    const coverCorners = [...document.querySelectorAll('.holo-corner')];
    const stagePulseButtons = [...document.querySelectorAll('[data-pulse-target]')];
    const inspectTriggers = [...document.querySelectorAll('[data-holo-inspect]')];

    function setStatus(message) {
      if (!status) return;
      status.innerHTML = `&gt; <span>${message}</span>`;
    }

    function selectGroup(buttons, activeButton) {
      buttons.forEach(btn => btn.setAttribute('aria-pressed', String(btn === activeButton)));
    }

    frameButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const frame = btn.dataset.setFrame;
        root.dataset.holoFrame = frame;
        selectGroup(frameButtons, btn);
        setStatus(`overlay frame: ${frame}`);
      });
    });

    toneButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const tone = btn.dataset.setTone;
        root.dataset.holoTone = tone;
        selectGroup(toneButtons, btn);
        window.NiaevHolograms?.setTone(tone);
        setStatus(`hologram tone: ${tone}`);
      });
    });

    speedButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const mult = Number(btn.dataset.setSpeed) || 1;
        const label = btn.textContent.trim();
        selectGroup(speedButtons, btn);
        window.NiaevHolograms?.setSpeedMultiplier(mult);
        setStatus(`rotation speed: ${label}`);
      });
    });

    cornerButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const pos = btn.dataset.setCorner;
        selectGroup(cornerButtons, btn);
        coverCorners.forEach(corner => {
          corner.classList.toggle('top-right', pos === 'top-right');
        });
        setStatus(`cover anchor: ${pos}`);
      });
    });

    if (reducedToggle) {
      reducedToggle.addEventListener('click', () => {
        const active = reducedToggle.getAttribute('aria-pressed') !== 'true';
        reducedToggle.setAttribute('aria-pressed', String(active));
        if (active) root.dataset.reducedMotion = 'sim';
        else delete root.dataset.reducedMotion;
        window.NiaevHolograms?.setForcedReducedMotion(active);
        setStatus(active ? 'reduced motion: simulated (paused)' : 'reduced motion: live');
      });
    }

    inspectTriggers.forEach(trigger => {
      trigger.addEventListener('click', () => {
        const shape = trigger.dataset.holoInspect || 'hologram';
        const context = trigger.dataset.holoContext;
        if (trigger.classList.contains('holo-corner')) {
          trigger.classList.remove('pulsing');
          void trigger.offsetWidth;
          trigger.classList.add('pulsing');
        }
        setStatus(context ? `inspecting ${context} (${shape})` : `inspecting ${shape}`);
      });
      trigger.addEventListener('animationend', () => trigger.classList.remove('pulsing'));
    });

    stagePulseButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const canvas = document.querySelector(btn.dataset.pulseTarget);
        window.NiaevHolograms?.pulseCanvas(canvas);
        setStatus(`pinged specimen: ${canvas?.dataset.hologram || 'hologram'}`);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireLab, { once: true });
  } else {
    wireLab();
  }
}());
