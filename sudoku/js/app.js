(function (global) {
  'use strict';

  const cfg = global.SudokuConfig;
  const storage = global.SudokuStorage;
  const audio = global.SudokuAudio;
  const engine = global.SudokuEngine;
  const screens = global.SudokuScreens;
  const homeUI = global.SudokuHomeUI;

  const game = new engine.SudokuGame();
  const cells = [];
  const padButtons = [];

  let timerHandle = null;
  let failModalHandle = null;
  let msgText = 'Select a cell or lock a digit';
  let msgTone = '';

  function $(id) {
    return global.document.getElementById(id);
  }

  function clearPendingFailModal() {
    if (failModalHandle) {
      global.clearTimeout(failModalHandle);
      failModalHandle = null;
    }
  }

  function setStatusMsg(text, tone) {
    msgText = text || '';
    msgTone = tone || '';
    const msgEl = $('game-msg');
    if (msgEl) {
      msgEl.textContent = msgText;
      msgEl.className = 'status-msg' + (msgTone ? ' ' + msgTone : '');
    }
  }

  function flashCells(indices, clsName) {
    const classToApply = clsName || 'flash';
    indices.forEach((idx) => {
      const cell = cells[idx];
      if (!cell) return;
      cell.classList.remove('flash', 'hint');
      void cell.offsetWidth;
      cell.classList.add(classToApply);
    });
  }

  function buildBoardDOM() {
    const boardEl = $('board');
    if (!boardEl) return;
    boardEl.innerHTML = '';
    cells.length = 0;

    for (let i = 0; i < 81; i++) {
      const cell = global.document.createElement('div');
      cell.className = 'cell';
      const r = engine.rowOf(i);
      const c = engine.colOf(i);
      if (c % 3 === 2) cell.classList.add('c3');
      if (c === 8) cell.classList.add('c8');
      if (r % 3 === 2) cell.classList.add('r3');
      if (r === 8) cell.classList.add('r8');

      const valEl = global.document.createElement('span');
      valEl.className = 'v';
      cell.appendChild(valEl);

      const notesEl = global.document.createElement('div');
      notesEl.className = 'notes';
      for (let k = 0; k < 9; k++) {
        notesEl.appendChild(global.document.createElement('span'));
      }
      cell.appendChild(notesEl);

      cell.addEventListener('click', () => {
        const res = game.clickCell(i);
        handleResult(res);
      });

      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const res = game.rightClickCell(i);
        handleResult(res);
      });

      boardEl.appendChild(cell);
      cells.push(cell);
    }
  }

  function buildPadDOM() {
    const padEl = $('pad');
    if (!padEl) return;
    padEl.innerHTML = '';
    padButtons.length = 0;

    for (let d = 1; d <= 9; d++) {
      const btn = global.document.createElement('button');
      btn.type = 'button';
      btn.className = 'pad-btn';
      btn.setAttribute('aria-label', `Digit ${d}`);

      const digitSpan = global.document.createElement('span');
      digitSpan.className = 'pad-digit';
      digitSpan.textContent = String(d);

      const leftSpan = global.document.createElement('span');
      leftSpan.className = 'pad-left';
      leftSpan.textContent = '9';

      btn.appendChild(digitSpan);
      btn.appendChild(leftSpan);

      btn.addEventListener('click', (e) => {
        btn.blur();
        if (e.detail > 1) return;
        const res = game.clickPadDigit(d);
        handleResult(res);
      });

      btn.addEventListener('dblclick', (e) => {
        e.preventDefault();
        btn.blur();
        const res = game.dblClickPadDigit(d);
        handleResult(res);
      });

      padEl.appendChild(btn);
      padButtons.push(btn);
    }
  }

  function renderBoard() {
    const sel = game.selected;
    const selVal = sel >= 0 ? game.board[sel] : 0;
    const highlightDigit = selVal > 0 ? selVal : game.lockedDigit;
    const sr = sel >= 0 ? engine.rowOf(sel) : -1;
    const sc = sel >= 0 ? engine.colOf(sel) : -1;
    const sb = sel >= 0 ? engine.boxOf(sel) : -1;

    for (let i = 0; i < 81; i++) {
      const cell = cells[i];
      if (!cell) continue;
      const v = game.board[i];
      const isGiven = game.givens.has(i);

      cell.classList.toggle('given', isGiven);
      cell.classList.toggle('sel', i === sel);
      cell.classList.toggle(
        'related',
        sel >= 0 &&
          i !== sel &&
          (engine.rowOf(i) === sr || engine.colOf(i) === sc || engine.boxOf(i) === sb)
      );
      cell.classList.toggle('same', highlightDigit > 0 && v === highlightDigit && i !== sel);
      cell.classList.toggle('conflict', !isGiven && v !== 0 && game.isPeerConflict(i));

      cell.querySelector('.v').textContent = v === 0 ? '' : String(v);

      const noteSet = game.notes[i];
      const noteKids = cell.querySelector('.notes').children;
      for (let k = 0; k < 9; k++) {
        const digit = k + 1;
        const hasNote = v === 0 && noteSet.has(digit);
        noteKids[k].textContent = hasNote ? String(digit) : '';
        noteKids[k].classList.toggle('is-locked-match', hasNote && highlightDigit === digit);
      }
    }
  }

  function renderControlsAndHUD() {
    const mode = game.getModeConfig();
    const isStrikes = mode.id === 'strikes';
    const digitStats = game.getDigitStats();
    const progress = game.getProgress();

    // Pad buttons
    for (let d = 1; d <= 9; d++) {
      const btn = padButtons[d - 1];
      if (!btn) continue;
      const done = digitStats.complete[d];
      const rem = digitStats.remaining[d];
      btn.classList.toggle('is-locked', game.lockedDigit === d && !done);
      btn.classList.toggle('is-complete', done);
      const leftEl = btn.querySelector('.pad-left');
      if (leftEl) {
        leftEl.textContent = done ? '✓' : String(rem);
      }
    }

    // Lock pill
    const lockBtn = $('btn-lock');
    if (lockBtn) {
      lockBtn.classList.toggle('is-locked', game.lockedDigit > 0);
      lockBtn.textContent = game.lockedDigit > 0 ? `LOCK: #${game.lockedDigit}` : 'LOCK: OFF';
    }

    // Tool row
    const undoBtn = $('btn-undo');
    if (undoBtn) {
      undoBtn.disabled = game.undoStack.length === 0 || game.status !== 'playing';
    }

    const notesBtn = $('btn-notes');
    const notesLabel = $('notes-label');
    if (notesBtn) notesBtn.classList.toggle('is-active', game.noteMode);
    if (notesLabel) notesLabel.textContent = game.noteMode ? 'NOTES: ON' : 'NOTES: OFF';

    const checkBtn = $('btn-check');
    const checkLabel = $('check-label');
    if (checkBtn && checkLabel) {
      if (isStrikes) {
        checkLabel.textContent = `AUDIT (${game.auditTokens})`;
        checkBtn.disabled = game.auditTokens <= 0 || game.status !== 'playing';
      } else {
        checkLabel.textContent = 'CHECK';
        checkBtn.disabled = game.status !== 'playing';
      }
    }

    // Top HUD
    const badgeEl = $('hud-mode-badge');
    if (badgeEl) {
      badgeEl.textContent = isStrikes ? '3 STRIKES' : 'CLASSIC';
      badgeEl.classList.toggle('is-strikes', isStrikes);
    }

    const diffSelect = $('hud-diff');
    if (diffSelect && diffSelect.value !== game.diffKey) {
      diffSelect.value = game.diffKey;
    }

    const timerEl = $('hud-timer');
    if (timerEl) timerEl.textContent = cfg.formatTime(game.seconds);

    const mistakesBox = $('hud-mistakes-box');
    const mistakesLabel = $('hud-mistakes-label');
    const mistakesVal = $('hud-mistakes');
    const pipsWrap = $('hud-strikes-pips');

    if (mistakesBox) mistakesBox.classList.toggle('is-strikes-mode', isStrikes);
    if (mistakesLabel) mistakesLabel.textContent = isStrikes ? 'STRIKES' : 'MISTAKES';
    if (mistakesVal) {
      mistakesVal.textContent = isStrikes ? `${game.mistakes}/3` : String(game.mistakes);
    }
    if (pipsWrap) {
      const pips = pipsWrap.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('is-hit', i < game.mistakes);
      }
    }

    const progressEl = $('hud-progress');
    if (progressEl) {
      progressEl.textContent = `${progress.percent}% · ${progress.emptyCount} LEFT`;
    }

    const boardShell = $('board-shell');
    if (boardShell) {
      boardShell.classList.toggle('is-paused', game.paused);
    }

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      const muted = storage.isMuted();
      hudMuteBtn.textContent = muted ? '🔇' : '🔊';
      hudMuteBtn.setAttribute('aria-label', muted ? 'Unmute Sound' : 'Mute Sound');
    }
  }

  function renderAll() {
    renderBoard();
    renderControlsAndHUD();
  }

  function openVictoryModal() {
    const mode = game.getModeConfig();
    const diff = game.getDifficultyConfig();
    const record = storage.recordWin(mode.id, diff.key, game.seconds);
    homeUI.refresh();
    audio.win(record.isNewBest);

    const kickerEl = $('victory-kicker');
    if (kickerEl) {
      kickerEl.textContent = record.isNewBest ? 'NEW BEST TIME!' : 'MATRIX COMPLETE';
      kickerEl.className = 'modal-kicker ' + (record.isNewBest ? 'kicker-record' : 'kicker-gold');
    }

    const subtitleEl = $('victory-subtitle');
    if (subtitleEl) {
      subtitleEl.textContent = `${mode.name} · ${diff.label} cleared cleanly.`;
    }

    $('victory-time').textContent = cfg.formatTime(game.seconds);
    $('victory-best').textContent = cfg.formatTime(record.bestSeconds);
    $('victory-mistakes').textContent = String(game.mistakes);
    $('victory-mode').textContent = `${mode.id === 'strikes' ? '3 STRIKES' : 'CLASSIC'} · ${diff.shortLabel.toUpperCase()}`;

    screens.openModal('victory');
  }

  function openFailModal() {
    const diff = game.getDifficultyConfig();
    const progress = game.getProgress();

    $('fail-time').textContent = cfg.formatTime(game.seconds);
    $('fail-strikes').textContent = `${game.mistakes} / 3`;
    $('fail-progress').textContent = `${progress.percent}%`;
    $('fail-diff').textContent = diff.label.toUpperCase();

    screens.openModal('fail');
  }

  function handleResult(res) {
    if (!res || res.type === 'noop') return;

    switch (res.type) {
      case 'select':
        audio.select();
        break;
      case 'lock':
        audio.tap();
        if (res.lockedDigit > 0) {
          setStatusMsg(`Digit #${res.lockedDigit} locked — click empty cells`, '');
        } else {
          setStatusMsg('Digit lock cleared', '');
        }
        break;
      case 'lockHint':
        audio.tap();
        setStatusMsg('Click a digit 1–9 (or double-click) to lock', '');
        break;
      case 'noteModeToggle':
        audio.tap();
        setStatusMsg(res.noteMode ? 'Pencil notes ON' : 'Pencil notes OFF', '');
        break;
      case 'note':
        audio.note();
        break;
      case 'erase':
        audio.erase();
        setStatusMsg('Cleared cell', '');
        break;
      case 'undo':
        audio.undo();
        setStatusMsg('Undid move', '');
        break;
      case 'emptyUndo':
        setStatusMsg('Nothing to undo', '');
        break;
      case 'noCell':
        setStatusMsg('Select an editable cell first', '');
        break;
      case 'noTokens':
        audio.checkWarn();
        setStatusMsg('No Audit tokens left', 'err');
        break;
      case 'good':
        if (res.digitDone) {
          audio.digitComplete();
          flashCells([res.index], 'hint');
          setStatusMsg(`All ${res.digit}s completed!`, 'ok');
        } else {
          audio.good();
          if (res.clearedPeersCount > 0) {
            setStatusMsg(`Placed ${res.digit} · cleared ${res.clearedPeersCount} note${res.clearedPeersCount > 1 ? 's' : ''}`, '');
          } else {
            setStatusMsg('', '');
          }
        }
        break;
      case 'wrong':
        audio.bad();
        flashCells([res.index], 'flash');
        if (game.modeId === 'strikes') {
          setStatusMsg(`Strike ${res.mistakes}/3 — ${res.remainingStrikes} left`, 'err');
        } else {
          setStatusMsg(`Incorrect entry · Mistakes: ${res.mistakes}`, 'err');
        }
        break;
      case 'check':
        cells.forEach((c) => c.classList.remove('flash', 'hint'));
        if (res.wrongIndices.length === 0) {
          audio.checkOk();
          setStatusMsg(`All correct so far — ${res.emptyCount} to go`, 'ok');
        } else {
          audio.checkWarn();
          flashCells(res.wrongIndices, 'flash');
          setStatusMsg(`${res.wrongIndices.length} incorrect, ${res.emptyCount} empty`, 'err');
        }
        break;
      case 'win':
        setStatusMsg('Matrix solved!', 'ok');
        renderAll();
        openVictoryModal();
        return;
      case 'lose':
        audio.lose();
        flashCells([res.index], 'flash');
        setStatusMsg('Three strikes! Board locked.', 'err');
        renderAll();
        clearPendingFailModal();
        failModalHandle = global.setTimeout(() => {
          failModalHandle = null;
          if (game.status === 'lost') {
            openFailModal();
          }
        }, 360);
        return;
      default:
        break;
    }

    renderAll();
  }

  function startNewGame(modeId, diffKey) {
    clearPendingFailModal();
    const targetMode = modeId || storage.getSelectedMode();
    const targetDiff = diffKey || storage.getDifficulty(targetMode);

    storage.setSelectedMode(targetMode);
    storage.setDifficulty(targetMode, targetDiff);

    cells.forEach((c) => c.classList.remove('flash', 'hint'));
    game.startRun(targetMode, targetDiff);

    screens.show('playing');
    setStatusMsg('Select a cell or lock a digit', '');
    renderAll();
    homeUI.refresh();
  }

  function restartGame() {
    audio.tap();
    startNewGame(game.modeId, game.diffKey);
  }

  function pauseGame() {
    if (game.status !== 'playing' || game.paused) return;
    game.setPaused(true);
    audio.tap();
    const mode = game.getModeConfig();
    const diff = game.getDifficultyConfig();
    const subEl = $('pause-subtitle');
    if (subEl) {
      subEl.textContent = `${mode.name} · ${diff.label} · ${cfg.formatTime(game.seconds)}`;
    }
    renderControlsAndHUD();
    screens.openModal('pause');
  }

  function resumeGame() {
    if (!game.paused) return;
    game.setPaused(false);
    audio.tap();
    screens.closeModal();
    renderControlsAndHUD();
  }

  function goHome() {
    clearPendingFailModal();
    game.setPaused(false);
    audio.tap();
    homeUI.refresh();
    screens.show('home');
  }

  function toggleMute() {
    const muted = storage.toggleMuted();
    if (!muted) audio.tap();
    homeUI.refresh();
    renderControlsAndHUD();
    screens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1400);
  }

  function startTimerLoop() {
    if (timerHandle) global.clearInterval(timerHandle);
    timerHandle = global.setInterval(() => {
      if (screens.getCurrent() === 'playing' && game.tickSecond()) {
        const timerEl = $('hud-timer');
        if (timerEl) timerEl.textContent = cfg.formatTime(game.seconds);
      }
    }, 1000);
  }

  function parseDigitKey(e) {
    if (e.code) {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (m) return parseInt(m[1], 10);
    }
    if (e.key >= '1' && e.key <= '9') return parseInt(e.key, 10);
    const shifted = { '!': 1, '@': 2, '#': 3, $: 4, '%': 5, '^': 6, '&': 7, '*': 8, '(': 9 };
    return shifted[e.key] || 0;
  }

  function handleKeyDown(e) {
    const currentScreen = screens.getCurrent();
    const hasMeta = e.ctrlKey || e.metaKey || e.altKey;
    const keyLower = (e.key || '').toLowerCase();

    // Release focused controls (incl. the difficulty <select>) so arrows,
    // digits and Escape always reach the board/screen handlers instead.
    const active = global.document.activeElement;
    if (active && (active.tagName === 'BUTTON' || active.tagName === 'SELECT')) {
      if (active.tagName === 'SELECT' || currentScreen === 'playing') {
        active.blur();
      }
    }

    // Undo shortcut works with Z or Ctrl+Z / Cmd+Z
    if (currentScreen === 'playing' && (keyLower === 'z' || e.code === 'KeyZ') && !e.altKey) {
      e.preventDefault();
      handleResult(game.undo());
      return;
    }

    if (hasMeta) return;

    if (currentScreen === 'home') {
      if (e.key === '1') {
        e.preventDefault();
        homeUI.selectMode('classic', true);
      } else if (e.key === '2') {
        e.preventDefault();
        homeUI.selectMode('strikes', true);
      } else if (e.key === 'ArrowLeft' || keyLower === 'a') {
        e.preventDefault();
        homeUI.cycleMode(-1);
      } else if (e.key === 'ArrowRight' || keyLower === 'd') {
        e.preventDefault();
        homeUI.cycleMode(1);
      } else if (e.key === 'ArrowUp' || keyLower === 'w') {
        e.preventDefault();
        homeUI.cycleDifficulty(-1);
      } else if (e.key === 'ArrowDown' || keyLower === 's') {
        e.preventDefault();
        homeUI.cycleDifficulty(1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        homeUI.startSelectedMode();
      } else if (keyLower === 'm') {
        e.preventDefault();
        toggleMute();
      }
      return;
    }

    if (currentScreen === 'pause') {
      if (keyLower === 'p' || e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        resumeGame();
      } else if (keyLower === 'r') {
        e.preventDefault();
        restartGame();
      } else if (keyLower === 'm') {
        e.preventDefault();
        toggleMute();
      }
      return;
    }

    if (currentScreen === 'victory' || currentScreen === 'fail') {
      if (e.key === 'Enter' || e.key === ' ' || keyLower === 'r') {
        e.preventDefault();
        restartGame();
      } else if (e.key === 'Escape' || keyLower === 'h') {
        e.preventDefault();
        goHome();
      } else if (keyLower === 'm') {
        e.preventDefault();
        toggleMute();
      }
      return;
    }

    if (currentScreen !== 'playing') return;

    // Gameplay keyboard controls
    if (e.key === 'ArrowUp' || keyLower === 'w') {
      e.preventDefault();
      handleResult(game.moveCursor(-1, 0));
      return;
    }
    if (e.key === 'ArrowDown' || keyLower === 's') {
      e.preventDefault();
      handleResult(game.moveCursor(1, 0));
      return;
    }
    if (e.key === 'ArrowLeft' || keyLower === 'a') {
      e.preventDefault();
      handleResult(game.moveCursor(0, -1));
      return;
    }
    if (e.key === 'ArrowRight' || keyLower === 'd') {
      e.preventDefault();
      handleResult(game.moveCursor(0, 1));
      return;
    }

    const digit = parseDigitKey(e);
    if (digit >= 1 && digit <= 9) {
      e.preventDefault();
      handleResult(game.inputDigit(digit, e.shiftKey));
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') {
      e.preventDefault();
      handleResult(game.eraseSelected());
      return;
    }

    if (keyLower === 'n') {
      e.preventDefault();
      handleResult(game.toggleNoteMode());
    } else if (keyLower === 'l') {
      e.preventDefault();
      handleResult(game.toggleDigitLock());
    } else if (keyLower === 'c') {
      e.preventDefault();
      handleResult(game.checkBoard());
    } else if (keyLower === 'r') {
      e.preventDefault();
      restartGame();
    } else if (keyLower === 'p' || e.key === 'Escape') {
      e.preventDefault();
      pauseGame();
    } else if (keyLower === 'm') {
      e.preventDefault();
      toggleMute();
    }
  }

  function bindEvents() {
    // Global auto-blur on button clicks so Space/Enter/Arrows never trigger focused buttons
    global.document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (btn) btn.blur();
    });

    const diffSelect = $('hud-diff');
    if (diffSelect) {
      diffSelect.addEventListener('change', () => {
        const nextDiff = diffSelect.value;
        diffSelect.blur();
        audio.tap();
        startNewGame(game.modeId, nextDiff);
      });
    }

    $('btn-hud-home').addEventListener('click', goHome);
    $('btn-hud-restart').addEventListener('click', restartGame);
    $('btn-hud-mute').addEventListener('click', toggleMute);
    $('btn-hud-pause').addEventListener('click', pauseGame);

    $('btn-lock').addEventListener('click', () => handleResult(game.toggleDigitLock()));
    $('btn-undo').addEventListener('click', () => handleResult(game.undo()));
    $('btn-erase').addEventListener('click', () => handleResult(game.eraseSelected()));
    $('btn-notes').addEventListener('click', () => handleResult(game.toggleNoteMode()));
    $('btn-check').addEventListener('click', () => handleResult(game.checkBoard()));

    $('btn-resume').addEventListener('click', resumeGame);
    $('btn-pause-restart').addEventListener('click', restartGame);
    $('btn-pause-home').addEventListener('click', goHome);

    $('btn-fail-retry').addEventListener('click', restartGame);
    $('btn-fail-home').addEventListener('click', goHome);

    $('btn-victory-retry').addEventListener('click', restartGame);
    $('btn-victory-home').addEventListener('click', goHome);

    global.document.addEventListener('keydown', handleKeyDown);
  }

  function init() {
    buildBoardDOM();
    buildPadDOM();
    bindEvents();
    homeUI.init({
      onStart: (modeId, diffKey) => startNewGame(modeId, diffKey),
      onMuteToggle: toggleMute
    });
    startTimerLoop();
    screens.show('home');
  }

  global.document.addEventListener('DOMContentLoaded', init);
})(window);
