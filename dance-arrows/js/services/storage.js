(function (global) {
  'use strict';

  /**
   * Persistent storage service for Dance Arrows preferences and per-mode/difficulty records.
   */
  const STORAGE_KEY = 'danceArrows_v2';
  const LEGACY_BEST_KEY = 'danceArrowsBest';

  function createEmptyRecords() {
    return {
      classic: { easy: null, normal: null, hard: null },
      mirror: { easy: null, normal: null, hard: null }
    };
  }

  function cloneDefaults() {
    return {
      selectedMode: 'classic',
      diffByMode: { classic: 'normal', mirror: 'normal' },
      keyPreset: 'dfjk',
      muted: false,
      records: createEmptyRecords()
    };
  }

  function sanitizeRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const bestScore = Math.max(0, Math.floor(Number(raw.bestScore) || 0));
    const validGrades = ['SS', 'S', 'A', 'B', 'C', 'D', 'F'];
    const bestGrade = validGrades.includes(raw.bestGrade) ? raw.bestGrade : 'F';
    const bestAcc = Math.min(100, Math.max(0, Number(raw.bestAcc) || 0));
    const bestCombo = Math.max(0, Math.floor(Number(raw.bestCombo) || 0));
    return { bestScore, bestGrade, bestAcc, bestCombo };
  }

  function sanitizeState(raw) {
    const base = cloneDefaults();
    if (!raw || typeof raw !== 'object') return base;

    const validDiffs = ['easy', 'normal', 'hard'];
    const selectedMode = raw.selectedMode === 'mirror' ? 'mirror' : 'classic';
    const keyPreset = raw.keyPreset === 'wasd' ? 'wasd' : 'dfjk';
    const muted = Boolean(raw.muted);

    const rawDiff = raw.diffByMode && typeof raw.diffByMode === 'object' ? raw.diffByMode : {};
    const diffByMode = {
      classic: validDiffs.includes(rawDiff.classic) ? rawDiff.classic : 'normal',
      mirror: validDiffs.includes(rawDiff.mirror) ? rawDiff.mirror : 'normal'
    };

    const records = createEmptyRecords();
    const rawRec = raw.records && typeof raw.records === 'object' ? raw.records : {};
    ['classic', 'mirror'].forEach((m) => {
      const modeRec = rawRec[m] && typeof rawRec[m] === 'object' ? rawRec[m] : {};
      validDiffs.forEach((d) => {
        records[m][d] = sanitizeRecord(modeRec[d]);
      });
    });

    return { selectedMode, diffByMode, keyPreset, muted, records };
  }

  function migrateLegacyBest(state) {
    try {
      const legacyRaw = global.localStorage.getItem(LEGACY_BEST_KEY);
      if (!legacyRaw) return state;
      const legacy = JSON.parse(legacyRaw);
      if (!legacy || typeof legacy !== 'object') return state;
      ['easy', 'normal', 'hard'].forEach((diff) => {
        const s = Math.floor(Number(legacy[diff]) || 0);
        if (s > 0 && !state.records.classic[diff]) {
          state.records.classic[diff] = {
            bestScore: s,
            bestGrade: '-',
            bestAcc: 0,
            bestCombo: 0
          };
        }
      });
    } catch (_err) {
      // Ignore legacy parse errors cleanly.
    }
    return state;
  }

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) {
        return migrateLegacyBest(cloneDefaults());
      }
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return cloneDefaults();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore quota / private-browsing storage errors.
    }
  }

  function getSelectedMode() {
    return state.selectedMode;
  }

  function setSelectedMode(modeId) {
    state.selectedMode = modeId === 'mirror' ? 'mirror' : 'classic';
    saveState();
    return state.selectedMode;
  }

  function getDifficulty(modeId) {
    const mode = modeId === 'mirror' ? 'mirror' : 'classic';
    return state.diffByMode[mode] || 'normal';
  }

  function setDifficulty(modeId, diffKey) {
    const mode = modeId === 'mirror' ? 'mirror' : 'classic';
    if (diffKey === 'easy' || diffKey === 'normal' || diffKey === 'hard') {
      state.diffByMode[mode] = diffKey;
      saveState();
    }
    return state.diffByMode[mode];
  }

  function getKeyPreset() {
    return state.keyPreset;
  }

  function setKeyPreset(presetId) {
    state.keyPreset = presetId === 'wasd' ? 'wasd' : 'dfjk';
    saveState();
    return state.keyPreset;
  }

  function toggleKeyPreset() {
    return setKeyPreset(state.keyPreset === 'dfjk' ? 'wasd' : 'dfjk');
  }

  function isMuted() {
    return state.muted;
  }

  function setMuted(muted) {
    state.muted = Boolean(muted);
    saveState();
    return state.muted;
  }

  function toggleMute() {
    return setMuted(!state.muted);
  }

  function getRecord(modeId, diffKey) {
    const mode = modeId === 'mirror' ? 'mirror' : 'classic';
    const diff = (diffKey === 'easy' || diffKey === 'hard') ? diffKey : 'normal';
    const rec = state.records[mode][diff];
    return rec ? { ...rec } : null;
  }

  function submitRun(modeId, diffKey, result) {
    const mode = modeId === 'mirror' ? 'mirror' : 'classic';
    const diff = (diffKey === 'easy' || diffKey === 'hard') ? diffKey : 'normal';
    const existing = state.records[mode][diff];
    const prevBestScore = existing ? existing.bestScore : 0;

    if (!result || result.failed) {
      return {
        isNewBestScore: false,
        prevBestScore,
        record: existing ? { ...existing } : null
      };
    }

    const score = Math.max(0, Math.floor(Number(result.score) || 0));
    const acc = Math.min(100, Math.max(0, Number(result.acc) || 0));
    const maxCombo = Math.max(0, Math.floor(Number(result.maxCombo) || 0));
    const grade = result.grade || 'F';

    const rankFn = global.DanceArrowsConfig ? global.DanceArrowsConfig.gradeRank : () => 0;
    const isNewBestScore = score > prevBestScore;

    const prevGradeRank = existing && existing.bestGrade !== '-' ? rankFn(existing.bestGrade) : 0;
    const nextGradeRank = rankFn(grade);

    const updated = {
      bestScore: Math.max(prevBestScore, score),
      bestGrade: nextGradeRank >= prevGradeRank ? grade : existing.bestGrade,
      bestAcc: existing ? Math.max(existing.bestAcc, acc) : acc,
      bestCombo: existing ? Math.max(existing.bestCombo, maxCombo) : maxCombo
    };

    state.records[mode][diff] = updated;
    saveState();

    return {
      isNewBestScore,
      prevBestScore,
      record: { ...updated }
    };
  }

  global.DanceArrowsStorage = {
    getSelectedMode,
    setSelectedMode,
    getDifficulty,
    setDifficulty,
    getKeyPreset,
    setKeyPreset,
    toggleKeyPreset,
    isMuted,
    setMuted,
    toggleMute,
    getRecord,
    submitRun
  };
})(window);
