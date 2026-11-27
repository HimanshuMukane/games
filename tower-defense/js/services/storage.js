(function (global) {
  'use strict';

  const STORAGE_KEY = 'td_final_v1';
  const LEGACY_BEST_KEY = 'td_best';

  function defaultState() {
    return {
      best: {
        classic: { score: 0, wave: 0 },
        siege: { score: 0, wave: 0 }
      },
      selectedMode: 'classic',
      muted: false
    };
  }

  function sanitizeBestEntry(raw) {
    const score = raw && Number.isFinite(Number(raw.score)) ? Math.max(0, Math.floor(Number(raw.score))) : 0;
    const wave = raw && Number.isFinite(Number(raw.wave)) ? Math.max(0, Math.min(20, Math.floor(Number(raw.wave)))) : 0;
    return { score, wave };
  }

  function sanitize(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    if (raw.best && typeof raw.best === 'object') {
      base.best.classic = sanitizeBestEntry(raw.best.classic);
      base.best.siege = sanitizeBestEntry(raw.best.siege);
    }
    if (raw.selectedMode === 'siege' || raw.selectedMode === 'classic') {
      base.selectedMode = raw.selectedMode;
    }
    if (typeof raw.muted === 'boolean') {
      base.muted = raw.muted;
    }
    return base;
  }

  function load() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (serialized) {
        return sanitize(JSON.parse(serialized));
      }
      const base = defaultState();
      const legacy = global.localStorage.getItem(LEGACY_BEST_KEY);
      if (legacy) {
        base.best.classic = sanitizeBestEntry(JSON.parse(legacy));
      }
      return base;
    } catch (_err) {
      return defaultState();
    }
  }

  let state = load();

  function save() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore private-mode or quota errors cleanly.
    }
  }

  function normalizeMode(modeId) {
    return modeId === 'siege' ? 'siege' : 'classic';
  }

  function getBest(modeId) {
    const key = normalizeMode(modeId);
    const entry = state.best[key] || { score: 0, wave: 0 };
    return { score: entry.score, wave: entry.wave };
  }

  function recordBest(modeId, score, wave) {
    const key = normalizeMode(modeId);
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const cleanWave = Math.max(0, Math.min(20, Math.floor(Number(wave) || 0)));
    const current = state.best[key] || { score: 0, wave: 0 };
    let improved = false;

    if (cleanScore > current.score) {
      current.score = cleanScore;
      improved = true;
    }
    if (cleanWave > current.wave) {
      current.wave = cleanWave;
      improved = true;
    }

    if (improved) {
      state.best[key] = current;
      save();
    }
    return { improved, best: { score: current.score, wave: current.wave } };
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = normalizeMode(modeId);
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

  global.TowerDefenseStorage = {
    getBest,
    recordBest,
    getSelectedMode,
    setSelectedMode,
    isMuted,
    setMuted
  };
})(window);
