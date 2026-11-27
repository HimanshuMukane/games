(function (global) {
  'use strict';

  /**
   * Persistent storage for per-mode best scores, selected mode, and mute state.
   */
  const STORAGE_KEY = 'bubble_shooter_v1';

  const DEFAULT_STATE = {
    bestScores: {
      classic: 0,
      swap: 0
    },
    selectedMode: 'classic',
    muted: false
  };

  function safeGetItem(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function safeSetItem(key, val) {
    try {
      global.localStorage.setItem(key, val);
    } catch (_err) {
      // Ignore storage quota or private-browsing errors.
    }
  }

  function sanitizeScore(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  }

  function sanitizeState(raw) {
    const out = {
      bestScores: {
        classic: 0,
        swap: 0
      },
      selectedMode: 'classic',
      muted: false
    };

    if (!raw || typeof raw !== 'object') return out;

    if (raw.bestScores && typeof raw.bestScores === 'object') {
      out.bestScores.classic = sanitizeScore(raw.bestScores.classic);
      out.bestScores.swap = sanitizeScore(raw.bestScores.swap);
    }

    if (raw.selectedMode === 'swap' || raw.selectedMode === 'classic') {
      out.selectedMode = raw.selectedMode;
    }

    if (typeof raw.muted === 'boolean') {
      out.muted = raw.muted;
    }

    return out;
  }

  function loadState() {
    const rawStr = safeGetItem(STORAGE_KEY);
    if (rawStr) {
      try {
        return sanitizeState(JSON.parse(rawStr));
      } catch (_err) {
        return sanitizeState(null);
      }
    }

    // One-time migration from legacy keys if present
    const migrated = sanitizeState(null);
    const legacyBest = sanitizeScore(safeGetItem('bubbleBest'));
    if (legacyBest > 0) {
      migrated.bestScores.classic = legacyBest;
    }
    if (safeGetItem('aaa_sfx') === '0') {
      migrated.muted = true;
    }
    safeSetItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  }

  let state = loadState();

  function saveState() {
    safeSetItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getBestScore(mode) {
    const key = mode === 'swap' ? 'swap' : 'classic';
    return state.bestScores[key] || 0;
  }

  function submitScore(mode, score) {
    const key = mode === 'swap' ? 'swap' : 'classic';
    const clean = sanitizeScore(score);
    const prev = state.bestScores[key] || 0;
    const isNewBest = clean > prev;
    if (isNewBest) {
      state.bestScores[key] = clean;
      saveState();
    }
    return {
      isNewBest,
      best: state.bestScores[key]
    };
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(mode) {
    state.selectedMode = mode === 'swap' ? 'swap' : 'classic';
    saveState();
    return state.selectedMode;
  }

  function isMuted() {
    return Boolean(state.muted);
  }

  function setMuted(muted) {
    state.muted = Boolean(muted);
    saveState();
    return state.muted;
  }

  function toggleMuted() {
    return setMuted(!state.muted);
  }

  global.BubbleStorage = {
    getBestScore,
    submitScore,
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted,
    toggleMuted
  };
})(window);
