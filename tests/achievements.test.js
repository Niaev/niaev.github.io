const test = require('node:test');
const assert = require('node:assert/strict');
const {
  STORAGE_KEY,
  TOAST_DURATION_MS,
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
} = require('../public/js/achievements.js');
const {
  ACHIEVEMENT_DELAY_AFTER_REVEAL_MS,
  getSanctuaryTimeline
} = require('../public/js/darkness-never-won.js');
const { SHAPES, UPCOMING_SECRETS } = require('../public/js/holograms.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, val) { map.set(key, String(val)); }
  };
}

test('ACHIEVEMENTS preserves the exact fixed display order and toast duration is 3 seconds', () => {
  assert.equal(TOAST_DURATION_MS, 3000);
  assert.deepEqual(
    ACHIEVEMENTS.map(a => a.id),
    [
      'antenna-signal',
      'moon-signal',
      'channel-00',
      'secret-coin',
      'secret-parish',
      'secret-zombie-hand',
      'all-holograms',
      'darkness-never-won'
    ]
  );

  for (const key of Object.keys(UPCOMING_SECRETS)) {
    const mappedId = UPCOMING_SECRET_TO_ACHIEVEMENT[key];
    assert.ok(getAchievementById(mappedId), `upcoming secret ${key} must map to an achievement`);
  }
});

test('locked achievements mask title, description, and links as "unknown"', () => {
  const allHolo = getAchievementById('all-holograms');
  const locked = getAchievementDisplay(allHolo, []);
  assert.deepEqual(locked, {
    id: 'all-holograms',
    unlocked: false,
    title: 'unknown',
    description: 'unknown',
    link: null,
    descriptionSuffix: ''
  });

  const unlocked = getAchievementDisplay(allHolo, ['all-holograms']);
  assert.equal(unlocked.unlocked, true);
  assert.notEqual(unlocked.title, 'unknown');
  assert.equal(unlocked.link?.path, 'sample/');
  assert.match(unlocked.description, /trophy/i);
});

test('REQUIRED_INSPECTED_HOLOGRAMS covers all 17 reachable site holograms including trophy and excludes gated/sample-only shapes', () => {
  assert.equal(REQUIRED_INSPECTED_HOLOGRAMS.length, 17);
  assert.ok(REQUIRED_INSPECTED_HOLOGRAMS.includes('trophy'));
  assert.ok(REQUIRED_INSPECTED_HOLOGRAMS.includes('coin'));
  assert.ok(REQUIRED_INSPECTED_HOLOGRAMS.includes('parish'));
  assert.ok(REQUIRED_INSPECTED_HOLOGRAMS.includes('zombie-hand'));
  assert.ok(!REQUIRED_INSPECTED_HOLOGRAMS.includes('cube'));
  assert.ok(!REQUIRED_INSPECTED_HOLOGRAMS.includes('pyramid'));
  assert.ok(!REQUIRED_INSPECTED_HOLOGRAMS.includes('crucifix'));
  assert.ok(!REQUIRED_INSPECTED_HOLOGRAMS.includes('medal'));

  for (const shape of REQUIRED_INSPECTED_HOLOGRAMS) {
    assert.ok(SHAPES[shape], `required inspected hologram ${shape} must exist in SHAPES`);
  }
});

test('recordInspectedHologramInState unlocks all-holograms only after every required hologram is inspected', () => {
  let state = defaultState();
  for (let i = 0; i < REQUIRED_INSPECTED_HOLOGRAMS.length - 1; i++) {
    const res = recordInspectedHologramInState(state, REQUIRED_INSPECTED_HOLOGRAMS[i]);
    state = res.state;
    assert.equal(res.newlyUnlockedAll, false);
    assert.equal(hasInspectedAllRequired(state.inspected), false);
  }

  // Inspecting a non-required shape does not trigger early unlock
  const extra = recordInspectedHologramInState(state, 'crucifix');
  state = extra.state;
  assert.equal(extra.newlyUnlockedAll, false);

  // Inspecting the final required shape (trophy) unlocks all-holograms once
  const finalShape = REQUIRED_INSPECTED_HOLOGRAMS[REQUIRED_INSPECTED_HOLOGRAMS.length - 1];
  const unlocked = recordInspectedHologramInState(state, finalShape);
  state = unlocked.state;
  assert.equal(unlocked.newlyUnlockedAll, true);
  assert.equal(unlocked.achievement?.id, 'all-holograms');
  assert.ok(state.unlocked.includes('all-holograms'));

  // Re-inspecting does not re-trigger the popup
  const repeat = recordInspectedHologramInState(state, finalShape);
  assert.equal(repeat.newlyUnlockedAll, false);
});

