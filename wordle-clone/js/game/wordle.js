(function (global) {
  'use strict';

  /**
   * Core Wordle gameplay engine:
   * - 6x5 board & interactive QWERTY keyboard
   * - Active 5-slot tile cursor (ArrowLeft/ArrowRight & tile click)
   * - Input queue preserved across the 1.8s tile-flip animation
   * - Classic & Hard Wordle clue enforcement with toast + shake + error SFX
   */
  const BS_ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9 4h11a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9l-6-8z"/>' +
    '<path d="M12 9.5l5 5M17 9.5l-5 5"/>' +
    '</svg>';

  let boardEl = null;
  let keyboardEl = null;
  let statusBarEl = null;

  let callbacks = {
    onStatsChange: null,
    onRoundEnd: null,
    onInspectResult: null,
    onToast: null
  };

  let modeId = 'classic';
  let hardMode = false;
  let answer = '';
  let guesses = [];
  let slots = ['', '', '', '', ''];
  let cursor = 0;
  let over = false;
  let busy = false;
  let inputQueue = [];

  let tiles = [];
  let rowEls = [];
  let keyEls = {};

  const pendingTimers = new Set();
  const activeConfettiFrames = new Set();

  function getWords() {
    return global.WordleWords;
  }

  function schedule(fn, ms) {
    const id = global.setTimeout(() => {
      pendingTimers.delete(id);
      fn();
    }, ms);
    pendingTimers.add(id);
    return id;
  }

  function clearTimers() {
    pendingTimers.forEach((id) => global.clearTimeout(id));
    pendingTimers.clear();
  }

  function clearConfetti() {
    activeConfettiFrames.forEach((rafId) => global.cancelAnimationFrame(rafId));
    activeConfettiFrames.clear();
    const nodes = global.document.querySelectorAll('.cf');
    nodes.forEach((node) => node.remove());
  }

  function toast(msg) {
    if (typeof callbacks.onToast === 'function') {
      callbacks.onToast(msg);
    } else if (global.WordleScreens) {
      global.WordleScreens.showToast(msg, 1300);
    }
  }

  function spawnConfetti() {
    const colors = ['#4ecb71', '#eacc5e', '#5ee388', '#38bdf8', '#f472b6', '#a78bfa'];
    for (let i = 0; i < 56; i++) {
      const p = global.document.createElement('div');
      p.className = 'cf';
      const x = global.innerWidth / 2 + (Math.random() - 0.5) * 300;
      p.style.left = `${x}px`;
      p.style.top = `${global.innerHeight * 0.3}px`;
      p.style.background = colors[(Math.random() * colors.length) | 0];
      global.document.body.appendChild(p);

      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 300;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed - 170;
      const rot = Math.random() * 720 - 360;
      const t0 = global.performance.now();

      const frame = (now) => {
        const t = (now - t0) / 1000;
        if (t > 1.6 || !p.isConnected) {
          p.remove();
          return;
        }
        p.style.transform = `translate(${vx * t}px,${vy * t + 330 * t * t}px) rotate(${rot * t}deg)`;
        p.style.opacity = String(Math.max(0, 1 - t / 1.6));
        const rafId = global.requestAnimationFrame(frame);
        activeConfettiFrames.add(rafId);
      };
      const rafId = global.requestAnimationFrame(frame);
      activeConfettiFrames.add(rafId);
    }
  }

  function pulseTile(tile) {
    if (!tile) return;
    tile.classList.remove('pop');
    // Force reflow so overwriting an existing slot still animates cleanly
    void tile.offsetWidth;
    tile.classList.add('pop');
  }

  function flashKey(code) {
    const keyBtn = keyEls[code];
    if (!keyBtn) return;
    keyBtn.classList.add('is-pressed');
    schedule(() => keyBtn.classList.remove('is-pressed'), 100);
  }

  function buildBoard() {
    if (!boardEl) return;
    const { ROWS, COLS } = getWords();
    boardEl.innerHTML = '';
    boardEl.classList.toggle('is-hard', hardMode);
    tiles = [];
    rowEls = [];

    for (let r = 0; r < ROWS; r++) {
      const row = global.document.createElement('div');
      row.className = 'row';
      const rowTiles = [];

      for (let c = 0; c < COLS; c++) {
        const tile = global.document.createElement('div');
        tile.className = 'tile';
        tile.dataset.row = String(r);
        tile.dataset.col = String(c);
        tile.addEventListener('click', () => handleTileClick(r, c));
        row.appendChild(tile);
        rowTiles.push(tile);
      }

      boardEl.appendChild(row);
      rowEls.push(row);
      tiles.push(rowTiles);
    }
  }

  function makeKey(label, code, wide) {
    const btn = global.document.createElement('button');
    btn.type = 'button';
    btn.tabIndex = -1;
    btn.setAttribute('tabindex', '-1');
    btn.className = 'key' + (wide ? ' wide' : '');
    if (label.indexOf('<') === 0) {
      btn.innerHTML = label;
      btn.setAttribute('aria-label', 'Backspace');
    } else {
      btn.textContent = label;
    }
    btn.addEventListener('click', () => {
      btn.blur();
      handleInput(code);
    });
    keyEls[code] = btn;
    return btn;
  }

  function buildKeyboard() {
    if (!keyboardEl) return;
    const { KB_ROWS } = getWords();
    keyboardEl.innerHTML = '';
    keyEls = {};

    KB_ROWS.forEach((letters, idx) => {
      const row = global.document.createElement('div');
      row.className = 'krow';
      if (idx === 2) row.appendChild(makeKey('Enter', 'ENTER', true));
      for (const ch of letters) row.appendChild(makeKey(ch, ch, false));
      if (idx === 2) row.appendChild(makeKey(BS_ICON, 'BACKSPACE', true));
      keyboardEl.appendChild(row);
    });
  }

  function handleTileClick(rowIdx, colIdx) {
    if (over) return;
    if (busy) {
      if (rowIdx === guesses.length + 1 && inputQueue.length < 32) {
        inputQueue.push(`CURSOR:${colIdx}`);
      }
      return;
    }
    if (rowIdx !== guesses.length) return;
    if (cursor !== colIdx) {
      cursor = colIdx;
      if (global.WordleAudio) global.WordleAudio.playCursor();
      paintRow();
    }
  }

  function paintRow() {
    const { ROWS, COLS } = getWords();
    const activeRowIdx = guesses.length;
    for (let r = 0; r < ROWS; r++) {
      const rowTiles = tiles[r];
      if (!rowTiles) continue;
      const isCurrent = !over && !busy && r === activeRowIdx;
      for (let c = 0; c < COLS; c++) {
        const tile = rowTiles[c];
        if (r === activeRowIdx && !over) {
          tile.textContent = slots[c] || '';
          tile.classList.toggle('filled', slots[c] !== '');
        }
        tile.classList.toggle('cursor', isCurrent && c === cursor);
        tile.classList.toggle('is-clickable', isCurrent);
      }
    }
  }

  function updateStatusBar() {
    if (!statusBarEl) return;
    statusBarEl.innerHTML = '';
    statusBarEl.classList.remove('is-hard', 'is-over');

    if (over) {
      statusBarEl.classList.add('is-over');
      const won = guesses.length > 0 && guesses[guesses.length - 1] === answer;
      const summary = global.document.createElement('span');
      summary.textContent = won
        ? `Solved in ${guesses.length}/6 · Enter: Next Word`
        : `Word was ${answer} · Enter: Next Word`;

      const resultsBtn = global.document.createElement('button');
      resultsBtn.type = 'button';
      resultsBtn.tabIndex = -1;
      resultsBtn.className = 'status-action-btn is-secondary';
      resultsBtn.textContent = 'View Stats';
      resultsBtn.addEventListener('click', () => {
        resultsBtn.blur();
        if (typeof callbacks.onInspectResult === 'function') {
          callbacks.onInspectResult();
        }
      });

      const nextBtn = global.document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.tabIndex = -1;
      nextBtn.className = 'status-action-btn';
      nextBtn.textContent = 'Next Word ▶';
      nextBtn.addEventListener('click', () => {
        nextBtn.blur();
        newGame(modeId);
      });

      statusBarEl.appendChild(summary);
      statusBarEl.appendChild(resultsBtn);
      statusBarEl.appendChild(nextBtn);
      return;
    }

    if (hardMode) {
      statusBarEl.classList.add('is-hard');
      statusBarEl.textContent = 'Hard Mode · Keep green positions & include all yellow letters';
    } else {
      statusBarEl.textContent = '← → Move Cursor · Click Tile · Enter Submit · Esc Pause';
    }
  }

  function evaluate(guess, target) {
    const { COLS } = getWords();
    const res = Array(COLS).fill('absent');
    const counts = {};
    for (let i = 0; i < COLS; i++) {
      if (guess[i] === target[i]) {
        res[i] = 'correct';
      } else {
        counts[target[i]] = (counts[target[i]] || 0) + 1;
      }
    }
    for (let i = 0; i < COLS; i++) {
      if (res[i] !== 'correct' && counts[guess[i]] > 0) {
        res[i] = 'present';
        counts[guess[i]] -= 1;
      }
    }
    return res;
  }

  function shakeRow(rowIdx) {
    const row = rowEls[rowIdx];
    if (!row) return;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
    schedule(() => row.classList.remove('shake'), 500);
  }

  function updateKeyboard(guess, res) {
    const { COLS } = getWords();
    const rank = { absent: 0, present: 1, correct: 2 };
    for (let i = 0; i < COLS; i++) {
      const k = keyEls[guess[i]];
      if (!k) continue;
      const cur = rank[res[i]];
      const prev = ['absent', 'present', 'correct'].findIndex((cls) => k.classList.contains(cls));
      if (cur > prev) {
        k.classList.remove('absent', 'present', 'correct');
        k.classList.add(res[i]);
      }
    }
  }

  function validateHardMode(guess, rowIdx) {
    const { COLS } = getWords();

    // First enforce locked green positions across all previous guesses
    for (const previous of guesses) {
      const known = evaluate(previous, answer);
      for (let i = 0; i < COLS; i++) {
        if (known[i] === 'correct' && guess[i] !== previous[i]) {
          cursor = i;
          paintRow();
          shakeRow(rowIdx);
          if (global.WordleAudio) global.WordleAudio.playError();
          toast(`Keep ${previous[i]} in position ${i + 1}`);
          return false;
        }
      }
    }

    // Then enforce required letter counts (greens + yellows) from each previous guess
    for (const previous of guesses) {
      const known = evaluate(previous, answer);
      const minCounts = {};
      for (let i = 0; i < COLS; i++) {
        if (known[i] === 'correct' || known[i] === 'present') {
          minCounts[previous[i]] = (minCounts[previous[i]] || 0) + 1;
        }
      }
      for (const [ch, needed] of Object.entries(minCounts)) {
        let count = 0;
        for (let i = 0; i < COLS; i++) {
          if (guess[i] === ch) count += 1;
        }
        if (count < needed) {
          shakeRow(rowIdx);
          if (global.WordleAudio) global.WordleAudio.playError();
          toast(needed > 1 ? `Your guess must include ${needed} ${ch}s` : `Your guess must include ${ch}`);
          return false;
        }
      }
    }

    return true;
  }

  function submitGuess() {
    const { ROWS, COLS, VALID, WIN_MSGS } = getWords();
    const rowIdx = guesses.length;

    const firstEmpty = slots.indexOf('');
    if (firstEmpty !== -1) {
      cursor = firstEmpty;
      paintRow();
      shakeRow(rowIdx);
      if (global.WordleAudio) global.WordleAudio.playError();
      toast('Not enough letters');
      return;
    }

    const guess = slots.join('');
    if (!VALID.has(guess)) {
      shakeRow(rowIdx);
      if (global.WordleAudio) global.WordleAudio.playError();
      toast('Not in word list');
      return;
    }

    if (hardMode && !validateHardMode(guess, rowIdx)) {
      return;
    }

    busy = true;
    paintRow();

    const res = evaluate(guess, answer);
    const rowTiles = tiles[rowIdx];

    rowTiles.forEach((tile, i) => {
      tile.style.animationDelay = `${i * 280}ms`;
      tile.classList.remove('pop');
      tile.classList.add('flip');
      schedule(() => {
        if (global.WordleAudio) global.WordleAudio.playFlip(i);
      }, i * 280);
      schedule(() => {
        tile.classList.add(res[i]);
        if (global.WordleAudio) global.WordleAudio.playLand(res[i]);
      }, i * 280 + 250);
    });

    schedule(() => {
      updateKeyboard(guess, res);
      guesses.push(guess);
      slots = ['', '', '', '', ''];
      cursor = 0;
      busy = false;

      if (guess === answer) {
        over = true;
        inputQueue.length = 0;

        if (global.WordleStorage) {
          global.WordleStorage.recordResult(modeId, true, rowIdx + 1);
        }
        if (typeof callbacks.onStatsChange === 'function') {
          callbacks.onStatsChange(modeId);
        }
        if (global.WordleAudio) global.WordleAudio.playWin();
        spawnConfetti();

        rowTiles.forEach((tile, i) => {
          tile.style.animationDelay = `${i * 100}ms`;
          tile.classList.add('win');
        });

        paintRow();
        updateStatusBar();

        const roundData = {
          won: true,
          modeId,
          rowIdx,
          guessCount: rowIdx + 1,
          maxRows: ROWS,
          title: WIN_MSGS[rowIdx],
          answer,
          guesses: [...guesses]
        };
        schedule(() => {
          if (typeof callbacks.onRoundEnd === 'function') {
            callbacks.onRoundEnd(roundData);
          }
        }, 1200);
        return;
      }

      if (guesses.length >= ROWS) {
        over = true;
        inputQueue.length = 0;

        if (global.WordleStorage) {
          global.WordleStorage.recordResult(modeId, false, ROWS);
        }
        if (typeof callbacks.onStatsChange === 'function') {
          callbacks.onStatsChange(modeId);
        }
        if (global.WordleAudio) global.WordleAudio.playLose();

        paintRow();
        updateStatusBar();

        const roundData = {
          won: false,
          modeId,
          rowIdx,
          guessCount: ROWS,
          maxRows: ROWS,
          title: 'GAME OVER',
          answer,
          guesses: [...guesses]
        };
        schedule(() => {
          if (typeof callbacks.onRoundEnd === 'function') {
            callbacks.onRoundEnd(roundData);
          }
        }, 600);
        return;
      }

      // Game continues to next row: reveal cursor and drain queued keystrokes
      paintRow();
      while (inputQueue.length > 0 && !busy && !over) {
        const nextAction = inputQueue.shift();
        processInput(nextAction);
      }
    }, COLS * 280 + 400);
  }

  function processInput(action) {
    if (over || busy) return;
    const { COLS } = getWords();

    if (action === 'ARROWLEFT') {
      if (cursor > 0) {
        cursor -= 1;
        if (global.WordleAudio) global.WordleAudio.playCursor();
        paintRow();
      }
      return;
    }

    if (action === 'ARROWRIGHT') {
      if (cursor < COLS - 1) {
        cursor += 1;
        if (global.WordleAudio) global.WordleAudio.playCursor();
        paintRow();
      }
      return;
    }

    if (action.startsWith('CURSOR:')) {
      const col = Number(action.split(':')[1]);
      if (Number.isInteger(col) && col >= 0 && col < COLS) {
        cursor = col;
        if (global.WordleAudio) global.WordleAudio.playCursor();
        paintRow();
      }
      return;
    }

    if (action === 'ENTER') {
      flashKey('ENTER');
      submitGuess();
      return;
    }

    if (action === 'BACKSPACE') {
      flashKey('BACKSPACE');
      if (slots[cursor] !== '') {
        slots[cursor] = '';
        if (global.WordleAudio) global.WordleAudio.playDelete();
        paintRow();
      } else if (cursor > 0) {
        cursor -= 1;
        slots[cursor] = '';
        if (global.WordleAudio) global.WordleAudio.playDelete();
        paintRow();
      }
      return;
    }

    if (action === 'DELETE') {
      if (slots[cursor] !== '') {
        slots[cursor] = '';
        if (global.WordleAudio) global.WordleAudio.playDelete();
        paintRow();
      }
      return;
    }

    if (/^[A-Z]$/.test(action)) {
      const targetIdx = cursor;
      slots[targetIdx] = action;
      if (global.WordleAudio) global.WordleAudio.playType();
      flashKey(action);
      if (cursor < COLS - 1) {
        cursor += 1;
      }
      paintRow();
      pulseTile(tiles[guesses.length] && tiles[guesses.length][targetIdx]);
    }
  }

  function handleInput(action) {
    if (over) return;
    if (busy) {
      if (inputQueue.length < 32) {
        inputQueue.push(action);
      }
      return;
    }
    processInput(action);
  }

  function newGame(nextModeId) {
    const { ANSWERS } = getWords();
    clearTimers();
    clearConfetti();

    if (nextModeId) {
      modeId = nextModeId === 'hard' ? 'hard' : 'classic';
    }
    const modeCfg = global.WordleModes ? global.WordleModes.getMode(modeId) : { hardMode: modeId === 'hard' };
    hardMode = Boolean(modeCfg.hardMode);

    answer = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
    guesses = [];
    slots = ['', '', '', '', ''];
    cursor = 0;
    over = false;
    busy = false;
    inputQueue = [];

    buildBoard();
    buildKeyboard();
    paintRow();
    updateStatusBar();

    if (typeof callbacks.onStatsChange === 'function') {
      callbacks.onStatsChange(modeId);
    }
  }

  function abortRound() {
    clearTimers();
    clearConfetti();
    inputQueue = [];
    busy = false;
  }

  function init(opts) {
    boardEl = global.document.getElementById('board');
    keyboardEl = global.document.getElementById('keyboard');
    statusBarEl = global.document.getElementById('play-status-bar');
    if (opts && typeof opts === 'object') {
      callbacks = { ...callbacks, ...opts };
    }
  }

  global.WordleGame = {
    init,
    newGame,
    abortRound,
    handleInput,
    isOver: () => over,
    isBusy: () => busy,
    getModeId: () => modeId
  };
})(window);
