(function (global) {
  'use strict';

  /**
   * Persistent localStorage state for Chain Reaction modes and audio preference.
   */
  const STORAGE_KEY = 'chain_reaction_v1';

  function createDefaults() {
    let legacyBest = 0;
    let legacyMuted = false;
    try {
      legacyBest = Math.max(0, Math.floor(Number(global.localStorage.getItem('cr_best')) || 0));
      legacyMuted = global.localStorage.getItem('aaa_sfx') === '0';
    } catch (_err) {
      // Ignore storage access errors in restricted modes.
    }

    return {
      selectedMode: 'classic',
      muted: legacyMuted,
      modes: {
        classic: { bestScore: legacyBest, highestLevel: 1, bestChain: 0 },
        chambers: { bestScore: 0, highestLevel: 1, bestChain: 0 }
      }
    };
  }

  function sanitizeModeStats(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      bestScore: Math.max(0, Math.floor(Number(src.bestScore) || fallback.bestScore || 0)),
      highestLevel: Math.max(1, Math.floor(Number(src.highestLevel) || fallback.highestLevel || 1)),
      bestChain: Math.max(0, Math.floor(Number(src.bestChain) || fallback.bestChain || 0))
    };
  }

  function sanitizeState(raw) {
    const base = createDefaults();
    if (!raw || typeof raw !== 'object') return base;

    const selectedMode = raw.selectedMode === 'chambers' ? 'chambers' : 'classic';
    const muted = typeof raw.muted === 'boolean' ? raw.muted : base.muted;
    const rawModes = raw.modes && typeof raw.modes === 'object' ? raw.modes : {};

    return {
      selectedMode,
      muted,
      modes: {
        classic: sanitizeModeStats(rawModes.classic, base.modes.classic),
        chambers: sanitizeModeStats(rawModes.chambers, base.modes.chambers)
      }
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) return createDefaults();
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return createDefaults();
    }
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota or private-mode restrictions.
    }
  }

  function getModeKey(modeId) {
    return modeId === 'chambers' ? 'chambers' : 'classic';
  }

  function getModeStats(modeId) {
    const key = getModeKey(modeId);
    return { ...state.modes[key] };
  }

  function recordProgress(modeId, metrics) {
    const key = getModeKey(modeId);
    const current = state.modes[key];
    let changed = false;

    if (metrics && Number.isFinite(metrics.score)) {
      const s = Math.max(0, Math.floor(metrics.score));
      if (s > current.bestScore) {
        current.bestScore = s;
        changed = true;
      }
    }
    if (metrics && Number.isFinite(metrics.highestLevel)) {
      const lvl = Math.max(1, Math.floor(metrics.highestLevel));
      if (lvl > current.highestLevel) {
        current.highestLevel = lvl;
        changed = true;
      }
    }
    if (metrics && Number.isFinite(metrics.bestChain)) {
      const ch = Math.max(0, Math.floor(metrics.bestChain));
      if (ch > current.bestChain) {
        current.bestChain = ch;
        changed = true;
      }
    }

    if (changed) {
      saveState();
    }
    return { ...current };
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = getModeKey(modeId);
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

  global.ChainStorage = {
    getModeStats,
    recordProgress,
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted,
    toggleMuted
  };
})(window);
