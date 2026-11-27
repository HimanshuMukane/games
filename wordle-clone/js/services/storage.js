(function (global) {
  'use strict';

  /**
   * Persistent per-mode stats, mode preference & audio mute state.
   * Automatically migrates legacy 23-wordle-clone keys (wd_stats, wd_stats_plus, aaa_sfx).
   */
  const STORAGE_KEY = 'wordle_clone_v1';
  const LEGACY_CLASSIC_KEY = 'wd_stats';
  const LEGACY_HARD_KEY = 'wd_stats_plus';
  const LEGACY_SFX_KEY = 'aaa_sfx';
  const ROWS = 6;

  function emptyModeStats() {
    return { p: 0, w: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] };
  }

  function sanitizeModeStats(raw) {
    const base = emptyModeStats();
    if (!raw || typeof raw !== 'object') return base;

    const p = Math.max(0, Math.floor(Number(raw.p) || 0));
    const w = Math.min(p, Math.max(0, Math.floor(Number(raw.w) || 0)));
    const streak = Math.max(0, Math.floor(Number(raw.streak) || 0));
    const best = Math.max(streak, Math.floor(Number(raw.best) || 0));
    const dist = Array.from({ length: ROWS }, (_, idx) => {
      const val = Array.isArray(raw.dist) ? raw.dist[idx] : 0;
      return Math.max(0, Math.floor(Number(val) || 0));
    });

    return { p, w, streak, best, dist };
  }

  function defaultState() {
    return {
      selectedMode: 'classic',
      muted: false,
      stats: {
        classic: emptyModeStats(),
        hard: emptyModeStats()
      }
    };
  }

  function readLegacyJson(key) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function sanitizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;

    const selectedMode = raw.selectedMode === 'hard' ? 'hard' : 'classic';
    const muted = Boolean(raw.muted);
    const rawStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};

    return {
      selectedMode,
      muted,
      stats: {
        classic: sanitizeModeStats(rawStats.classic),
        hard: sanitizeModeStats(rawStats.hard)
      }
    };
  }

  function loadInitialState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (serialized) {
        return sanitizeState(JSON.parse(serialized));
      }

      // First run: migrate legacy Wordle storage if present
      const migrated = defaultState();
      const legacyClassic = readLegacyJson(LEGACY_CLASSIC_KEY);
      const legacyHard = readLegacyJson(LEGACY_HARD_KEY);
      if (legacyClassic) migrated.stats.classic = sanitizeModeStats(legacyClassic);
      if (legacyHard) migrated.stats.hard = sanitizeModeStats(legacyHard);
      if (global.localStorage.getItem(LEGACY_SFX_KEY) === '0') {
        migrated.muted = true;
      }
      return migrated;
    } catch (_err) {
      return defaultState();
    }
  }

  let state = loadInitialState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota / private mode failures cleanly
    }
  }

  function normalizeMode(modeId) {
    return modeId === 'hard' ? 'hard' : 'classic';
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = normalizeMode(modeId);
    saveState();
    return state.selectedMode;
  }

  function isMuted() {
    return state.muted;
  }

  function setMuted(muted) {
    state.muted = Boolean(muted);
    saveState();
    return state.muted;
  }

  function toggleMuted() {
    return setMuted(!state.muted);
  }

  function getStats(modeId) {
    const mode = normalizeMode(modeId);
    const s = state.stats[mode];
    return {
      p: s.p,
      w: s.w,
      streak: s.streak,
      best: s.best,
      dist: [...s.dist]
    };
  }

  function getWinRate(modeId) {
    const s = state.stats[normalizeMode(modeId)];
    return s.p ? Math.round((s.w / s.p) * 100) : 0;
  }

  function recordResult(modeId, won, guessCount) {
    const mode = normalizeMode(modeId);
    const s = state.stats[mode];
    s.p += 1;
    if (won) {
      s.w += 1;
      s.streak += 1;
      s.best = Math.max(s.best, s.streak);
      const idx = Math.min(ROWS - 1, Math.max(0, Math.floor(Number(guessCount) || 1) - 1));
      s.dist[idx] += 1;
    } else {
      s.streak = 0;
    }
    saveState();
    return getStats(mode);
  }

  function resetStats(modeId) {
    if (modeId) {
      state.stats[normalizeMode(modeId)] = emptyModeStats();
    } else {
      state.stats.classic = emptyModeStats();
      state.stats.hard = emptyModeStats();
    }
    saveState();
  }

  global.WordleStorage = {
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted,
    toggleMuted,
    getStats,
    getWinRate,
    recordResult,
    resetStats
  };
})(window);