test('unlockAchievementInState deduplicates unlocks and syncs upcoming secret shapes into inspected', () => {
  let state = defaultState();
  const first = unlockAchievementInState(state, 'secret-coin');
  assert.equal(first.newlyUnlocked, true);
  assert.ok(first.state.inspected.includes('coin'));

  const duplicate = unlockAchievementInState(first.state, 'secret-coin');
  assert.equal(duplicate.newlyUnlocked, false);

  const invalid = unlockAchievementInState(first.state, 'not-a-real-achievement');
  assert.equal(invalid.newlyUnlocked, false);
});

test('claimPrizeInState requires 100% achievement completion before unlocking the medal', () => {
  let state = defaultState();
  const premature = claimPrizeInState(state, 'visitor@example.com');
  assert.equal(premature.claimed, false);
  assert.equal(premature.state.prizeClaimed, false);

  for (const achievement of ACHIEVEMENTS) {
    state = unlockAchievementInState(state, achievement.id).state;
  }
  assert.equal(hasCompletedAllAchievements(state), true);

  const claimed = claimPrizeInState(state, '  visitor@example.com  ');
  assert.equal(claimed.claimed, true);
  assert.equal(claimed.state.prizeClaimed, true);
  assert.equal(claimed.state.prizeEmail, 'visitor@example.com');
});

test('readState and writeState persist cleanly and recover from corrupt or unavailable storage', () => {
  const storage = createMemoryStorage();
  let state = unlockAchievementInState(defaultState(), 'channel-00').state;
  writeState(storage, state);
  const loaded = readState(storage);
  assert.deepEqual(loaded.unlocked, ['channel-00']);

  storage.setItem(STORAGE_KEY, '{bad json');
  assert.deepEqual(readState(storage), defaultState());

  const brokenStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); }
  };
  assert.deepEqual(readState(brokenStorage), defaultState());
  assert.doesNotThrow(() => writeState(brokenStorage, state));

  const cleaned = normalizeState({ unlocked: ['moon-signal', 'bogus'], prizeClaimed: true, globalCounted: true });
  assert.deepEqual(cleaned.unlocked, ['moon-signal']);
  assert.equal(cleaned.prizeClaimed, false);
  assert.equal(cleaned.globalCounted, false);
});

test('resolveSitePath supports both HTTP directory routes and file:// index.html links', () => {
  assert.equal(
    resolveSitePath('achievements/', {
      scriptSrc: 'https://niaev.github.io/public/js/achievements.js',
      protocol: 'https:'
    }),
    'https://niaev.github.io/achievements/'
  );
  assert.equal(
    resolveSitePath('sample/', {
      scriptSrc: 'http://127.0.0.1:8000/public/js/achievements.js',
      protocol: 'http:'
    }),
    'http://127.0.0.1:8000/sample/'
  );
  assert.equal(
    resolveSitePath('achievements/', {
      scriptSrc: 'file:///home/user/site/public/js/achievements.js',
      protocol: 'file:'
    }),
    'file:///home/user/site/achievements/index.html'
  );
});

test('buildPrizeMailto builds a valid mailto link without mentioning personal name in body', () => {
  const plain = buildPrizeMailto();
  assert.match(plain, /^mailto:tiago\.neiva@tutanota\.com\?/);
  assert.match(plain, /100%25%20Achievements/);
  const bodyPart = plain.split('?')[1] || '';
  assert.ok(!/tiago/i.test(bodyPart), 'mailto body should not mention personal name');

  const withEmail = buildPrizeMailto('friend@example.com');
  assert.match(withEmail, /friend%40example\.com/);
});

