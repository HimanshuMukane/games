(function (global) {
  'use strict';

  const STORAGE_KEY = 'sudoku_arcade_v1';

  function emptyBestMap() {
    return { easy: null, medium: null, hard: null };
  }

  function cloneDefaults() {
    return {
      selectedMode: 'classic',
      difficultyByMode: {
        classic: 'medium',
        strikes: 'medium'
      },
      bestTimes: {
        classic: emptyBestMap(),
        strikes: emptyBestMap()
      },
      totalWins: 0,
      muted: false
    };
  }

  function validTime(v) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }

  function readLegacyBests(target) {
    const map = { '42': 'easy', '34': 'medium', '28': 'hard' };
    try {
      const classicRaw = JSON.parse(global.localStorage.getItem('sd_best') || '{}');
      Object.keys(map).forEach((k) => {
        const t = validTime(classicRaw[k]);
        if (t !== null && (target.classic[map[k]] === null || t < target.classic[map[k]])) {
          target.classic[map[k]] = t;
        }
      });
    } catch (_e) {}

    try {
      const plusRaw = JSON.parse(global.localStorage.getItem('sd_best_plus') || '{}');
      Object.keys(map).forEach((k) => {
        const t = validTime(plusRaw[k]);
        if (t !== null && (target.strikes[map[k]] === null || t < target.strikes[map[k]])) {
          target.strikes[map[k]] = t;
        }
      });
    } catch (_e) {}
  }

  function sanitize(raw) {
    const base = cloneDefaults();
    if (!raw || typeof raw !== 'object') {
      readLegacyBests(base.bestTimes);
      return base;
    }

    const cfg = global.SudokuConfig;
    const validModes = cfg ? cfg.MODE_ORDER : ['classic', 'strikes'];
    const validDiffs = cfg ? cfg.DIFFICULTY_ORDER : ['easy', 'medium', 'hard'];

    base.selectedMode = validModes.includes(raw.selectedMode) ? raw.selectedMode : 'classic';

    if (raw.difficultyByMode && typeof raw.difficultyByMode === 'object') {
      validModes.forEach((m) => {
        if (validDiffs.includes(raw.difficultyByMode[m])) {
          base.difficultyByMode[m] = raw.difficultyByMode[m];
        }
      });
    }

    if (raw.bestTimes && typeof raw.bestTimes === 'object') {
      validModes.forEach((m) => {
        const src = raw.bestTimes[m];
        if (src && typeof src === 'object') {
          validDiffs.forEach((d) => {
            base.bestTimes[m][d] = validTime(src[d]);
          });
        }
      });
    }

    const wins = Number(raw.totalWins);
    base.totalWins = Number.isFinite(wins) && wins >= 0 ? Math.floor(wins) : 0;
    base.muted = typeof raw.muted === 'boolean' ? raw.muted : false;

    return base;
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = cloneDefaults();
        readLegacyBests(init.bestTimes);
        return init;
      }
      return sanitize(JSON.parse(raw));
    } catch (_e) {
      return cloneDefaults();
    }
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {}
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    const validModes = global.SudokuConfig ? global.SudokuConfig.MODE_ORDER : ['classic', 'strikes'];
    if (!validModes.includes(modeId)) return state.selectedMode;
    state.selectedMode = modeId;
    saveState();
    return state.selectedMode;
  }

  function getDifficulty(modeId) {
    const mode = modeId || state.selectedMode;
    return state.difficultyByMode[mode] || 'medium';
  }

  function setDifficulty(modeId, diffKey) {
    const validModes = global.SudokuConfig ? global.SudokuConfig.MODE_ORDER : ['classic', 'strikes'];
    const validDiffs = global.SudokuConfig ? global.SudokuConfig.DIFFICULTY_ORDER : ['easy', 'medium', 'hard'];
    if (!validModes.includes(modeId) || !validDiffs.includes(diffKey)) return getDifficulty(modeId);
    state.difficultyByMode[modeId] = diffKey;
    saveState();
    return diffKey;
  }

  function getBestTime(modeId, diffKey) {
    const modeBests = state.bestTimes[modeId];
    return modeBests ? modeBests[diffKey] : null;
  }

  function recordWin(modeId, diffKey, seconds) {
    const sec = Math.max(0, Math.floor(Number(seconds) || 0));
    state.totalWins += 1;

    if (!state.bestTimes[modeId]) {
      state.bestTimes[modeId] = emptyBestMap();
    }

    const prevBest = state.bestTimes[modeId][diffKey];
    const isNewBest = prevBest === null || sec < prevBest;
    if (isNewBest) {
      state.bestTimes[modeId][diffKey] = sec;
    }

    saveState();
    return {
      isNewBest,
      bestSeconds: state.bestTimes[modeId][diffKey],
      totalWins: state.totalWins
    };
  }

  function getTotalWins() {
    return state.totalWins;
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

  global.SudokuStorage = {
    getSelectedMode,
    setSelectedMode,
    getDifficulty,
    setDifficulty,
    getBestTime,
    recordWin,
    getTotalWins,
    isMuted,
    setMuted,
    toggleMuted
  };
})(window);
