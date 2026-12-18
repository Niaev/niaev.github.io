(function initExperienceModule() {
  const CIPHER_GLYPHS = '0123456789ABCDEF#?%░▓';
  const STATIC_GLYPHS = '░▓▒#?%0123456789/\\*×';

  // Chronological left-to-right station order (matches both scale and Broadcast Summary)
  const STATIONS = [
    {
      id: '2018',
      pos: 0.08,
      year: 2018,
      range: '2018 · ORIGIN',
      freqNum: 2018.0,
      title: 'First web internship',
      description: 'I built and updated pages for a school, from static HTML to dynamic pages backed by PHP and Oracle.',
      tags: ['HTML', 'PHP', 'Oracle', 'Dynamic Web']
    },
    {
      id: '2019',
      pos: 0.36,
      year: 2019,
      range: '2019 – 2021',
      freqNum: 2019.2,
      title: 'Web development intern',
      description: 'I maintained an API and built a website from scratch using Python, PHP and MySQL.',
      tags: ['Python', 'PHP', 'MySQL', 'Web Apps']
    },
    {
      id: '2021',
      pos: 0.64,
      year: 2021,
      range: '2021 – 2024',
      freqNum: 2021.4,
      title: 'Software engineer',
      description: 'I built APIs and maintained existing services with Python, PHP and MySQL. I also worked on data analysis and used AWS for compute and storage.',
      tags: ['Python', 'PHP', 'MySQL', 'APIs', 'Data Analysis', 'AWS']
    },
    {
      id: '2024',
      pos: 0.92,
      year: 2024,
      range: '2024 – now',
      freqNum: 2024.0,
      title: 'Python and Data engineering & freelance developer',
      description: 'Working in automating internal processes, database migration, data pipelines and started taking freelance projects.',
      tags: ['Python', 'Data Pipelines', 'DB Migration', 'Automation', 'Freelance', 'AI']
    }
  ];

  const BAND_MIN = 0.04;
  const BAND_MAX = 0.96;
  const MAGNET_RADIUS = 0.068;
  const HALF_STATION_GAP = 0.14;

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  function findNearestStation(pos) {
    let bestIdx = 0;
    let bestDist = Infinity;
    STATIONS.forEach((station, idx) => {
      const dist = Math.abs(pos - station.pos);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return { index: bestIdx, station: STATIONS[bestIdx], dist: bestDist };
  }

  function interpolateFreq(pos) {
    const t = clamp((pos - STATIONS[0].pos) / (STATIONS[STATIONS.length - 1].pos - STATIONS[0].pos), -0.1, 1.1);
    return (2018 + t * 6).toFixed(1);
  }

  function corruptString(text, intensity, randomFn = Math.random) {
    if (intensity <= 0.04) return text;
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === ' ' || randomFn() > intensity * 0.62) {
        out += ch;
      } else {
        out += STATIC_GLYPHS[Math.floor(randomFn() * STATIC_GLYPHS.length)];
      }
    }
    return out;
  }

  const exportsObject = {
    STATIONS,
    BAND_MIN,
    BAND_MAX,
    MAGNET_RADIUS,
    findNearestStation,
    interpolateFreq,
    corruptString
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document === 'undefined') return;

  const section = document.querySelector('#experience');
  if (!section) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isReducedMotion = () => motionQuery.matches;

  function decodeText(el, target, { durationMs = 420, glyphs = CIPHER_GLYPHS } = {}) {
    if (!el) return;
    if (el._decodeFrame) cancelAnimationFrame(el._decodeFrame);
    if (isReducedMotion()) {
      el.textContent = target;
      return;
    }
    const start = performance.now();
    const len = target.length;
    const step = now => {
      const progress = Math.min(1, (now - start) / durationMs);
      const locked = Math.floor(progress * len);
      let out = '';
      for (let i = 0; i < len; i++) {
        const ch = target[i];
        if (i < locked || ch === ' ' || ch === '·' || ch === '–' || ch === '-' || ch === '[' || ch === ']') {
          out += ch;
        } else {
          out += glyphs[Math.floor(Math.random() * glyphs.length)];
        }
      }
      el.textContent = out;
      if (progress < 1) {
        el._decodeFrame = requestAnimationFrame(step);
      } else {
        el.textContent = target;
        el._decodeFrame = 0;
      }
    };
    el._decodeFrame = requestAnimationFrame(step);
  }

  function triggerTransientGlitch(el, { allowFlicker = true } = {}) {
    if (!el || isReducedMotion()) return;
    clearTimeout(el._glitchTimer);
    el.classList.remove('is-glitching', 'is-flickering');
    void el.offsetWidth;
    const cls = allowFlicker && Math.random() < 0.28 ? 'is-flickering' : 'is-glitching';
    el.classList.add(cls);
    el._glitchTimer = setTimeout(() => {
      el.classList.remove('is-glitching', 'is-flickering');
    }, cls === 'is-glitching' ? 300 : 240);
  }

  // -----------------------------------------------------------------------
  // VIEW TABS: Radio View <-> Git Log
  // -----------------------------------------------------------------------
  const expTabs = [...section.querySelectorAll('.exp-tab')];
  const radioPanel = section.querySelector('#panel-radio');
  const gitPanel = section.querySelector('#panel-git');
  let activeView = 'radio';
  let inView = true;

  function switchExperienceView(view) {
    if (view !== 'radio' && view !== 'git') return;
    activeView = view;
    expTabs.forEach(tab => {
      tab.setAttribute('aria-selected', String(tab.dataset.view === view));
    });
    const nextPanel = view === 'radio' ? radioPanel : gitPanel;
    const prevPanel = view === 'radio' ? gitPanel : radioPanel;
    if (prevPanel) prevPanel.hidden = true;
    if (nextPanel) {
      nextPanel.hidden = false;
      if (!isReducedMotion()) {
        nextPanel.classList.remove('is-switching');
        void nextPanel.offsetWidth;
        nextPanel.classList.add('is-switching');
        clearTimeout(nextPanel._switchTimer);
        nextPanel._switchTimer = setTimeout(() => nextPanel.classList.remove('is-switching'), 260);
      }
    }
    if (view === 'git') {
      replayGitDecode();
    }
  }

  expTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      if (tab.dataset.view && tab.dataset.view !== activeView) {
        switchExperienceView(tab.dataset.view);
      }
    });
  });

  // -----------------------------------------------------------------------
  // RADIO VIEW: Analog Broadcast Frequency Year Tuner
  // -----------------------------------------------------------------------
  const freqBar = section.querySelector('.freq-bar');
  const knobWrap = section.querySelector('.tuner-knob-wrap');
  const freqTrack = section.querySelector('#freq-track');
  const freqNeedle = section.querySelector('#freq-needle');
  const freqStations = [...section.querySelectorAll('.freq-station')];
  const miniCards = [...section.querySelectorAll('.tuner-mini-card')];
  const freqReadout = section.querySelector('#freq-readout');
  const tunerKnob = section.querySelector('#tuner-knob');
  const tunerKnobRotor = section.querySelector('#tuner-knob-rotor');
  const tunerKnobReadout = section.querySelector('#tuner-knob-readout');
  const tunerScreen = section.querySelector('#tuner-screen');
  const tunerYearBig = section.querySelector('#tuner-year-big');
  const tunerYearRange = section.querySelector('#tuner-year-range');
  const tunerSignalPct = section.querySelector('#tuner-signal-pct');
  const tunerMeterFill = section.querySelector('#tuner-meter-fill');
  const tunerTitle = section.querySelector('#tuner-title');
  const tunerDesc = section.querySelector('#tuner-desc');
  const tunerTags = section.querySelector('#tuner-tags');
  const autoScanBtn = section.querySelector('#tuner-autoscan');

  let dialPos = STATIONS[STATIONS.length - 1].pos; // Start locked at 2024 – NOW
  let lockedStationIndex = STATIONS.length - 1;
  let nearestStationIndex = STATIONS.length - 1;
  let currentInterference = 0;
  let autoScanTimer = 0;
  let autoScanning = false;
  let staticLoopTimer = 0;
  let jitterClearTimer = 0;
  let tuneClearTimer = 0;
  let wheelSnapTimer = 0;
  let lastRenderedTagsId = '';

  function setBigYearText(text) {
    if (!tunerYearBig) return;
    tunerYearBig.textContent = text;
    tunerYearBig.dataset.text = text;
  }

  function clearScreenJitter() {
    clearTimeout(jitterClearTimer);
    jitterClearTimer = 0;
    tunerScreen?.classList.remove('is-jitter');
  }

  function renderCleanStation(station) {
    if (!station) return;
    setBigYearText(String(station.year));
    if (tunerYearRange) tunerYearRange.textContent = station.range;
    if (tunerTitle) tunerTitle.textContent = station.title;
    if (tunerDesc) tunerDesc.textContent = station.description;
    if (tunerTags && lastRenderedTagsId !== station.id) {
      tunerTags.innerHTML = station.tags.map(tag => `<span>${tag}</span>`).join('');
      lastRenderedTagsId = station.id;
    }
  }

  function renderStaticFrame() {
    const station = STATIONS[nearestStationIndex];
    if (!station || currentInterference <= 0.05) return;

    const inten = currentInterference;
    const yearStr = String(station.year);
    if (inten > 0.68 && Math.random() < 0.45) {
      const altIdx = clamp(nearestStationIndex + (dialPos > station.pos ? 1 : -1), 0, STATIONS.length - 1);
      const sourceYear = Math.random() < 0.5 ? yearStr : String(STATIONS[altIdx].year);
      setBigYearText(corruptString(sourceYear, Math.min(1, inten + 0.15)));
    } else {
      setBigYearText(corruptString(yearStr, inten * 0.85));
    }

    if (tunerYearRange) {
      tunerYearRange.textContent = inten > 0.65
        ? 'NO CARRIER · SEARCHING'
        : corruptString(station.range, inten * 0.7);
    }
    if (tunerTitle) {
      tunerTitle.textContent = corruptString(station.title, inten * 0.85);
    }
    if (tunerDesc) {
      tunerDesc.textContent = corruptString(station.description, inten * 0.75);
    }

    if (tunerScreen && !isReducedMotion() && Math.random() < 0.35 + inten * 0.45) {
      clearScreenJitter();
      void tunerScreen.offsetWidth;
      tunerScreen.classList.add('is-jitter');
      jitterClearTimer = setTimeout(clearScreenJitter, 210);
    }
    if (tunerYearBig && !isReducedMotion() && Math.random() < 0.25 + inten * 0.45) {
      triggerTransientGlitch(tunerYearBig, { allowFlicker: true });
    }
  }

  function scheduleStaticLoop() {
    clearTimeout(staticLoopTimer);
    staticLoopTimer = 0;
    if (currentInterference <= 0.05) return;

    renderStaticFrame();
    const intervalMs = Math.round(320 - currentInterference * 220);
    staticLoopTimer = setTimeout(() => {
      if (!document.hidden && !isReducedMotion() && activeView === 'radio' && inView) {
        scheduleStaticLoop();
      } else if (currentInterference > 0.05) {
        staticLoopTimer = setTimeout(scheduleStaticLoop, 500);
      }
    }, Math.max(85, intervalMs));
  }

  function updateDial(nextPos, { flashTune = false, dragging = false } = {}) {
    dialPos = clamp(nextPos, BAND_MIN, BAND_MAX);
    const { index, station, dist } = findNearestStation(dialPos);
    nearestStationIndex = index;

    const isLocked = dist <= 0.008;
    const interference = isLocked ? 0 : clamp(dist / HALF_STATION_GAP, 0, 1);
    currentInterference = interference;
    lockedStationIndex = isLocked ? index : -1;

    const signalPct = isLocked ? 100 : Math.max(6, Math.round((1 - interference * 0.94) * 100));
    const isWeak = interference > 0.22;

    if (freqNeedle) {
      freqNeedle.classList.toggle('is-dragging', dragging);
      freqNeedle.classList.toggle('is-weak', isWeak);
      freqNeedle.style.left = `${(dialPos * 100).toFixed(2)}%`;
      freqNeedle.setAttribute('aria-valuenow', String(Math.round(Number(interpolateFreq(dialPos)))));
    }

    if (tunerKnobRotor) {
      const normalized = (dialPos - BAND_MIN) / (BAND_MAX - BAND_MIN);
      const deg = -135 + normalized * 270;
      tunerKnobRotor.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    }
    if (tunerKnob) {
      tunerKnob.classList.toggle('is-dragging', dragging);
      tunerKnob.classList.toggle('is-weak', isWeak);
      tunerKnob.setAttribute('aria-valuenow', String(Math.round(dialPos * 100)));
    }
    if (tunerKnobReadout) {
      tunerKnobReadout.textContent = isLocked ? 'LOCK 100%' : `SIG ${signalPct}%`;
      tunerKnobReadout.classList.toggle('is-weak', isWeak);
    }

    freqStations.forEach((btn, idx) => {
      btn.setAttribute('aria-selected', String(isLocked && idx === index));
    });
    miniCards.forEach((btn, idx) => {
      btn.setAttribute('aria-pressed', String(isLocked && idx === index));
    });

    if (freqReadout) {
      const freqText = isLocked
        ? `${station.freqNum.toFixed(1)} MHz · LOCKED`
        : `${interpolateFreq(dialPos)} MHz · ${interference > 0.65 ? 'STATIC' : 'WEAK'} ${signalPct}%`;
      freqReadout.textContent = freqText;
      freqReadout.classList.toggle('is-weak', isWeak);
    }

    if (tunerSignalPct) tunerSignalPct.textContent = `${signalPct}%`;
    if (tunerMeterFill) {
      tunerMeterFill.style.width = `${signalPct}%`;
      tunerMeterFill.classList.toggle('is-weak', isWeak);
    }

    if (tunerScreen) {
      tunerScreen.style.setProperty('--interference', interference.toFixed(3));
      tunerScreen.classList.toggle('is-static', interference > 0.05);
      if (flashTune && !isReducedMotion()) {
        clearTimeout(tuneClearTimer);
        tunerScreen.classList.remove('is-tuning');
        void tunerScreen.offsetWidth;
        tunerScreen.classList.add('is-tuning');
        tuneClearTimer = setTimeout(() => {
          tunerScreen.classList.remove('is-tuning');
          tuneClearTimer = 0;
        }, 340);
      }
    }

    if (tunerTags && lastRenderedTagsId !== station.id) {
      tunerTags.innerHTML = station.tags.map(tag => `<span>${tag}</span>`).join('');
      lastRenderedTagsId = station.id;
    }

    if (interference <= 0.05) {
      clearTimeout(staticLoopTimer);
      staticLoopTimer = 0;
      clearScreenJitter();
      renderCleanStation(station);
    } else {
      scheduleStaticLoop();
    }
  }

  function releaseWithMagnet() {
    const { station, dist } = findNearestStation(dialPos);
    if (dist <= MAGNET_RADIUS) {
      updateDial(station.pos, { flashTune: dist > 0.008, dragging: false });
    } else {
      updateDial(dialPos, { flashTune: false, dragging: false });
    }
  }

  function selectStationByIndex(idx, { animate = true } = {}) {
    const safeIdx = ((idx % STATIONS.length) + STATIONS.length) % STATIONS.length;
    updateDial(STATIONS[safeIdx].pos, { flashTune: animate, dragging: false });
  }

  function stopAutoScan() {
    autoScanning = false;
    clearInterval(autoScanTimer);
    autoScanTimer = 0;
    autoScanBtn?.setAttribute('aria-pressed', 'false');
  }

  freqStations.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      if (btn._wasDragged) {
        btn._wasDragged = false;
        return;
      }
      stopAutoScan();
      selectStationByIndex(idx);
    });
  });

  miniCards.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      stopAutoScan();
      selectStationByIndex(idx);
    });
  });

  // Draggable frequency track & needle (preserves click-to-tune on year buttons)
  if (freqTrack) {
    let trackDragging = false;
    let capturedPointerId = null;
    let pointerStartX = 0;
    let movedEnough = false;
    let pressedStationBtn = null;

    const posFromClientX = clientX => {
      const rect = freqTrack.getBoundingClientRect();
      if (!rect.width) return dialPos;
      return clamp((clientX - rect.left) / rect.width, BAND_MIN, BAND_MAX);
    };

    const beginCapture = pointerId => {
      if (capturedPointerId !== null) return;
      capturedPointerId = pointerId;
      freqBar?.classList.add('is-dragging-box');
      freqTrack.setPointerCapture?.(pointerId);
    };

    freqTrack.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      stopAutoScan();
      pressedStationBtn = event.target.closest('.freq-station');
      pointerStartX = event.clientX;
      movedEnough = !pressedStationBtn;
      trackDragging = true;

      if (!pressedStationBtn) {
        beginCapture(event.pointerId);
        updateDial(posFromClientX(event.clientX), { dragging: true });
      }
    });

    freqTrack.addEventListener('pointermove', event => {
      if (!trackDragging) return;
      if (!movedEnough && Math.abs(event.clientX - pointerStartX) > 5) {
        movedEnough = true;
        if (pressedStationBtn) pressedStationBtn._wasDragged = true;
        beginCapture(event.pointerId);
      }
      if (movedEnough) {
        updateDial(posFromClientX(event.clientX), { dragging: true });
      }
    });

    const endTrackDrag = () => {
      if (!trackDragging) return;
      trackDragging = false;
      freqBar?.classList.remove('is-dragging-box');
      if (capturedPointerId !== null) {
        freqTrack.releasePointerCapture?.(capturedPointerId);
        capturedPointerId = null;
      }
      if (movedEnough) {
        releaseWithMagnet();
      }
      pressedStationBtn = null;
    };

    window.addEventListener('pointerup', endTrackDrag);
    window.addEventListener('pointercancel', endTrackDrag);
  }

  // Rotary Potentiometer (spin clockwise / counter-clockwise or wheel)
  if (tunerKnob) {
    let knobDragging = false;
    let prevAngle = 0;
    let prevY = 0;

    const getKnobAngle = (clientX, clientY) => {
      const rect = tunerKnob.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return {
        angle: Math.atan2(clientY - cy, clientX - cx),
        radius: Math.hypot(clientX - cx, clientY - cy)
      };
    };

    tunerKnob.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      event.preventDefault();
      stopAutoScan();
      knobDragging = true;
      const { angle } = getKnobAngle(event.clientX, event.clientY);
      prevAngle = angle;
      prevY = event.clientY;
      knobWrap?.classList.add('is-dragging-box');
      tunerKnob.setPointerCapture?.(event.pointerId);
      tunerKnob.classList.add('is-dragging');
    });

    tunerKnob.addEventListener('pointermove', event => {
      if (!knobDragging) return;
      const { angle, radius } = getKnobAngle(event.clientX, event.clientY);
      let deltaPos = 0;
      if (radius > 10) {
        let deltaAngle = angle - prevAngle;
        if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
        deltaPos = deltaAngle / (Math.PI * 1.5);
      } else {
        deltaPos = (prevY - event.clientY) / 180;
      }
      prevAngle = angle;
      prevY = event.clientY;
      updateDial(dialPos + deltaPos, { dragging: true });
    });

    const endKnobDrag = event => {
      if (!knobDragging) return;
      knobDragging = false;
      knobWrap?.classList.remove('is-dragging-box');
      tunerKnob.releasePointerCapture?.(event.pointerId);
      releaseWithMagnet();
    };

    tunerKnob.addEventListener('pointerup', endKnobDrag);
    tunerKnob.addEventListener('pointercancel', endKnobDrag);

    tunerKnob.addEventListener('wheel', event => {
      event.preventDefault();
      stopAutoScan();
      const step = event.deltaY < 0 ? 0.032 : -0.032;
      updateDial(dialPos + step, { dragging: true });
      clearTimeout(wheelSnapTimer);
      wheelSnapTimer = setTimeout(releaseWithMagnet, 240);
    }, { passive: false });
  }

  // Keyboard tuning on needle & potentiometer
  [freqNeedle, tunerKnob].forEach(control => {
    control?.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        event.preventDefault();
        stopAutoScan();
        const step = event.shiftKey ? 0.035 : null;
        if (step) updateDial(dialPos + step);
        else selectStationByIndex(Math.min(STATIONS.length - 1, nearestStationIndex + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        event.preventDefault();
        stopAutoScan();
        const step = event.shiftKey ? -0.035 : null;
        if (step) updateDial(dialPos + step);
        else selectStationByIndex(Math.max(0, nearestStationIndex - 1));
      }
    });
  });

  function startAutoScan() {
    if (isReducedMotion()) {
      stopAutoScan();
      return;
    }
    clearInterval(autoScanTimer);
    autoScanning = true;
    autoScanBtn?.setAttribute('aria-pressed', 'true');
    autoScanTimer = setInterval(() => {
      if (isReducedMotion() || document.hidden || activeView !== 'radio' || !inView) return;
      const next = lockedStationIndex === -1 ? nearestStationIndex : (lockedStationIndex + 1) % STATIONS.length;
      selectStationByIndex(next);
    }, 2800);
  }

  // VHS-style Auto-scan switch (ON by default; turning OFF jumps needle directly to 2024)
  autoScanBtn?.addEventListener('click', () => {
    if (autoScanning) {
      stopAutoScan();
      selectStationByIndex(STATIONS.length - 1);
      return;
    }
    startAutoScan();
  });

  // Ambient glitch loop for the big floating neon year
  if (tunerYearBig) {
    const loopTunerYearGlitch = () => {
      setTimeout(() => {
        if (!isReducedMotion() && !document.hidden && activeView === 'radio' && inView && currentInterference <= 0.05) {
          triggerTransientGlitch(tunerYearBig);
        }
        loopTunerYearGlitch();
      }, 2500 + Math.random() * 2800);
    };
    loopTunerYearGlitch();
  }

  if (freqStations.length) {
    selectStationByIndex(STATIONS.length - 1, { animate: false });
    startAutoScan();
  }

  // -----------------------------------------------------------------------
  // GIT LOG VIEW: Live Terminal `git log` & Packet Stream
  // -----------------------------------------------------------------------
  const gitUptimeEl = section.querySelector('#git-uptime-val');
  const gitTags = [...section.querySelectorAll('.git-year-tag')];
  const CAREER_START = new Date('2018-01-15T09:00:00-03:00').getTime();

  function updateCareerUptime() {
    if (!gitUptimeEl) return;
    const diffSec = Math.max(0, Math.floor((Date.now() - CAREER_START) / 1000));
    const years = Math.floor(diffSec / 31557600);
    const days = Math.floor((diffSec % 31557600) / 86400);
    const secs = String(diffSec % 60).padStart(2, '0');
    gitUptimeEl.textContent = `${years}y ${days}d · :${secs}`;
  }
  updateCareerUptime();
  setInterval(() => {
    if (!document.hidden && !isReducedMotion() && inView) updateCareerUptime();
  }, 1000);

  function replayGitDecode() {
    gitTags.forEach((tag, idx) => {
      setTimeout(() => decodeText(tag, tag.dataset.label || tag.textContent, { durationMs: 380 }), idx * 80);
    });
  }

  section.querySelector('#replay-git-decode')?.addEventListener('click', replayGitDecode);
  section.querySelectorAll('.git-commit').forEach(commit => {
    const tag = commit.querySelector('.git-year-tag');
    commit.addEventListener('pointerenter', () => {
      if (tag) decodeText(tag, tag.dataset.label || tag.textContent, { durationMs: 280 });
    });
  });

  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
    }, { threshold: 0.05 }).observe(section);
  }
}());
