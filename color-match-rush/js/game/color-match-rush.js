(function (global) {
  'use strict';

  const SWIPE_THRESHOLD_PX = 42;
  const DRAG_MAX_OFFSET_PX = 34;

  let initialized = false;
  let onGameOverCallback = null;

  let modeId = 'classic';
  let reverseEnabled = false;
  let phase = 'idle'; // 'idle' | 'ready' | 'running' | 'paused' | 'ended'
  let phaseBeforePause = 'ready';

  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let answers = 0;
  let correctCount = 0;
  let bestAtStart = 0;

  let isMatch = false;
  let reversed = false;

  let remainingMs = 40000;
  let displayedSec = 40;
  let lastBeepSec = 40;
  let lastFrameTs = 0;
  let rafId = null;

  let flashCardTimer = null;
  let flashBtnTimers = { yes: null, no: null };
  let activePointer = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function getRules() {
    return global.ColorMatchConfig ? global.ColorMatchConfig.RULES : {
      ROUND_DURATION_SEC: 40,
      HARD_THRESHOLD_ANSWERS: 15,
      MATCH_PROB_BASE: 0.5,
      MATCH_PROB_HARD: 0.4,
      REVERSE_INTERVAL: 6,
      BASE_POINTS_NORMAL: 10,
      BASE_POINTS_REVERSE: 15,
      PENALTY_WRONG: 5,
      MAX_MULTIPLIER: 5,
      STREAK_PER_TIER: 4,
      WARNING_SECONDS: 5
    };
  }

  function getPalette() {
    return global.ColorMatchConfig ? global.ColorMatchConfig.PALETTE : [
      { name: 'RED', hex: '#f87171' },
      { name: 'BLUE', hex: '#60a5fa' },
      { name: 'GREEN', hex: '#4ade80' },
      { name: 'YELLOW', hex: '#fde047' },
      { name: 'PURPLE', hex: '#c084fc' }
    ];
  }

  function isPlaying() {
    return phase === 'ready' || phase === 'running';
  }

  function isPaused() {
    return phase === 'paused';
  }

  function getModeId() {
    return modeId;
  }

  function cancelLoop() {
    if (rafId !== null) {
      global.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function clearFlashTimers() {
    if (flashCardTimer !== null) {
      global.clearTimeout(flashCardTimer);
      flashCardTimer = null;
    }
    if (flashBtnTimers.yes !== null) {
      global.clearTimeout(flashBtnTimers.yes);
      flashBtnTimers.yes = null;
    }
    if (flashBtnTimers.no !== null) {
      global.clearTimeout(flashBtnTimers.no);
      flashBtnTimers.no = null;
    }
  }

  function resetCardDragVisual() {
    const card = $('prompt-card');
    if (!card) return;
    card.style.transform = '';
    card.classList.remove('drag-left', 'drag-right');
  }

  function flashButton(choice) {
    const key = choice ? 'yes' : 'no';
    const btn = $(choice ? 'btn-yes' : 'btn-no');
    if (!btn) return;

    if (flashBtnTimers[key] !== null) {
      global.clearTimeout(flashBtnTimers[key]);
    }
    btn.classList.remove('is-flash');
    void btn.offsetWidth;
    btn.classList.add('is-flash');
    flashBtnTimers[key] = global.setTimeout(() => {
      btn.classList.remove('is-flash');
      flashBtnTimers[key] = null;
    }, 145);
  }

  function updateHud(mult) {
    const scoreEl = $('hud-score');
    const comboEl = $('hud-combo');
    const bestEl = $('hud-best');

    if (scoreEl) scoreEl.textContent = String(score);
    if (comboEl) comboEl.textContent = `x${mult}`;
    if (bestEl) bestEl.textContent = String(Math.max(bestAtStart, score));
  }

  function updateTimerVisuals() {
    const rules = getRules();
    const totalMs = rules.ROUND_DURATION_SEC * 1000;
    const secs = Math.max(0, Math.ceil(remainingMs / 1000));
    const pct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

    const timeEl = $('hud-time');
    const timePill = $('hud-time-pill');
    const tbar = $('tbar');

    if (secs !== displayedSec) {
      displayedSec = secs;
      if (timeEl) timeEl.textContent = `${secs}s`;
    }

    if (timePill) {
      timePill.classList.toggle('is-urgent', phase === 'running' && secs > 0 && secs <= rules.WARNING_SECONDS);
    }

    if (tbar) {
      tbar.style.width = `${pct}%`;
      tbar.classList.toggle('is-warn', secs <= 10 && secs > rules.WARNING_SECONDS);
      tbar.classList.toggle('is-danger', secs <= rules.WARNING_SECONDS);
    }
  }

  function updateRuleBanner() {
    const rules = getRules();
    const banner = $('rule-banner');
    const badge = $('rule-badge');
    const text = $('rule-text');
    const counter = $('rule-counter');
    const card = $('prompt-card');

    if (banner) banner.classList.toggle('is-reversed', reversed);
    if (card) card.classList.toggle('is-reversed', reversed);

    if (badge) {
      badge.textContent = reversed ? 'REVERSE' : 'NORMAL';
    }
    if (text) {
      text.textContent = reversed
        ? 'REVERSE · Yes means a mismatch'
        : 'MATCH · Is the ink the word?';
    }
    if (counter) {
      if (!reverseEnabled) {
        counter.textContent = 'CLASSIC 40S';
      } else if (reversed) {
        counter.textContent = '+15 BASE · FLIP!';
      } else {
        const untilFlip = rules.REVERSE_INTERVAL - ((answers + 1) % rules.REVERSE_INTERVAL);
        counter.textContent = `FLIP IN ${untilFlip}`;
      }
    }
  }

  function nextPrompt(notifyFlip = true) {
    const rules = getRules();
    const palette = getPalette();

    const wasReversed = reversed;
    reversed = reverseEnabled && ((answers + 1) % rules.REVERSE_INTERVAL === 0);
    updateRuleBanner();

    if (notifyFlip && reversed && !wasReversed && global.ColorMatchAudio) {
      global.ColorMatchAudio.playReverseAlert();
    }

    const hard = answers > rules.HARD_THRESHOLD_ANSWERS;
    const wordObj = palette[Math.floor(Math.random() * palette.length)];
    isMatch = Math.random() < (hard ? rules.MATCH_PROB_HARD : rules.MATCH_PROB_BASE);

    let colorObj = wordObj;
    if (!isMatch) {
      const others = palette.filter((item) => item.name !== wordObj.name);
      colorObj = others[Math.floor(Math.random() * others.length)];
    }

    const wordEl = $('prompt-word');
    if (wordEl) {
      wordEl.textContent = wordObj.name;
      wordEl.style.color = colorObj.hex;
      wordEl.classList.remove('pop', 'is-obscured');
      void wordEl.offsetWidth;
      wordEl.classList.add('pop');
    }
  }

  function finishRound() {
    cancelLoop();
    phase = 'ended';
    activePointer = null;
    resetCardDragVisual();

    const timePill = $('hud-time-pill');
    if (timePill) timePill.classList.remove('is-urgent');

    let statsResult = {
      isNewBest: false,
      isNewStreakBest: false,
      bestScore: Math.max(bestAtStart, score),
      bestStreak: maxStreak
    };

    if (global.ColorMatchStorage) {
      statsResult = global.ColorMatchStorage.recordRun(modeId, score, maxStreak);
    }

    if (global.ColorMatchAudio) {
      global.ColorMatchAudio.playTimeUp(statsResult.isNewBest);
    }

    if (typeof onGameOverCallback === 'function') {
      onGameOverCallback({
        modeId,
        score,
        maxStreak,
        answers,
        correctCount,
        accuracy: answers > 0 ? Math.round((correctCount / answers) * 100) : 0,
        bestScore: statsResult.bestScore,
        bestStreak: statsResult.bestStreak,
        isNewBest: statsResult.isNewBest
      });
    }
  }

  function tick(now) {
    if (phase !== 'running') return;

    const dt = Math.min(250, Math.max(0, now - lastFrameTs));
    lastFrameTs = now;
    remainingMs = Math.max(0, remainingMs - dt);

    const rules = getRules();
    const secs = Math.ceil(remainingMs / 1000);
    if (secs < lastBeepSec) {
      lastBeepSec = secs;
      if (secs > 0 && secs <= rules.WARNING_SECONDS && global.ColorMatchAudio) {
        global.ColorMatchAudio.playCountdownBeep();
      }
    }

    updateTimerVisuals();

    if (remainingMs <= 0) {
      finishRound();
      return;
    }

    rafId = global.requestAnimationFrame(tick);
  }

  function startTimerLoop() {
    cancelLoop();
    lastFrameTs = global.performance.now();
    rafId = global.requestAnimationFrame(tick);
  }

  function startRound(nextModeId) {
    const cfg = global.ColorMatchConfig ? global.ColorMatchConfig.getMode(nextModeId) : null;
    modeId = cfg ? cfg.id : (nextModeId === 'reverse' ? 'reverse' : 'classic');
    reverseEnabled = cfg ? Boolean(cfg.reverseEnabled) : (modeId === 'reverse');

    cancelLoop();
    clearFlashTimers();
    activePointer = null;
    resetCardDragVisual();

    const rules = getRules();
    phase = 'ready';
    phaseBeforePause = 'ready';
    score = 0;
    streak = 0;
    maxStreak = 0;
    answers = 0;
    correctCount = 0;
    reversed = false;
    remainingMs = rules.ROUND_DURATION_SEC * 1000;
    displayedSec = -1;
    lastBeepSec = rules.ROUND_DURATION_SEC;

    bestAtStart = global.ColorMatchStorage
      ? global.ColorMatchStorage.getModeStats(modeId).bestScore
      : 0;

    const card = $('prompt-card');
    if (card) card.classList.remove('good', 'bad');

    const subEl = $('prompt-sub');
    if (subEl) {
      subEl.textContent = 'Make your first move to start the 40s clock';
      subEl.classList.remove('is-good', 'is-bad');
    }

    updateHud(1);
    updateTimerVisuals();
    nextPrompt(false);

    if (global.ColorMatchAudio) {
      global.ColorMatchAudio.unlock();
    }
  }

  function submitAnswer(choice) {
    if (!isPlaying()) return false;

    const rules = getRules();

    if (phase === 'ready') {
      phase = 'running';
      startTimerLoop();
    }

    answers += 1;
    flashButton(Boolean(choice));

    const expected = reversed ? !isMatch : isMatch;
    const isCorrect = Boolean(choice) === expected;
    const card = $('prompt-card');
    const subEl = $('prompt-sub');

    let mult = 1;
    if (isCorrect) {
      correctCount += 1;
      streak += 1;
      maxStreak = Math.max(maxStreak, streak);
      mult = Math.min(rules.MAX_MULTIPLIER, 1 + Math.floor(streak / rules.STREAK_PER_TIER));
      const basePts = reversed ? rules.BASE_POINTS_REVERSE : rules.BASE_POINTS_NORMAL;
      const pts = basePts * mult;
      score += pts;

      if (subEl) {
        subEl.textContent = `+${pts} · streak ${streak}`;
        subEl.classList.remove('is-bad');
        subEl.classList.add('is-good');
      }
      if (card) {
        card.classList.remove('bad');
        card.classList.add('good');
      }
      if (global.ColorMatchAudio) {
        global.ColorMatchAudio.playCorrect(mult, reversed);
      }
    } else {
      streak = 0;
      score = Math.max(0, score - rules.PENALTY_WRONG);
      if (subEl) {
        subEl.textContent = 'Wrong! −5';
        subEl.classList.remove('is-good');
        subEl.classList.add('is-bad');
      }
      if (card) {
        card.classList.remove('good');
        card.classList.add('bad');
      }
      if (global.ColorMatchAudio) {
        global.ColorMatchAudio.playWrong();
      }
    }

    if (flashCardTimer !== null) {
      global.clearTimeout(flashCardTimer);
    }
    flashCardTimer = global.setTimeout(() => {
      if (card) card.classList.remove('good', 'bad');
      flashCardTimer = null;
    }, 190);

    updateHud(mult);
    nextPrompt(true);
    return true;
  }

  function pause() {
    if (!isPlaying()) return false;
    phaseBeforePause = phase;
    phase = 'paused';
    cancelLoop();
    activePointer = null;
    resetCardDragVisual();

    const wordEl = $('prompt-word');
    if (wordEl) wordEl.classList.add('is-obscured');

    const timePill = $('hud-time-pill');
    if (timePill) timePill.classList.remove('is-urgent');
    return true;
  }

  function resume() {
    if (phase !== 'paused') return false;
    phase = phaseBeforePause;

    const wordEl = $('prompt-word');
    if (wordEl) wordEl.classList.remove('is-obscured');

    updateTimerVisuals();
    if (phase === 'running') {
      startTimerLoop();
    }
    return true;
  }

  function stop() {
    cancelLoop();
    clearFlashTimers();
    activePointer = null;
    resetCardDragVisual();
    phase = 'idle';

    const wordEl = $('prompt-word');
    if (wordEl) wordEl.classList.remove('is-obscured');

    const timePill = $('hud-time-pill');
    if (timePill) timePill.classList.remove('is-urgent');
  }

  function onCardPointerDown(ev) {
    if (!isPlaying()) return;
    if (ev.target && ev.target.closest('button')) return;
    if (ev.button !== 0 && ev.button !== 2) return;

    activePointer = {
      id: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      button: ev.button,
      type: ev.pointerType || 'mouse'
    };
  }

  function onWindowPointerMove(ev) {
    if (!activePointer || ev.pointerId !== activePointer.id) return;
    if (!isPlaying()) return;

    const dx = ev.clientX - activePointer.startX;
    const card = $('prompt-card');
    if (!card) return;

    if (Math.abs(dx) > 10) {
      const clamped = Math.max(-DRAG_MAX_OFFSET_PX, Math.min(DRAG_MAX_OFFSET_PX, dx * 0.35));
      card.style.transform = `translateX(${clamped}px) rotate(${(clamped * 0.06).toFixed(2)}deg)`;
      card.classList.toggle('drag-right', dx >= 18);
      card.classList.toggle('drag-left', dx <= -18);
    }
  }

  function onWindowPointerUp(ev) {
    if (!activePointer || ev.pointerId !== activePointer.id) return;
    const ptr = activePointer;
    activePointer = null;
    resetCardDragVisual();

    if (!isPlaying()) return;

    const dx = ev.clientX - ptr.startX;
    const dy = ev.clientY - ptr.startY;

    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
      submitAnswer(dx > 0);
      return;
    }

    if ((ptr.type === 'mouse' || ptr.type === '') && Math.abs(dy) < SWIPE_THRESHOLD_PX) {
      if (ptr.button === 0) {
        submitAnswer(true);
      } else if (ptr.button === 2) {
        submitAnswer(false);
      }
    }
  }

  function onWindowPointerCancel(ev) {
    if (!activePointer || ev.pointerId !== activePointer.id) return;
    activePointer = null;
    resetCardDragVisual();
  }

  function init(options) {
    onGameOverCallback = options && options.onGameOver ? options.onGameOver : null;
    if (initialized) return;
    initialized = true;

    const noBtn = $('btn-no');
    const yesBtn = $('btn-yes');
    const card = $('prompt-card');
    const stage = $('game-stage');

    if (noBtn) {
      noBtn.addEventListener('click', () => {
        submitAnswer(false);
      });
    }
    if (yesBtn) {
      yesBtn.addEventListener('click', () => {
        submitAnswer(true);
      });
    }

    if (card) {
      card.addEventListener('pointerdown', onCardPointerDown);
      card.addEventListener('contextmenu', (ev) => {
        if (isPlaying()) ev.preventDefault();
      });
    }

    if (stage) {
      stage.addEventListener('contextmenu', (ev) => {
        if (isPlaying()) ev.preventDefault();
      });
    }

    global.addEventListener('pointermove', onWindowPointerMove);
    global.addEventListener('pointerup', onWindowPointerUp);
    global.addEventListener('pointercancel', onWindowPointerCancel);
  }

  global.ColorMatchGame = {
    init,
    startRound,
    submitAnswer,
    pause,
    resume,
    stop,
    isPlaying,
    isPaused,
    getModeId
  };
})(window);
