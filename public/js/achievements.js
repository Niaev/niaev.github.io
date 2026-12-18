(function initAchievementsModule(globalScope) {
  const STORAGE_KEY = 'niaev_achievements_v1';
  const TOAST_DURATION_MS = 3000;
  const PRIZE_CONTACT_EMAIL = 'tiago.neiva@tutanota.com';
  // Optional webhook/form endpoint (e.g. Formspree or Cloudflare Worker) for 100% completion notifications.
  // When left empty on pure static hosting, the prize dialog falls back to a prefilled mailto link.
  const PRIZE_NOTIFY_ENDPOINT = '';
  // Zero-auth public counter service for the global 100% completion count.
  // Swap base URL/key here if you later host your own worker or VPS endpoint.
  const GLOBAL_COUNTER_BASE_URL = 'https://countapi.mileshilliard.com/api/v1';
  const GLOBAL_COUNTER_KEY = 'niaev-github-io-all-achievements-v1';

  const ACHIEVEMENTS = Object.freeze([
    Object.freeze({
      id: 'antenna-signal',
      title: 'São Paulo Broadcast',
      description: 'Tuned into the hidden radio tower beacon over the São Paulo skyline and intercepted the Y Code signal.'
    }),
    Object.freeze({
      id: 'moon-signal',
      title: 'Cantareira Moonbeam',
      description: 'Switched to CH 02 and caught the quiet T Code transmission shining from the moon over Serra da Cantareira.'
    }),
    Object.freeze({
      id: 'channel-00',
      title: 'Channel 00 Dead-Drop',
      description: 'Found the carrier key hidden in plain sight and decoded the intercepted CH 00 cry2-web transmission.'
    }),
    Object.freeze({
      id: 'secret-coin',
      title: 'Minted in Static',
      description: 'Pinged the numismatics placeholder until a hidden 3D coin materialized out of the interference.'
    }),
    Object.freeze({
      id: 'secret-parish',
      title: 'Signal from the Bell Tower',
      description: 'Disturbed the second upcoming hologram just enough to uncover the hidden small parish.'
    }),
    Object.freeze({
      id: 'secret-zombie-hand',
      title: 'Out of the Grave',
      description: 'Pushed the game placeholder past its threshold and summoned a severed zombie hand from the static.'
    }),
    Object.freeze({
      id: 'all-holograms',
      title: 'Every Projection Accounted For',
      description: 'Inspected every known 3D hologram across the transmission, trophy included — though some shapes may still linger unseen outside the main broadcast. Visit the ',
      link: Object.freeze({ path: 'sample/', label: '3D hologram playground' }),
      descriptionSuffix: ' to experiment with them.'
    }),
    Object.freeze({
      id: 'darkness-never-won',
      title: 'Fiat Lux',
      description: 'Followed the bold words out of Channel 00 and stood before the light that darkness never overcame.'
    })
  ]);

  const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map(a => a.id));

  const UPCOMING_SECRET_TO_ACHIEVEMENT = Object.freeze({
    numismatics: 'secret-coin',
    religious: 'secret-parish',
    game: 'secret-zombie-hand'
  });

  const SECRET_ACHIEVEMENT_SHAPES = Object.freeze({
    'secret-coin': 'coin',
    'secret-parish': 'parish',
    'secret-zombie-hand': 'zombie-hand'
  });

  // All 3D holograms already reachable on the site up to this point (including the trophy),
  // excluding /sample-only primitives (cube, pyramid) and achievement-gated holograms (crucifix, medal).
  const REQUIRED_INSPECTED_HOLOGRAMS = Object.freeze([
    'jequitiba',
    'araucaria',
    'laptop',
    'lock',
    'controller',
    'circuit',
    'question',
    'code',
    'database',
    'plot',
    'gear',
    'server',
    'robot',
    'coin',
    'parish',
    'zombie-hand',
    'trophy'
  ]);

  function defaultState() {
    return {
      unlocked: [],
      inspected: [],
      prizeClaimed: false,
      prizeEmail: '',
      globalCounted: false
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return defaultState();
    const unlockedSet = new Set(
      Array.isArray(raw.unlocked)
        ? raw.unlocked.filter(id => typeof id === 'string' && ACHIEVEMENT_IDS.has(id))
        : []
    );
    const inspectedSet = new Set(
      Array.isArray(raw.inspected)
        ? raw.inspected.filter(name => typeof name === 'string' && name.length > 0)
        : []
    );
    // Keep secret hologram shapes synced if their unlock already exists.
    for (const [achId, shapeName] of Object.entries(SECRET_ACHIEVEMENT_SHAPES)) {
      if (unlockedSet.has(achId)) inspectedSet.add(shapeName);
    }
    const unlocked = ACHIEVEMENTS.map(a => a.id).filter(id => unlockedSet.has(id));
    const allComplete = unlocked.length === ACHIEVEMENTS.length;
    return {
      unlocked,
      inspected: [...inspectedSet],
      prizeClaimed: Boolean(raw.prizeClaimed) && allComplete,
      prizeEmail: typeof raw.prizeEmail === 'string' ? raw.prizeEmail.slice(0, 160) : '',
      globalCounted: Boolean(raw.globalCounted) && allComplete
    };
  }

  function readState(storage) {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw));
    } catch {
      return defaultState();
    }
  }

  function writeState(storage, state) {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(normalizeState(state)));
    } catch {
      // Local storage is optional.
    }
  }

  function getAchievementById(id) {
    return ACHIEVEMENTS.find(a => a.id === id) || null;
  }

  function getAchievementDisplay(achievement, unlockedIds) {
    const unlocked = Array.isArray(unlockedIds) && unlockedIds.includes(achievement.id);
    if (!unlocked) {
      return {
        id: achievement.id,
        unlocked: false,
        title: 'unknown',
        description: 'unknown',
        link: null,
        descriptionSuffix: ''
      };
    }
    return {
      id: achievement.id,
      unlocked: true,
      title: achievement.title,
      description: achievement.description,
      link: achievement.link || null,
      descriptionSuffix: achievement.descriptionSuffix || ''
    };
  }

  function hasInspectedAllRequired(inspected) {
    const set = new Set(Array.isArray(inspected) ? inspected : []);
    return REQUIRED_INSPECTED_HOLOGRAMS.every(shape => set.has(shape));
  }

  function hasCompletedAllAchievements(state) {
    const unlocked = Array.isArray(state?.unlocked) ? state.unlocked : [];
    return ACHIEVEMENTS.every(a => unlocked.includes(a.id));
  }

  function unlockAchievementInState(state, id) {
    const current = normalizeState(state);
    const achievement = getAchievementById(id);
    if (!achievement) {
      return { state: current, newlyUnlocked: false, achievement: null };
    }
    if (current.unlocked.includes(id)) {
      return { state: current, newlyUnlocked: false, achievement };
    }
    const nextUnlocked = new Set(current.unlocked);
    nextUnlocked.add(id);
    const nextInspected = new Set(current.inspected);
    if (SECRET_ACHIEVEMENT_SHAPES[id]) {
      nextInspected.add(SECRET_ACHIEVEMENT_SHAPES[id]);
    }
    const nextState = normalizeState({
      ...current,
      unlocked: [...nextUnlocked],
      inspected: [...nextInspected]
    });
    return { state: nextState, newlyUnlocked: true, achievement };
  }

  function recordInspectedHologramInState(state, shapeName) {
    const current = normalizeState(state);
    if (typeof shapeName !== 'string' || !shapeName) {
      return { state: current, newlyUnlockedAll: false, achievement: null };
    }
    const nextInspected = new Set(current.inspected);
    nextInspected.add(shapeName);
    let nextState = normalizeState({
      ...current,
      inspected: [...nextInspected]
    });
    if (hasInspectedAllRequired(nextState.inspected) && !nextState.unlocked.includes('all-holograms')) {
      const unlocked = unlockAchievementInState(nextState, 'all-holograms');
      nextState = unlocked.state;
      return { state: nextState, newlyUnlockedAll: unlocked.newlyUnlocked, achievement: unlocked.achievement };
    }
    return { state: nextState, newlyUnlockedAll: false, achievement: null };
  }

  function claimPrizeInState(state, email = '') {
    const current = normalizeState(state);
    if (!hasCompletedAllAchievements(current)) {
      return { state: current, claimed: false };
    }
    const trimmedEmail = typeof email === 'string' ? email.trim().slice(0, 160) : current.prizeEmail;
    return {
      state: normalizeState({
        ...current,
        prizeClaimed: true,
        prizeEmail: trimmedEmail || current.prizeEmail
      }),
      claimed: true
    };
  }

  function resolveSitePath(relativeDir, { scriptSrc = '', protocol = '' } = {}) {
    const cleanDir = String(relativeDir || '').replace(/^\/+/, '');
    const needsIndex = protocol === 'file:' || scriptSrc.startsWith('file:');
    const target = needsIndex && cleanDir.endsWith('/') ? `${cleanDir}index.html` : cleanDir;
    if (scriptSrc) {
      try {
        return new URL(`../../${target}`, scriptSrc).href;
      } catch {
        // Fall through to relative path.
      }
    }
    return target;
  }

  function buildPrizeMailto(email = '') {
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const subject = '100% Achievements Completed on niaev.github.io';
    const bodyLines = [
      'Hello!',
      '',
      'I uncovered every secret and completed all achievements on niaev.github.io!'
    ];
    if (cleanEmail) {
      bodyLines.push('', `Feel free to reach back out at: ${cleanEmail}`);
    }
    const params = new URLSearchParams({
      subject,
      body: bodyLines.join('\n')
    });
    return `mailto:${PRIZE_CONTACT_EMAIL}?${params.toString().replace(/\+/g, '%20')}`;
  }

  function parseCounterValue(payload, status = 200) {
    if (status === 404) return 0;
    if (status < 200 || status >= 300) return null;
    const raw = payload?.value ?? payload?.count;
    if (raw === undefined || raw === null || raw === '') return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  async function requestGlobalCounter(action, {
    fetchImpl = typeof fetch === 'function' ? fetch : null,
    baseUrl = GLOBAL_COUNTER_BASE_URL,
    key = GLOBAL_COUNTER_KEY
  } = {}) {
    if (!fetchImpl || !baseUrl || !key) return null;
    const cleanBase = String(baseUrl).replace(/\/+$/, '');
    const url = `${cleanBase}/${action}/${encodeURIComponent(key)}`;
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (response.status === 404 && action === 'get') return 0;
      const data = await response.json().catch(() => null);
      return parseCounterValue(data, response.status);
    } catch {
      return null;
    }
  }

  function fetchGlobalCompletionCount(options) {
    return requestGlobalCounter('get', options);
  }

  function incrementGlobalCompletionCount(options) {
    return requestGlobalCounter('hit', options);
  }

  const TOAST_FADE_MS = 240;

  function createToastStackController({
    durationMs = TOAST_DURATION_MS,
    fadeOutMs = TOAST_FADE_MS,
    schedule = setTimeout,
    cancel = clearTimeout,
    now = Date.now,
    onMount = () => {},
    onStartFade = () => {},
    onRemove = () => {}
  } = {}) {
    const stack = [];
    let headDismissing = false;

    function startHeadCountdown() {
      const head = stack[0];
      if (!head || headDismissing || head.paused || head.timerId) return;
      head.startedAt = now();
      head.timerId = schedule(() => {
        head.timerId = 0;
        dismissHead();
      }, head.remainingMs);
    }

    function dismissHead() {
      const head = stack[0];
      if (!head || headDismissing) return;
      headDismissing = true;
      if (head.timerId) {
        cancel(head.timerId);
        head.timerId = 0;
      }
      onStartFade(head);
      schedule(() => {
        const idx = stack.indexOf(head);
        if (idx !== -1) stack.splice(idx, 1);
        headDismissing = false;
        onRemove(head);
        startHeadCountdown();
      }, fadeOutMs);
    }

    function add(item) {
      const record = {
        item,
        timerId: 0,
        remainingMs: durationMs,
        startedAt: 0,
        paused: false
      };
      stack.push(record);
      onMount(record);
      if (stack.length === 1 && !headDismissing) {
        startHeadCountdown();
      }
      return record;
    }

    function pause(record) {
      if (!record || record.paused) return;
      record.paused = true;
      if (record.timerId) {
        cancel(record.timerId);
        record.timerId = 0;
        record.remainingMs = Math.max(400, record.remainingMs - (now() - record.startedAt));
      }
    }

    function resume(record) {
      if (!record || !record.paused) return;
      record.paused = false;
      if (stack[0] === record && !headDismissing) {
        startHeadCountdown();
      }
    }

    return {
      add,
      pause,
      resume,
      getActiveCount: () => stack.length,
      getStack: () => stack.slice()
    };
  }

  // Runtime DOM controller
  function initBrowserRuntime() {
    const scriptEl = document.currentScript || document.querySelector('script[src*="achievements.js"]');
    const scriptSrc = scriptEl?.src || '';
    const protocol = window.location?.protocol || '';
    const storage = window.localStorage;

    let state = readState(storage);
    let toastHost = null;

    function getPath(relativeDir) {
      return resolveSitePath(relativeDir, { scriptSrc, protocol });
    }

    function ensureToastHost() {
      const mountParent = document.querySelector('dialog[open]') || document.body;
      if (!toastHost) {
        toastHost = document.createElement('div');
        toastHost.className = 'ach-toast-host';
        toastHost.setAttribute('aria-live', 'polite');
        toastHost.setAttribute('aria-atomic', 'false');
      }
      if (toastHost.parentElement !== mountParent) {
        mountParent.appendChild(toastHost);
        if (toastStack.getActiveCount() > 0) {
          window.NiaevHolograms?.syncAll?.();
        }
      }
      return toastHost;
    }

    const toastStack = createToastStackController({
      durationMs: TOAST_DURATION_MS,
      fadeOutMs: TOAST_FADE_MS,
      onMount(record) {
        const achievement = record.item;
        const host = ensureToastHost();

        const toast = document.createElement('div');
        toast.className = 'ach-toast';
        toast.setAttribute('role', 'status');

        const iconWrap = document.createElement('div');
        iconWrap.className = 'ach-toast-icon';
        iconWrap.setAttribute('aria-hidden', 'true');

        const canvas = document.createElement('canvas');
        canvas.className = 'holo-canvas';
        canvas.dataset.hologram = 'trophy';
        canvas.dataset.base = 'off';
        canvas.dataset.scale = '1.85';
        canvas.dataset.holoAlwaysActive = 'true';
        canvas.width = 52;
        canvas.height = 52;
        iconWrap.appendChild(canvas);

        const body = document.createElement('div');
        body.className = 'ach-toast-body';

        const titleEl = document.createElement('p');
        titleEl.className = 'ach-toast-title';
        titleEl.textContent = achievement.title;

        const linkEl = document.createElement('a');
        linkEl.className = 'ach-toast-link';
        linkEl.href = getPath('achievements/');
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.textContent = 'Achievements →';

        body.append(titleEl, linkEl);
        toast.append(iconWrap, body);
        host.appendChild(toast);

        record.el = toast;
        record.canvas = canvas;

        window.NiaevHolograms?.registerCanvas?.(canvas);

        toast.addEventListener('pointerenter', () => toastStack.pause(record));
        toast.addEventListener('pointerleave', () => toastStack.resume(record));
        toast.addEventListener('focusin', () => toastStack.pause(record));
        toast.addEventListener('focusout', () => toastStack.resume(record));

        requestAnimationFrame(() => {
          toast.classList.add('is-visible');
        });
      },
      onStartFade(record) {
        record.el?.classList.remove('is-visible');
        record.el?.classList.add('is-leaving');
      },
      onRemove(record) {
        window.NiaevHolograms?.unregisterCanvas?.(record.canvas);
        record.el?.remove();
      }
    });

    function enqueueToast(achievement) {
      if (!achievement) return;
      toastStack.add(achievement);
    }

    function syncHeaderMedal() {
      const earned = state.prizeClaimed && hasCompletedAllAchievements(state);
      const existing = document.querySelector('#header-medal');
      if (!earned) {
        if (existing) {
          const canvas = existing.querySelector('canvas');
          window.NiaevHolograms?.unregisterCanvas?.(canvas);
          existing.remove();
        }
        return;
      }
      if (existing) return;

      const vhs = document.querySelector('#vhs');
      if (!vhs || !vhs.parentElement) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'header-medal';
      btn.className = 'header-medal';
      btn.title = '100% Completion Medal';
      btn.setAttribute('aria-label', 'Inspect 100% completion medal hologram');

      if (document.querySelector('#holo-dialog')) {
        btn.dataset.holoInspect = 'medal';
        btn.dataset.holoTone = 'gold';
        btn.dataset.holoContext = '100% Completion · Final Prize';
      }

      const canvas = document.createElement('canvas');
      canvas.className = 'holo-canvas';
      canvas.dataset.hologram = 'medal';
      canvas.dataset.tone = 'gold';
      canvas.dataset.base = 'off';
      canvas.dataset.scale = '1.95';
      canvas.width = 44;
      canvas.height = 44;
      canvas.setAttribute('aria-hidden', 'true');
      btn.appendChild(canvas);

      if (!document.querySelector('#holo-dialog')) {
        btn.addEventListener('click', () => window.NiaevHolograms?.pulseCanvas?.(canvas));
      }

      vhs.parentElement.insertBefore(btn, vhs);
      window.NiaevHolograms?.registerCanvas?.(canvas);
    }

    function renderAchievementsPage() {
      const listEl = document.querySelector('#achievements-list');
      if (!listEl) return;

      // Clean up existing registered trophy canvases before re-rendering
      listEl.querySelectorAll('canvas[data-hologram]').forEach(canvas => {
        window.NiaevHolograms?.unregisterCanvas?.(canvas);
      });
      listEl.textContent = '';

      for (const achievement of ACHIEVEMENTS) {
        const display = getAchievementDisplay(achievement, state.unlocked);
        const li = document.createElement('li');
        li.className = `ach-row ${display.unlocked ? 'is-unlocked' : 'is-locked'}`;
        li.dataset.achievementId = display.id;

        const canvas = document.createElement('canvas');
        canvas.className = 'holo-canvas';
        canvas.dataset.hologram = 'trophy';
        canvas.dataset.base = 'off';
        canvas.dataset.scale = '1.85';
        canvas.width = 76;
        canvas.height = 76;
        canvas.setAttribute('aria-hidden', 'true');

        let iconContainer;
        if (display.unlocked) {
          iconContainer = document.createElement('button');
          iconContainer.type = 'button';
          iconContainer.className = 'ach-icon ach-icon-unlocked';
          iconContainer.dataset.holoInspect = 'trophy';
          iconContainer.dataset.holoContext = `Achievement · ${display.title}`;
          iconContainer.setAttribute('aria-label', `Inspect trophy hologram for ${display.title}`);
        } else {
          canvas.dataset.tone = 'off';
          canvas.dataset.static = 'true';
          iconContainer = document.createElement('div');
          iconContainer.className = 'ach-icon ach-icon-locked';
          iconContainer.setAttribute('aria-hidden', 'true');
        }
        iconContainer.appendChild(canvas);

        const info = document.createElement('div');
        info.className = 'ach-info';

        const heading = document.createElement('h3');
        heading.className = 'ach-name';
        heading.textContent = display.title;

        const desc = document.createElement('p');
        desc.className = 'ach-desc';
        desc.appendChild(document.createTextNode(display.description));
        if (display.link) {
          const link = document.createElement('a');
          link.className = 'ach-inline-link';
          link.href = getPath(display.link.path);
          link.textContent = display.link.label;
          desc.appendChild(link);
        }
        if (display.descriptionSuffix) {
          desc.appendChild(document.createTextNode(display.descriptionSuffix));
        }

        info.append(heading, desc);
        li.append(iconContainer, info);
        listEl.appendChild(li);

        window.NiaevHolograms?.registerCanvas?.(canvas);
      }

      const prizeBanner = document.querySelector('#prize-banner');
      const prizeBtn = document.querySelector('#receive-prize');
      if (prizeBanner) {
        const completedAll = hasCompletedAllAchievements(state);
        prizeBanner.hidden = !completedAll;
        if (prizeBtn) {
          prizeBtn.textContent = state.prizeClaimed ? 'View prize' : 'Receive prize';
        }
      }
    }

    function setupPrizeDialog() {
      const prizeBtn = document.querySelector('#receive-prize');
      const dialog = document.querySelector('#prize-dialog');
      if (!prizeBtn || !dialog?.showModal) return;

      const medalCanvas = dialog.querySelector('#prize-medal-canvas');
      const form = dialog.querySelector('#prize-form');
      const emailInput = dialog.querySelector('#prize-email');
      const statusEl = dialog.querySelector('#prize-status');
      const pingBtn = dialog.querySelector('#prize-medal-ping');
      const resetBtn = dialog.querySelector('#prize-medal-reset');

      function openPrizeDialog() {
        const result = claimPrizeInState(state, state.prizeEmail);
        if (!result.claimed) return;
        state = result.state;
        writeState(storage, state);
        syncHeaderMedal();
        renderAchievementsPage();

        if (emailInput && !emailInput.value && state.prizeEmail) {
          emailInput.value = state.prizeEmail;
        }
        if (statusEl) {
          statusEl.textContent = '';
          statusEl.hidden = true;
        }
        if (!dialog.open) dialog.showModal();
        const ctrl = window.NiaevHolograms?.registerCanvas?.(medalCanvas);
        if (ctrl) {
          ctrl.inView = true;
          ctrl.resize();
          ctrl.triggerPulse();
          ctrl.syncLoop();
        }
      }

      prizeBtn.addEventListener('click', openPrizeDialog);
      pingBtn?.addEventListener('click', () => window.NiaevHolograms?.pulseCanvas?.(medalCanvas));
      resetBtn?.addEventListener('click', () => {
        const ctrl = window.NiaevHolograms?.controllers?.find(c => c.canvas === medalCanvas);
        ctrl?.resetPose();
      });
      dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
      });

      form?.addEventListener('submit', async event => {
        event.preventDefault();
        const email = emailInput ? emailInput.value.trim() : '';
        const updated = claimPrizeInState(state, email);
        state = updated.state;
        writeState(storage, state);

        if (!statusEl) return;
        statusEl.hidden = false;

        if (PRIZE_NOTIFY_ENDPOINT) {
          statusEl.textContent = 'Sending notification...';
          try {
            const response = await fetch(PRIZE_NOTIFY_ENDPOINT, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({
                email,
                achievements: state.unlocked,
                completedAt: new Date().toISOString()
              })
            });
            if (!response.ok) throw new Error('Request failed');
            statusEl.textContent = 'Notification sent! Thank you for exploring every corner.';
            return;
          } catch {
            // Fall back to mailto link below.
          }
        }

        statusEl.textContent = 'Medal unlocked in the header! ';
        const mailLink = document.createElement('a');
        mailLink.href = buildPrizeMailto(email);
        mailLink.textContent = 'Send a quick completion email →';
        statusEl.appendChild(mailLink);
      });
    }

    let counterSyncInFlight = false;

    function renderGlobalCounter(count) {
      const container = document.querySelector('#global-counter');
      const valueEl = document.querySelector('#global-counter-value');
      if (!container || !valueEl || typeof count !== 'number') return;
      const text = String(count);
      valueEl.dataset.realValue = text;
      if (!valueEl.classList.contains('is-glitching')) {
        valueEl.textContent = text;
      }
      container.hidden = false;
    }

    async function syncGlobalCompletionCounter({ readIfPending = false } = {}) {
      if (counterSyncInFlight) return;
      const needsIncrement = hasCompletedAllAchievements(state) && !state.globalCounted;
      const hasCounterEl = Boolean(document.querySelector('#global-counter'));
      if (!needsIncrement && (!readIfPending || !hasCounterEl)) return;

      counterSyncInFlight = true;
      try {
        if (needsIncrement) {
          const updatedCount = await incrementGlobalCompletionCount();
          if (updatedCount !== null) {
            state = normalizeState({ ...state, globalCounted: true });
            writeState(storage, state);
            renderGlobalCounter(updatedCount);
          }
        } else if (hasCounterEl) {
          const currentCount = await fetchGlobalCompletionCount();
          if (currentCount !== null) {
            renderGlobalCounter(currentCount);
          }
        }
      } finally {
        counterSyncInFlight = false;
      }
    }

    function unlock(id) {
      const result = unlockAchievementInState(state, id);
      state = result.state;
      if (result.newlyUnlocked) {
        writeState(storage, state);
        enqueueToast(result.achievement);
        renderAchievementsPage();
        syncHeaderMedal();
        syncGlobalCompletionCounter();
      }
      return result.newlyUnlocked;
    }

    function recordInspected(shapeName) {
      const result = recordInspectedHologramInState(state, shapeName);
      state = result.state;
      writeState(storage, state);
      if (result.newlyUnlockedAll && result.achievement) {
        enqueueToast(result.achievement);
        renderAchievementsPage();
        syncHeaderMedal();
        syncGlobalCompletionCounter();
      }
      return result.newlyUnlockedAll;
    }

    // Keep toast host above open <dialog> elements and move back to body on close.
    const dialogObserver = new MutationObserver(() => {
      if (toastHost && toastStack.getActiveCount() > 0) ensureToastHost();
    });
    const observeAllDialogs = () => {
      document.querySelectorAll('dialog').forEach(dlg => {
        dialogObserver.observe(dlg, { attributes: true, attributeFilter: ['open'] });
      });
    };

    document.addEventListener('niaev:secret-found', event => {
      const id = event.detail?.id;
      if (id) unlock(id);
    });

    document.addEventListener('niaev:holo-secret', event => {
      const secretKey = event.detail?.secretKey;
      const shape = event.detail?.shape;
      const achId = UPCOMING_SECRET_TO_ACHIEVEMENT[secretKey];
      if (achId) unlock(achId);
      if (shape) recordInspected(shape);
    });

    document.addEventListener('niaev:holo-inspect', event => {
      const shape = event.detail?.shape;
      if (shape) recordInspected(shape);
    });

    window.addEventListener('storage', event => {
      if (event.key !== STORAGE_KEY) return;
      state = readState(storage);
      renderAchievementsPage();
      syncHeaderMedal();
    });

    const boot = () => {
      observeAllDialogs();
      renderAchievementsPage();
      syncHeaderMedal();
      setupPrizeDialog();
      syncGlobalCompletionCounter({ readIfPending: true });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
      boot();
    }

    return {
      unlock,
      recordInspected,
      getState: () => normalizeState(state),
      hasCompletedAll: () => hasCompletedAllAchievements(state),
      resolvePath: getPath
    };
  }

  const exportsObject = {
    STORAGE_KEY,
    TOAST_DURATION_MS,
    PRIZE_CONTACT_EMAIL,
    GLOBAL_COUNTER_BASE_URL,
    GLOBAL_COUNTER_KEY,
    ACHIEVEMENTS,
    UPCOMING_SECRET_TO_ACHIEVEMENT,
    REQUIRED_INSPECTED_HOLOGRAMS,
    defaultState,
    normalizeState,
    readState,
    writeState,
    getAchievementById,
    getAchievementDisplay,
    hasInspectedAllRequired,
    hasCompletedAllAchievements,
    unlockAchievementInState,
    recordInspectedHologramInState,
    claimPrizeInState,
    resolveSitePath,
    buildPrizeMailto,
    parseCounterValue,
    fetchGlobalCompletionCount,
    incrementGlobalCompletionCount,
    createToastStackController
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObject;
  }

  if (typeof document !== 'undefined') {
    const runtime = initBrowserRuntime();
    if (globalScope) {
      globalScope.NiaevAchievements = { ...exportsObject, ...runtime };
    }
  }
}(typeof globalThis !== 'undefined' ? globalThis : window));
