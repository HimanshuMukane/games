(function (global) {
  'use strict';

  /**
   * Persistent localStorage wrapper for mode selection, fewest-guesses records,
   * round counters, and audio mute state (with legacy key sync).
   */
  const STORAGE_KEY = 'guess_number_v1';

  const DEFAULT_STATE = {
    selectedMode: 'classic',
    best: {
      classic: 0,
      blind: 0
    },
    stats: {
      classic: { played: 0, won: 0 },
      blind: { played: 0, won: 0 }
    },
    muted: false
  };

  function safeGetItem(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function safeSetItem(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_err) {
      // Ignore private-mode or quota errors gracefully.
    }
  }

  function parsePositiveInt(val) {
    const n = Math.floor(Number(val));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function cloneDefaults() {
    return {
      selectedMode: DEFAULT_STATE.selectedMode,
      best: { ...DEFAULT_STATE.best },
      stats: {
        classic: { ...DEFAULT_STATE.stats.classic },
        blind: { ...DEFAULT_STATE.stats.blind }
      },
      muted: DEFAULT_STATE.muted
    };
  }

  function sanitizeState(raw) {
    const base = cloneDefaults();
    if (raw && typeof raw === 'object') {
      if (raw.selectedMode === 'classic' || raw.selectedMode === 'blind') {
        base.selectedMode = raw.selectedMode;
      }
      if (raw.best && typeof raw.best === 'object') {
        base.best.classic = parsePositiveInt(raw.best.classic);
        base.best.blind = parsePositiveInt(raw.best.blind);
      }
      if (raw.stats && typeof raw.stats === 'object') {
        ['classic', 'blind'].forEach((mode) => {
          const entry = raw.stats[mode];
          if (entry && typeof entry === 'object') {
            base.stats[mode].played = parsePositiveInt(entry.played);
            base.stats[mode].won = parsePositiveInt(entry.won);
          }
        });
      }
      if (typeof raw.muted === 'boolean') {
        base.muted = raw.muted;
      }
    }

    // Merge legacy records if present and better
    const legacyClassic = parsePositiveInt(safeGetItem('gn_best'));
    if (legacyClassic > 0 && (!base.best.classic || legacyClassic < base.best.classic)) {
      base.best.classic = legacyClassic;
    }
    const legacyBlind = parsePositiveInt(safeGetItem('gn_best_plus'));
    if (legacyBlind > 0 && (!base.best.blind || legacyBlind < base.best.blind)) {
      base.best.blind = legacyBlind;
    }
    if (safeGetItem('aaa_sfx') === '0' && (!raw || typeof raw.muted !== 'boolean')) {
      base.muted = true;
    }

    return base;
  }

  function loadState() {
    const serialized = safeGetItem(STORAGE_KEY);
    if (!serialized) return sanitizeState(null);
    try {
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return sanitizeState(null);
    }
  }

  let state = loadState();

  function saveState() {
    safeSetItem(STORAGE_KEY, JSON.stringify(state));
    if (state.best.classic > 0) safeSetItem('gn_best', String(state.best.classic));
    if (state.best.blind > 0) safeSetItem('gn_best_plus', String(state.best.blind));
    safeSetItem('aaa_sfx', state.muted ? '0' : '1');
  }

  function normalizeMode(modeId) {
    return modeId === 'blind' ? 'blind' : 'classic';
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = normalizeMode(modeId);
    saveState();
    return state.selectedMode;
  }

  function getBest(modeId) {
    return state.best[normalizeMode(modeId)] || 0;
  }

  function getStats(modeId) {
    const key = normalizeMode(modeId);
    return { ...state.stats[key] };
  }

  function submitWin(modeId, guessesCount) {
    const key = normalizeMode(modeId);
    const count = parsePositiveInt(guessesCount);
    state.stats[key].played += 1;
    state.stats[key].won += 1;

    const prevBest = state.best[key];
    const isNewBest = count > 0 && (!prevBest || count < prevBest);
    if (isNewBest) {
      state.best[key] = count;
    }
    saveState();
    return { isNewBest, best: state.best[key] };
  }

  function recordLoss(modeId) {
    const key = normalizeMode(modeId);
    state.stats[key].played += 1;
    saveState();
  }

  function isMuted() {
    return Boolean(state.muted);
  }

  function setMuted(flag) {
    state.muted = Boolean(flag);
    saveState();
    return state.muted;
  }

  function toggleMuted() {
    return setMuted(!state.muted);
  }

  global.GuessNumberStorage = {
    getSelectedMode,
    setSelectedMode,
    getBest,
    getStats,
    submitWin,
    recordLoss,
    isMuted,
    setMuted,
    toggleMuted
  };
})(window);