test('parseCounterValue and global completion counter helpers handle get, hit, 404, and network errors', async () => {
  assert.equal(parseCounterValue({ value: '12' }, 200), 12);
  assert.equal(parseCounterValue({ count: 0 }, 200), 0);
  assert.equal(parseCounterValue({ error: 'Key not found' }, 404), 0);
  assert.equal(parseCounterValue({ value: -3 }, 200), null);
  assert.equal(parseCounterValue({ value: 'abc' }, 200), null);
  assert.equal(parseCounterValue({ value: 5 }, 500), null);

  const calls = [];
  const mockFetch = async url => {
    calls.push(url);
    if (url.includes('/get/')) {
      return { status: 404, json: async () => ({ error: 'Key not found' }) };
    }
    return { status: 200, json: async () => ({ key: 'test-key', value: '7' }) };
  };

  const initial = await fetchGlobalCompletionCount({
    fetchImpl: mockFetch,
    baseUrl: 'https://counter.example/api/v1/',
    key: 'test-key'
  });
  assert.equal(initial, 0);
  assert.equal(calls[0], 'https://counter.example/api/v1/get/test-key');

  const incremented = await incrementGlobalCompletionCount({
    fetchImpl: mockFetch,
    baseUrl: 'https://counter.example/api/v1',
    key: 'test-key'
  });
  assert.equal(incremented, 7);
  assert.equal(calls[1], 'https://counter.example/api/v1/hit/test-key');

  const failed = await fetchGlobalCompletionCount({
    fetchImpl: async () => { throw new Error('offline'); },
    baseUrl: 'https://counter.example/api/v1',
    key: 'test-key'
  });
  assert.equal(failed, null);
});

test('/darkness-never-won timeline delays achievement popup by exactly 1 second after crucifix reveal', () => {
  assert.equal(ACHIEVEMENT_DELAY_AFTER_REVEAL_MS, 1000);

  const normal = getSanctuaryTimeline(false);
  assert.ok(normal.pointAtMs > 0);
  assert.ok(normal.flashAtMs > normal.pointAtMs);
  assert.ok(normal.revealAtMs > normal.flashAtMs);
  assert.equal(normal.achievementAtMs - normal.revealAtMs, 1000);

  const reduced = getSanctuaryTimeline(true);
  assert.equal(reduced.pointAtMs, null);
  assert.equal(reduced.flashAtMs, null);
  assert.ok(reduced.revealAtMs > 0);
  assert.equal(reduced.achievementAtMs - reduced.revealAtMs, 1000);
});

test('stacked toasts appear together and the second 3s countdown starts only after the first is gone', () => {
  let clock = 0;
  let nextId = 1;
  const timers = new Map();
  const events = [];

  const stack = createToastStackController({
    durationMs: 3000,
    fadeOutMs: 240,
    now: () => clock,
    schedule(fn, delay) {
      const id = nextId++;
      timers.set(id, { fn, runAt: clock + delay });
      return id;
    },
    cancel(id) {
      timers.delete(id);
    },
    onMount: rec => events.push(['mount', rec.item.id, clock]),
    onStartFade: rec => events.push(['fade', rec.item.id, clock]),
    onRemove: rec => events.push(['remove', rec.item.id, clock])
  });

  function advanceTo(targetTime) {
    while (true) {
      let earliest = null;
      for (const [id, entry] of timers) {
        if (entry.runAt <= targetTime && (!earliest || entry.runAt < earliest.runAt)) {
          earliest = { id, ...entry };
        }
      }
      if (!earliest) break;
      timers.delete(earliest.id);
      clock = earliest.runAt;
      earliest.fn();
    }
    clock = targetTime;
  }

  // Two achievements complete simultaneously
  stack.add({ id: 'secret-zombie-hand' });
  stack.add({ id: 'all-holograms' });
  assert.equal(stack.getActiveCount(), 2);
  assert.equal(timers.size, 1, 'only the first toast should be counting down');

  // Just before 3000ms: both still visible
  advanceTo(2999);
  assert.equal(stack.getActiveCount(), 2);

  // At 3000ms: first begins fading, second still waiting
  advanceTo(3000);
  assert.equal(stack.getActiveCount(), 2);

  // At 3240ms: first is removed; second starts its fresh 3000ms countdown (ends at 6240ms)
  advanceTo(3240);
  assert.equal(stack.getActiveCount(), 1);
  assert.equal(stack.getStack()[0].item.id, 'all-holograms');

  // At 6239ms: second is still visible
  advanceTo(6239);
  assert.equal(stack.getActiveCount(), 1);

  // At 6480ms: second has faded and been removed
  advanceTo(6480);
  assert.equal(stack.getActiveCount(), 0);

  assert.deepEqual(events, [
    ['mount', 'secret-zombie-hand', 0],
    ['mount', 'all-holograms', 0],
    ['fade', 'secret-zombie-hand', 3000],
    ['remove', 'secret-zombie-hand', 3240],
    ['fade', 'all-holograms', 6240],
    ['remove', 'all-holograms', 6480]
  ]);
});
