(function (global) {
  'use strict';

  /**
   * Persistent player stats and preferences stored locally per mode.
   */
  const STORAGE_KEY = 'mathblocks_final_v1';
  const LEGACY_BEST_KEY = 'mathblocks_best';
  const LEGACY_SFX_KEY = 'aaa_sfx';

  function createDefaults() {
    return {
      lastMode: 'classic',
      sfx: true,
      modes: {
        classic: { bestScore: 0, bestClears: 0, gamesPlayed: 0 },
        plus: { bestScore: 0, bestClears: 0, gamesPlayed: 0 }
      }
    };
  }

  function sanitizeModeRecord(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
      bestScore: Math.max(0, Math.floor(Number(obj.bestScore) || 0)),
      bestClears: Math.max(0, Math.floor(Number(obj.bestClears) || 0)),
      gamesPlayed: Math.max(0, Math.floor(Number(obj.gamesPlayed) || 0))
    };
  }

  function sanitizeState(raw) {
    const base = createDefaults();
    if (!raw || typeof raw !== 'object') return base;

    const lastMode = raw.lastMode === 'plus' ? 'plus' : 'classic';
    const sfx = typeof raw.sfx === 'boolean' ? raw.sfx : base.sfx;
    const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};

    return {
      lastMode,
      sfx,
      modes: {
        classic: sanitizeModeRecord(rawModes.classic),
        plus: sanitizeModeRecord(rawModes.plus)
      }
    };
  }

  function loadState() {
    let loaded = null;
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = sanitizeState(JSON.parse(raw));
    } catch (_err) {
      loaded = null;
    }

    if (!loaded) {
      loaded = createDefaults();
      try {
        const legacyBest = Math.max(0, Math.floor(Number(global.localStorage.getItem(LEGACY_BEST_KEY)) || 0));
        if (legacyBest > loaded.modes.classic.bestScore) {
          loaded.modes.classic.bestScore = legacyBest;
        }
        if (global.localStorage.getItem(LEGACY_SFX_KEY) === '0') {
          loaded.sfx = false;
        }
      } catch (_err) {
        // Ignore restricted storage environments.
      }
    }
    return loaded;
  }

  let state = loadState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota / privacy mode errors gracefully.
    }
  }

  function normalizeMode(modeId) {
    return modeId === 'plus' ? 'plus' : 'classic';
  }

  function getModeStats(modeId) {
    const id = normalizeMode(modeId);
    return { ...state.modes[id] };
  }

  function getOverallBestScore() {
    return Math.max(state.modes.classic.bestScore, state.modes.plus.bestScore);
  }

  function recordRunResult(modeId, score, clears) {
    const id = normalizeMode(modeId);
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const cleanClears = Math.max(0, Math.floor(Number(clears) || 0));
    const entry = state.modes[id];

    const isNewBestScore = cleanScore > entry.bestScore && cleanScore > 0;
    const isNewBestClears = cleanClears > entry.bestClears && cleanClears > 0;

    if (cleanScore > entry.bestScore) entry.bestScore = cleanScore;
    if (cleanClears > entry.bestClears) entry.bestClears = cleanClears;
    entry.gamesPlayed += 1;

    saveState();

    return {
      isNewBestScore,
      isNewBestClears,
      stats: { ...entry }
    };
  }

  function getLastMode() {
    return state.lastMode;
  }

  function setLastMode(modeId) {
    state.lastMode = normalizeMode(modeId);
    saveState();
    return state.lastMode;
  }

  function isSfxEnabled() {
    return state.sfx;
  }

  function setSfxEnabled(enabled) {
    state.sfx = Boolean(enabled);
    saveState();
    return state.sfx;
  }

  function toggleSfx() {
    return setSfxEnabled(!state.sfx);
  }

  global.MathBlocksStorage = {
    getModeStats,
    getOverallBestScore,
    recordRunResult,
    getLastMode,
    setLastMode,
    isSfxEnabled,
    setSfxEnabled,
    toggleSfx
  };
})(window);
