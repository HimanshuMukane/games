(function (global) {
  'use strict';

  /**
   * Core Chain Reaction gameplay engine:
   * - Classic & Reactor Chambers mode generation
   * - Orthogonal critical-mass cascade resolution & FX
   * - Hover / cursor cell charge preview + neighbor blast highlighting
   * - Optional 1-move input queue during cascades
   * - Responsive square grid scaling
   */
  let modeId = 'classic';
  let level = 1;
  let size = 6;
  let moves = 8;
  let target = 220;
  let score = 0;
  let lvlScore = 0;
  let levelStartScore = 0;
  let bestChain = 0;

  let grid = [];
  let cellEls = [];
  let exploding = {};
  let busy = false;
  let paused = false;
  let over = false;
  let runGen = 0;

  let queuedMove = null;
  let hoverPos = null;
  let cursor = { r: 0, c: 0 };

  let boardEl = null;
  let stageEl = null;
  let fxEl = null;
  let resizeObserver = null;
  let callbacks = {};

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function inB(r, c) {
    return r >= 0 && c >= 0 && r < size && c < size;
  }

  function getDIRS() {
    return global.ChainModes
      ? global.ChainModes.DIRS
      : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  }

  function getTiming() {
    return global.ChainModes
      ? global.ChainModes.TIMING
      : {
          WAVE_FLASH_MS: 190,
          WAVE_GAP_MS: 70,
          MAX_WAVES: 250,
          MOVES_BONUS_MULTIPLIER: 50,
          SCORE_PER_WAVE_CELL: 10
        };
  }

  function sleep(ms) {
    return new Promise((resolve) => {
      global.setTimeout(resolve, ms);
    });
  }

  async function waitRespectingPause(ms, gen) {
    const step = 40;
    let remaining = ms;
    while (remaining > 0) {
      if (gen !== runGen) return false;
      if (paused) {
        await sleep(step);
        continue;
      }
      const chunk = Math.min(step, remaining);
      await sleep(chunk);
      if (gen !== runGen) return false;
      if (!paused) {
        remaining -= chunk;
      }
    }
    while (paused) {
      if (gen !== runGen) return false;
      await sleep(step);
    }
    return gen === runGen;
  }

  function computeCaps() {
    const dirs = getDIRS();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = grid[r][c];
        if (cell.blocked) {
          cell.cap = 0;
          continue;
        }
        let k = 0;
        for (let i = 0; i < dirs.length; i++) {
          const rr = r + dirs[i][0];
          const cc = c + dirs[i][1];
          if (inB(rr, cc) && !grid[rr][cc].blocked) {
            k++;
          }
        }
        cell.cap = k;
      }
    }
  }

  function neighbors(r, c) {
    const dirs = getDIRS();
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const rr = r + dirs[i][0];
      const cc = c + dirs[i][1];
      if (inB(rr, cc) && !grid[rr][cc].blocked) {
        out.push(grid[rr][cc]);
      }
    }
    return out;
  }

  function findCenterOpenCell() {
    const mid = (size - 1) / 2;
    let best = { r: 0, c: 0 };
    let bestDist = Infinity;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c].blocked) continue;
        const d = Math.abs(r - mid) + Math.abs(c - mid);
        if (d < bestDist) {
          bestDist = d;
          best = { r, c };
        }
      }
    }
    return best;
  }

  function emitState() {
    if (typeof callbacks.onUpdate === 'function') {
      callbacks.onUpdate(getSnapshot());
    }
  }

  function getSnapshot() {
    const stored = global.ChainStorage
      ? global.ChainStorage.getModeStats(modeId)
      : { bestScore: 0, highestLevel: 1, bestChain: 0 };

    return {
      modeId,
      level,
      size,
      moves,
      target,
      score,
      lvlScore,
      levelStartScore,
      bestChain,
      bestScore: Math.max(stored.bestScore, score),
      busy,
      paused,
      over
    };
  }

  function newLevel(lvl) {
    runGen++;
    const cf = global.ChainModes
      ? global.ChainModes.getLevelConfig(modeId, lvl)
      : {
          level: lvl,
          size: Math.min(6 + Math.floor((lvl - 1) / 2), 9),
          moves: Math.max(4, (modeId === 'chambers' ? 7 : 8) - Math.floor((lvl - 1) / 3)),
          target: 220 + 160 * (lvl - 1),
          density: Math.min((modeId === 'chambers' ? 0.46 : 0.3) + 0.045 * lvl, modeId === 'chambers' ? 0.65 : 0.62),
          hotBias: Math.min(0.42 + 0.05 * lvl, 0.75),
          blocked: modeId === 'chambers'
            ? Math.min(3 + Math.floor(lvl / 3), 8)
            : (lvl >= 3 ? Math.min(2 + Math.floor(lvl / 3), 7) : 0)
        };

    level = cf.level;
    size = cf.size;
    moves = cf.moves;
    target = cf.target;
    lvlScore = 0;
    levelStartScore = score;
    over = false;
    busy = false;
    paused = false;
    exploding = {};
    queuedMove = null;
    hoverPos = null;

    grid = [];
    for (let r = 0; r < size; r++) {
      const row = [];
      for (let c = 0; c < size; c++) {
        row.push({ r, c, n: 0, blocked: false, cap: 4 });
      }
      grid.push(row);
    }

    // Place blocked chamber tiles while preserving >= 1 neighbor for every open cell
    let placed = 0;
    let guard = 0;
    while (placed < cf.blocked && guard++ < 500) {
      const r = Math.floor(Math.random() * size);
      const c = Math.floor(Math.random() * size);
      if (grid[r][c].blocked) continue;
      grid[r][c].blocked = true;
      computeCaps();

      let ok = true;
      for (let rr = 0; rr < size && ok; rr++) {
        for (let cc = 0; cc < size; cc++) {
          if (!grid[rr][cc].blocked && grid[rr][cc].cap < 1) {
            ok = false;
            break;
          }
        }
      }
      if (ok) {
        placed++;
      } else {
        grid[r][c].blocked = false;
      }
    }
    computeCaps();

    // Seed initial orbs
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = grid[r][c];
        if (cell.blocked) continue;
        if (Math.random() < cf.density) {
          cell.n = Math.random() < cf.hotBias
            ? cell.cap - 1
            : 1 + Math.floor(Math.random() * (cell.cap - 1));
          if (cell.n < 1) cell.n = 1;
        }
      }
    }

    // Guarantee at least 2 primed hot cells
    let hot = 0;
    const open = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = grid[r][c];
        if (!cell.blocked) {
          open.push(cell);
          if (cell.n === cell.cap - 1) hot++;
        }
      }
    }
    while (hot < 2 && open.length) {
      const idx = Math.floor(Math.random() * open.length);
      const cell = open.splice(idx, 1)[0];
      cell.n = cell.cap - 1;
      hot++;
    }

    cursor = findCenterOpenCell();

    if (global.ChainStorage) {
      global.ChainStorage.recordProgress(modeId, {
        highestLevel: level,
        score,
        bestChain
      });
    }

    buildBoard();
    emitState();
    global.requestAnimationFrame(fitBoard);
  }

  function buildBoard() {
    if (!boardEl || !fxEl) return;

    boardEl.classList.toggle('is-chambers', modeId === 'chambers');
    boardEl.classList.remove('shaking');

    const oldCells = boardEl.querySelectorAll('.cell');
    for (let i = 0; i < oldCells.length; i++) {
      oldCells[i].remove();
    }
    fxEl.innerHTML = '';

    boardEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    cellEls = [];

    for (let r = 0; r < size; r++) {
      const rowEls = [];
      for (let c = 0; c < size; c++) {
        const d = global.document.createElement('div');
        d.className = 'cell';
        d.dataset.r = String(r);
        d.dataset.c = String(c);
        d.dataset.orbs = '-1';

        const orbsWrap = global.document.createElement('div');
        orbsWrap.className = 'orbs';

        const badge = global.document.createElement('span');
        badge.className = 'cell-badge';

        const queueDot = global.document.createElement('span');
        queueDot.className = 'cell-queue-dot';

        d.appendChild(orbsWrap);
        d.appendChild(badge);
        d.appendChild(queueDot);

        d.addEventListener('mouseenter', () => onCellHover(r, c));
        d.addEventListener('click', () => onCellClick(r, c));

        boardEl.appendChild(d);
        rowEls.push(d);
      }
      cellEls.push(rowEls);
    }

    boardEl.appendChild(fxEl);
    render();
  }

  function render() {
    if (!cellEls.length) return;

    const showInspect = !over && !paused;
    const inspectPos = showInspect ? (hoverPos || cursor) : null;
    const inspectCell = inspectPos && inB(inspectPos.r, inspectPos.c)
      ? grid[inspectPos.r][inspectPos.c]
      : null;

    const neighborMap = {};
    let inspectWillBurst = false;

    if (inspectCell && !inspectCell.blocked) {
      inspectWillBurst = (inspectCell.n + 1) >= inspectCell.cap;
      const ns = neighbors(inspectCell.r, inspectCell.c);
      for (let i = 0; i < ns.length; i++) {
        neighborMap[`${ns[i].r},${ns[i].c}`] = true;
      }
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = grid[r][c];
        const d = cellEls[r][c];
        const key = `${r},${c}`;

        let cls = 'cell';
        if (cell.blocked) {
          cls += ' blocked';
        } else {
          if (cell.n > 0 && cell.n >= cell.cap - 1) {
            cls += ' hot';
          } else if (cell.n > 0 && cell.n >= cell.cap - 2) {
            cls += ' warm';
          }
          if (exploding[key]) {
            cls += ' boom';
          }
          if (showInspect && hoverPos && hoverPos.r === r && hoverPos.c === c) {
            cls += ' is-hovered';
            if (inspectWillBurst) cls += ' will-burst';
          }
          if (showInspect && cursor.r === r && cursor.c === c) {
            cls += ' is-cursor';
            if (!hoverPos && inspectWillBurst) cls += ' will-burst';
          }
          if (neighborMap[key]) {
            cls += inspectWillBurst ? ' is-neighbor-burst' : ' is-neighbor';
          }
          if (queuedMove && queuedMove.r === r && queuedMove.c === c) {
            cls += ' is-queued';
          }
        }

        if (d.className !== cls) {
          d.className = cls;
        }

        const badge = d.children[1];
        if (badge) {
          const isInspected = inspectCell && !inspectCell.blocked && inspectCell.r === r && inspectCell.c === c;
          const badgeTxt = isInspected ? `${cell.n}/${cell.cap}` : '';
          if (badge.textContent !== badgeTxt) {
            badge.textContent = badgeTxt;
          }
        }

        const dots = cell.blocked ? 0 : Math.min(cell.n, 9);
        if (d.dataset.orbs !== String(dots)) {
          d.dataset.orbs = String(dots);
          const orbsWrap = d.children[0];
          if (orbsWrap) {
            let html = '';
            for (let k = 0; k < dots; k++) {
              html += '<span class="orb"></span>';
            }
            orbsWrap.innerHTML = html;
          }
        }
      }
    }
  }

  function cellXY(cell) {
    return {
      x: ((cell.c + 0.5) / size) * 100,
      y: ((cell.r + 0.5) / size) * 100
    };
  }

  function spawnRing(cell) {
    if (!fxEl) return;
    const p = cellXY(cell);
    const el = global.document.createElement('div');
    el.className = 'ring';
    el.style.left = `${p.x}%`;
    el.style.top = `${p.y}%`;
    const pct = `${(1.9 / size) * 100}%`;
    el.style.width = pct;
    el.style.height = pct;
    el.addEventListener('animationend', () => el.remove());
    fxEl.appendChild(el);
  }

  function spawnScore(cell, wave) {
    if (!fxEl) return;
    const timing = getTiming();
    const p = cellXY(cell);
    const el = global.document.createElement('div');
    el.className = 'fs';
    el.textContent = `+${timing.SCORE_PER_WAVE_CELL * wave}`;
    el.style.left = `${p.x}%`;
    el.style.top = `${p.y}%`;
    el.addEventListener('animationend', () => el.remove());
    fxEl.appendChild(el);
  }

  function spawnChainCallout(chain, flash) {
    if (!fxEl) return;
    if (flash) {
      const flashEl = global.document.createElement('div');
      flashEl.className = 'board-flash';
      flashEl.addEventListener('animationend', () => flashEl.remove());
      fxEl.appendChild(flashEl);
    }
    const el = global.document.createElement('div');
    el.className = 'chain-callout';
    el.textContent = `CHAIN x${chain}!`;
    el.addEventListener('animationend', () => el.remove());
    fxEl.appendChild(el);
  }

  function onCellHover(r, c) {
    if (over || paused || !inB(r, c)) return;
    if (grid[r][c].blocked) {
      hoverPos = null;
    } else {
      hoverPos = { r, c };
    }
    render();
  }

  function onCellClick(r, c) {
    attemptMove(r, c);
  }

  function attemptMove(r, c) {
    if (over || paused || !inB(r, c)) return;
    const cell = grid[r][c];
    if (cell.blocked) return;

    cursor = { r, c };

    if (global.ChainAudio) {
      global.ChainAudio.ensureAudio();
    }

    if (busy) {
      queuedMove = { r, c };
      if (global.ChainAudio) {
        global.ChainAudio.playCursorTick();
      }
      render();
      return;
    }

    executeMove(r, c);
  }

  function executeMove(r, c) {
    if (over || paused || !inB(r, c)) return;
    const cell = grid[r][c];
    if (cell.blocked || moves <= 0) return;

    queuedMove = null;
    cell.n++;
    moves--;

    if (global.ChainAudio) {
      global.ChainAudio.playPlace(cell.n);
    }

    render();
    emitState();

    const gen = runGen;
    resolveCascade(gen).then((chainTotal) => {
      afterMove(chainTotal, gen);
    });
  }

  async function resolveCascade(gen) {
    const timing = getTiming();
    busy = true;
    let wave = 0;
    let chainTotal = 0;

    while (true) {
      if (gen !== runGen) return chainTotal;

      const boom = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const cell = grid[r][c];
          if (!cell.blocked && cell.n >= cell.cap) {
            boom.push(cell);
          }
        }
      }

      if (!boom.length || wave > timing.MAX_WAVES) {
        busy = false;
        exploding = {};
        render();
        return chainTotal;
      }

      wave++;
      exploding = {};
      for (let i = 0; i < boom.length; i++) {
        exploding[`${boom[i].r},${boom[i].c}`] = 1;
      }

      for (let i = 0; i < boom.length; i++) {
        const cell = boom[i];
        cell.n -= cell.cap;
        if (cell.n < 0) cell.n = 0;

        const ns = neighbors(cell.r, cell.c);
        for (let j = 0; j < ns.length; j++) {
          ns[j].n++;
        }

        spawnRing(cell);
        spawnScore(cell, wave);
        chainTotal++;
        const pts = timing.SCORE_PER_WAVE_CELL * wave;
        score += pts;
        lvlScore += pts;
      }

      if (global.ChainAudio) {
        global.ChainAudio.playCascadeBlip(wave, boom.length);
      }

      if (wave >= 3 && boardEl) {
        boardEl.classList.remove('shaking');
        void boardEl.offsetWidth;
        boardEl.classList.add('shaking');
      }

      render();
      emitState();

      const okFlash = await waitRespectingPause(timing.WAVE_FLASH_MS, gen);
      if (!okFlash) return chainTotal;

      exploding = {};
      render();

      const okGap = await waitRespectingPause(timing.WAVE_GAP_MS, gen);
      if (!okGap) return chainTotal;
    }
  }

  function afterMove(chain, gen) {
    if (gen !== runGen) return;

    if (chain > bestChain) {
      bestChain = chain;
    }
    if (chain >= 5) {
      spawnChainCallout(chain, chain >= 8);
    }

    if (global.ChainStorage) {
      global.ChainStorage.recordProgress(modeId, {
        score,
        highestLevel: level,
        bestChain
      });
    }

    emitState();

    if (lvlScore >= target) {
      levelClear();
      return;
    }
    if (moves <= 0) {
      gameOver();
      return;
    }

    if (queuedMove && !paused && !over) {
      const q = queuedMove;
      queuedMove = null;
      if (inB(q.r, q.c) && !grid[q.r][q.c].blocked) {
        executeMove(q.r, q.c);
      } else {
        render();
      }
    }
  }

  function levelClear() {
    const timing = getTiming();
    over = true;
    queuedMove = null;

    const bonus = moves * timing.MOVES_BONUS_MULTIPLIER;
    score += bonus;

    let stats = { bestScore: score, highestLevel: level + 1, bestChain };
    if (global.ChainStorage) {
      stats = global.ChainStorage.recordProgress(modeId, {
        score,
        highestLevel: level + 1,
        bestChain
      });
    }

    if (global.ChainAudio) {
      global.ChainAudio.playFanfare(true);
    }

    emitState();
    render();

    if (typeof callbacks.onLevelClear === 'function') {
      callbacks.onLevelClear({
        modeId,
        level,
        bonus,
        lvlScore,
        target,
        score,
        bestScore: stats.bestScore,
        bestChain
      });
    }
  }

  function gameOver() {
    over = true;
    queuedMove = null;

    let stats = { bestScore: score, highestLevel: level, bestChain };
    if (global.ChainStorage) {
      stats = global.ChainStorage.recordProgress(modeId, {
        score,
        highestLevel: level,
        bestChain
      });
    }

    if (global.ChainAudio) {
      global.ChainAudio.playFanfare(false);
    }

    emitState();
    render();

    if (typeof callbacks.onGameOver === 'function') {
      callbacks.onGameOver({
        modeId,
        level,
        needed: Math.max(0, target - lvlScore),
        lvlScore,
        target,
        score,
        bestScore: stats.bestScore,
        bestChain
      });
    }
  }

  function moveCursor(dr, dc) {
    if (over || paused || !grid.length) return;

    hoverPos = null;
    let nr = cursor.r + dr;
    let nc = cursor.c + dc;

    while (inB(nr, nc) && grid[nr][nc].blocked) {
      nr += dr;
      nc += dc;
    }

    if (inB(nr, nc)) {
      cursor = { r: nr, c: nc };
      if (global.ChainAudio) {
        global.ChainAudio.playCursorTick();
      }
      render();
    }
  }

  function dropAtCursor() {
    if (over || paused || !grid.length) return;
    attemptMove(cursor.r, cursor.c);
  }

  function startMode(nextModeId) {
    modeId = nextModeId === 'chambers' ? 'chambers' : 'classic';
    level = 1;
    score = 0;
    bestChain = 0;
    newLevel(1);
  }

  function retryLevel() {
    score = levelStartScore;
    newLevel(level);
  }

  function nextLevel() {
    level++;
    newLevel(level);
  }

  function restartGame() {
    level = 1;
    score = 0;
    bestChain = 0;
    newLevel(1);
  }

  function setPaused(flag) {
    paused = Boolean(flag);
    if (paused) {
      queuedMove = null;
      hoverPos = null;
    }
    render();
  }

  function stopRun() {
    runGen++;
    busy = false;
    paused = false;
    over = true;
    queuedMove = null;
    hoverPos = null;
    exploding = {};
  }

  function fitBoard() {
    if (!boardEl || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const side = Math.max(200, Math.floor(Math.min(rect.width, rect.height) - 6));
    boardEl.style.width = `${side}px`;
    boardEl.style.height = `${side}px`;
  }

  function init(opts) {
    callbacks = opts || {};
    boardEl = getEl('board');
    stageEl = getEl('board-stage');
    fxEl = getEl('fx');

    if (boardEl) {
      boardEl.addEventListener('mouseleave', () => {
        if (hoverPos) {
          hoverPos = null;
          render();
        }
      });
    }

    if (stageEl && typeof global.ResizeObserver === 'function') {
      resizeObserver = new global.ResizeObserver(fitBoard);
      resizeObserver.observe(stageEl);
    }
    global.addEventListener('resize', fitBoard);
  }

  global.ChainGame = {
    init,
    startMode,
    retryLevel,
    nextLevel,
    restartGame,
    setPaused,
    stopRun,
    moveCursor,
    dropAtCursor,
    getSnapshot,
    fitBoard
  };
})(window);
