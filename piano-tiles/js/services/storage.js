(function (global) {
  'use strict';

  /**
   * Persistent player preferences and per-mode high scores via localStorage.
   */
  const STORAGE_KEY = 'piano_tiles_v1';

  function readLegacyBest(key) {
    try {
      const val = Number(global.localStorage.getItem(key));
      return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch (_err) {
      return 0;
    }
  }

  function buildDefaults() {
    return {
      bestClassic: readLegacyBest('pianoTilesBest'),
      bestOffbeat: readLegacyBest('pianoTilesBest_plus'),
      bestComboClassic: 0,
      bestComboOffbeat: 0,
      selectedMode: 'classic',
      muted: false
    };
  }

  function clampInt(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.floor(n);
  }

  function sanitizeState(raw) {
    const base = buildDefaults();
    if (!raw || typeof raw !== 'object') return base;

    return {
      bestClassic: Math.max(base.bestClassic, clampInt(raw.bestClassic, 0)),
      bestOffbeat: Math.max(base.bestOffbeat, clampInt(raw.bestOffbeat, 0)),
      bestComboClassic: clampInt(raw.bestComboClassic, 0),
      bestComboOffbeat: clampInt(raw.bestComboOffbeat, 0),
      selectedMode: raw.selectedMode === 'offbeat' ? 'offbeat' : 'classic',
      muted: Boolean(raw.muted)
    };
  }

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) return buildDefaults();
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return buildDefaults();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota or private-mode failures.
    }
  }

  function getBest(modeId) {
    return modeId === 'offbeat' ? state.bestOffbeat : state.bestClassic;
  }

  function getBestCombo(modeId) {
    return modeId === 'offbeat' ? state.bestComboOffbeat : state.bestComboClassic;
  }

  function getOverallBest() {
    return Math.max(state.bestClassic, state.bestOffbeat);
  }

  function submitScore(modeId, score, combo) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const cleanCombo = Math.max(0, Math.floor(Number(combo) || 0));
    const scoreKey = modeId === 'offbeat' ? 'bestOffbeat' : 'bestClassic';
    const comboKey = modeId === 'offbeat' ? 'bestComboOffbeat' : 'bestComboClassic';

    const prevBest = state[scoreKey];
    const isNewBest = cleanScore > prevBest;
    if (isNewBest) {
      state[scoreKey] = cleanScore;
    }
    if (cleanCombo > state[comboKey]) {
      state[comboKey] = cleanCombo;
    }
    if (isNewBest || cleanCombo > 0) {
      saveState();
    }

    return {
      isNewBest,
      bestScore: state[scoreKey],
      bestCombo: state[comboKey]
    };
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = modeId === 'offbeat' ? 'offbeat' : 'classic';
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

  global.PianoStorage = {
    getBest,
    getBestCombo,
    getOverallBest,
    submitScore,
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted,
    toggleMuted
  };
})(window);
