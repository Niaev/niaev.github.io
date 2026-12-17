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
  buildPrizeMailto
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

  const cleaned = normalizeState({ unlocked: ['moon-signal', 'bogus'], prizeClaimed: true });
  assert.deepEqual(cleaned.unlocked, ['moon-signal']);
  assert.equal(cleaned.prizeClaimed, false);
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

test('buildPrizeMailto builds a valid mailto link with optional visitor email', () => {
  const plain = buildPrizeMailto();
  assert.match(plain, /^mailto:tiago\.neiva@tutanota\.com\?/);
  assert.match(plain, /100%25%20Achievements/);

  const withEmail = buildPrizeMailto('friend@example.com');
  assert.match(withEmail, /friend%40example\.com/);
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
