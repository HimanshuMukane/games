(function (global) {
  'use strict';

  /**
   * Core 15 Sliding Puzzle gameplay engine & DOM board controller.
   * Supports Classic Slide (multi-tile row/column shoves + hints) and
   * Single-Step Slide (adjacent-only moves + random-walk scramble + no hints).
   */
  const DIR_ARROWS = {
    up: '▲',
    down: '▼',
    left: '◀',
    right: '▶'
  };

  let boardEl = null;
  let slotsEl = null;
  let tilesLayerEl = null;
  let stageEl = null;
  let resizeObserver = null;

  let mode = 'classic';
  let size = 4;
  let total = 16;
  let cells = [];
  let tiles = {};

  let moves = 0;
  let seconds = 0;
  let accumulatedMs = 0;
  let timerAnchor = 0;
  let timerId = null;

  let started = false;
  let paused = false;
  let solved = false;

  let hintTimerId = null;
  let winTimerId = null;
  let dragState = null;

  let callbacks = {
    onStateChange: null,
    onTick: null,
    onWin: null
  };

  function getConfig() {
    return global.SlidingPuzzleConfig;
  }

  function getAudio() {
    return global.SlidingPuzzleAudio;
  }

  function posToRC(index) {
    return {
      r: Math.floor(index / size),
      c: index % size
    };
  }

  function isArraySolved(arr) {
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i] !== i + 1) return false;
    }
    return arr[arr.length - 1] === 0;
  }

  function countInPlace() {
    let count = 0;
    for (let i = 0; i < total - 1; i++) {
      if (cells[i] === i + 1) count += 1;
    }
    return count;
  }

  // Fisher-Yates on 1..(N^2-1) with even inversion parity fix (empty at bottom-right).
  function createParityShuffle() {
    const vals = [];
    for (let v = 1; v < total; v++) {
      vals.push(v);
    }

    do {
      for (let i = vals.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = vals[i];
        vals[i] = vals[j];
        vals[j] = tmp;
      }

      let inv = 0;
      for (let a = 0; a < vals.length; a++) {
        for (let b = a + 1; b < vals.length; b++) {
          if (vals[a] > vals[b]) inv += 1;
        }
      }

      if (inv % 2 !== 0) {
        const swap = vals[0];
        vals[0] = vals[1];
        vals[1] = swap;
      }
    } while (isArraySolved(vals.concat(0)));

    vals.push(0);
    return vals;
  }

  // Solvable random walk from solved board for Single-Step mode.
  function createWalkShuffle() {
    const arr = Array.from({ length: total }, (_, i) => (i + 1) % total);
    let blank = total - 1;
    let previous = -1;
    const minSteps = Math.max(20, size * size * 4);

    function stepOnce() {
      const row = Math.floor(blank / size);
      const col = blank % size;
      const candidates = [
        row > 0 ? blank - size : -1,
        row < size - 1 ? blank + size : -1,
        col > 0 ? blank - 1 : -1,
        col < size - 1 ? blank + 1 : -1
      ].filter((idx) => idx >= 0 && idx !== previous);

      const nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
      arr[blank] = arr[nextIdx];
      arr[nextIdx] = 0;
      previous = blank;
      blank = nextIdx;
    }

    for (let i = 0; i < minSteps; i++) {
      stepOnce();
    }
    while (isArraySolved(arr)) {
      stepOnce();
    }

    return arr;
  }

  function createShuffledCells() {
    const cfg = getConfig();
    const modeCfg = cfg ? cfg.getModeConfig(mode) : { scrambleType: mode === 'single' ? 'walk' : 'parity' };
    return modeCfg.scrambleType === 'walk' ? createWalkShuffle() : createParityShuffle();
  }

  function clearTimers() {
    if (timerId) {
      global.clearInterval(timerId);
      timerId = null;
    }
    if (hintTimerId) {
      global.clearTimeout(hintTimerId);
      hintTimerId = null;
    }
    if (winTimerId) {
      global.clearTimeout(winTimerId);
      winTimerId = null;
    }
  }

  function stopRunTimer() {
    if (timerId) {
      global.clearInterval(timerId);
      timerId = null;
    }
    timerAnchor = 0;
  }

  function startRunTimer() {
    if (timerId || paused || solved) return;
    timerAnchor = global.performance ? global.performance.now() : Date.now();
    timerId = global.setInterval(() => {
      if (!started || paused || solved) return;
      const now = global.performance ? global.performance.now() : Date.now();
      const totalMs = accumulatedMs + Math.max(0, now - timerAnchor);
      const nextSeconds = Math.floor(totalMs / 1000);
      if (nextSeconds !== seconds) {
        seconds = nextSeconds;
        if (typeof callbacks.onTick === 'function') {
          callbacks.onTick(seconds);
        }
      }
    }, 200);
  }

  function updateBoardDimensions() {
    if (!boardEl || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const style = global.getComputedStyle(stageEl);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);

    const availW = Math.max(200, rect.width - padX);
    const availH = Math.max(200, rect.height - padY);
    const px = Math.floor(Math.min(availW, availH, 660));
    boardEl.style.setProperty('--board-px', `${px}px`);
  }

  function buildBoardDOM() {
    if (!boardEl || !slotsEl || !tilesLayerEl) return;

    boardEl.style.setProperty('--n', String(size));
    boardEl.classList.toggle('is-single-mode', mode === 'single');

    slotsEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const slot = global.document.createElement('div');
      slot.className = 'board-slot';
      if (i < total - 1) {
        const mark = global.document.createElement('span');
        mark.className = 'board-slot-num';
        mark.textContent = String(i + 1);
        slot.appendChild(mark);
      }
      slotsEl.appendChild(slot);
    }

    tilesLayerEl.innerHTML = '';
    tiles = {};
    for (let v = 1; v < total; v++) {
      const tile = global.document.createElement('div');
      tile.className = 'tile';
      tile.dataset.v = String(v);

      const num = global.document.createElement('span');
      num.className = 'tile-num';
      num.textContent = String(v);

      const arrow = global.document.createElement('span');
      arrow.className = 'tile-arrow';
      arrow.setAttribute('aria-hidden', 'true');

      tile.appendChild(num);
      tile.appendChild(arrow);
      tilesLayerEl.appendChild(tile);
      tiles[v] = tile;
    }
  }

  function getMoveVectorForIndex(tileIndex, emptyIndex) {
    const tp = posToRC(tileIndex);
    const ep = posToRC(emptyIndex);
    const dist = Math.abs(tp.r - ep.r) + Math.abs(tp.c - ep.c);

    if (mode === 'single') {
      if (dist !== 1) return null;
    } else if (tp.r !== ep.r && tp.c !== ep.c) {
      return null;
    }

    if (dist === 0) return null;

    const dr = Math.sign(ep.r - tp.r);
    const dc = Math.sign(ep.c - tp.c);
    let dir = '';
    if (dr < 0) dir = 'up';
    else if (dr > 0) dir = 'down';
    else if (dc < 0) dir = 'left';
    else if (dc > 0) dir = 'right';

    return { dr, dc, dir };
  }

  function render() {
    const emptyIdx = cells.indexOf(0);

    for (let i = 0; i < total; i++) {
      const v = cells[i];
      if (v === 0) continue;

      const tile = tiles[v];
      if (!tile) continue;

      const p = posToRC(i);
      tile.style.setProperty('--r', String(p.r));
      tile.style.setProperty('--c', String(p.c));
      tile.classList.toggle('in-place', !solved && i === v - 1);

      const moveInfo = !solved ? getMoveVectorForIndex(i, emptyIdx) : null;
      const arrowEl = tile.querySelector('.tile-arrow');
      if (moveInfo) {
        tile.classList.add('movable');
        tile.dataset.moveDir = moveInfo.dir;
        if (arrowEl) arrowEl.textContent = DIR_ARROWS[moveInfo.dir];
      } else {
        tile.classList.remove('movable');
        tile.dataset.moveDir = '';
        if (arrowEl) arrowEl.textContent = '';
      }
    }
  }

  function emitStateChange() {
    if (typeof callbacks.onStateChange === 'function') {
      callbacks.onStateChange(getState());
    }
  }

  function clearHints() {
    if (hintTimerId) {
      global.clearTimeout(hintTimerId);
      hintTimerId = null;
    }
    for (const key in tiles) {
      tiles[key].classList.remove('hint');
    }
  }

  function handleWin() {
    solved = true;
    stopRunTimer();
    clearHints();

    for (const key in tiles) {
      tiles[key].classList.remove('movable');
      tiles[key].classList.add('won');
      tiles[key].dataset.moveDir = '';
    }

    const audio = getAudio();
    if (audio) audio.playWin();

    let result = { isNewBest: false, best: null };
    if (global.SlidingPuzzleStorage && typeof global.SlidingPuzzleStorage.submitResult === 'function') {
      result = global.SlidingPuzzleStorage.submitResult(mode, size, moves, seconds);
    }

    emitStateChange();

    winTimerId = global.setTimeout(() => {
      winTimerId = null;
      if (result.isNewBest && audio) {
        audio.playNewBest();
      }
      if (typeof callbacks.onWin === 'function') {
        callbacks.onWin({
          mode,
          size,
          moves,
          seconds,
          isNewBest: result.isNewBest,
          best: result.best
        });
      }
    }, 550);
  }

  function tryMoveTile(tileVal) {
    if (paused || solved) return false;

    const idx = cells.indexOf(tileVal);
    const empty = cells.indexOf(0);
    if (idx < 0 || empty < 0) return false;

    const moveInfo = getMoveVectorForIndex(idx, empty);
    if (!moveInfo) return false;

    const step = moveInfo.dr * size + moveInfo.dc;
    const tp = posToRC(idx);
    const ep = posToRC(empty);
    const movedCount = Math.max(Math.abs(ep.r - tp.r), Math.abs(ep.c - tp.c));

    for (let cur = empty; cur !== idx; cur -= step) {
      cells[cur] = cells[cur - step];
    }
    cells[idx] = 0;

    clearHints();

    if (!started) {
      started = true;
      accumulatedMs = 0;
      startRunTimer();
    }

    moves += 1;
    const audio = getAudio();
    if (audio) audio.playSlide(movedCount);

    render();
    emitStateChange();

    if (isArraySolved(cells)) {
      handleWin();
    }

    return true;
  }

  function moveDirection(dir) {
    if (paused || solved) return false;

    const empty = cells.indexOf(0);
    const ep = posToRC(empty);
    let tr = ep.r;
    let tc = ep.c;

    // Slide the adjacent tile in the natural direction of key press into the gap.
    if (dir === 'up') tr += 1;
    else if (dir === 'down') tr -= 1;
    else if (dir === 'left') tc += 1;
    else if (dir === 'right') tc -= 1;
    else return false;

    if (tr < 0 || tr >= size || tc < 0 || tc >= size) {
      const audio = getAudio();
      if (audio) audio.playBump();
      return false;
    }

    return tryMoveTile(cells[tr * size + tc]);
  }

  function triggerHint() {
    const cfg = getConfig();
    const modeCfg = cfg ? cfg.getModeConfig(mode) : { allowHints: mode === 'classic' };
    if (!modeCfg.allowHints || paused || solved) return false;

    clearHints();
    const empty = cells.indexOf(0);
    const ep = posToRC(empty);

    for (let i = 0; i < total; i++) {
      if (cells[i] === 0) continue;
      const p = posToRC(i);
      if (p.r === ep.r || p.c === ep.c) {
        const tile = tiles[cells[i]];
        if (tile) tile.classList.add('hint');
      }
    }

    const audio = getAudio();
    if (audio) audio.playHint();

    hintTimerId = global.setTimeout(() => {
      clearHints();
    }, 1200);

    return true;
  }

  function newGame(options) {
    clearTimers();

    if (options && options.mode) {
      const cfg = getConfig();
      mode = cfg ? cfg.normalizeMode(options.mode) : (options.mode === 'single' ? 'single' : 'classic');
    }
    if (options && options.size !== undefined) {
      const cfg = getConfig();
      size = cfg ? cfg.normalizeSize(options.size) : Number(options.size);
    }
    total = size * size;

    moves = 0;
    seconds = 0;
    accumulatedMs = 0;
    timerAnchor = 0;
    started = false;
    paused = false;
    solved = false;
    dragState = null;

    cells = createShuffledCells();
    buildBoardDOM();
    render();
    updateBoardDimensions();
    global.requestAnimationFrame(updateBoardDimensions);
    emitStateChange();

    if (options && options.playShuffleSound) {
      const audio = getAudio();
      if (audio) audio.playShuffle();
    }
  }

  function setSize(nextSize) {
    const cfg = getConfig();
    const normalized = cfg ? cfg.normalizeSize(nextSize) : Number(nextSize);
    if (normalized === size) return false;

    if (global.SlidingPuzzleStorage) {
      global.SlidingPuzzleStorage.setSelectedSize(normalized);
    }
    newGame({ mode, size: normalized, playShuffleSound: true });
    return true;
  }

  function pause() {
    if (paused || solved) return false;
    paused = true;
    if (started && timerAnchor) {
      const now = global.performance ? global.performance.now() : Date.now();
      accumulatedMs += Math.max(0, now - timerAnchor);
      seconds = Math.floor(accumulatedMs / 1000);
    }
    stopRunTimer();
    dragState = null;
    emitStateChange();
    return true;
  }

  function resume() {
    if (!paused) return false;
    paused = false;
    if (started && !solved) {
      startRunTimer();
    }
    emitStateChange();
    return true;
  }

  function stop() {
    clearTimers();
    paused = false;
    dragState = null;
  }

  function getState() {
    return {
      mode,
      size,
      total,
      moves,
      seconds,
      started,
      paused,
      solved,
      inPlace: countInPlace(),
      maxInPlace: total - 1
    };
  }

  function bindBoardPointerEvents() {
    if (!tilesLayerEl) return;

    tilesLayerEl.addEventListener('pointerdown', (ev) => {
      if (paused || solved) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;

      const tileEl = ev.target && ev.target.closest ? ev.target.closest('.tile') : null;
      if (!tileEl) return;

      const tileVal = Number(tileEl.dataset.v);
      if (!Number.isFinite(tileVal) || tileVal <= 0) return;

      dragState = {
        tileVal,
        startX: ev.clientX,
        startY: ev.clientY,
        pointerId: ev.pointerId,
        resolved: false
      };

      try {
        tilesLayerEl.setPointerCapture(ev.pointerId);
      } catch (_err) {
        // Ignore if pointer capture is unavailable in synthetic tests.
      }
    });

    tilesLayerEl.addEventListener('pointermove', (ev) => {
      if (!dragState || dragState.pointerId !== ev.pointerId || dragState.resolved) return;

      const dx = ev.clientX - dragState.startX;
      const dy = ev.clientY - dragState.startY;
      const tilePx = (tilesLayerEl.clientWidth || 320) / size;
      const threshold = Math.max(14, tilePx * 0.2);

      if (Math.hypot(dx, dy) < threshold) return;

      dragState.resolved = true;

      const idx = cells.indexOf(dragState.tileVal);
      const empty = cells.indexOf(0);
      const moveInfo = idx >= 0 && empty >= 0 ? getMoveVectorForIndex(idx, empty) : null;
      if (!moveInfo) return;

      const matchesHorizontal = moveInfo.dc !== 0
        && Math.abs(dx) >= Math.abs(dy) * 0.8
        && Math.sign(dx) === moveInfo.dc;
      const matchesVertical = moveInfo.dr !== 0
        && Math.abs(dy) >= Math.abs(dx) * 0.8
        && Math.sign(dy) === moveInfo.dr;

      if (matchesHorizontal || matchesVertical) {
        tryMoveTile(dragState.tileVal);
      }
    });

    const handlePointerEnd = (ev) => {
      if (!dragState || dragState.pointerId !== ev.pointerId) return;
      const pending = dragState;
      dragState = null;

      try {
        if (tilesLayerEl.hasPointerCapture && tilesLayerEl.hasPointerCapture(ev.pointerId)) {
          tilesLayerEl.releasePointerCapture(ev.pointerId);
        }
      } catch (_err) {
        // Ignore release errors.
      }

      if (ev.type === 'pointerup' && !pending.resolved) {
        tryMoveTile(pending.tileVal);
      }
    };

    tilesLayerEl.addEventListener('pointerup', handlePointerEnd);
    tilesLayerEl.addEventListener('pointercancel', handlePointerEnd);
  }

  function init(options) {
    boardEl = global.document.getElementById('board');
    slotsEl = global.document.getElementById('board-slots');
    tilesLayerEl = global.document.getElementById('board-tiles');
    stageEl = global.document.getElementById('board-stage');

    if (options) {
      callbacks.onStateChange = options.onStateChange || null;
      callbacks.onTick = options.onTick || null;
      callbacks.onWin = options.onWin || null;
    }

    bindBoardPointerEvents();

    if (typeof global.ResizeObserver === 'function' && stageEl) {
      resizeObserver = new global.ResizeObserver(() => {
        updateBoardDimensions();
      });
      resizeObserver.observe(stageEl);
    }
    global.addEventListener('resize', updateBoardDimensions);
  }

  global.SlidingPuzzleGame = {
    init,
    newGame,
    setSize,
    moveDirection,
    tryMoveTile,
    triggerHint,
    pause,
    resume,
    stop,
    getState,
    updateBoardDimensions
  };
})(window);
