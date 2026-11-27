(function (global) {
  'use strict';

  const STORAGE_KEY = 'color_match_rush_v1';
  const LEGACY_BEST_KEY = 'stroop_best';
  const LEGACY_SFX_KEY = 'aaa_sfx';

  function createDefaultState() {
    return {
      selectedMode: 'classic',
      muted: false,
      modes: {
        classic: { bestScore: 0, bestStreak: 0, gamesPlayed: 0 },
        reverse: { bestScore: 0, bestStreak: 0, gamesPlayed: 0 }
      }
    };
  }

  function safeReadRaw(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function safeWriteRaw(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_err) {
      // Ignore storage quota or private-mode restrictions gracefully.
    }
  }

  function clampNonNegInt(value) {
    const n = Math.floor(Number(value) || 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function sanitizeModeStats(rawMode) {
    const src = rawMode && typeof rawMode === 'object' ? rawMode : {};
    return {
      bestScore: clampNonNegInt(src.bestScore),
      bestStreak: clampNonNegInt(src.bestStreak),
      gamesPlayed: clampNonNegInt(src.gamesPlayed)
    };
  }

  function sanitizeState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};
    return {
      selectedMode: raw.selectedMode === 'reverse' ? 'reverse' : 'classic',
      muted: Boolean(raw.muted),
      modes: {
        classic: sanitizeModeStats(rawModes.classic),
        reverse: sanitizeModeStats(rawModes.reverse)
      }
    };
  }

  function loadInitialState() {
    const existing = safeReadRaw(STORAGE_KEY);
    if (existing) {
      try {
        return sanitizeState(JSON.parse(existing));
      } catch (_err) {
        return createDefaultState();
      }
    }

    const migrated = createDefaultState();
    const legacyBest = clampNonNegInt(safeReadRaw(LEGACY_BEST_KEY));
    if (legacyBest > 0) {
      migrated.modes.classic.bestScore = legacyBest;
    }
    if (safeReadRaw(LEGACY_SFX_KEY) === '0') {
      migrated.muted = true;
    }
    return migrated;
  }

  const state = loadInitialState();

  // Preserve ?mode=plus deep-link from source build to pre-select Reverse Rule mode
  try {
    const params = new URLSearchParams(global.location.search);
    if (params.get('mode') === 'plus') {
      state.selectedMode = 'reverse';
    }
  } catch (_err) {
    // Ignore malformed query strings
  }

  function save() {
    safeWriteRaw(STORAGE_KEY, JSON.stringify(state));
  }

  function getSelectedMode() {
    return state.selectedMode === 'reverse' ? 'reverse' : 'classic';
  }

  function setSelectedMode(modeId) {
    state.selectedMode = modeId === 'reverse' ? 'reverse' : 'classic';
    save();
    return state.selectedMode;
  }

  function isMuted() {
    return Boolean(state.muted);
  }

  function setMuted(muted) {
    state.muted = Boolean(muted);
    save();
    return state.muted;
  }

  function toggleMuted() {
    return setMuted(!state.muted);
  }

  function getModeStats(modeId) {
    const key = modeId === 'reverse' ? 'reverse' : 'classic';
    return { ...state.modes[key] };
  }

  function recordRun(modeId, score, maxStreak) {
    const key = modeId === 'reverse' ? 'reverse' : 'classic';
    const target = state.modes[key];
    const cleanScore = clampNonNegInt(score);
    const cleanStreak = clampNonNegInt(maxStreak);

    const isNewBest = cleanScore > target.bestScore;
    const isNewStreakBest = cleanStreak > target.bestStreak;

    target.gamesPlayed += 1;
    if (isNewBest) target.bestScore = cleanScore;
    if (isNewStreakBest) target.bestStreak = cleanStreak;
    save();

    return {
      isNewBest,
      isNewStreakBest,
      bestScore: target.bestScore,
      bestStreak: target.bestStreak,
      gamesPlayed: target.gamesPlayed
    };
  }

  global.ColorMatchStorage = {
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted,
    toggleMuted,
    getModeStats,
    recordRun
  };
})(window);
