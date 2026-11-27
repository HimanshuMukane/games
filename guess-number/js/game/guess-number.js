(function (global) {
  'use strict';

  /**
   * Core Guess the Number game engine supporting Classic (1–100) and Blind Search.
   * Preserves all source closeness tiers, warmer/colder trends, and 20-number scanner math.
   */
  const cfg = () => global.GuessNumberConfig;

  const state = {
    mode: 'classic',
    target: 50,
    triesLeft: 10,
    maxTries: 10,
    guesses: [],
    guessedMap: new Map(),
    validMin: 1,
    validMax: 100,
    scannerUsed: false,
    scanBucket: null,
    gameOver: false,
    won: false,
    paused: false,
    isNewBest: false,
    endedAt: 0
  };

  function randomTarget() {
    const min = cfg().RANGE_MIN;
    const max = cfg().RANGE_MAX;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function startRound(modeId) {
    const modeCfg = cfg().getModeConfig(modeId);
    state.mode = modeCfg.id;
    state.target = randomTarget();
    state.maxTries = modeCfg.maxTries;
    state.triesLeft = modeCfg.maxTries;
    state.guesses = [];
    state.guessedMap = new Map();
    state.validMin = cfg().RANGE_MIN;
    state.validMax = cfg().RANGE_MAX;
    state.scannerUsed = false;
    state.scanBucket = null;
    state.gameOver = false;
    state.won = false;
    state.paused = false;
    state.isNewBest = false;
    state.endedAt = 0;
    return getSnapshot();
  }

  function setPaused(flag) {
    if (state.gameOver) return;
    state.paused = Boolean(flag);
  }

  function computeTrend(distance) {
    if (state.guesses.length < 1) return null;
    const prevDist = state.guesses[state.guesses.length - 1].distance;
    if (distance < prevDist) return 'warmer';
    if (distance > prevDist) return 'colder';
    return 'same';
  }

  function trendTextFor(trend) {
    if (trend === 'warmer') return ' — getting warmer';
    if (trend === 'colder') return ' — getting colder';
    if (trend === 'same') return ' — same distance';
    return '';
  }

  function submitGuess(rawValue) {
    if (state.gameOver || state.paused) {
      return { ok: false, reason: 'inactive' };
    }

    const min = cfg().RANGE_MIN;
    const max = cfg().RANGE_MAX;
    const str = String(rawValue == null ? '' : rawValue).trim();
    const guess = Number(str);

    if (str === '' || !Number.isFinite(guess) || Math.floor(guess) !== guess || guess < min || guess > max) {
      return {
        ok: false,
        reason: 'invalid',
        message: `Enter a whole number between ${min} and ${max}.`
      };
    }

    if (state.guessedMap.has(guess)) {
      return {
        ok: false,
        reason: 'duplicate',
        guess,
        message: `Already guessed ${guess} — pick a fresh number (no try lost).`
      };
    }

    const modeCfg = cfg().getModeConfig(state.mode);
    const distance = Math.abs(guess - state.target);
    const tier = cfg().getTierForDistance(distance);
    const trend = computeTrend(distance);
    const dir = guess < state.target ? 'higher' : guess > state.target ? 'lower' : 'exact';

    const entry = {
      value: guess,
      distance,
      tier,
      trend,
      trendText: trendTextFor(trend),
      dir
    };

    state.guesses.push(entry);
    state.guessedMap.set(guess, entry);
    state.triesLeft -= 1;

    if (modeCfg.showDirection) {
      if (guess < state.target) {
        state.validMin = Math.max(state.validMin, guess + 1);
      } else if (guess > state.target) {
        state.validMax = Math.min(state.validMax, guess - 1);
      } else {
        state.validMin = guess;
        state.validMax = guess;
      }
    }

    if (guess === state.target) {
      state.gameOver = true;
      state.won = true;
      state.endedAt = Date.now();
    } else if (state.triesLeft <= 0) {
      state.gameOver = true;
      state.won = false;
      state.endedAt = Date.now();
    }

    return {
      ok: true,
      entry,
      state: getSnapshot()
    };
  }

  function activateScanner() {
    const modeCfg = cfg().getModeConfig(state.mode);
    if (!modeCfg.hasScanner) {
      return { ok: false, reason: 'unsupported' };
    }
    if (state.gameOver || state.paused) {
      return { ok: false, reason: 'inactive' };
    }
    if (state.scannerUsed) {
      return {
        ok: false,
        reason: 'used',
        message: 'Scanner already used this round.'
      };
    }
    if (state.guesses.length === 0) {
      return {
        ok: false,
        reason: 'need_guess',
        message: 'Make at least 1 guess before activating scanner.'
      };
    }

    const bucketSize = cfg().SCAN_BUCKET_SIZE;
    const bucket = Math.floor((state.target - 1) / bucketSize) * bucketSize + 1;
    state.scanBucket = {
      min: bucket,
      max: bucket + bucketSize - 1
    };
    state.scannerUsed = true;
    state.validMin = Math.max(state.validMin, state.scanBucket.min);
    state.validMax = Math.min(state.validMax, state.scanBucket.max);

    return {
      ok: true,
      scanBucket: { ...state.scanBucket },
      state: getSnapshot()
    };
  }

  function getMidpoint() {
    const min = state.validMin;
    const max = state.validMax;
    const mid = Math.floor((min + max) / 2);
    if (!state.guessedMap.has(mid)) return mid;

    // Nudge to nearest unguessed number inside active valid range
    const span = max - min;
    for (let offset = 1; offset <= span; offset += 1) {
      if (mid + offset <= max && !state.guessedMap.has(mid + offset)) return mid + offset;
      if (mid - offset >= min && !state.guessedMap.has(mid - offset)) return mid - offset;
    }
    return mid;
  }

  function stepValue(currentRaw, delta) {
    const min = cfg().RANGE_MIN;
    const max = cfg().RANGE_MAX;
    const parsed = Math.floor(Number(currentRaw));
    if (!String(currentRaw || '').trim() || !Number.isFinite(parsed) || parsed < min || parsed > max) {
      return getMidpoint();
    }
    return Math.min(max, Math.max(min, parsed + delta));
  }

  function isNumberEliminated(n) {
    return n < state.validMin || n > state.validMax;
  }

  function isNumberGuessed(n) {
    return state.guessedMap.has(n);
  }

  function getGuessEntry(n) {
    return state.guessedMap.get(n) || null;
  }

  function isNumberInScanBucket(n) {
    return Boolean(state.scanBucket && n >= state.scanBucket.min && n <= state.scanBucket.max);
  }

  function setWinRecordFlag(isNewBest) {
    state.isNewBest = Boolean(isNewBest);
  }

  function getSnapshot() {
    return {
      mode: state.mode,
      modeCfg: cfg().getModeConfig(state.mode),
      target: state.target,
      triesLeft: state.triesLeft,
      maxTries: state.maxTries,
      guesses: state.guesses.slice(),
      validMin: state.validMin,
      validMax: state.validMax,
      scannerUsed: state.scannerUsed,
      scanBucket: state.scanBucket ? { ...state.scanBucket } : null,
      gameOver: state.gameOver,
      won: state.won,
      paused: state.paused,
      isNewBest: state.isNewBest,
      endedAt: state.endedAt
    };
  }

  global.GuessNumberEngine = {
    startRound,
    setPaused,
    submitGuess,
    activateScanner,
    getMidpoint,
    stepValue,
    isNumberEliminated,
    isNumberGuessed,
    getGuessEntry,
    isNumberInScanBucket,
    setWinRecordFlag,
    getSnapshot
  };
})(window);
