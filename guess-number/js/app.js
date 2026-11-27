(function (global) {
  'use strict';

  /**
   * Main application controller for Guess the Number:
   * builds the 1–100 interactive board & range bar, binds zero-trap global
   * keyboard/mouse-wheel/click controls, and drives HUD, Pause, and End modals.
   */
  const END_KEY_GUARD_MS = 350;

  let entryBuffer = '';
  let isAutofilled = false;
  let endOverlayTimer = null;
  let endOverlayOpenedAt = 0;

  const tileNodes = [];
  const rangeSegNodes = [];

  function $(id) {
    return global.document.getElementById(id);
  }

  function engine() {
    return global.GuessNumberEngine;
  }

  function audio() {
    return global.GuessNumberAudio;
  }

  function storage() {
    return global.GuessNumberStorage;
  }

  function screens() {
    return global.GuessNumberScreens;
  }

  function clearPendingEndTimer() {
    if (endOverlayTimer) {
      global.clearTimeout(endOverlayTimer);
      endOverlayTimer = null;
    }
  }

  function syncEntryDisplay() {
    const input = $('guessInput');
    if (!input) return;
    input.value = entryBuffer;
    input.classList.toggle('is-autofilled', isAutofilled && entryBuffer !== '');
  }

  function setEntry(value, autofilled) {
    entryBuffer = String(value == null ? '' : value);
    isAutofilled = Boolean(autofilled);
    syncEntryDisplay();
  }

  function shakeEntry() {
    const box = $('guess-entry-box');
    const input = $('guessInput');
    const target = input || box;
    if (!target) return;
    target.classList.remove('is-shaking');
    void target.offsetWidth;
    target.classList.add('is-shaking');
  }

  function appendDigit(digit) {
    const max = global.GuessNumberConfig.RANGE_MAX;

    if (isAutofilled) {
      if (digit === '0') {
        setEntry('', false);
        if (audio()) audio().bad();
        return;
      }
      setEntry(digit, false);
      if (audio()) audio().key();
      return;
    }

    if (entryBuffer === '' && digit === '0') {
      if (audio()) audio().bad();
      return;
    }

    const candidate = entryBuffer + digit;
    const num = Number(candidate);
    if (num > max) {
      shakeEntry();
      if (audio()) audio().bad();
      return;
    }

    setEntry(candidate, false);
    if (audio()) audio().key();
  }

  function deleteDigit() {
    if (!entryBuffer) return;
    setEntry(entryBuffer.slice(0, -1), false);
    if (audio()) audio().step();
  }

  function stepGuess(delta) {
    const snap = engine().getSnapshot();
    if (snap.gameOver || snap.paused) return;
    const nextVal = engine().stepValue(entryBuffer, delta);
    setEntry(nextVal, true);
    if (audio()) audio().step();
  }

  function jumpToMidpoint() {
    const snap = engine().getSnapshot();
    if (snap.gameOver || snap.paused) return;
    const mid = engine().getMidpoint();
    setEntry(mid, true);
    if (audio()) audio().step();
  }

  function buildBoardAndRangeBar() {
    const grid = $('number-grid');
    const track = $('range-track');
    const min = global.GuessNumberConfig.RANGE_MIN;
    const max = global.GuessNumberConfig.RANGE_MAX;

    if (grid && tileNodes.length === 0) {
      const frag = global.document.createDocumentFragment();
      for (let n = min; n <= max; n += 1) {
        const btn = global.document.createElement('button');
        btn.type = 'button';
        btn.className = 'tile-btn';
        btn.textContent = String(n);
        btn.dataset.num = String(n);
        btn.setAttribute('aria-label', `Guess ${n}`);
        tileNodes[n] = btn;
        frag.appendChild(btn);
      }
      grid.appendChild(frag);

      grid.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest('.tile-btn');
        if (!btn || btn.disabled) return;
        const num = Number(btn.dataset.num);
        if (!Number.isFinite(num)) return;
        submitValue(num);
      });
    }

    if (track && rangeSegNodes.length === 0) {
      const frag = global.document.createDocumentFragment();
      for (let n = min; n <= max; n += 1) {
        const seg = global.document.createElement('span');
        seg.className = 'range-seg';
        seg.title = String(n);
        seg.dataset.num = String(n);
        rangeSegNodes[n] = seg;
        frag.appendChild(seg);
      }
      track.appendChild(frag);

      // Clicking a live segment of the range strip submits that number
      track.addEventListener('click', (ev) => {
        const seg = ev.target && ev.target.closest ? ev.target.closest('.range-seg') : null;
        if (!seg || !seg.dataset.num) return;
        const num = Number(seg.dataset.num);
        const snap = engine().getSnapshot();
        if (snap.gameOver || snap.paused) return;
        if (engine().getGuessEntry(num) || engine().isNumberEliminated(num)) return;
        setEntry(String(num), false);
        submitValue(num);
      });
    }
  }

  function createChipElement(entry) {
    const chip = global.document.createElement('span');
    chip.className = `chip ${entry.tier.id}`;

    let dirGlyph = '';
    if (entry.dir === 'higher') dirGlyph = ' ▲';
    else if (entry.dir === 'lower') dirGlyph = ' ▼';
    else if (entry.dir === 'exact') dirGlyph = ' ★';

    const snap = engine().getSnapshot();
    const showArrow = snap.modeCfg.showDirection || entry.dir === 'exact';
    chip.innerHTML = `${entry.value}<small>${entry.tier.label}${showArrow ? dirGlyph : ''}</small>`;
    return chip;
  }

  function renderBoardAndRange(snap) {
    const min = global.GuessNumberConfig.RANGE_MIN;
    const max = global.GuessNumberConfig.RANGE_MAX;
    const mid = snap.gameOver ? -1 : engine().getMidpoint();

    for (let n = min; n <= max; n += 1) {
      const tile = tileNodes[n];
      const seg = rangeSegNodes[n];
      const guessEntry = engine().getGuessEntry(n);
      const isEliminated = engine().isNumberEliminated(n);
      const inBucket = engine().isNumberInScanBucket(n);

      if (tile) {
        tile.className = 'tile-btn';
        if (guessEntry) {
          tile.classList.add('is-guessed', `tier-${guessEntry.tier.id}`);
          tile.disabled = true;
        } else if (isEliminated) {
          tile.classList.add('is-eliminated');
          tile.disabled = true;
        } else {
          if (inBucket) tile.classList.add('is-scan-bucket');
          if (n === mid) tile.classList.add('is-midpoint');
          tile.disabled = snap.gameOver;
        }
      }

      if (seg) {
        seg.className = 'range-seg';
        if (guessEntry) {
          seg.classList.add(guessEntry.distance === 0 ? 'is-exact' : 'is-guessed');
        } else if (isEliminated) {
          seg.classList.add('is-eliminated');
        } else if (inBucket) {
          seg.classList.add('is-scan-bucket');
        }
      }
    }
  }

  function renderHud(snap) {
    const modeTag = $('hud-mode-tag');
    const triesWrap = $('hud-tries-wrap');
    const triesEl = $('hud-tries');
    const bestEl = $('hud-best');
    const rangeEl = $('hud-range');
    const rangeSpanEl = $('range-bar-span');

    if (modeTag) {
      modeTag.textContent = snap.modeCfg.shortName;
      modeTag.classList.toggle('is-blind', snap.mode === 'blind');
    }

    if (triesEl) {
      triesEl.textContent = `${snap.triesLeft} / ${snap.maxTries}`;
    }
    if (triesWrap) {
      triesWrap.classList.toggle('is-low', snap.triesLeft <= 3 && !snap.gameOver);
    }

    if (bestEl && storage()) {
      const best = storage().getBest(snap.mode);
      bestEl.textContent = best ? String(best) : '—';
    }

    const rangeLabel = snap.scanBucket
      ? `${snap.scanBucket.min}–${snap.scanBucket.max}`
      : `${snap.validMin}–${snap.validMax}`;

    if (rangeEl) {
      rangeEl.textContent = rangeLabel;
    }

    if (rangeSpanEl) {
      rangeSpanEl.classList.toggle('is-blind', snap.mode === 'blind');
      if (snap.scanBucket) {
        rangeSpanEl.textContent = `SCAN BUCKET: ${snap.scanBucket.min} – ${snap.scanBucket.max}`;
      } else if (snap.mode === 'blind') {
        rangeSpanEl.textContent = `SEARCH SPAN: ${snap.validMin} – ${snap.validMax} (NO ARROWS)`;
      } else {
        rangeSpanEl.textContent = `ACTIVE RANGE: ${snap.validMin} – ${snap.validMax}`;
      }
    }
  }

  function renderScanner(snap) {
    const scannerRow = $('scanner-row');
    const scanBtn = $('scanBtn');
    const scanStatus = $('scanner-status');

    if (!scannerRow) return;
    const isBlind = snap.modeCfg.hasScanner;
    scannerRow.classList.toggle('is-visible', isBlind);
    if (!isBlind) return;

    if (scanBtn) {
      scanBtn.disabled = snap.gameOver || snap.scannerUsed || snap.guesses.length === 0;
      scanBtn.textContent = snap.scannerUsed ? 'SCAN USED' : 'SCAN [H]';
    }

    if (scanStatus) {
      scanStatus.classList.toggle('is-locked', Boolean(snap.scanBucket));
      if (snap.scanBucket) {
        scanStatus.textContent = `SCAN LOCKED: TARGET IN ${snap.scanBucket.min}–${snap.scanBucket.max}`;
      } else if (snap.guesses.length === 0) {
        scanStatus.textContent = '1-USE SCANNER · MAKE 1 GUESS FIRST';
      } else {
        scanStatus.textContent = 'SCANNER ARMED · PRESS [H] FOR 20-NUM ZONE';
      }
    }
  }

  function renderFeedback(snap, lastEntry) {
    const hintMain = $('hint-main');
    const hintSub = $('hint-sub');
    const tierBadge = $('tier-badge');
    const tempFill = $('tempbar-fill');
    const tempTrack = tempFill ? tempFill.parentElement : null;
    const tempPct = $('temp-pct');
    const historyEl = $('history-chips');

    if (!lastEntry) {
      if (hintMain) {
        hintMain.textContent = snap.mode === 'blind'
          ? 'Blind Search active — track relative warmth.'
          : 'Make your first guess between 1 and 100!';
      }
      if (hintSub) {
        hintSub.classList.toggle('is-blind', snap.mode === 'blind');
        hintSub.innerHTML = snap.mode === 'blind'
          ? 'No higher/lower arrows. Compare <strong>warmer / colder</strong> shifts or deploy your <strong>1-use scanner</strong>.'
          : 'Click any tile below, or type <strong>0–9</strong> and press <strong>Enter</strong> (<strong>Space</strong> = midpoint).';
      }
      if (tierBadge) {
        tierBadge.className = 'tier-badge';
        tierBadge.textContent = 'READY';
      }
      if (tempFill) tempFill.style.width = '0%';
      if (tempTrack) tempTrack.setAttribute('aria-valuenow', '0');
      if (tempPct) tempPct.textContent = '0%';
    } else {
      const { tier, trendText, dir } = lastEntry;

      if (tierBadge) {
        tierBadge.className = `tier-badge tier-${tier.id}`;
        tierBadge.textContent = tier.label.toUpperCase();
      }
      if (tempFill) tempFill.style.width = `${tier.temp}%`;
      if (tempTrack) tempTrack.setAttribute('aria-valuenow', String(tier.temp));
      if (tempPct) tempPct.textContent = `${tier.temp}%`;

      if (snap.gameOver && snap.won) {
        const count = snap.guesses.length;
        if (hintMain) hintMain.textContent = `Exact! Target ${snap.target} locked in ${count} ${count === 1 ? 'guess' : 'guesses'}.`;
        if (hintSub) {
          hintSub.classList.remove('is-blind');
          hintSub.innerHTML = snap.isNewBest
            ? '<strong>NEW BEST RECORD!</strong> Precision thermal strike.'
            : 'Signal neutralized within allocation.';
        }
      } else if (snap.gameOver && !snap.won) {
        if (hintMain) hintMain.textContent = `Out of guesses! The secret number was ${snap.target}.`;
        if (hintSub) {
          hintSub.classList.remove('is-blind');
          hintSub.innerHTML = 'Press <strong>Enter</strong> or <strong>R</strong> to launch a fresh round.';
        }
      } else {
        if (hintMain) hintMain.textContent = `${tier.label}${trendText}!`;
        if (hintSub) {
          hintSub.classList.toggle('is-blind', snap.mode === 'blind');
          const triesStr = `${snap.triesLeft} ${snap.triesLeft === 1 ? 'guess' : 'guesses'} left`;
          if (snap.modeCfg.showDirection) {
            const dirLabel = dir === 'higher' ? 'GO HIGHER ▲' : 'GO LOWER ▼';
            hintSub.innerHTML = `<strong>${dirLabel}</strong> &mdash; ${triesStr}.`;
          } else {
            hintSub.innerHTML = `<strong>DIRECTION HIDDEN</strong> &mdash; ${triesStr}.`;
          }
        }
      }
    }

    if (historyEl) {
      historyEl.innerHTML = '';
      if (snap.guesses.length === 0) {
        const empty = global.document.createElement('span');
        empty.className = 'history-empty';
        empty.textContent = 'No guesses logged yet — 10 tries available.';
        historyEl.appendChild(empty);
      } else {
        snap.guesses.forEach((entry) => {
          historyEl.appendChild(createChipElement(entry));
        });
      }
    }
  }

  function renderAll(snap) {
    const lastEntry = snap.guesses.length > 0 ? snap.guesses[snap.guesses.length - 1] : null;
    renderHud(snap);
    renderScanner(snap);
    renderFeedback(snap, lastEntry);
    renderBoardAndRange(snap);

    const input = $('guessInput');
    const guessBtn = $('guessBtn');
    const midBtn = $('midBtn');
    if (input) input.disabled = snap.gameOver;
    if (guessBtn) guessBtn.disabled = snap.gameOver;
    if (midBtn) midBtn.disabled = snap.gameOver;
  }

  function openEndModal(snap) {
    const endScreen = $('screen-end');
    const endImg = $('end-banner-img');
    const endKicker = $('end-kicker');
    const endTitle = $('end-title');
    const endSubtitle = $('end-subtitle');
    const newBestPill = $('end-new-best');
    const endTarget = $('end-target');
    const endGuesses = $('end-guesses');
    const endBest = $('end-best');
    const endTrail = $('end-trail');

    if (endScreen) {
      endScreen.classList.toggle('is-victory', snap.won);
      endScreen.classList.toggle('is-defeat', !snap.won);
    }

    if (endImg) {
      endImg.src = snap.won ? 'assets/ui/victory.svg' : 'assets/ui/defeat.svg';
      endImg.alt = snap.won ? 'Victory Crest' : 'Out of Guesses Crest';
    }

    if (endKicker) {
      endKicker.className = 'modal-kicker';
      if (snap.won) {
        endKicker.classList.add(snap.mode === 'blind' ? 'kicker-amber' : 'kicker-emerald');
        endKicker.textContent = `${snap.modeCfg.shortName} · TARGET ACQUIRED`;
      } else {
        endKicker.classList.add('kicker-danger');
        endKicker.textContent = `${snap.modeCfg.shortName} · SIGNAL LOST`;
      }
    }

    if (endTitle) {
      endTitle.textContent = snap.won ? 'YOU GOT IT!' : 'OUT OF GUESSES';
    }

    if (endSubtitle) {
      const count = snap.guesses.length;
      endSubtitle.textContent = snap.won
        ? `Pinpointed ${snap.target} in ${count} ${count === 1 ? 'guess' : 'guesses'}.`
        : `Better luck next round — the target was ${snap.target}.`;
    }

    if (newBestPill) {
      newBestPill.classList.toggle('hidden', !(snap.won && snap.isNewBest));
    }

    if (endTarget) endTarget.textContent = String(snap.target);
    if (endGuesses) endGuesses.textContent = `${snap.guesses.length} / ${snap.maxTries}`;
    if (endBest && storage()) {
      const best = storage().getBest(snap.mode);
      endBest.textContent = best ? `${best}` : '—';
    }

    if (endTrail) {
      endTrail.innerHTML = '';
      snap.guesses.forEach((entry) => {
        endTrail.appendChild(createChipElement(entry));
      });
    }

    endOverlayOpenedAt = Date.now();
    if (screens()) screens().openModal('end');
  }

  function submitValue(rawVal) {
    const result = engine().submitGuess(rawVal);

    if (!result.ok) {
      if (result.reason === 'invalid' || result.reason === 'duplicate') {
        const hintMain = $('hint-main');
        if (hintMain) hintMain.textContent = result.message;
        shakeEntry();
        if (audio()) audio().bad();
        if (result.reason === 'duplicate') {
          setEntry('', false);
        }
      }
      return;
    }

    setEntry('', false);
    const { entry, state: snap } = result;

    if (snap.gameOver) {
      if (snap.won) {
        let isNewBest = false;
        if (storage()) {
          const outcome = storage().submitWin(snap.mode, snap.guesses.length);
          isNewBest = outcome.isNewBest;
        }
        engine().setWinRecordFlag(isNewBest);
        const updatedSnap = engine().getSnapshot();
        renderAll(updatedSnap);
        if (audio()) audio().win(isNewBest);
        clearPendingEndTimer();
        endOverlayTimer = global.setTimeout(() => {
          endOverlayTimer = null;
          openEndModal(updatedSnap);
        }, 320);
      } else {
        if (storage()) storage().recordLoss(snap.mode);
        renderAll(snap);
        if (audio()) audio().lose();
        clearPendingEndTimer();
        endOverlayTimer = global.setTimeout(() => {
          endOverlayTimer = null;
          openEndModal(snap);
        }, 320);
      }
    } else {
      if (audio()) audio().guessTemp(entry.tier.temp);
      renderAll(snap);
    }
  }

  function submitCurrentGuess() {
    submitValue(entryBuffer);
  }

  function triggerScanner() {
    const result = engine().activateScanner();
    if (!result.ok) {
      if (result.reason === 'need_guess' || result.reason === 'used') {
        if (audio()) audio().bad();
        if (screens()) screens().showToast(result.message);
      }
      return;
    }

    if (audio()) audio().sonar();
    renderAll(result.state);
    if (screens()) {
      screens().showToast(`SCAN LOCKED: ${result.scanBucket.min}–${result.scanBucket.max}`);
    }
  }

  function startModeRound(modeId) {
    clearPendingEndTimer();
    const snap = engine().startRound(modeId);
    setEntry('', false);
    if (screens()) screens().show('playing');
    if (global.GuessNumberHomeUI) global.GuessNumberHomeUI.syncMuteUI();
    renderAll(snap);
  }

  function restartRound() {
    const snap = engine().getSnapshot();
    startModeRound(snap.mode);
    if (audio()) audio().tap();
  }

  function pauseGame() {
    const current = screens() ? screens().getCurrent() : 'home';
    if (current !== 'playing') return;
    if (engine().getSnapshot().gameOver) return;
    engine().setPaused(true);
    if (screens()) screens().openModal('pause');
    if (audio()) audio().tap();
  }

  function resumeGame() {
    const current = screens() ? screens().getCurrent() : 'home';
    if (current !== 'pause') return;
    engine().setPaused(false);
    if (screens()) screens().closeModal();
    if (audio()) audio().tap();
  }

  function goHome() {
    clearPendingEndTimer();
    engine().setPaused(false);
    if (global.GuessNumberHomeUI) global.GuessNumberHomeUI.refresh();
    if (screens()) screens().show('home');
    if (audio()) audio().tap();
  }

  function toggleMute() {
    if (storage()) storage().toggleMuted();
    if (global.GuessNumberHomeUI) global.GuessNumberHomeUI.syncMuteUI();
    const muted = storage() ? storage().isMuted() : false;
    if (!muted && audio()) audio().tap();
    if (screens()) screens().showToast(muted ? 'SOUND MUTED' : 'SOUND ENABLED', 1400);
  }

  function bindGlobalAutoBlur() {
    global.document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (btn && typeof btn.blur === 'function') {
        btn.blur();
      }
    });
    // Keyboard focus (Tab) on UI controls is dropped immediately so Enter/Space/arrows
    // are handled only by the global game keys.
    global.document.addEventListener('focusin', (ev) => {
      const el = ev.target;
      if (el && el.id !== 'guessInput' && el.matches && el.matches('button, select')) {
        el.blur();
      }
    });
  }

  function bindUiControls() {
    const guessBtn = $('guessBtn');
    const stepDownBtn = $('btn-step-down');
    const stepUpBtn = $('btn-step-up');
    const midBtn = $('midBtn');
    const scanBtn = $('scanBtn');
    const entryBox = $('guess-entry-box');
    const input = $('guessInput');

    if (guessBtn) guessBtn.addEventListener('click', submitCurrentGuess);
    if (stepDownBtn) stepDownBtn.addEventListener('click', () => stepGuess(-1));
    if (stepUpBtn) stepUpBtn.addEventListener('click', () => stepGuess(1));
    if (midBtn) midBtn.addEventListener('click', jumpToMidpoint);
    if (scanBtn) scanBtn.addEventListener('click', triggerScanner);

    // Mouse wheel over guess box steps ±1
    if (entryBox) {
      entryBox.addEventListener('wheel', (ev) => {
        if (!screens() || screens().getCurrent() !== 'playing') return;
        if (engine().getSnapshot().gameOver) return;
        if (ev.deltaY === 0) return;
        ev.preventDefault();
        stepGuess(ev.deltaY < 0 ? 1 : -1);
      }, { passive: false });
    }

    // Soft-keyboard fallback on mobile touch devices
    if (input) {
      input.addEventListener('input', () => {
        const cleaned = input.value.replace(/\D/g, '').replace(/^0+/, '');
        if (cleaned === '') {
          setEntry('', false);
          return;
        }
        const num = Number(cleaned);
        if (num > global.GuessNumberConfig.RANGE_MAX) {
          setEntry(entryBuffer, false);
          shakeEntry();
          if (audio()) audio().bad();
          return;
        }
        setEntry(cleaned, false);
      });
    }

    // HUD buttons
    const hudMuteBtn = $('btn-hud-mute');
    const hudRestartBtn = $('btn-hud-restart');
    const hudPauseBtn = $('btn-hud-pause');
    const hudHomeBtn = $('btn-hud-home');

    if (hudMuteBtn) hudMuteBtn.addEventListener('click', toggleMute);
    if (hudRestartBtn) hudRestartBtn.addEventListener('click', restartRound);
    if (hudPauseBtn) hudPauseBtn.addEventListener('click', pauseGame);
    if (hudHomeBtn) hudHomeBtn.addEventListener('click', goHome);

    // Pause buttons
    const resumeBtn = $('btn-resume');
    const pauseRestartBtn = $('btn-pause-restart');
    const pauseHomeBtn = $('btn-pause-home');

    if (resumeBtn) resumeBtn.addEventListener('click', resumeGame);
    if (pauseRestartBtn) pauseRestartBtn.addEventListener('click', restartRound);
    if (pauseHomeBtn) pauseHomeBtn.addEventListener('click', goHome);

    // End overlay buttons
    const endAgainBtn = $('btn-end-again');
    const endHomeBtn = $('btn-end-home');

    if (endAgainBtn) endAgainBtn.addEventListener('click', restartRound);
    if (endHomeBtn) endHomeBtn.addEventListener('click', goHome);
  }

  function handleHomeKey(ev) {
    const home = global.GuessNumberHomeUI;
    if (!home) return;

    if (ev.key === '1') {
      ev.preventDefault();
      home.selectMode('classic');
    } else if (ev.key === '2') {
      ev.preventDefault();
      home.selectMode('blind');
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      home.toggleMode();
    } else if ((ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') && !ev.repeat) {
      if (ev.target && ev.target.id === 'btn-home-mute') return;
      ev.preventDefault();
      home.startSelected();
    } else if (ev.key === 'm' || ev.key === 'M') {
      ev.preventDefault();
      toggleMute();
    }
  }

  function handlePlayingKey(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

    if (ev.key >= '0' && ev.key <= '9') {
      ev.preventDefault();
      appendDigit(ev.key);
      return;
    }

    if (ev.key === 'Backspace') {
      ev.preventDefault();
      deleteDigit();
      return;
    }

    if (ev.key === 'ArrowUp' && ev.shiftKey) {
      ev.preventDefault();
      jumpToMidpoint();
      return;
    }

    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      stepGuess(1);
      return;
    }

    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      stepGuess(-1);
      return;
    }

    if (ev.key === ' ' || ev.code === 'Space') {
      ev.preventDefault();
      jumpToMidpoint();
      return;
    }

    if (ev.key === 'Enter' && !ev.repeat) {
      ev.preventDefault();
      if (!engine().getSnapshot().gameOver) {
        submitCurrentGuess();
      }
      return;
    }

    if (ev.key === 'h' || ev.key === 'H') {
      ev.preventDefault();
      triggerScanner();
      return;
    }

    if (ev.key === 'r' || ev.key === 'R') {
      ev.preventDefault();
      restartRound();
      return;
    }

    if (ev.key === 'm' || ev.key === 'M') {
      ev.preventDefault();
      toggleMute();
      return;
    }

    if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
      ev.preventDefault();
      pauseGame();
      return;
    }

    // Prevent non-numeric characters from appearing if guessInput was focused
    if (global.document.activeElement === $('guessInput') && ev.key.length === 1) {
      ev.preventDefault();
    }
  }

  function handlePauseKey(ev) {
    if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
      ev.preventDefault();
      resumeGame();
    } else if (ev.key === 'r' || ev.key === 'R') {
      ev.preventDefault();
      restartRound();
    } else if (ev.key === 'm' || ev.key === 'M') {
      ev.preventDefault();
      toggleMute();
    }
  }

  function handleEndKey(ev) {
    if (ev.key === 'm' || ev.key === 'M') {
      ev.preventDefault();
      toggleMute();
      return;
    }
    if (ev.key === 'r' || ev.key === 'R') {
      ev.preventDefault();
      restartRound();
      return;
    }
    if (ev.key === 'Escape') {
      ev.preventDefault();
      goHome();
      return;
    }
    if ((ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') && !ev.repeat) {
      ev.preventDefault();
      if (Date.now() - endOverlayOpenedAt >= END_KEY_GUARD_MS) {
        restartRound();
      }
    }
  }

  function bindKeyboardShortcuts() {
    global.addEventListener('keydown', (ev) => {
      const current = screens() ? screens().getCurrent() : 'home';
      if (current === 'home') {
        handleHomeKey(ev);
      } else if (current === 'playing') {
        handlePlayingKey(ev);
      } else if (current === 'pause') {
        handlePauseKey(ev);
      } else if (current === 'end') {
        handleEndKey(ev);
      }
    });
  }

  function bootstrap() {
    buildBoardAndRangeBar();
    bindGlobalAutoBlur();
    bindUiControls();
    bindKeyboardShortcuts();

    if (global.GuessNumberHomeUI) {
      global.GuessNumberHomeUI.init({
        onStartMode: startModeRound
      });
    }

    if (screens()) {
      screens().show('home');
    }
  }

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
