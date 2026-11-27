(function (global) {
  'use strict';

  /**
   * Core 2048 game engine:
   * - Exact 4x4 slide/merge rules, scoring, Daily Sprint UTC PRNG & 120-move cap
   * - 1-move input buffer during 125ms settle window
   * - Unified Pointer Events (mouse click-drag & touch swipe) + TouchEvent fallback
   * - Practice undo snapshots & responsive ResizeObserver board layout
   */
  const Config = global.Game2048Config;
  const Storage = global.Game2048Storage;
  const Audio = global.Game2048Audio;

  const SIZE = Config ? Config.BOARD_SIZE : 4;
  const SETTLE_MS = Config ? Config.SETTLE_MS : 125;
  const DEAD_REMOVE_MS = Config ? Config.DEAD_REMOVE_MS : 115;
  const SWIPE_THRESHOLD = Config ? Config.SWIPE_THRESHOLD_PX : 24;

  let boardEl = null;
  let stageEl = null;
  let callbacks = {};
  let bgCells = [];
  let resizeObserver = null;

  let grid = [];
  let tiles = {};
  let tileId = 0;

  let mode = 'classic';
  let day = '';
  let seed = 1;
  let score = 0;
  let best = 0;
  let moves = 0;
  let won = false;
  let keepPlaying = false;
  let gameEnded = false;
  let paused = false;
  let settling = false;
  let generation = 0;
  let bufferedDir = null;
  let pendingOutcome = null;

  let undoLimit = 3;
  let undoLeft = 3;
  let history = [];

  let settleTimer = null;
  let activeTimers = new Set();

  // Pointer & touch gesture state
  let activePointerId = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerSwiped = false;
  let lastPointerTime = 0;
  let touchStartX = 0;
  let touchStartY = 0;

  function scheduleTimer(fn, ms) {
    const id = global.setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.add(id);
    return id;
  }

  function clearAllTimers() {
    if (settleTimer) {
      global.clearTimeout(settleTimer);
      settleTimer = null;
    }
    activeTimers.forEach((id) => global.clearTimeout(id));
    activeTimers.clear();
  }

  function getModeCfg() {
    return Config.getModeConfig(mode);
  }

  function nextRandom() {
    if (mode !== 'daily') {
      return Math.random();
    }
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function getPeakTile() {
    let peak = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (grid[r] && grid[r][c] && grid[r][c].v > peak) {
          peak = grid[r][c].v;
        }
      }
    }
    return peak;
  }

  function geom() {
    if (!boardEl) return { cell: 80, gap: 10 };
    const width = boardEl.clientWidth || 360;
    const gap = Math.min(14, Math.max(7, Math.round(width * 0.025)));
    const cell = (width - gap * (SIZE + 1)) / SIZE;
    return { cell, gap };
  }

  function ensureBgCells() {
    if (!boardEl || bgCells.length === SIZE * SIZE) return;
    bgCells.forEach((cell) => cell.remove());
    bgCells = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const el = global.document.createElement('div');
        el.className = 'cell-bg';
        el.setAttribute('aria-hidden', 'true');
        boardEl.appendChild(el);
        bgCells.push(el);
      }
    }
  }

  function layoutBg() {
    if (!boardEl) return;
    ensureBgCells();
    const g = geom();
    let idx = 0;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cellEl = bgCells[idx++];
        cellEl.style.left = `${g.gap + c * (g.cell + g.gap)}px`;
        cellEl.style.top = `${g.gap + r * (g.cell + g.gap)}px`;
        cellEl.style.width = `${g.cell}px`;
        cellEl.style.height = `${g.cell}px`;
      }
    }
  }

  function placeTile(t, gOpt) {
    const g = gOpt || geom();
    const fontScale = t.v >= 16384 ? 0.25 : t.v >= 1024 ? 0.31 : t.v >= 128 ? 0.38 : 0.45;
    t.el.style.left = `${g.gap + t.c * (g.cell + g.gap)}px`;
    t.el.style.top = `${g.gap + t.r * (g.cell + g.gap)}px`;
    t.el.style.width = `${g.cell}px`;
    t.el.style.height = `${g.cell}px`;
    t.el.style.fontSize = `${Math.round(g.cell * fontScale)}px`;
  }

  function paintTile(t) {
    const style = Config.getTileStyle(t.v);
    t.el.style.background = style.bg;
    t.el.style.color = style.fg;
    t.el.style.boxShadow = style.glow;
    t.el.textContent = String(t.v);
  }

  function fitBoardToStage() {
    if (!boardEl || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const size = Math.max(220, Math.floor(Math.min(rect.width, rect.height, 600)));
    boardEl.style.width = `${size}px`;
    boardEl.style.height = `${size}px`;
    renderLayout();
  }

  function renderLayout() {
    layoutBg();
    const g = geom();
    Object.keys(tiles).forEach((id) => {
      placeTile(tiles[id], g);
    });
  }

  function emptyBoard() {
    if (boardEl) {
      boardEl.querySelectorAll('.tile, .floater').forEach((el) => el.remove());
    }
    tiles = {};
    grid = Array.from({ length: SIZE }, () => [null, null, null, null]);
  }

  function addTile(r, c, v, animate) {
    const el = global.document.createElement('div');
    el.className = animate ? 'tile new' : 'tile';
    const tile = { el, r, c, v, id: ++tileId, mergedThisTurn: false };
    paintTile(tile);
    placeTile(tile);
    boardEl.appendChild(el);
    grid[r][c] = tile;
    tiles[tile.id] = tile;
    if (animate) {
      scheduleTimer(() => {
        el.classList.remove('new');
      }, 200);
    }
    return tile;
  }

  function spawnTile() {
    const empty = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!grid[r][c]) empty.push([r, c]);
      }
    }
    if (!empty.length) return null;
    const pick = empty[Math.floor(nextRandom() * empty.length)];
    return addTile(pick[0], pick[1], nextRandom() < 0.9 ? 2 : 4, true);
  }

  function spawnFloater(tile, gained) {
    if (!boardEl || !tile) return;
    const g = geom();
    const f = global.document.createElement('div');
    f.className = 'floater';
    f.textContent = `+${gained}`;
    f.style.left = `${g.gap + tile.c * (g.cell + g.gap) + g.cell / 2}px`;
    f.style.top = `${g.gap + tile.r * (g.cell + g.gap) + g.cell * 0.15}px`;
    boardEl.appendChild(f);
    scheduleTimer(() => {
      f.remove();
    }, 880);
  }

  function canMove() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!grid[r][c]) return true;
        const v = grid[r][c].v;
        if (r + 1 < SIZE && grid[r + 1][c] && grid[r + 1][c].v === v) return true;
        if (c + 1 < SIZE && grid[r][c + 1] && grid[r][c + 1].v === v) return true;
      }
    }
    return false;
  }

  function getSnapshot() {
    const cfg = getModeCfg();
    return {
      mode,
      modeLabel: cfg.label,
      day,
      score,
      best,
      peakTile: getPeakTile(),
      moves,
      maxMoves: cfg.maxMoves,
      targetTile: cfg.targetTile,
      allowKeepGoing: cfg.allowKeepGoing,
      won,
      keepPlaying,
      gameEnded,
      paused,
      settling,
      undoLimit,
      undoLeft,
      canUndo: mode === 'practice' && !settling && !paused && undoLeft > 0 && history.length > 0,
      historyLength: history.length
    };
  }

  function emitStateChange() {
    if (typeof callbacks.onStateChange === 'function') {
      callbacks.onStateChange(getSnapshot());
    }
  }

  function triggerWin() {
    if (keepPlaying) return;
    gameEnded = true;
    bufferedDir = null;
    if (Audio) Audio.playWin();
    if (typeof callbacks.onWin === 'function') {
      callbacks.onWin(getSnapshot());
    }
  }

  function triggerLose(outOfMoves) {
    gameEnded = true;
    bufferedDir = null;
    if (boardEl) {
      boardEl.classList.add('shake');
      scheduleTimer(() => boardEl.classList.remove('shake'), 350);
    }
    if (Audio) Audio.playLose();
    if (typeof callbacks.onLose === 'function') {
      callbacks.onLose({ ...getSnapshot(), outOfMoves: Boolean(outOfMoves) });
    }
  }

  function startGame(nextMode, options) {
    clearAllTimers();
    generation += 1;
    settling = false;
    paused = false;
    gameEnded = false;
    bufferedDir = null;
    pendingOutcome = null;

    mode = Config.MODES[nextMode] ? nextMode : 'classic';
    day = Config.getUtcDateString();
    seed = Config.getDailySeed(day);

    const practicePref = options && options.undoLimit
      ? options.undoLimit
      : (Storage ? Storage.getPracticeUndoLimit() : '3');
    undoLimit = mode === 'practice'
      ? (practicePref === 'unlimited' ? Infinity : 3)
      : 0;
    undoLeft = undoLimit;
    history = [];

    const record = Storage ? Storage.getModeRecord(mode, day) : { bestScore: 0, bestTile: 0 };
    best = mode === 'practice' ? 0 : record.bestScore;
    score = 0;
    moves = 0;
    won = false;
    keepPlaying = false;

    if (Storage) {
      Storage.incrementRuns();
    }

    emptyBoard();
    fitBoardToStage();
    spawnTile();
    spawnTile();
    emitStateChange();
  }

  function isPlayable() {
    if (!boardEl || paused || gameEnded) return false;
    return true;
  }

  function inputDirection(dir) {
    if (!isPlayable()) return;
    if (settling) {
      bufferedDir = dir;
      return;
    }
    slide(dir);
  }

  function slide(dir) {
    if (!isPlayable() || settling) return;

    const cfg = getModeCfg();
    const shouldSnapshot = mode === 'practice' && undoLeft > 0;
    const previous = shouldSnapshot
      ? {
          grid: grid.map((row) => row.map((t) => (t ? t.v : 0))),
          score,
          moves,
          won,
          keepPlaying
        }
      : null;

    let moved = false;
    let justWon = false;
    let gained = 0;
    const mergedTiles = [];

    // dir: 0=up, 1=right, 2=down, 3=left
    const dr = dir === 0 ? -1 : dir === 2 ? 1 : 0;
    const dc = dir === 3 ? -1 : dir === 1 ? 1 : 0;
    const rStart = dr === 1 ? SIZE - 1 : 0;
    const rEnd = dr === 1 ? -1 : SIZE;
    const rStep = dr === 1 ? -1 : 1;
    const cStart = dc === 1 ? SIZE - 1 : 0;
    const cEnd = dc === 1 ? -1 : SIZE;
    const cStep = dc === 1 ? -1 : 1;

    const g = geom();

    for (let r = rStart; r !== rEnd; r += rStep) {
      for (let c = cStart; c !== cEnd; c += cStep) {
        const t = grid[r][c];
        if (!t) continue;

        let nr = r;
        let nc = c;

        while (true) {
          const tr = nr + dr;
          const tc = nc + dc;
          if (tr < 0 || tr >= SIZE || tc < 0 || tc >= SIZE) break;

          const other = grid[tr][tc];
          if (!other) {
            nr = tr;
            nc = tc;
            continue;
          }

          if (other.v === t.v && !other.mergedThisTurn && !t.mergedThisTurn) {
            grid[r][c] = null;
            other.v *= 2;
            other.mergedThisTurn = true;
            gained += other.v;

            t.r = tr;
            t.c = tc;
            placeTile(t, g);
            delete tiles[t.id];
            const deadEl = t.el;
            scheduleTimer(() => deadEl.remove(), DEAD_REMOVE_MS);

            paintTile(other);
            other.el.classList.remove('merged');
            void other.el.offsetWidth;
            other.el.classList.add('merged');
            mergedTiles.push(other);
            moved = true;

            if (other.v === cfg.targetTile && !won) {
              won = true;
              justWon = true;
            }
            break;
          }
          break;
        }

        if (!t.mergedThisTurn && (nr !== r || nc !== c) && tiles[t.id]) {
          grid[r][c] = null;
          grid[nr][nc] = t;
          t.r = nr;
          t.c = nc;
          placeTile(t, g);
          moved = true;
        }
      }
    }

    for (let rr = 0; rr < SIZE; rr++) {
      for (let cc = 0; cc < SIZE; cc++) {
        if (grid[rr][cc]) {
          grid[rr][cc].mergedThisTurn = false;
        }
      }
    }

    if (!moved) {
      if (Audio) Audio.playStuck();
      return;
    }

    if (previous) {
      const maxHist = Number.isFinite(undoLimit) ? undoLimit : 25;
      history.push(previous);
      if (history.length > maxHist) history.shift();
    }

    moves += 1;
    settling = true;

    if (gained > 0) {
      score += gained;
      const topMerged = mergedTiles[mergedTiles.length - 1];
      if (topMerged) {
        if (Audio) Audio.playMerge(topMerged.v);
        spawnFloater(topMerged, gained);
      }
    } else if (Audio) {
      Audio.playMove();
    }

    if (Storage) {
      const saved = Storage.recordRunProgress(mode, score, getPeakTile(), day);
      if (mode !== 'practice') {
        best = saved.bestScore;
      }
    }

    emitStateChange();

    const runGen = generation;
    settleTimer = global.setTimeout(() => {
      settleTimer = null;
      if (runGen !== generation) return;

      spawnTile();
      if (Storage) {
        Storage.recordRunProgress(mode, score, getPeakTile(), day);
      }
      settling = false;
      emitStateChange();

      const outOfMoves = cfg.maxMoves !== null && moves >= cfg.maxMoves;
      if (justWon) {
        if (paused) {
          pendingOutcome = { type: 'win' };
          return;
        }
        triggerWin();
        return;
      }

      if (!canMove() || outOfMoves) {
        if (paused) {
          pendingOutcome = { type: 'lose', outOfMoves };
          return;
        }
        triggerLose(outOfMoves);
        return;
      }

      if (!paused && bufferedDir !== null) {
        const queued = bufferedDir;
        bufferedDir = null;
        slide(queued);
      }
    }, SETTLE_MS);
  }

  function undo() {
    if (mode !== 'practice' || settling || paused || undoLeft <= 0 || !history.length) {
      return false;
    }

    const last = history.pop();
    clearAllTimers();
    generation += 1;
    if (Number.isFinite(undoLeft)) {
      undoLeft -= 1;
    }

    emptyBoard();
    last.grid.forEach((row, r) => {
      row.forEach((v, c) => {
        if (v) addTile(r, c, v, false);
      });
    });

    score = last.score;
    moves = last.moves;
    won = last.won;
    keepPlaying = last.keepPlaying;
    gameEnded = false;
    bufferedDir = null;
    pendingOutcome = null;

    if (Audio) Audio.playUndo();
    emitStateChange();
    return true;
  }

  function keepGoing() {
    if (!getModeCfg().allowKeepGoing) return;
    keepPlaying = true;
    gameEnded = false;
    bufferedDir = null;
    emitStateChange();

    if (!canMove()) {
      triggerLose(false);
    }
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (paused) {
      bufferedDir = null;
    } else if (pendingOutcome) {
      const outcome = pendingOutcome;
      pendingOutcome = null;
      if (outcome.type === 'win') triggerWin();
      else triggerLose(outcome.outOfMoves);
    }
    emitStateChange();
  }

  function stopRun() {
    clearAllTimers();
    generation += 1;
    settling = false;
    paused = false;
    bufferedDir = null;
    pendingOutcome = null;
  }

  function resolveSwipe(dx, dy) {
    if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;
    if (Audio) Audio.unlock();
    if (Math.abs(dx) > Math.abs(dy)) {
      inputDirection(dx > 0 ? 1 : 3);
    } else {
      inputDirection(dy > 0 ? 2 : 0);
    }
  }

  function bindGestures() {
    if (!boardEl) return;

    boardEl.addEventListener('pointerdown', (ev) => {
      if (!isPlayable()) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;

      ev.preventDefault();
      lastPointerTime = global.performance ? global.performance.now() : Date.now();
      activePointerId = ev.pointerId;
      pointerStartX = ev.clientX;
      pointerStartY = ev.clientY;
      pointerSwiped = false;

      try {
        boardEl.setPointerCapture(ev.pointerId);
      } catch (_err) {
        // Ignore if pointer capture is unavailable in synthetic tests.
      }
    });

    boardEl.addEventListener('pointermove', (ev) => {
      if (activePointerId !== ev.pointerId || pointerSwiped) return;
      const dx = ev.clientX - pointerStartX;
      const dy = ev.clientY - pointerStartY;
      if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) return;

      pointerSwiped = true;
      resolveSwipe(dx, dy);
    });

    const endPointer = (ev) => {
      if (activePointerId !== ev.pointerId) return;
      if (!pointerSwiped && ev.type === 'pointerup') {
        resolveSwipe(ev.clientX - pointerStartX, ev.clientY - pointerStartY);
      }
      activePointerId = null;
      pointerSwiped = false;
      try {
        if (boardEl.hasPointerCapture(ev.pointerId)) {
          boardEl.releasePointerCapture(ev.pointerId);
        }
      } catch (_err) {
        // Ignore capture release errors.
      }
    };

    boardEl.addEventListener('pointerup', endPointer);
    boardEl.addEventListener('pointercancel', endPointer);

    // Fallback for synthetic TouchEvent tests when PointerEvents are not dispatched
    boardEl.addEventListener('touchstart', (ev) => {
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - lastPointerTime < 400) return;
      if (!ev.touches || !ev.touches[0]) return;
      touchStartX = ev.touches[0].clientX;
      touchStartY = ev.touches[0].clientY;
    }, { passive: true });

    boardEl.addEventListener('touchend', (ev) => {
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - lastPointerTime < 400) return;
      if (!ev.changedTouches || !ev.changedTouches[0] || !isPlayable()) return;
      const dx = ev.changedTouches[0].clientX - touchStartX;
      const dy = ev.changedTouches[0].clientY - touchStartY;
      resolveSwipe(dx, dy);
    }, { passive: true });
  }

  function init(options) {
    callbacks = options || {};
    boardEl = global.document.getElementById('game');
    stageEl = global.document.getElementById('board-stage');

    if (typeof global.ResizeObserver === 'function' && stageEl) {
      resizeObserver = new global.ResizeObserver(() => {
        fitBoardToStage();
      });
      resizeObserver.observe(stageEl);
    }

    global.addEventListener('resize', fitBoardToStage);
    bindGestures();
    fitBoardToStage();
  }

  global.Game2048Engine = {
    init,
    startGame,
    inputDirection,
    undo,
    keepGoing,
    setPaused,
    stopRun,
    fitBoardToStage,
    getSnapshot
  };
})(window);
