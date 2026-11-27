(function (global) {
  'use strict';

  /**
   * Core Bubble Shooter Canvas Engine.
   * Preserves original hex-grid physics, bounce, flood-fill pop, cluster drop,
   * ceiling drop countdown, and Pocket Swap mechanics with zero per-frame allocations.
   */
  const CFG = global.BubbleModes ? global.BubbleModes.GAME_CONFIG : {
    W: 480,
    H: 640,
    R: 20,
    SPEED: 14,
    START_ROWS: 7,
    DROP_EVERY: 5,
    SX: 240,
    SY: 594,
    NEXT_X: 314,
    NEXT_Y: 594,
    DANGER: 540,
    PALETTE: ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6']
  };

  const W = CFG.W;
  const H = CFG.H;
  const R = CFG.R;
  const ROW_H = R * Math.sqrt(3);
  const SPEED = CFG.SPEED;
  const START_ROWS = CFG.START_ROWS;
  const DROP_EVERY = CFG.DROP_EVERY;
  const SX = CFG.SX;
  const SY = CFG.SY;
  const NEXT_X = CFG.NEXT_X;
  const NEXT_Y = CFG.NEXT_Y;
  const DANGER = CFG.DANGER;
  const PALETTE = CFG.PALETTE;

  const AIM_LO = -Math.PI + 0.12;
  const AIM_HI = -0.12;
  const AIM_SPEED_NORMAL = 1.65;
  const AIM_SPEED_PRECISE = 0.42;
  const FIXED_STEP_MS = 1000 / 60;
  const MAX_ROWS = 48;
  const MAX_CELLS = MAX_ROWS * 12;
  const SPRITE_SCALE = 2;
  const SPRITE_PAD = 4;
  const SPRITE_SIZE = (R + SPRITE_PAD) * 2;
  const FALL_POOL_MAX = 180;
  const PARTICLE_POOL_MAX = 96;
  const POPUP_POOL_MAX = 12;
  const STAR_COUNT = 44;
  const MAX_BOUNCES = 8;

  // DOM & rendering refs
  let cv = null;
  let ctx = null;
  let stageWrap = null;
  let resizeObserver = null;
  let currentDpr = 1;

  // Cached offscreen assets
  const bubbleSprites = new Array(PALETTE.length);
  let bgCanvas = null;

  // Pre-allocated starfield
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: ((i * 97.3) % W),
      y: ((i * 151.7) % (DANGER - 20)),
      r: (i % 3 === 0) ? 1.4 : 0.9,
      phase: i * 0.73,
      speed: 1.2 + (i % 4) * 0.45
    });
  }

  // Game state
  let mode = 'classic';
  let grid = [];
  let flip = 0;
  let score = 0;
  let best = 0;
  let shotsLeft = DROP_EVERY;
  let current = 0;
  let nextC = 0;
  let swapUsed = false;
  let swapAnimTimer = 0;
  let state = 'idle'; // 'idle' | 'play' | 'over'
  let paused = false;
  let running = false;
  let aimRad = -Math.PI / 2;
  let flashText = '';
  let flashTimer = 0;
  let maxBubbleBottom = 0;
  let bubblesPopped = 0;
  let clustersDropped = 0;
  let clears = 0;

  // Moving bubble (reusable single object)
  const moving = {
    active: false,
    x: SX,
    y: SY,
    vx: 0,
    vy: 0,
    color: 0
  };

  // Pre-allocated pools
  const fallingPool = [];
  for (let i = 0; i < FALL_POOL_MAX; i++) {
    fallingPool.push({ active: false, x: 0, y: 0, vy: 0, vr: 0, rot: 0, color: 0 });
  }

  const particlePool = [];
  for (let i = 0; i < PARTICLE_POOL_MAX; i++) {
    particlePool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#ffffff'
    });
  }

  const popupPool = [];
  for (let i = 0; i < POPUP_POOL_MAX; i++) {
    popupPool.push({
      active: false,
      x: 0,
      y: 0,
      vy: -0.9,
      life: 0,
      maxLife: 1,
      text: '',
      color: '#ffffff'
    });
  }

  // Reusable scratch buffers for zero-GC graph traversal
  const colorPool = new Int8Array(PALETTE.length);
  const nbrR = new Int16Array(6);
  const nbrC = new Int16Array(6);
  const visitedStamp = new Uint32Array(MAX_CELLS);
  const stackR = new Int16Array(MAX_CELLS);
  const stackC = new Int16Array(MAX_CELLS);
  const clusterR = new Int16Array(MAX_CELLS);
  const clusterC = new Int16Array(MAX_CELLS);
  const bounceX = new Float32Array(MAX_BOUNCES);
  const bounceY = new Float32Array(MAX_BOUNCES);
  let stampSeq = 1;

  // Input state
  const keysHeld = {
    left: false,
    right: false,
    shift: false
  };
  let activeTouchId = null;
  let touchStartedOnSwap = false;
  let lastWheelSwapAt = 0;

  // Loop timing
  let rafId = 0;
  let lastTs = 0;
  let accumMs = 0;
  let elapsedSec = 0;

  // Callbacks
  let callbacks = {
    onHudUpdate: null,
    onGameOver: null
  };

  function sfx(name, arg) {
    if (global.BubbleAudio && typeof global.BubbleAudio[name] === 'function') {
      global.BubbleAudio[name](arg);
    }
  }

  function tintColor(hex, t) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const m = (v) => Math.max(0, Math.min(255, Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t))));
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }

  function buildBubbleSprites() {
    const pxSize = SPRITE_SIZE * SPRITE_SCALE;
    const center = (SPRITE_SIZE / 2);

    for (let i = 0; i < PALETTE.length; i++) {
      const color = PALETTE[i];
      const off = global.document.createElement('canvas');
      off.width = pxSize;
      off.height = pxSize;
      const octx = off.getContext('2d');
      octx.setTransform(SPRITE_SCALE, 0, 0, SPRITE_SCALE, 0, 0);

      const grad = octx.createRadialGradient(
        center - R * 0.35,
        center - R * 0.4,
        R * 0.16,
        center,
        center,
        R
      );
      grad.addColorStop(0, tintColor(color, 0.72));
      grad.addColorStop(0.45, color);
      grad.addColorStop(0.88, tintColor(color, -0.32));
      grad.addColorStop(1, tintColor(color, -0.5));

      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(center, center, R - 1, 0, Math.PI * 2);
      octx.fill();

      // Subtle crisp rim
      octx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      octx.lineWidth = 1;
      octx.beginPath();
      octx.arc(center, center, R - 1.5, 0, Math.PI * 2);
      octx.stroke();

      // Specular gloss highlight
      octx.save();
      octx.translate(center - R * 0.34, center - R * 0.36);
      octx.rotate(-0.55);
      octx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      octx.beginPath();
      octx.ellipse(0, 0, R * 0.27, R * 0.14, 0, 0, Math.PI * 2);
      octx.fill();
      octx.restore();

      bubbleSprites[i] = off;
    }
  }

  function buildBackgroundCanvas() {
    const off = global.document.createElement('canvas');
    off.width = W;
    off.height = H;
    const bctx = off.getContext('2d');

    const grad = bctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#141a33');
    grad.addColorStop(0.6, '#0e1326');
    grad.addColorStop(1, '#090d1a');
    bctx.fillStyle = grad;
    bctx.fillRect(0, 0, W, H);

    // Subtle hex-lattice backdrop lines inside playfield
    bctx.strokeStyle = 'rgba(148, 163, 184, 0.035)';
    bctx.lineWidth = 1;
    for (let r = 0; r < 16; r++) {
      const y = R + r * ROW_H;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(W, y);
      bctx.stroke();
    }

    // Subtle side bounce rail glow
    bctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    bctx.fillRect(0, 0, 3, H);
    bctx.fillRect(W - 3, 0, 3, H);

    // Launcher base deck zone below DANGER
    const deckGrad = bctx.createLinearGradient(0, DANGER, 0, H);
    deckGrad.addColorStop(0, 'rgba(6, 9, 20, 0)');
    deckGrad.addColorStop(1, 'rgba(6, 9, 20, 0.68)');
    bctx.fillStyle = deckGrad;
    bctx.fillRect(0, DANGER, W, H - DANGER);

    bgCanvas = off;
  }

  // Hex grid helpers
  function par(r) {
    return (r + flip) & 1;
  }

  function cols(r) {
    return par(r) === 0 ? 12 : 11;
  }

  function cx(r, c) {
    return R + c * 2 * R + (par(r) ? R : 0);
  }

  function cy(r) {
    return R + r * ROW_H;
  }

  function get(r, c) {
    if (r < 0 || r >= grid.length) return -1;
    const row = grid[r];
    if (!row || c < 0 || c >= row.length) return -1;
    return row[c];
  }

  function blankRow(r) {
    return new Int8Array(cols(r)).fill(-1);
  }

  function set(r, c, colorIdx) {
    while (grid.length <= r) {
      grid.push(blankRow(grid.length));
    }
    if (c >= 0 && c < grid[r].length) {
      grid[r][c] = colorIdx;
    }
  }

  function pickColor() {
    let mask = 0;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < row.length; c++) {
        const v = row[c];
        if (v >= 0) mask |= (1 << v);
      }
    }
    if (mask === 0) {
      return (Math.random() * PALETTE.length) | 0;
    }
    let count = 0;
    for (let i = 0; i < PALETTE.length; i++) {
      if (mask & (1 << i)) {
        colorPool[count++] = i;
      }
    }
    return colorPool[(Math.random() * count) | 0];
  }

  function filledRow(r) {
    const row = blankRow(r);
    for (let c = 0; c < row.length; c++) {
      row[c] = pickColor();
    }
    return row;
  }

  function isRowEmpty(row) {
    for (let c = 0; c < row.length; c++) {
      if (row[c] >= 0) return false;
    }
    return true;
  }

  function fillNbrs(r, c) {
    let count = 0;
    const p = par(r);
    // Same row neighbors
    if (c - 1 >= 0) { nbrR[count] = r; nbrC[count] = c - 1; count++; }
    if (c + 1 < cols(r)) { nbrR[count] = r; nbrC[count] = c + 1; count++; }

    const cLeft = p === 0 ? c - 1 : c;
    const cRight = p === 0 ? c : c + 1;

    if (r - 1 >= 0) {
      const upCols = cols(r - 1);
      if (cLeft >= 0 && cLeft < upCols) { nbrR[count] = r - 1; nbrC[count] = cLeft; count++; }
      if (cRight >= 0 && cRight < upCols) { nbrR[count] = r - 1; nbrC[count] = cRight; count++; }
    }

    const dnCols = cols(r + 1);
    if (cLeft >= 0 && cLeft < dnCols) { nbrR[count] = r + 1; nbrC[count] = cLeft; count++; }
    if (cRight >= 0 && cRight < dnCols) { nbrR[count] = r + 1; nbrC[count] = cRight; count++; }

    return count;
  }

  function hasOccupiedNeighbor(r, c) {
    const p = par(r);
    if (get(r, c - 1) >= 0 || get(r, c + 1) >= 0) return true;
    const cLeft = p === 0 ? c - 1 : c;
    const cRight = p === 0 ? c : c + 1;
    if (r - 1 >= 0 && (get(r - 1, cLeft) >= 0 || get(r - 1, cRight) >= 0)) return true;
    if (get(r + 1, cLeft) >= 0 || get(r + 1, cRight) >= 0) return true;
    return false;
  }

  function nextStamp() {
    stampSeq++;
    if (stampSeq >= 0x7fffffff) {
      visitedStamp.fill(0);
      stampSeq = 1;
    }
    return stampSeq;
  }

  function spawnFalling(x, y, colorIdx) {
    for (let i = 0; i < FALL_POOL_MAX; i++) {
      const f = fallingPool[i];
      if (!f.active) {
        f.active = true;
        f.x = x;
        f.y = y;
        f.vy = -2 - Math.random() * 2;
        f.vr = (Math.random() - 0.5) * 0.3;
        f.rot = 0;
        f.color = colorIdx;
        return;
      }
    }
  }

  function spawnParticles(x, y, colorHex, count) {
    let spawned = 0;
    for (let i = 0; i < PARTICLE_POOL_MAX && spawned < count; i++) {
      const p = particlePool[i];
      if (!p.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 3.8;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 0.6;
        p.maxLife = 0.28 + Math.random() * 0.22;
        p.life = p.maxLife;
        p.size = 2.2 + Math.random() * 2.5;
        p.color = colorHex;
        spawned++;
      }
    }
  }

  function spawnPopup(x, y, text, color) {
    for (let i = 0; i < POPUP_POOL_MAX; i++) {
      const pop = popupPool[i];
      if (!pop.active) {
        pop.active = true;
        pop.x = Math.max(46, Math.min(W - 46, x));
        pop.y = Math.max(26, Math.min(DANGER - 20, y));
        pop.vy = -0.85;
        pop.maxLife = 0.78;
        pop.life = pop.maxLife;
        pop.text = text;
        pop.color = color || '#ffd76a';
        return;
      }
    }
  }

  function clearPools() {
    for (let i = 0; i < FALL_POOL_MAX; i++) fallingPool[i].active = false;
    for (let i = 0; i < PARTICLE_POOL_MAX; i++) particlePool[i].active = false;
    for (let i = 0; i < POPUP_POOL_MAX; i++) popupPool[i].active = false;
  }

  function recomputeDangerMetrics() {
    let maxB = 0;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      const yBottom = cy(r) + R;
      for (let c = 0; c < row.length; c++) {
        if (row[c] >= 0 && yBottom > maxB) {
          maxB = yBottom;
        }
      }
    }
    maxBubbleBottom = maxB;
  }

  function emitHud() {
    if (typeof callbacks.onHudUpdate === 'function') {
      callbacks.onHudUpdate({
        mode,
        score,
        best: Math.max(best, score),
        shotsLeft,
        dropEvery: DROP_EVERY,
        swapAvailable: mode === 'swap' && !swapUsed && !moving.active && state === 'play',
        swapUsed,
        moving: moving.active,
        state,
        paused
      });
    }
  }

  function addRow() {
    flip ^= 1;
    grid.unshift(filledRow(0));
  }

  function resolve(r, c) {
    const col = get(r, c);
    if (col < 0) return;

    // Pass 1: Flood-fill connected same-color cluster
    const clusterStamp = nextStamp();
    let stackTop = 0;
    let clusterLen = 0;
    let sumX = 0;
    let sumY = 0;

    if (r < MAX_ROWS) {
      visitedStamp[r * 12 + c] = clusterStamp;
      stackR[stackTop] = r;
      stackC[stackTop] = c;
      stackTop++;
    }

    while (stackTop > 0) {
      stackTop--;
      const ar = stackR[stackTop];
      const ac = stackC[stackTop];
      if (get(ar, ac) !== col) continue;

      clusterR[clusterLen] = ar;
      clusterC[clusterLen] = ac;
      clusterLen++;
      sumX += cx(ar, ac);
      sumY += cy(ar);

      const nCount = fillNbrs(ar, ac);
      for (let i = 0; i < nCount; i++) {
        const nr = nbrR[i];
        const nc = nbrC[i];
        if (nr < MAX_ROWS && get(nr, nc) === col) {
          const idx = nr * 12 + nc;
          if (visitedStamp[idx] !== clusterStamp) {
            visitedStamp[idx] = clusterStamp;
            stackR[stackTop] = nr;
            stackC[stackTop] = nc;
            stackTop++;
          }
        }
      }
    }

    let popped = false;
    if (clusterLen >= 3) {
      popped = true;
      const popPts = clusterLen * 10;
      score += popPts;
      bubblesPopped += clusterLen;

      const colorHex = PALETTE[col];
      for (let i = 0; i < clusterLen; i++) {
        const cr = clusterR[i];
        const cc = clusterC[i];
        grid[cr][cc] = -1;
        spawnParticles(cx(cr, cc), cy(cr), colorHex, 6);
      }
      spawnPopup(sumX / clusterLen, sumY / clusterLen, '+' + popPts, '#ffffff');

      // Pass 2: Find all bubbles anchored to row 0
      const connStamp = nextStamp();
      stackTop = 0;
      const row0Cols = cols(0);
      for (let c2 = 0; c2 < row0Cols; c2++) {
        if (get(0, c2) >= 0) {
          visitedStamp[c2] = connStamp;
          stackR[stackTop] = 0;
          stackC[stackTop] = c2;
          stackTop++;
        }
      }

      while (stackTop > 0) {
        stackTop--;
        const ar = stackR[stackTop];
        const ac = stackC[stackTop];
        const nCount = fillNbrs(ar, ac);
        for (let i = 0; i < nCount; i++) {
          const nr = nbrR[i];
          const nc = nbrC[i];
          if (nr < MAX_ROWS && get(nr, nc) >= 0) {
            const idx = nr * 12 + nc;
            if (visitedStamp[idx] !== connStamp) {
              visitedStamp[idx] = connStamp;
              stackR[stackTop] = nr;
              stackC[stackTop] = nc;
              stackTop++;
            }
          }
        }
      }

      // Detach floating bubbles
      let dropped = 0;
      let dropSumX = 0;
      let dropSumY = 0;
      for (let r2 = 0; r2 < grid.length; r2++) {
        const row = grid[r2];
        for (let c2 = 0; c2 < row.length; c2++) {
          const val = row[c2];
          if (val >= 0 && (r2 >= MAX_ROWS || visitedStamp[r2 * 12 + c2] !== connStamp)) {
            const bx = cx(r2, c2);
            const by = cy(r2);
            spawnFalling(bx, by, val);
            row[c2] = -1;
            dropped++;
            dropSumX += bx;
            dropSumY += by;
          }
        }
      }

      if (dropped > 0) {
        const dropPts = dropped * 15;
        score += dropPts;
        clustersDropped += dropped;
        spawnPopup(dropSumX / dropped, dropSumY / dropped + 18, 'DROP +' + dropPts + '!', '#34d399');
      }

      sfx('pop', Math.min(6, clusterLen + dropped));
      if (dropped >= 3) {
        sfx('coin');
      }
    } else {
      sfx('clack');
    }

    if (!popped) {
      shotsLeft--;
      if (shotsLeft <= 0) {
        addRow();
        shotsLeft = DROP_EVERY;
        sfx('bad');
      }
    }

    while (grid.length > 0 && isRowEmpty(grid[grid.length - 1])) {
      grid.pop();
    }

    if (grid.length === 0) {
      score += 400;
      clears++;
      flashText = 'BOARD CLEARED! +400';
      flashTimer = 1.5;
      sfx('win');
      for (let i = 0; i < START_ROWS; i++) {
        grid.push(filledRow(i));
      }
    }

    recomputeDangerMetrics();
    if (maxBubbleBottom >= DANGER) {
      state = 'over';
      const result = global.BubbleStorage
        ? global.BubbleStorage.submitScore(mode, score)
        : { isNewBest: score > best, best: Math.max(best, score) };
      best = result.best;
      sfx('lose');
      emitHud();
      if (typeof callbacks.onGameOver === 'function') {
        callbacks.onGameOver({
          mode,
          score,
          best,
          isNewBest: result.isNewBest,
          bubblesPopped,
          clustersDropped,
          clears
        });
      }
      return;
    }

    emitHud();
  }

  function snap() {
    let br = -1;
    let bc = -1;
    let bd = Infinity;
    const maxR = Math.max(grid.length, Math.ceil(moving.y / ROW_H) + 2);

    for (let r = 0; r <= maxR; r++) {
      const cLen = cols(r);
      const y = cy(r);
      for (let c = 0; c < cLen; c++) {
        if (get(r, c) >= 0) continue;
        if (r !== 0 && !hasOccupiedNeighbor(r, c)) continue;
        const dx = cx(r, c) - moving.x;
        const dy = y - moving.y;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          br = r;
          bc = c;
        }
      }
    }

    if (br < 0) {
      moving.active = false;
      emitHud();
      return;
    }

    const colorIdx = moving.color;
    moving.active = false;
    set(br, bc, colorIdx);
    resolve(br, bc);
  }

  function aimFromPoint(x, y) {
    let a = Math.atan2(y - SY, x - SX);
    if (a >= 0) {
      a = a <= Math.PI / 2 ? AIM_HI : AIM_LO;
    } else {
      a = Math.min(AIM_HI, Math.max(AIM_LO, a));
    }
    aimRad = a;
  }

  function fire() {
    if (state !== 'play' || paused || moving.active) return false;
    moving.active = true;
    moving.x = SX;
    moving.y = SY;
    moving.vx = Math.cos(aimRad) * SPEED;
    moving.vy = Math.sin(aimRad) * SPEED;
    moving.color = current;

    current = nextC;
    swapUsed = false;
    nextC = pickColor();

    sfx('shoot');
    emitHud();
    return true;
  }

  function swapBubble() {
    if (mode !== 'swap' || swapUsed || moving.active || state !== 'play' || paused) {
      return false;
    }
    const tmp = current;
    current = nextC;
    nextC = tmp;
    swapUsed = true;
    swapAnimTimer = 0.18;
    sfx('swap');
    emitHud();
    return true;
  }

  function stepFixed() {
    const dtSec = FIXED_STEP_MS / 1000;
    elapsedSec += dtSec;

    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dtSec);
      if (flashTimer === 0) flashText = '';
    }

    if (swapAnimTimer > 0) {
      swapAnimTimer = Math.max(0, swapAnimTimer - dtSec);
    }

    // Smooth keyboard aiming
    if (state === 'play' && !paused) {
      const dir = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
      if (dir !== 0) {
        const speed = keysHeld.shift ? AIM_SPEED_PRECISE : AIM_SPEED_NORMAL;
        aimRad = Math.min(AIM_HI, Math.max(AIM_LO, aimRad + dir * speed * dtSec));
      }
    }

    // Moving shot physics
    if (moving.active && !paused && state === 'play') {
      moving.x += moving.vx;
      moving.y += moving.vy;

      let bounced = false;
      if (moving.x < R) {
        moving.x = R;
        moving.vx *= -1;
        bounced = true;
      } else if (moving.x > W - R) {
        moving.x = W - R;
        moving.vx *= -1;
        bounced = true;
      }
      if (bounced) {
        sfx('bounce');
        spawnParticles(moving.x, moving.y, '#38bdf8', 4);
      }

      if (moving.y <= R) {
        moving.y = R;
        snap();
      } else {
        const hitDistSq = (2 * R - 2) * (2 * R - 2);
        let collided = false;
        outer:
        for (let r = 0; r < grid.length; r++) {
          const row = grid[r];
          const by = cy(r);
          for (let c = 0; c < row.length; c++) {
            if (row[c] < 0) continue;
            const dx = cx(r, c) - moving.x;
            const dy = by - moving.y;
            if (dx * dx + dy * dy < hitDistSq) {
              collided = true;
              break outer;
            }
          }
        }
        if (collided) {
          snap();
        }
      }

      if (moving.active && moving.y > H + 60) {
        moving.active = false;
        emitHud();
      }
    }

    // Falling detached clusters
    for (let i = 0; i < FALL_POOL_MAX; i++) {
      const f = fallingPool[i];
      if (!f.active) continue;
      f.vy += 0.5;
      f.y += f.vy;
      f.rot += f.vr;
      if (f.y >= H + 60) {
        f.active = false;
      }
    }

    // Pop particles
    for (let i = 0; i < PARTICLE_POOL_MAX; i++) {
      const p = particlePool[i];
      if (!p.active) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12;
      p.life -= dtSec;
      if (p.life <= 0) {
        p.active = false;
      }
    }

    // Floating score popups
    for (let i = 0; i < POPUP_POOL_MAX; i++) {
      const pop = popupPool[i];
      if (!pop.active) continue;
      pop.y += pop.vy;
      pop.life -= dtSec;
      if (pop.life <= 0) {
        pop.active = false;
      }
    }
  }

  function hitBubble(x, y) {
    const hitSq = 4 * R * R;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      const by = cy(r);
      for (let c = 0; c < row.length; c++) {
        if (row[c] < 0) continue;
        const dx = cx(r, c) - x;
        const dy = by - y;
        if (dx * dx + dy * dy < hitSq) {
          return true;
        }
      }
    }
    return false;
  }

  function drawSprite(colorIdx, x, y, rad) {
    const sprite = bubbleSprites[colorIdx];
    if (!sprite) return;
    const scale = (rad || R) / R;
    const drawSize = SPRITE_SIZE * scale;
    const half = drawSize / 2;
    ctx.drawImage(sprite, x - half, y - half, drawSize, drawSize);
  }

  function drawAim() {
    if (state !== 'play' || moving.active) return;

    let x = SX;
    let y = SY;
    let dx = Math.cos(aimRad);
    let dy = Math.sin(aimRad);
    let len = 0;
    let bCount = 0;

    // Outer subtle glow path
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    while (len < 900) {
      x += dx * 4;
      y += dy * 4;
      len += 4;
      if (x < R) {
        x = R;
        dx *= -1;
        if (bCount < MAX_BOUNCES) {
          bounceX[bCount] = x;
          bounceY[bCount] = y;
          bCount++;
        }
      } else if (x > W - R) {
        x = W - R;
        dx *= -1;
        if (bCount < MAX_BOUNCES) {
          bounceX[bCount] = x;
          bounceY[bCount] = y;
          bCount++;
        }
      }
      ctx.lineTo(x, y);
      if (y < R + 1 || hitBubble(x, y)) break;
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 8]);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Wall bounce reflection sparks
    ctx.fillStyle = '#38bdf8';
    for (let i = 0; i < bCount; i++) {
      ctx.beginPath();
      ctx.arc(bounceX[i], bounceY[i], 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Target landing reticle ring
    ctx.strokeStyle = PALETTE[current] || '#ffffff';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, R * 0.48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawCannon() {
    const curColor = PALETTE[current] || '#38bdf8';

    // Directional turret barrel line behind current orb
    ctx.save();
    ctx.translate(SX, SY);
    ctx.rotate(aimRad);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(0, -6, R + 13, 12, 4);
    } else {
      ctx.rect(0, -6, R + 13, 12);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Outer launcher ring
    ctx.strokeStyle = mode === 'swap' ? '#a855f7' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(SX, SY, R + 5, 0, Math.PI * 2);
    ctx.stroke();

    // Current bubble inside cannon
    const popScale = swapAnimTimer > 0 ? 1 + Math.sin((swapAnimTimer / 0.18) * Math.PI) * 0.14 : 1;
    drawSprite(current, SX, SY, R * popScale);

    // Subtle color glow aura on cannon ring
    ctx.strokeStyle = curColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(SX, SY, R + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // NEXT bubble slot
    const nextRad = R * 0.72;
    ctx.fillStyle = '#9fb0e0';
    ctx.font = '700 10px "Orbitron", "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEXT', NEXT_X, NEXT_Y - 22);

    if (mode === 'swap') {
      const ready = !swapUsed && !moving.active && state === 'play';
      const pulse = ready ? 0.55 + 0.35 * Math.sin(elapsedSec * 5) : 0.25;

      // Pocket Swap badge ring around NEXT bubble
      ctx.save();
      ctx.strokeStyle = ready ? '#c084fc' : '#475569';
      ctx.globalAlpha = ready ? pulse : 0.45;
      ctx.lineWidth = ready ? 2.4 : 1.5;
      if (!ready) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(NEXT_X, NEXT_Y, nextRad + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Curved double swap arrow indicator between SX and NEXT_X
      const midX = (SX + NEXT_X) / 2;
      ctx.globalAlpha = ready ? 0.95 : 0.32;
      ctx.strokeStyle = ready ? '#fbbf24' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(midX, SY - 2, 11, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(midX, SY + 2, 11, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      // Label below NEXT bubble showing swap status
      ctx.fillStyle = ready ? '#e9d5ff' : '#64748b';
      ctx.font = '700 9px "Orbitron", "Chakra Petch", sans-serif';
      ctx.fillText(ready ? '⇄ SWAP' : 'USED', NEXT_X, NEXT_Y + 28);
      ctx.restore();
    }

    drawSprite(nextC, NEXT_X, NEXT_Y, nextRad);
  }

  function draw() {
    if (!ctx) return;

    ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);

    // Static cosmic background
    if (bgCanvas) {
      ctx.drawImage(bgCanvas, 0, 0);
    } else {
      ctx.clearRect(0, 0, W, H);
    }

    // Subtle twinkling stars
    ctx.fillStyle = '#e2e8f0';
    for (let i = 0; i < STAR_COUNT; i++) {
      const s = stars[i];
      const alpha = 0.18 + 0.3 * (0.5 + 0.5 * Math.sin(elapsedSec * s.speed + s.phase));
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Danger threshold line (pulses stronger if bubbles approach DANGER)
    const dangerNear = maxBubbleBottom >= DANGER - ROW_H * 2;
    const dangerAlpha = dangerNear
      ? 0.55 + 0.35 * Math.sin(elapsedSec * 7)
      : 0.45;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 113, 133, ${dangerAlpha.toFixed(3)})`;
    ctx.lineWidth = dangerNear ? 2.5 : 1.8;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, DANGER);
    ctx.lineTo(W, DANGER);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Grid bubbles
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      const by = cy(r);
      for (let c = 0; c < row.length; c++) {
        const val = row[c];
        if (val >= 0) {
          drawSprite(val, cx(r, c), by, R);
        }
      }
    }

    // Falling detached clusters
    for (let i = 0; i < FALL_POOL_MAX; i++) {
      const f = fallingPool[i];
      if (!f.active) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      drawSprite(f.color, 0, 0, R);
      ctx.restore();
    }

    // Aim trajectory
    drawAim();

    // Active projectile
    if (moving.active) {
      drawSprite(moving.color, moving.x, moving.y, R);
    }

    // Cannon + Next + Pocket Swap UI
    drawCannon();

    // Pop particles
    for (let i = 0; i < PARTICLE_POOL_MAX; i++) {
      const p = particlePool[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score popups
    ctx.textAlign = 'center';
    ctx.font = '800 14px "Orbitron", "Chakra Petch", sans-serif';
    for (let i = 0; i < POPUP_POOL_MAX; i++) {
      const pop = popupPool[i];
      if (!pop.active) continue;
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = '#02040a';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // Board cleared banner flash
    if (flashText) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '900 22px "Orbitron", "Chakra Petch", sans-serif';
      ctx.fillStyle = 'rgba(2, 4, 10, 0.85)';
      ctx.fillText(flashText, W / 2 + 2, H / 2 - 38);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(flashText, W / 2, H / 2 - 40);
      ctx.restore();
    }
  }

  function loop(ts) {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    const delta = Math.min(50, Math.max(0, ts - lastTs));
    lastTs = ts;

    if (!paused) {
      accumMs += delta;
      let steps = 0;
      while (accumMs >= FIXED_STEP_MS && steps < 4) {
        stepFixed();
        accumMs -= FIXED_STEP_MS;
        steps++;
      }
      if (steps >= 4) accumMs = 0;
    }

    draw();
    rafId = global.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (running) return;
    running = true;
    lastTs = 0;
    accumMs = 0;
    rafId = global.requestAnimationFrame(loop);
  }

  function stopLoop() {
    running = false;
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function updateCanvasResolution() {
    if (!cv) return;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    currentDpr = dpr;
    const targetW = Math.round(W * dpr);
    const targetH = Math.round(H * dpr);
    if (cv.width !== targetW || cv.height !== targetH) {
      cv.width = targetW;
      cv.height = targetH;
    }
  }

  function layoutCanvas() {
    if (!cv || !stageWrap) return;
    const style = global.getComputedStyle(stageWrap);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);

    const availW = Math.max(180, stageWrap.clientWidth - padX - 6);
    const availH = Math.max(240, stageWrap.clientHeight - padY - 6);

    const scale = Math.min(availW / W, availH / H);
    const cssW = Math.floor(W * scale);
    const cssH = Math.floor(H * scale);

    cv.style.width = cssW + 'px';
    cv.style.height = cssH + 'px';

    updateCanvasResolution();
    draw();
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = cv.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: SX, y: 0 };
    return {
      x: (clientX - rect.left) * (W / rect.width),
      y: (clientY - rect.top) * (H / rect.height)
    };
  }

  function isSwapSpot(lx, ly) {
    if (mode !== 'swap') return false;
    const dx = lx - NEXT_X;
    const dy = ly - NEXT_Y;
    return dx * dx + dy * dy <= (R * 1.45) * (R * 1.45);
  }

  function clearHeldKeys() {
    keysHeld.left = false;
    keysHeld.right = false;
    keysHeld.shift = false;
  }

  function bindCanvasInput() {
    if (!cv) return;

    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (state !== 'play' || paused || mode !== 'swap') return;
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - lastWheelSwapAt < 180) return;
      if (swapBubble()) {
        lastWheelSwapAt = now;
      }
    }, { passive: false });

    cv.addEventListener('pointerdown', (e) => {
      if (state !== 'play' || paused) return;

      if (e.pointerType === 'touch') {
        e.preventDefault();
        if (activeTouchId !== null) return;
        activeTouchId = e.pointerId;
        try { cv.setPointerCapture(e.pointerId); } catch (_err) {}
        const pt = toLogicalCoords(e.clientX, e.clientY);
        touchStartedOnSwap = isSwapSpot(pt.x, pt.y);
        if (!touchStartedOnSwap) {
          aimFromPoint(pt.x, pt.y);
        }
        return;
      }

      // Mouse / Pen
      if (e.button === 2) {
        e.preventDefault();
        if (mode === 'swap') {
          swapBubble();
        }
        return;
      }

      if (e.button === 0) {
        e.preventDefault();
        const pt = toLogicalCoords(e.clientX, e.clientY);
        if (isSwapSpot(pt.x, pt.y)) {
          swapBubble();
        } else {
          aimFromPoint(pt.x, pt.y);
          fire();
        }
      }
    });

    cv.addEventListener('pointermove', (e) => {
      if (state !== 'play' || paused) return;

      if (e.pointerType === 'touch') {
        if (e.pointerId !== activeTouchId) return;
        e.preventDefault();
        const pt = toLogicalCoords(e.clientX, e.clientY);
        if (touchStartedOnSwap && !isSwapSpot(pt.x, pt.y)) {
          touchStartedOnSwap = false;
        }
        if (!touchStartedOnSwap) {
          aimFromPoint(pt.x, pt.y);
        }
        return;
      }

      const pt = toLogicalCoords(e.clientX, e.clientY);
      aimFromPoint(pt.x, pt.y);
    });

    cv.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && e.pointerId === activeTouchId) {
        e.preventDefault();
        const pt = toLogicalCoords(e.clientX, e.clientY);
        activeTouchId = null;
        try { cv.releasePointerCapture(e.pointerId); } catch (_err) {}
        if (state === 'play' && !paused) {
          if (touchStartedOnSwap) {
            touchStartedOnSwap = false;
            swapBubble();
          } else {
            aimFromPoint(pt.x, pt.y);
            fire();
          }
        }
        touchStartedOnSwap = false;
      }
    });

    const resetTouch = (e) => {
      if (e.pointerId === activeTouchId) {
        activeTouchId = null;
        touchStartedOnSwap = false;
      }
    };
    cv.addEventListener('pointercancel', resetTouch);
    cv.addEventListener('lostpointercapture', resetTouch);

    global.addEventListener('blur', () => {
      clearHeldKeys();
      activeTouchId = null;
      touchStartedOnSwap = false;
    });
  }

  function handleGameplayKeyDown(e) {
    if (state !== 'play' || paused) return false;

    if (e.key === 'Shift') {
      keysHeld.shift = true;
      return false;
    }

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      keysHeld.left = true;
      return true;
    }

    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      keysHeld.right = true;
      return true;
    }

    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) fire();
      return true;
    }

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) {
        if (mode === 'swap') {
          swapBubble();
        } else {
          fire();
        }
      }
      return true;
    }

    return false;
  }

  function handleGameplayKeyUp(e) {
    if (e.key === 'Shift') {
      keysHeld.shift = false;
    } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keysHeld.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keysHeld.right = false;
    }
  }

  function init(canvasEl, stageEl, opts) {
    cv = canvasEl;
    stageWrap = stageEl;
    ctx = cv.getContext('2d', { alpha: false });
    if (opts) {
      callbacks.onHudUpdate = opts.onHudUpdate || null;
      callbacks.onGameOver = opts.onGameOver || null;
    }

    buildBubbleSprites();
    buildBackgroundCanvas();
    bindCanvasInput();

    if (typeof global.ResizeObserver === 'function' && stageWrap) {
      resizeObserver = new global.ResizeObserver(() => {
        layoutCanvas();
      });
      resizeObserver.observe(stageWrap);
    }
    global.addEventListener('resize', layoutCanvas);
    layoutCanvas();
  }

  function startRun(runMode) {
    mode = runMode === 'swap' ? 'swap' : 'classic';
    grid = [];
    flip = 0;
    score = 0;
    best = global.BubbleStorage ? global.BubbleStorage.getBestScore(mode) : 0;
    shotsLeft = DROP_EVERY;
    swapUsed = false;
    swapAnimTimer = 0;
    moving.active = false;
    state = 'play';
    paused = false;
    aimRad = -Math.PI / 2;
    flashText = '';
    flashTimer = 0;
    bubblesPopped = 0;
    clustersDropped = 0;
    clears = 0;
    activeTouchId = null;
    touchStartedOnSwap = false;
    clearHeldKeys();
    clearPools();

    for (let r = 0; r < START_ROWS; r++) {
      grid.push(filledRow(r));
    }
    current = pickColor();
    nextC = pickColor();
    recomputeDangerMetrics();

    layoutCanvas();
    emitHud();
    startLoop();
  }

  function pause() {
    if (state !== 'play' || paused) return;
    paused = true;
    clearHeldKeys();
    emitHud();
  }

  function resume() {
    if (state !== 'play' || !paused) return;
    paused = false;
    lastTs = 0;
    emitHud();
  }

  function stop() {
    state = 'idle';
    paused = false;
    clearHeldKeys();
    stopLoop();
  }

  function getSnapshot() {
    return {
      mode,
      score,
      best: Math.max(best, score),
      shotsLeft,
      dropEvery: DROP_EVERY,
      swapAvailable: mode === 'swap' && !swapUsed && !moving.active && state === 'play',
      swapUsed,
      state,
      paused
    };
  }

  global.BubbleGame = {
    init,
    startRun,
    pause,
    resume,
    stop,
    swapBubble,
    fire,
    layoutCanvas,
    handleGameplayKeyDown,
    handleGameplayKeyUp,
    getSnapshot
  };
})(window);
