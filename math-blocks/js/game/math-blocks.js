(function (global) {
  'use strict';

  /**
   * Core Math Blocks 6x6 gameplay engine:
   * - Solvable self-avoiding path target generator
   * - Hybrid smooth click-and-drag + click-to-chain + right-click clear
   * - Forgiving cross-gap pointer hit-detection & linear path interpolation
   * - Full keyboard cursor navigation (Arrows/WASD, Space/Enter, Shift+Move, Backspace, C/Esc, H)
   * - Gravity drop, tile refill, hint system, and first-interaction 90s clock
   */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ORTHO_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  let initialized = false;
  let modeCfg = null;
  let onTimeUpCb = null;

  let board = [];
  let selected = [];
  let solution = [];
  let target = 10;
  let score = 0;
  let clears = 0;
  let timeLeft = 90;
  let revealLeft = 2;

  let playing = false;
  let paused = false;
  let clockStarted = false;
  let clearingChain = false;
  let mathEpoch = 0;
  let timerId = null;

  let cursor = { r: 2, c: 2 };
  let cursorVisible = false;

  const pointerState = {
    active: false,
    pointerId: null,
    downCell: null,
    movedToOtherCell: false,
    downAction: null,
    lastX: 0,
    lastY: 0
  };

  let els = {};
  let resizeObserver = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function cfg() {
    return global.MathBlocksConfig;
  }

  function rndVal() {
    return 1 + Math.floor(Math.random() * 9);
  }

  function keyOf(r, c) {
    return `${r},${c}`;
  }

  function isAdj(a, b) {
    return (
      Math.abs(a.r - b.r) <= 1 &&
      Math.abs(a.c - b.c) <= 1 &&
      !(a.r === b.r && a.c === b.c)
    );
  }

  function selSum() {
    return selected.reduce((sum, p) => sum + (board[p.r]?.[p.c] || 0), 0);
  }

  function cellEl(r, c) {
    const cols = cfg().COLS;
    return els.grid ? els.grid.children[r * cols + c] : null;
  }

  function setStatus(text, toneClass = '') {
    if (!els.msg) return;
    els.msg.textContent = text;
    els.msg.className = 'play-msg' + (toneClass ? ` ${toneClass}` : '');
  }

  function defaultStatusText() {
    const minC = modeCfg ? modeCfg.minChain : 2;
    if (!clockStarted) {
      return `Chain ${minC}+ touching blocks to hit ${target} — clock starts on your first move!`;
    }
    return `Build a connected chain of at least ${minC} blocks.`;
  }

  function syncClockBadge() {
    if (!els.clockBadge) return;
    if (paused) {
      els.clockBadge.textContent = 'PAUSED';
      els.clockBadge.classList.remove('is-running');
    } else if (clockStarted) {
      els.clockBadge.textContent = 'LIVE';
      els.clockBadge.classList.add('is-running');
    } else {
      els.clockBadge.textContent = 'READY';
      els.clockBadge.classList.remove('is-running');
    }
  }

  function syncHintButton() {
    if (!els.hintBtn) return;
    els.hintBtn.textContent = `HINT (${revealLeft})`;
    els.hintBtn.disabled = !playing || revealLeft <= 0;
  }

  function syncTelemetry() {
    const total = selSum();
    if (els.target) els.target.textContent = String(target);
    if (els.sum) {
      els.sum.textContent = String(total);
      els.sum.classList.toggle('is-over', total > target);
    }
    if (els.score) els.score.textContent = String(score);
    if (els.time) els.time.textContent = `${Math.max(0, timeLeft)}s`;
    if (els.timeBox) {
      els.timeBox.classList.toggle('is-urgent', clockStarted && timeLeft <= 10 && timeLeft > 0);
    }
  }

  function buildGridDom() {
    if (!els.grid) return;
    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    els.grid.innerHTML = '';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = global.document.createElement('div');
        d.className = 'cell';
        d.dataset.r = String(r);
        d.dataset.c = String(c);
        d.setAttribute('role', 'gridcell');
        els.grid.appendChild(d);
      }
    }
  }

  function newTarget() {
    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const minChain = modeCfg ? modeCfg.minChain : 2;
    const desiredLen = minChain + Math.floor(Math.random() * 2);

    let bestPath = [];
    for (let attempt = 0; attempt < 16; attempt++) {
      const start = {
        r: Math.floor(Math.random() * rows),
        c: Math.floor(Math.random() * cols)
      };
      if (board[start.r][start.c] <= 0) continue;

      const path = [start];
      while (path.length < desiredLen) {
        const last = path[path.length - 1];
        const neighbors = [];
        for (let i = 0; i < ORTHO_DIRS.length; i++) {
          const nr = last.r + ORTHO_DIRS[i][0];
          const nc = last.c + ORTHO_DIRS[i][1];
          if (
            nr >= 0 && nr < rows &&
            nc >= 0 && nc < cols &&
            board[nr][nc] > 0 &&
            !path.some((p) => p.r === nr && p.c === nc)
          ) {
            neighbors.push({ r: nr, c: nc });
          }
        }
        if (!neighbors.length) break;
        path.push(neighbors[Math.floor(Math.random() * neighbors.length)]);
      }

      if (path.length >= desiredLen) {
        bestPath = path;
        break;
      }
      if (path.length > bestPath.length) {
        bestPath = path;
      }
    }

    if (bestPath.length < minChain) {
      bestPath = Array.from({ length: minChain }, (_, c) => ({ r: 0, c }));
    }

    solution = bestPath;
    target = solution.reduce((sum, p) => sum + board[p.r][p.c], 0);
    syncTelemetry();
  }

  function renderBoard() {
    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const colors = cfg().TILE_COLORS;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = cellEl(r, c);
        if (!d) continue;
        const v = board[r][c];
        d.className = v > 0 ? 'cell' : 'cell is-empty';
        d.style.background = v > 0 ? colors[v] : 'transparent';
        d.textContent = v > 0 ? String(v) : '';
        d.setAttribute('aria-label', v > 0 ? `Row ${r + 1} Column ${c + 1}, value ${v}` : 'Empty');
      }
    }

    paintSelection();
  }

  function drawChainLine() {
    const svg = els.chainSvg;
    const stage = els.boardStage;
    const grid = els.grid;
    if (!svg || !stage || !grid) return;

    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h || selected.length < 2) {
      svg.innerHTML = '';
      svg.classList.remove('chain-line-over');
      return;
    }

    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const total = selSum();
    svg.classList.toggle('chain-line-over', total > target);

    const gridOffsetLeft = grid.offsetLeft;
    const gridOffsetTop = grid.offsetTop;
    const points = [];

    for (let i = 0; i < selected.length; i++) {
      const p = selected[i];
      const d = cellEl(p.r, p.c);
      if (!d) continue;
      const cx = gridOffsetLeft + d.offsetLeft + d.offsetWidth / 2;
      const cy = gridOffsetTop + d.offsetTop + d.offsetHeight / 2;
      points.push(`${cx.toFixed(1)},${cy.toFixed(1)}`);
    }

    if (points.length < 2) {
      svg.innerHTML = '';
      return;
    }

    const ptsStr = points.join(' ');
    svg.innerHTML = '';

    const glow = global.document.createElementNS(SVG_NS, 'polyline');
    glow.setAttribute('points', ptsStr);
    glow.setAttribute('class', 'chain-line-glow');

    const core = global.document.createElementNS(SVG_NS, 'polyline');
    core.setAttribute('points', ptsStr);
    core.setAttribute('class', 'chain-line-core');

    svg.appendChild(glow);
    svg.appendChild(core);
  }

  function paintSelection() {
    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const total = selSum();
    const isOver = total > target;

    const indexMap = new Map();
    selected.forEach((p, idx) => {
      indexMap.set(keyOf(p.r, p.c), idx);
    });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = cellEl(r, c);
        if (!d) continue;
        const idx = indexMap.get(keyOf(r, c));
        const isSel = idx !== undefined;
        const isHead = isSel && idx === selected.length - 1;
        const isCursor = cursorVisible && cursor.r === r && cursor.c === c;

        d.classList.toggle('sel', isSel);
        d.classList.toggle('is-head', isHead);
        d.classList.toggle('sel-over', isSel && isOver);
        d.classList.toggle('cursor', isCursor);

        let badge = d.querySelector('.cell-step');
        if (isSel) {
          if (!badge) {
            badge = global.document.createElement('span');
            badge.className = 'cell-step';
            d.appendChild(badge);
          }
          badge.textContent = String(idx + 1);
        } else if (badge) {
          badge.remove();
        }
      }
    }

    syncTelemetry();
    drawChainLine();
  }

  function spawnScoreFloat(cellPos, labelText) {
    if (!els.boardStage || !els.grid || !cellPos) return;
    const d = cellEl(cellPos.r, cellPos.c);
    if (!d) return;

    const popup = global.document.createElement('div');
    popup.className = 'score-float';
    popup.textContent = labelText;
    popup.style.left = `${els.grid.offsetLeft + d.offsetLeft + d.offsetWidth / 2}px`;
    popup.style.top = `${els.grid.offsetTop + d.offsetTop + d.offsetHeight / 2}px`;

    popup.addEventListener('animationend', () => popup.remove(), { once: true });
    els.boardStage.appendChild(popup);
  }

  function applyGravityAndRefill() {
    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const popped = [];

    for (let c = 0; c < cols; c++) {
      let lowestCleared = -1;
      const kept = [];

      for (let r = rows - 1; r >= 0; r--) {
        if (board[r][c] > 0) {
          kept.push(board[r][c]);
        } else if (lowestCleared === -1) {
          lowestCleared = r;
        }
      }

      while (kept.length < rows) {
        kept.push(rndVal());
      }

      for (let r = rows - 1, idx = 0; r >= 0; r--, idx++) {
        board[r][c] = kept[idx];
        if (r <= lowestCleared) {
          popped.push([r, c]);
        }
      }
    }

    renderBoard();

    for (let i = 0; i < popped.length; i++) {
      const [r, c] = popped[i];
      const d = cellEl(r, c);
      if (d) d.classList.add('pop');
    }
  }

  function stopTimer() {
    if (timerId) {
      global.clearInterval(timerId);
      timerId = null;
    }
  }

  function finishRun() {
    stopTimer();
    playing = false;
    paused = false;
    pointerState.active = false;
    mathEpoch += 1;

    if (global.MathBlocksAudio) {
      global.MathBlocksAudio.playTimeUp();
    }

    syncHintButton();
    syncTelemetry();

    if (typeof onTimeUpCb === 'function') {
      onTimeUpCb({
        mode: modeCfg ? modeCfg.id : 'classic',
        score,
        clears
      });
    }
  }

  function startTimerInterval() {
    stopTimer();
    timerId = global.setInterval(() => {
      if (!playing || paused) return;
      timeLeft -= 1;
      syncTelemetry();

      if (timeLeft <= 10 && timeLeft > 0 && global.MathBlocksAudio) {
        global.MathBlocksAudio.playTick();
      }
      if (timeLeft <= 0) {
        finishRun();
      }
    }, 1000);
  }

  function ensureClockStarted() {
    if (!playing || paused || clockStarted) return;
    clockStarted = true;
    syncClockBadge();
    syncTelemetry();
    startTimerInterval();
  }

  function updateChainMessage() {
    const total = selSum();
    const minC = modeCfg ? modeCfg.minChain : 2;

    if (selected.length === 0) {
      setStatus(defaultStatusText(), '');
      return;
    }
    if (total > target) {
      setStatus(`Over target (${total} > ${target}) — backtrack or release.`, 'is-warn');
      return;
    }
    if (total === target && selected.length < minC) {
      setStatus(`Hit ${target} in ${selected.length} — need ${minC}+ blocks! Click another tile or Right-click to clear.`, 'is-warn');
      return;
    }
    setStatus(`${total} (${selected.length} block${selected.length > 1 ? 's' : ''}) — need ${target - total} more.`, '');
  }

  function commitChain() {
    if (clearingChain || !playing || paused) return false;

    const minC = modeCfg ? modeCfg.minChain : 2;
    const total = selSum();

    if (total === target && selected.length >= minC) {
      clearingChain = true;
      pointerState.active = false;

      const vanish = [...selected];
      const chainLen = vanish.length;
      const pts = target * chainLen;

      score += pts;
      clears += 1;

      setStatus(`+${pts} · ${chainLen}-block chain!`, 'is-success');
      if (global.MathBlocksAudio) {
        global.MathBlocksAudio.playClear(chainLen);
      }

      spawnScoreFloat(vanish[vanish.length - 1], `+${pts} · ${chainLen}×`);

      for (let i = 0; i < vanish.length; i++) {
        const d = cellEl(vanish[i].r, vanish[i].c);
        if (d) d.classList.add('vanish');
      }

      selected = [];
      paintSelection();

      const epoch = mathEpoch;
      global.setTimeout(() => {
        if (epoch !== mathEpoch) return;
        for (let i = 0; i < vanish.length; i++) {
          board[vanish[i].r][vanish[i].c] = 0;
        }
        applyGravityAndRefill();
        clearingChain = false;
        newTarget();
        updateChainMessage();
      }, 180);

      return true;
    }

    if (total > target) {
      setStatus('Over the target — chain released.', 'is-warn');
      if (global.MathBlocksAudio) {
        global.MathBlocksAudio.playOverTarget();
      }
      selected = [];
      paintSelection();
      return false;
    }

    updateChainMessage();
    paintSelection();
    return false;
  }

  function cellFromPoint(x, y) {
    const grid = els.grid;
    if (!grid) return null;

    const gridRect = grid.getBoundingClientRect();
    if (
      x < gridRect.left - 4 ||
      x > gridRect.right + 4 ||
      y < gridRect.top - 4 ||
      y > gridRect.bottom + 4
    ) {
      return null;
    }

    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const stride = gridRect.width / cols;

    let bestR = -1;
    let bestC = -1;
    let bestDistSq = Infinity;
    let bestDx = Infinity;
    let bestDy = Infinity;
    let bestCellWidth = stride;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = cellEl(r, c);
        if (!d) continue;
        const rect = d.getBoundingClientRect();

        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
          return { r, c, exact: true, distToCenter: Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2)), cellWidth: rect.width };
        }

        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        const distSq = dx * dx + dy * dy;

        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestR = r;
          bestC = c;
          bestDx = dx;
          bestDy = dy;
          bestCellWidth = rect.width;
        }
      }
    }

    // Forgiving Voronoi gap hit-detection across grid gaps for fast diagonals
    if (bestR !== -1 && bestDx <= stride * 0.56 && bestDy <= stride * 0.56) {
      return {
        r: bestR,
        c: bestC,
        exact: false,
        distToCenter: Math.sqrt(bestDistSq),
        cellWidth: bestCellWidth
      };
    }

    return null;
  }

  function tryExtendOrBacktrackDrag(hit) {
    if (!hit || clearingChain || board[hit.r][hit.c] <= 0) return;

    const idx = selected.findIndex((s) => s.r === hit.r && s.c === hit.c);
    if (idx !== -1) {
      if (idx < selected.length - 1) {
        // Require entering the tile box (or close to center) to prevent gap-corner jitter
        if (!hit.exact && hit.distToCenter > hit.cellWidth * 0.44) {
          return;
        }
        pointerState.movedToOtherCell = true;
        selected = selected.slice(0, idx + 1);
        if (global.MathBlocksAudio) {
          global.MathBlocksAudio.playBacktrack(selected.length);
        }
        updateChainMessage();
        paintSelection();
      }
      return;
    }

    if (selected.length === 0 || isAdj(selected[selected.length - 1], hit)) {
      if (
        pointerState.downCell &&
        (hit.r !== pointerState.downCell.r || hit.c !== pointerState.downCell.c)
      ) {
        pointerState.movedToOtherCell = true;
      }

      selected.push({ r: hit.r, c: hit.c });
      cursor = { r: hit.r, c: hit.c };
      if (global.MathBlocksAudio) {
        global.MathBlocksAudio.playSelect(selSum());
      }

      const minC = modeCfg ? modeCfg.minChain : 2;
      if (selSum() === target && selected.length >= minC) {
        commitChain();
      } else {
        updateChainMessage();
        paintSelection();
      }
    }
  }

  function handlePointerDown(ev) {
    if (!playing || paused || clearingChain) return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;

    ev.preventDefault();
    if (global.MathBlocksAudio) {
      global.MathBlocksAudio.ensureAudio();
    }

    const hit = cellFromPoint(ev.clientX, ev.clientY);
    if (!hit || board[hit.r][hit.c] <= 0) return;

    ensureClockStarted();
    cursor = { r: hit.r, c: hit.c };
    cursorVisible = false;

    const idx = selected.findIndex((s) => s.r === hit.r && s.c === hit.c);
    let downAction = 'added';

    if (selected.length === 0) {
      selected.push({ r: hit.r, c: hit.c });
      downAction = 'added';
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    } else if (idx === selected.length - 1) {
      // Wait for pointerup: pop if clicked cleanly, or keep dragging if dragged outward
      downAction = 'candidate-pop';
    } else if (idx !== -1) {
      selected = selected.slice(0, idx + 1);
      downAction = 'trimmed';
      if (global.MathBlocksAudio) global.MathBlocksAudio.playBacktrack(selected.length);
    } else if (isAdj(selected[selected.length - 1], hit)) {
      selected.push({ r: hit.r, c: hit.c });
      downAction = 'extended';
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    } else {
      // Non-adjacent click starts a fresh chain
      selected = [{ r: hit.r, c: hit.c }];
      downAction = 'restarted';
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    }

    pointerState.active = true;
    pointerState.pointerId = ev.pointerId;
    pointerState.downCell = { r: hit.r, c: hit.c };
    pointerState.movedToOtherCell = false;
    pointerState.downAction = downAction;
    pointerState.lastX = ev.clientX;
    pointerState.lastY = ev.clientY;

    try {
      els.grid.setPointerCapture(ev.pointerId);
    } catch (_err) {
      // Ignore synthetic events where pointer capture isn't active.
    }

    const minC = modeCfg ? modeCfg.minChain : 2;
    if (selSum() === target && selected.length >= minC) {
      commitChain();
    } else {
      updateChainMessage();
      paintSelection();
    }
  }

  function handlePointerMove(ev) {
    if (!pointerState.active || !playing || paused || clearingChain) return;
    if (pointerState.pointerId !== null && ev.pointerId !== pointerState.pointerId) return;

    const dx = ev.clientX - pointerState.lastX;
    const dy = ev.clientY - pointerState.lastY;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.min(8, Math.ceil(dist / 14)));

    for (let i = 1; i <= steps; i++) {
      if (!pointerState.active || clearingChain) break;
      const t = i / steps;
      const sx = pointerState.lastX + dx * t;
      const sy = pointerState.lastY + dy * t;
      const hit = cellFromPoint(sx, sy);
      if (hit) {
        tryExtendOrBacktrackDrag(hit);
      }
    }

    pointerState.lastX = ev.clientX;
    pointerState.lastY = ev.clientY;
  }

  function handlePointerUp(ev) {
    if (!pointerState.active) return;
    if (pointerState.pointerId !== null && ev.pointerId !== undefined && ev.pointerId !== pointerState.pointerId) {
      return;
    }

    const wasDrag = pointerState.movedToOtherCell;
    const downAction = pointerState.downAction;
    pointerState.active = false;

    try {
      if (els.grid && ev.pointerId !== undefined) {
        els.grid.releasePointerCapture(ev.pointerId);
      }
    } catch (_err) {
      // Ignore release errors.
    }

    if (!playing || paused || clearingChain) return;

    if (!wasDrag && downAction === 'candidate-pop') {
      selected.pop();
      if (global.MathBlocksAudio) {
        global.MathBlocksAudio.playBacktrack(selected.length);
      }
      const minC = modeCfg ? modeCfg.minChain : 2;
      if (selected.length >= minC && selSum() === target) {
        commitChain();
      } else {
        updateChainMessage();
        paintSelection();
      }
      return;
    }

    if (selected.length > 0) {
      commitChain();
    }
  }

  function handlePointerCancel() {
    if (!pointerState.active) return;
    pointerState.active = false;
    selected = [];
    updateChainMessage();
    paintSelection();
  }

  function clearChain() {
    if (!playing || paused || clearingChain) return;
    if (selected.length === 0) return;
    selected = [];
    if (global.MathBlocksAudio) {
      global.MathBlocksAudio.playBacktrack(0);
    }
    setStatus(defaultStatusText(), '');
    paintSelection();
  }

  function popLastBlock() {
    if (!playing || paused || clearingChain) return;
    if (selected.length === 0) return;
    selected.pop();
    if (global.MathBlocksAudio) {
      global.MathBlocksAudio.playBacktrack(selected.length);
    }
    updateChainMessage();
    paintSelection();
  }

  function useHint() {
    if (!playing || paused || clearingChain || revealLeft <= 0 || !solution.length) return;
    ensureClockStarted();

    const p = solution[0];
    const d = cellEl(p.r, p.c);
    revealLeft -= 1;
    syncHintButton();

    setStatus(`Try row ${p.r + 1}, column ${p.c + 1}.`, 'is-hint');
    if (global.MathBlocksAudio) {
      global.MathBlocksAudio.playHint();
    }

    if (d) {
      d.classList.remove('hinted');
      void d.offsetWidth;
      d.classList.add('hinted');
      global.setTimeout(() => {
        if (d) d.classList.remove('hinted');
      }, 1350);
    }
  }

  function moveCursor(dr, dc, extendWithShift) {
    if (!playing || paused || clearingChain) return;

    const rows = cfg().ROWS;
    const cols = cfg().COLS;
    const prev = { ...cursor };
    const nextR = Math.max(0, Math.min(rows - 1, cursor.r + dr));
    const nextC = Math.max(0, Math.min(cols - 1, cursor.c + dc));

    cursorVisible = true;
    cursor = { r: nextR, c: nextC };

    if (!extendWithShift) {
      if ((nextR !== prev.r || nextC !== prev.c) && global.MathBlocksAudio) {
        global.MathBlocksAudio.playCursorMove();
      }
      paintSelection();
      return;
    }

    // Shift + Arrow/WASD extends the chain directly as the cursor moves
    if (board[nextR][nextC] <= 0) {
      paintSelection();
      return;
    }

    ensureClockStarted();
    const minC = modeCfg ? modeCfg.minChain : 2;

    if (nextR === prev.r && nextC === prev.c) {
      if (selected.length === 0) {
        selected.push({ r: nextR, c: nextC });
        if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
        updateChainMessage();
      }
      paintSelection();
      return;
    }

    if (selected.length === 0) {
      if (board[prev.r][prev.c] > 0) {
        selected.push(prev);
      }
      selected.push({ r: nextR, c: nextC });
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    } else {
      const idx = selected.findIndex((s) => s.r === nextR && s.c === nextC);
      if (idx !== -1) {
        if (idx < selected.length - 1) {
          selected = selected.slice(0, idx + 1);
          if (global.MathBlocksAudio) global.MathBlocksAudio.playBacktrack(selected.length);
        }
      } else if (isAdj(selected[selected.length - 1], cursor)) {
        selected.push({ r: nextR, c: nextC });
        if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
      } else {
        // Start a fresh chain along this Shift move
        selected = board[prev.r][prev.c] > 0 ? [prev, { r: nextR, c: nextC }] : [{ r: nextR, c: nextC }];
        if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
      }
    }

    const total = selSum();
    if (total === target && selected.length >= minC) {
      commitChain();
    } else if (total > target) {
      setStatus(`Over target (${total} > ${target}) — chain released.`, 'is-warn');
      if (global.MathBlocksAudio) global.MathBlocksAudio.playOverTarget();
      selected = [];
      paintSelection();
    } else {
      updateChainMessage();
      paintSelection();
    }
  }

  function activateCursorCell() {
    if (!playing || paused || clearingChain) return;
    cursorVisible = true;
    const p = { ...cursor };
    if (board[p.r][p.c] <= 0) {
      paintSelection();
      return;
    }

    ensureClockStarted();
    const minC = modeCfg ? modeCfg.minChain : 2;
    const idx = selected.findIndex((s) => s.r === p.r && s.c === p.c);

    if (selected.length === 0) {
      selected.push(p);
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    } else if (idx === selected.length - 1) {
      selected.pop();
      if (global.MathBlocksAudio) global.MathBlocksAudio.playBacktrack(selected.length);
    } else if (idx !== -1) {
      selected = selected.slice(0, idx + 1);
      if (global.MathBlocksAudio) global.MathBlocksAudio.playBacktrack(selected.length);
    } else if (isAdj(selected[selected.length - 1], p)) {
      selected.push(p);
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    } else {
      selected = [p];
      if (global.MathBlocksAudio) global.MathBlocksAudio.playSelect(selSum());
    }

    const total = selSum();
    if (total === target && selected.length >= minC) {
      commitChain();
    } else if (total > target) {
      setStatus(`Over target (${total} > ${target}) — chain released.`, 'is-warn');
      if (global.MathBlocksAudio) global.MathBlocksAudio.playOverTarget();
      selected = [];
      paintSelection();
    } else {
      updateChainMessage();
      paintSelection();
    }
  }

  function startRun(modeId) {
    modeCfg = cfg().getModeConfig(modeId);

    const rows = cfg().ROWS;
    const cols = cfg().COLS;

    stopTimer();
    mathEpoch += 1;
    board = Array.from({ length: rows }, () => Array.from({ length: cols }, rndVal));
    selected = [];
    solution = [];
    score = 0;
    clears = 0;
    timeLeft = modeCfg.durationSec;
    revealLeft = cfg().HINT_CHARGES;
    playing = true;
    paused = false;
    clockStarted = false;
    clearingChain = false;
    pointerState.active = false;
    cursor = { r: 2, c: 2 };
    cursorVisible = false;

    if (els.modeTag) {
      els.modeTag.textContent = modeCfg.shortName;
      els.modeTag.classList.toggle('mode-plus', modeCfg.id === 'plus');
    }

    newTarget();
    renderBoard();
    syncClockBadge();
    syncHintButton();
    setStatus(defaultStatusText(), '');
  }

  function pause() {
    if (!playing || paused) return;
    paused = true;
    pointerState.active = false;
    stopTimer();
    syncClockBadge();
  }

  function resume() {
    if (!playing || !paused) return;
    paused = false;
    syncClockBadge();
    if (clockStarted) {
      startTimerInterval();
    }
  }

  function stop() {
    stopTimer();
    playing = false;
    paused = false;
    pointerState.active = false;
    clearingChain = false;
    mathEpoch += 1;
  }

  function getSnapshot() {
    return {
      mode: modeCfg ? modeCfg.id : 'classic',
      modeName: modeCfg ? modeCfg.name : 'CLASSIC (2+ CHAIN)',
      score,
      clears,
      timeLeft: Math.max(0, timeLeft),
      selectedLength: selected.length,
      playing,
      paused,
      clockStarted
    };
  }

  function bindBoardEvents() {
    const grid = els.grid;
    if (!grid) return;

    grid.addEventListener('pointerdown', handlePointerDown);
    grid.addEventListener('pointermove', handlePointerMove);
    grid.addEventListener('pointerup', handlePointerUp);
    grid.addEventListener('pointercancel', handlePointerCancel);
    global.addEventListener('pointerup', handlePointerUp);
    global.addEventListener('pointercancel', handlePointerCancel);

    grid.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      clearChain();
    });

    if (els.clrBtn) {
      els.clrBtn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        clearChain();
      });
    }

    if (els.hintBtn) {
      els.hintBtn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        useHint();
      });
    }

    if (typeof global.ResizeObserver === 'function' && els.boardStage) {
      resizeObserver = new global.ResizeObserver(() => {
        drawChainLine();
      });
      resizeObserver.observe(els.boardStage);
    } else {
      global.addEventListener('resize', drawChainLine);
    }
  }

  function init(options) {
    if (initialized) return;
    initialized = true;

    onTimeUpCb = options && typeof options.onTimeUp === 'function' ? options.onTimeUp : null;

    els = {
      grid: $('grid'),
      boardStage: $('board-stage'),
      chainSvg: $('chain-svg'),
      target: $('target'),
      sum: $('sum'),
      score: $('score'),
      time: $('time'),
      timeBox: $('time-box'),
      modeTag: $('hud-mode-tag'),
      clockBadge: $('hud-clock-badge'),
      msg: $('msg'),
      clrBtn: $('clrBtn'),
      hintBtn: $('hintBtn'),
      resBtn: $('resBtn')
    };

    buildGridDom();
    bindBoardEvents();
  }

  global.MathBlocksGame = {
    init,
    startRun,
    pause,
    resume,
    stop,
    clearChain,
    popLastBlock,
    useHint,
    moveCursor,
    activateCursorCell,
    getSnapshot
  };
})(window);
