(function (global) {
  'use strict';

  const STORAGE_KEY = 'g2048_arcade_v1';
  const LEGACY_CLASSIC_KEY = 'g2048_best';
  const LEGACY_DAILY_PREFIX = 'g2048_daily_';
  const MAX_STORED_DAYS = 30;

  function createDefaults() {
    return {
      selectedMode: 'classic',
      practiceUndoLimit: '3',
      muted: false,
      totalRuns: 0,
      stats: {
        classic: { bestScore: 0, bestTile: 0 },
        daily: { bestScore: 0, bestTile: 0, byDay: {} },
        practice: { bestScore: 0, bestTile: 0 }
      }
    };
  }

  function nonNegInt(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.floor(n);
  }

  function readLegacyInt(key) {
    try {
      const raw = global.localStorage.getItem(key);
      return nonNegInt(parseInt(raw, 10), 0);
    } catch (_err) {
      return 0;
    }
  }

  function writeLegacyInt(key, value) {
    try {
      global.localStorage.setItem(key, String(nonNegInt(value, 0)));
    } catch (_err) {
      // Ignore storage quota / private mode restrictions.
    }
  }

  function sanitizeByDay(rawByDay) {
    if (!rawByDay || typeof rawByDay !== 'object') return {};
    const keys = Object.keys(rawByDay).sort().slice(-MAX_STORED_DAYS);
    const out = {};
    keys.forEach((day) => {
      const entry = rawByDay[day];
      if (entry && typeof entry === 'object') {
        out[day] = {
          bestScore: nonNegInt(entry.bestScore, 0),
          bestTile: nonNegInt(entry.bestTile, 0)
        };
      }
    });
    return out;
  }

  function sanitizeState(raw) {
    const base = createDefaults();
    if (!raw || typeof raw !== 'object') return base;

    const validModes = ['classic', 'daily', 'practice'];
    const selectedMode = validModes.includes(raw.selectedMode) ? raw.selectedMode : base.selectedMode;
    const practiceUndoLimit = raw.practiceUndoLimit === 'unlimited' ? 'unlimited' : '3';
    const muted = Boolean(raw.muted);
    const totalRuns = nonNegInt(raw.totalRuns, 0);

    const rawStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    const cRaw = rawStats.classic && typeof rawStats.classic === 'object' ? rawStats.classic : {};
    const dRaw = rawStats.daily && typeof rawStats.daily === 'object' ? rawStats.daily : {};
    const pRaw = rawStats.practice && typeof rawStats.practice === 'object' ? rawStats.practice : {};

    return {
      selectedMode,
      practiceUndoLimit,
      muted,
      totalRuns,
      stats: {
        classic: {
          bestScore: Math.max(nonNegInt(cRaw.bestScore, 0), readLegacyInt(LEGACY_CLASSIC_KEY)),
          bestTile: nonNegInt(cRaw.bestTile, 0)
        },
        daily: {
          bestScore: nonNegInt(dRaw.bestScore, 0),
          bestTile: nonNegInt(dRaw.bestTile, 0),
          byDay: sanitizeByDay(dRaw.byDay)
        },
        practice: {
          bestScore: nonNegInt(pRaw.bestScore, 0),
          bestTile: nonNegInt(pRaw.bestTile, 0)
        }
      }
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) {
        const fresh = createDefaults();
        fresh.stats.classic.bestScore = readLegacyInt(LEGACY_CLASSIC_KEY);
        return fresh;
      }
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return createDefaults();
    }
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota / private mode restrictions.
    }
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(mode) {
    if (mode !== 'classic' && mode !== 'daily' && mode !== 'practice') return state.selectedMode;
    state.selectedMode = mode;
    saveState();
    return state.selectedMode;
  }

  function getPracticeUndoLimit() {
    return state.practiceUndoLimit;
  }

  function setPracticeUndoLimit(limit) {
    state.practiceUndoLimit = limit === 'unlimited' ? 'unlimited' : '3';
    saveState();
    return state.practiceUndoLimit;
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

  function getDailyDayRecord(dayStr) {
    const day = dayStr || (global.Game2048Config ? global.Game2048Config.getUtcDateString() : '');
    const stored = state.stats.daily.byDay[day] || { bestScore: 0, bestTile: 0 };
    const legacy = readLegacyInt(LEGACY_DAILY_PREFIX + day);
    return {
      bestScore: Math.max(stored.bestScore, legacy),
      bestTile: stored.bestTile
    };
  }

  function getModeRecord(mode, dayStr) {
    if (mode === 'daily') {
      return getDailyDayRecord(dayStr);
    }
    if (mode === 'practice') {
      return { ...state.stats.practice };
    }
    return {
      bestScore: Math.max(state.stats.classic.bestScore, readLegacyInt(LEGACY_CLASSIC_KEY)),
      bestTile: state.stats.classic.bestTile
    };
  }

  function recordRunProgress(mode, score, peakTile, dayStr) {
    const cleanScore = nonNegInt(score, 0);
    const cleanTile = nonNegInt(peakTile, 0);

    if (mode === 'daily') {
      const day = dayStr || (global.Game2048Config ? global.Game2048Config.getUtcDateString() : '');
      const prevDay = getDailyDayRecord(day);
      const nextScore = Math.max(prevDay.bestScore, cleanScore);
      const nextTile = Math.max(prevDay.bestTile, cleanTile);
      const isNewBest = cleanScore > prevDay.bestScore;

      state.stats.daily.byDay[day] = { bestScore: nextScore, bestTile: nextTile };
      state.stats.daily.byDay = sanitizeByDay(state.stats.daily.byDay);
      state.stats.daily.bestScore = Math.max(state.stats.daily.bestScore, nextScore);
      state.stats.daily.bestTile = Math.max(state.stats.daily.bestTile, nextTile);
      writeLegacyInt(LEGACY_DAILY_PREFIX + day, nextScore);
      saveState();
      return { bestScore: nextScore, bestTile: nextTile, isNewBest };
    }

    if (mode === 'practice') {
      const prev = state.stats.practice;
      const isNewBest = cleanScore > prev.bestScore;
      prev.bestScore = Math.max(prev.bestScore, cleanScore);
      prev.bestTile = Math.max(prev.bestTile, cleanTile);
      saveState();
      return { bestScore: prev.bestScore, bestTile: prev.bestTile, isNewBest };
    }

    const prev = state.stats.classic;
    const prevBest = Math.max(prev.bestScore, readLegacyInt(LEGACY_CLASSIC_KEY));
    const isNewBest = cleanScore > prevBest;
    prev.bestScore = Math.max(prevBest, cleanScore);
    prev.bestTile = Math.max(prev.bestTile, cleanTile);
    writeLegacyInt(LEGACY_CLASSIC_KEY, prev.bestScore);
    saveState();
    return { bestScore: prev.bestScore, bestTile: prev.bestTile, isNewBest };
  }

  function incrementRuns() {
    state.totalRuns += 1;
    saveState();
    return state.totalRuns;
  }

  function getTotalRuns() {
    return state.totalRuns;
  }

  global.Game2048Storage = {
    getSelectedMode,
    setSelectedMode,
    getPracticeUndoLimit,
    setPracticeUndoLimit,
    isMuted,
    setMuted,
    toggleMuted,
    getModeRecord,
    recordRunProgress,
    incrementRuns,
    getTotalRuns
  };
})(window);
