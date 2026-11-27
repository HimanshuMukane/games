(function (global) {
  'use strict';

  /**
   * Persistent localStorage state for mode selection, grid size, audio mute,
   * and per-mode/per-size best records (moves + time tiebreaker).
   */
  const STORAGE_KEY = 'sliding_puzzle_v1';

  function createEmptyBestMap() {
    return {
      classic: {},
      single: {}
    };
  }

  function sanitizeBestBucket(rawBucket) {
    const clean = {};
    if (!rawBucket || typeof rawBucket !== 'object') return clean;

    [3, 4, 5].forEach((size) => {
      const entry = rawBucket[size] || rawBucket[String(size)];
      if (entry && Number.isFinite(entry.m) && Number.isFinite(entry.t) && entry.m > 0 && entry.t >= 0) {
        clean[size] = {
          m: Math.floor(entry.m),
          t: Math.floor(entry.t)
        };
      }
    });
    return clean;
  }

  function importLegacyRecords() {
    const imported = createEmptyBestMap();
    try {
      const rawClassic = global.localStorage.getItem('sp_best');
      const rawSingle = global.localStorage.getItem('sp_best_plus');
      if (rawClassic) {
        imported.classic = sanitizeBestBucket(JSON.parse(rawClassic));
      }
      if (rawSingle) {
        imported.single = sanitizeBestBucket(JSON.parse(rawSingle));
      }
    } catch (_err) {
      // Ignore malformed legacy data gracefully.
    }
    return imported;
  }

  function createDefaultState() {
    const cfg = global.SlidingPuzzleConfig;
    return {
      selectedMode: cfg ? cfg.DEFAULT_MODE : 'classic',
      selectedSize: cfg ? cfg.DEFAULT_SIZE : 4,
      muted: false,
      best: importLegacyRecords()
    };
  }

  function sanitizeState(raw) {
    const cfg = global.SlidingPuzzleConfig;
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    const selectedMode = cfg ? cfg.normalizeMode(raw.selectedMode) : (raw.selectedMode === 'single' ? 'single' : 'classic');
    const selectedSize = cfg ? cfg.normalizeSize(raw.selectedSize) : ([3, 4, 5].includes(Number(raw.selectedSize)) ? Number(raw.selectedSize) : 4);
    const muted = Boolean(raw.muted);

    const rawBest = raw.best && typeof raw.best === 'object' ? raw.best : {};
    const best = {
      classic: sanitizeBestBucket(rawBest.classic),
      single: sanitizeBestBucket(rawBest.single)
    };

    return {
      selectedMode,
      selectedSize,
      muted,
      best
    };
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (_err) {
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore private-mode or quota errors gracefully.
    }
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    const cfg = global.SlidingPuzzleConfig;
    state.selectedMode = cfg ? cfg.normalizeMode(modeId) : (modeId === 'single' ? 'single' : 'classic');
    saveState();
    return state.selectedMode;
  }

  function getSelectedSize() {
    return state.selectedSize;
  }

  function setSelectedSize(size) {
    const cfg = global.SlidingPuzzleConfig;
    state.selectedSize = cfg ? cfg.normalizeSize(size) : ([3, 4, 5].includes(Number(size)) ? Number(size) : 4);
    saveState();
    return state.selectedSize;
  }

  function isMuted() {
    return state.muted;
  }

  function setMuted(muted) {
    state.muted = Boolean(muted);
    saveState();
    return state.muted;
  }

  function getBest(modeId, size) {
    const cfg = global.SlidingPuzzleConfig;
    const mode = cfg ? cfg.normalizeMode(modeId) : (modeId === 'single' ? 'single' : 'classic');
    const n = cfg ? cfg.normalizeSize(size) : Number(size);
    const entry = state.best[mode] && state.best[mode][n];
    return entry ? { m: entry.m, t: entry.t } : null;
  }

  function isBetterRecord(candidate, current) {
    if (!current) return true;
    if (candidate.m < current.m) return true;
    if (candidate.m === current.m && candidate.t < current.t) return true;
    return false;
  }

  function submitResult(modeId, size, moves, seconds) {
    const cfg = global.SlidingPuzzleConfig;
    const mode = cfg ? cfg.normalizeMode(modeId) : (modeId === 'single' ? 'single' : 'classic');
    const n = cfg ? cfg.normalizeSize(size) : Number(size);

    const candidate = {
      m: Math.max(1, Math.floor(Number(moves) || 0)),
      t: Math.max(0, Math.floor(Number(seconds) || 0))
    };

    const current = getBest(mode, n);
    if (isBetterRecord(candidate, current)) {
      if (!state.best[mode]) state.best[mode] = {};
      state.best[mode][n] = candidate;
      saveState();
      return { isNewBest: true, best: { ...candidate } };
    }

    return { isNewBest: false, best: current };
  }

  global.SlidingPuzzleStorage = {
    getSelectedMode,
    setSelectedMode,
    getSelectedSize,
    setSelectedSize,
    isMuted,
    setMuted,
    getBest,
    submitResult
  };
})(window);
