(function (global) {
  'use strict';

  /**
   * Pac-Man Lite — Core Maze Engine, Ghost BFS AI, Responsive DPR Canvas,
   * Keyboard Turn Buffering, Mouse Click/Hold Steering & Touch Swipe Controls.
   */
  const TAU = Math.PI * 2;
  const DIR = {
    up: { x: 0, y: -1 },
    left: { x: -1, y: 0 },
    down: { x: 0, y: 1 },
    right: { x: 1, y: 0 }
  };
  const DIR_ORDER = [DIR.up, DIR.left, DIR.down, DIR.right];

  let cfg = null;
  let MAZE = null;
  let ROWS = 22;
  let COLS = 21;
  let CELL = 26;
  let W = 546;
  let H = 572;
  let HOUSE = { col: 10, row: 11 };

  let canvas = null;
  let ctx = null;
  let viewportEl = null;
  let stageEl = null;
  let resizeObserver = null;

  let onHudUpdate = null;
  let onGameOver = null;

  let mazeLayer = null;
  let grid = null;
  let pac = null;
  let ghost = null;
  let modeCfg = null;

  let score = 0;
  let highScore = 0;
  let isNewHigh = false;
  let lives = 3;
  let level = 1;
  let dotsLeft = 0;
  let frightTimer = 0;
  let state = 'idle'; // idle | ready | playing | paused | dying | intermission | gameover
  let readyTimer = 0;
  let deathTimer = 0;
  let interTimer = 0;
  let animTime = 0;
  let banner = null;
  let wakaAlt = false;
  let sirenT = 0;
  let sirenAlt = false;
  let rafId = null;
  let lastFrameTs = 0;
  let awaitingStart = false;

  // Mouse & touch pointer steering state
  const mouseSteer = {
    active: false,
    pointerId: null,
    mx: 0,
    my: 0,
    flashUntil: 0
  };
  let touchSwipe = null;

  /* ---------- Speeds & Mode Curves (exact source parity) ---------- */

  function pacSpd() {
    const s = cfg.SPEEDS;
    return Math.min(s.PAC_MAX, s.PAC_BASE + (level - 1) * s.PAC_PER_LEVEL);
  }

  function ghostSpd() {
    const s = cfg.SPEEDS;
    return Math.min(
      pacSpd() * modeCfg.ghostMaxRatio,
      s.GHOST_BASE + modeCfg.ghostSpeedBonus + (level - 1) * s.GHOST_PER_LEVEL
    );
  }

  function frightDur() {
    const s = cfg.SPEEDS;
    return Math.max(
      modeCfg.frightMin,
      s.FRIGHT_BASE - modeCfg.frightPenalty - (level - 1) * s.FRIGHT_PER_LEVEL
    );
  }

  /* ---------- Maze Helpers ---------- */

  function tile(c, r) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return '#';
    return grid[r][c];
  }

  function isWall(c, r) {
    return tile(c, r) === '#';
  }

  function pacOpen(c, r) {
    const t = tile(c, r);
    return t !== '#' && t !== ' ' && t !== '-';
  }

  function ghostOpen(c, r) {
    const t = tile(c, r);
    return t !== '#' && t !== ' ' && t !== '-' && t !== 'G';
  }

  function ghostHome(c, r) {
    return tile(c, r) !== '#';
  }

  function loadMaze() {
    grid = [];
    dotsLeft = 0;
    for (let r = 0; r < ROWS; r++) {
      const row = MAZE[r].split('');
      for (let c = 0; c < COLS; c++) {
        if (row[c] === '.' || row[c] === 'o') dotsLeft++;
      }
      grid.push(row);
    }
  }

  function findChar(ch) {
    for (let r = 0; r < ROWS; r++) {
      const c = grid[r].indexOf(ch);
      if (c >= 0) return { col: c, row: r };
    }
    return { col: HOUSE.col, row: HOUSE.row };
  }

  /* ---------- Static Maze Offscreen Layer (DPR Crisp) ---------- */

  function buildMazeLayer() {
    if (!canvas || !grid) return;
    const bw = Math.max(1, canvas.width);
    const bh = Math.max(1, canvas.height);
    const scaleX = bw / W;
    const scaleY = bh / H;

    const cv = global.document.createElement('canvas');
    cv.width = bw;
    cv.height = bh;
    const g = cv.getContext('2d');
    g.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    const isRush = modeCfg && modeCfg.id === 'plus';
    g.fillStyle = isRush ? '#1a0a24' : '#0b1240';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === '#') g.fillRect(c * CELL, r * CELL, CELL, CELL);
      }
    }

    g.strokeStyle = isRush ? '#7c3aed' : '#3f6dff';
    g.lineWidth = 2.4;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.shadowColor = isRush ? 'rgba(168, 85, 247, 0.85)' : 'rgba(63, 109, 255, 0.9)';
    g.shadowBlur = 9;
    g.beginPath();
    for (let rr = 0; rr < ROWS; rr++) {
      for (let cc = 0; cc < COLS; cc++) {
        if (grid[rr][cc] !== '#') continue;
        const x = cc * CELL;
        const y = rr * CELL;
        if (!isWall(cc, rr - 1)) { g.moveTo(x, y); g.lineTo(x + CELL, y); }
        if (!isWall(cc, rr + 1)) { g.moveTo(x, y + CELL); g.lineTo(x + CELL, y + CELL); }
        if (!isWall(cc - 1, rr)) { g.moveTo(x, y); g.lineTo(x, y + CELL); }
        if (!isWall(cc + 1, rr)) { g.moveTo(x + CELL, y); g.lineTo(x + CELL, y + CELL); }
      }
    }
    g.stroke();

    // Ghost gate neon bar
    g.shadowColor = 'rgba(255, 159, 208, 0.85)';
    g.shadowBlur = 8;
    g.strokeStyle = '#ff9fd0';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(10 * CELL, 9 * CELL + CELL * 0.5);
    g.lineTo(11 * CELL, 9 * CELL + CELL * 0.5);
    g.stroke();

    mazeLayer = cv;
  }

  function fitCanvas() {
    if (!canvas || !viewportEl) return;
    const style = global.getComputedStyle(viewportEl);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const hintEl = viewportEl.querySelector('.play-micro-hint');
    const hintH = hintEl && hintEl.offsetParent !== null ? hintEl.offsetHeight + 8 : 0;

    const vw = viewportEl.clientWidth;
    const vh = viewportEl.clientHeight;
    if (vw <= 0 || vh <= 0) return;

    const availW = Math.max(140, vw - padX - 6);
    const availH = Math.max(140, vh - padY - hintH - 6);
    const scale = Math.min(availW / W, availH / H);
    const cssW = Math.max(140, Math.floor(W * scale));
    const cssH = Math.max(140, Math.floor(H * scale));

    const dpr = Math.min(global.devicePixelRatio || 1, 2.5);
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));

    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      buildMazeLayer();
    }
  }

  /* ---------- Entities & Movement ---------- */

  function makeActor(col, row, dir) {
    return {
      col,
      row,
      dir: { x: dir.x, y: dir.y },
      prog: 0,
      moving: false
    };
  }

  function px(e) {
    return (e.col + 0.5 + e.dir.x * e.prog) * CELL;
  }

  function py(e) {
    return (e.row + 0.5 + e.dir.y * e.prog) * CELL;
  }

  function spawnActors() {
    const ps = findChar('P');
    const gs = findChar('G');
    pac = makeActor(ps.col, ps.row, DIR.left);
    pac.want = { x: 0, y: 0 };
    ghost = makeActor(gs.col, gs.row, DIR.up);
    ghost.state = 'exiting';
    frightTimer = 0;
  }

  function advance(e, dist, open, onArrive) {
    if (!e.dir.x && !e.dir.y) return;
    let guard = 0;
    while (dist > 1e-9 && guard++ < 64) {
      if (!e.moving) {
        if (!open(e.col + e.dir.x, e.row + e.dir.y)) {
          e.prog = 0;
          return;
        }
        e.moving = true;
        e.prog = 0;
      }
      const remain = 1 - e.prog;
      if (dist < remain - 1e-9) {
        e.prog += dist;
        return;
      }
      dist -= remain;
      e.col += e.dir.x;
      e.row += e.dir.y;
      e.prog = 0;
      e.moving = false;
      onArrive(e);
    }
  }

  /* ---------- Pac-Man ---------- */

  function pacArrive(e) {
    eatAt(e.col, e.row);
    if ((pac.want.x || pac.want.y) && pacOpen(e.col + pac.want.x, e.row + pac.want.y)) {
      pac.dir = { x: pac.want.x, y: pac.want.y };
    }
  }

  function pacUpdate(dt) {
    if (!pac.moving && (pac.want.x || pac.want.y) && pacOpen(pac.col + pac.want.x, pac.row + pac.want.y)) {
      pac.dir = { x: pac.want.x, y: pac.want.y };
    }
    if (
      pac.moving &&
      pac.prog > 0 &&
      (pac.dir.x || pac.dir.y) &&
      pac.want.x === -pac.dir.x &&
      pac.want.y === -pac.dir.y
    ) {
      pac.col += pac.dir.x;
      pac.row += pac.dir.y;
      pac.prog = 1 - pac.prog;
      pac.dir = { x: pac.want.x, y: pac.want.y };
    }
    advance(pac, pacSpd() * dt, pacOpen, pacArrive);
  }

  function eatAt(c, r) {
    const t = grid[r][c];
    if (t === '.') {
      grid[r][c] = '_';
      dotsLeft--;
      addScore(10);
      wakaAlt = !wakaAlt;
      if (global.PacmanAudio) global.PacmanAudio.waka(wakaAlt);
    } else if (t === 'o') {
      grid[r][c] = '_';
      dotsLeft--;
      addScore(50);
      frightTimer = frightDur();
      sirenT = 0;
      if (global.PacmanAudio) global.PacmanAudio.power();
      banner = { text: 'POWER!', t0: global.performance.now(), dur: 900 };
    }
  }

  /* ---------- Ghost AI (BFS + Frightened + Eaten) ---------- */

  function bfsDir(sc, sr, tc, tr, open, forbid) {
    if (sc === tc && sr === tr) return null;
    const size = COLS * ROWS;
    const prev = new Int32Array(size).fill(-1);
    const seen = new Uint8Array(size);
    const start = sr * COLS + sc;
    const goal = tr * COLS + tc;
    const q = [start];
    seen[start] = 1;
    let head = 0;

    while (head < q.length) {
      const k = q[head++];
      const c = k % COLS;
      const r = (k - c) / COLS;
      if (k === goal) {
        let cur = k;
        while (prev[cur] !== -1 && prev[cur] !== start) cur = prev[cur];
        if (prev[cur] === -1) return null;
        const cc = cur % COLS;
        return { x: cc - sc, y: (cur - cc) / COLS - sr };
      }
      for (let i = 0; i < 4; i++) {
        const d = DIR_ORDER[i];
        if (k === start && forbid && d.x === forbid.x && d.y === forbid.y) continue;
        const nc = c + d.x;
        const nr = r + d.y;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        if (!open(nc, nr)) continue;
        const nk = nr * COLS + nc;
        if (seen[nk]) continue;
        seen[nk] = 1;
        prev[nk] = k;
        q.push(nk);
      }
    }
    return null;
  }

  function pickGhostDir(g) {
    const back = { x: -g.dir.x, y: -g.dir.y };
    const hasDir = g.dir.x || g.dir.y;
    const opts = [];
    for (let i = 0; i < 4; i++) {
      const d = DIR_ORDER[i];
      if (hasDir && d.x === back.x && d.y === back.y) continue;
      if (!ghostOpen(g.col + d.x, g.row + d.y)) continue;
      opts.push(d);
    }
    if (!opts.length) {
      g.dir = back;
      return;
    }
    if (g.state === 'frightened' || Math.random() < 0.1) {
      g.dir = opts[(Math.random() * opts.length) | 0];
      return;
    }
    const step = bfsDir(g.col, g.row, pac.col, pac.row, ghostOpen, back);
    if (step && ghostOpen(g.col + step.x, g.row + step.y)) g.dir = step;
    else g.dir = opts[0];
  }

  function ghostArrive(g) {
    if (g.state === 'exiting') {
      if (g.row <= 8) {
        g.state = frightTimer > 0 ? 'frightened' : 'chase';
        pickGhostDir(g);
      } else {
        g.dir = { x: 0, y: -1 };
      }
      return;
    }
    if (g.state === 'eaten') {
      if (g.col === HOUSE.col && g.row === HOUSE.row) {
        g.state = 'exiting';
        g.dir = { x: 0, y: -1 };
        return;
      }
      const step = bfsDir(g.col, g.row, HOUSE.col, HOUSE.row, ghostHome, { x: -g.dir.x, y: -g.dir.y });
      g.dir = step || { x: 0, y: -1 };
      return;
    }
    pickGhostDir(g);
  }

  function ghostUpdate(dt) {
    const g = ghost;
    if (g.state === 'chase' && frightTimer > 0) g.state = 'frightened';
    else if (g.state === 'frightened' && frightTimer <= 0) g.state = 'chase';

    let speed = ghostSpd();
    if (g.state === 'frightened') speed = cfg.SPEEDS.GHOST_FRIGHT;
    else if (g.state === 'eaten') speed = cfg.SPEEDS.GHOST_EATEN;

    const open = g.state === 'eaten' || g.state === 'exiting' ? ghostHome : ghostOpen;
    advance(g, speed * dt, open, ghostArrive);
  }

  /* ---------- Scoring & Life Cycle ---------- */

  function emitHud() {
    if (typeof onHudUpdate === 'function') {
      onHudUpdate({
        score,
        highScore,
        level,
        lives,
        mode: modeCfg
      });
    }
  }

  function addScore(n) {
    const before = score;
    score += n;
    if (Math.floor(before / 10000) < Math.floor(score / 10000)) {
      lives = Math.min(5, lives + 1);
      banner = { text: '1UP!', t0: global.performance.now(), dur: 1400 };
      if (global.PacmanAudio) global.PacmanAudio.oneup();
    }
    if (global.PacmanStorage) {
      const res = global.PacmanStorage.submitScore(modeCfg.id, score);
      highScore = res.highScore;
      if (res.isNewHigh && score > 0) isNewHigh = true;
    } else if (score > highScore) {
      highScore = score;
      isNewHigh = true;
    }
    emitHud();
  }

  function checkCollision() {
    if (ghost.state === 'eaten' || ghost.state === 'exiting') return;
    const dx = px(pac) - px(ghost);
    const dy = py(pac) - py(ghost);
    const r = CELL * 0.7;
    if (dx * dx + dy * dy > r * r) return;
    if (ghost.state === 'frightened') {
      ghost.state = 'eaten';
      frightTimer = 0;
      addScore(200);
      if (global.PacmanAudio) global.PacmanAudio.eatGhost();
      banner = { text: '+200', t0: global.performance.now(), dur: 800 };
    } else {
      killPac();
    }
  }

  function killPac() {
    lives--;
    deathTimer = 0;
    state = 'dying';
    mouseSteer.active = false;
    touchSwipe = null;
    if (global.PacmanAudio) global.PacmanAudio.die();
    emitHud();
  }

  function afterDeath() {
    if (lives <= 0) {
      state = 'gameover';
      if (global.PacmanAudio) global.PacmanAudio.lose();
      if (typeof onGameOver === 'function') {
        onGameOver({
          score,
          highScore,
          level,
          mode: modeCfg,
          isNewHigh
        });
      }
    } else {
      spawnActors();
      readyTimer = 1.1;
      state = 'ready';
    }
  }

  function levelClear() {
    state = 'intermission';
    interTimer = 1.9;
    banner = { text: 'LEVEL CLEAR!', t0: global.performance.now(), dur: 1700 };
    if (global.PacmanAudio) global.PacmanAudio.win();
  }

  function nextLevel() {
    level++;
    loadMaze();
    spawnActors();
    emitHud();
    readyTimer = 1.1;
    state = 'ready';
    if (global.PacmanAudio) global.PacmanAudio.intro();
  }

  /* ---------- Pointer / Mouse / Touch Steering ---------- */

  function clientToMaze(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { mx: W / 2, my: H / 2 };
    return {
      mx: ((clientX - rect.left) / rect.width) * W,
      my: ((clientY - rect.top) / rect.height) * H
    };
  }

  function steerTowardPoint(mx, my) {
    if (!pac) return;
    const dx = mx - px(pac);
    const dy = my - py(pac);
    if (Math.hypot(dx, dy) < CELL * 0.22) return;

    const horiz = dx > 0 ? DIR.right : DIR.left;
    const vert = dy > 0 ? DIR.down : DIR.up;
    const horizPrimary = Math.abs(dx) >= Math.abs(dy);
    const primary = horizPrimary ? horiz : vert;
    const secondary = horizPrimary ? vert : horiz;
    const secondaryDelta = horizPrimary ? Math.abs(dy) : Math.abs(dx);

    // If stationary against a wall along primary axis, fall back to open secondary axis
    if (
      !pac.moving &&
      !pacOpen(pac.col + primary.x, pac.row + primary.y) &&
      secondaryDelta >= CELL * 0.25 &&
      pacOpen(pac.col + secondary.x, pac.row + secondary.y)
    ) {
      pac.want = { x: secondary.x, y: secondary.y };
      return;
    }

    pac.want = { x: primary.x, y: primary.y };
  }

  function bindPointerSteering() {
    if (!viewportEl) return;

    viewportEl.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest('button')) return;
      if (state !== 'playing' && state !== 'ready') return;
      beginOnInput();

      if (e.pointerType === 'mouse') {
        if (e.button !== 0) return;
        const pt = clientToMaze(e.clientX, e.clientY);
        mouseSteer.active = true;
        mouseSteer.pointerId = e.pointerId;
        mouseSteer.mx = pt.mx;
        mouseSteer.my = pt.my;
        mouseSteer.flashUntil = global.performance.now() + 360;
        steerTowardPoint(pt.mx, pt.my);
      } else {
        touchSwipe = {
          pointerId: e.pointerId,
          lastX: e.clientX,
          lastY: e.clientY,
          swiped: false
        };
      }
    });

    global.addEventListener('pointermove', function (e) {
      if (state !== 'playing' && state !== 'ready') return;

      if (e.pointerType === 'mouse' && mouseSteer.active && e.pointerId === mouseSteer.pointerId) {
        if ((e.buttons & 1) === 0) {
          mouseSteer.active = false;
          return;
        }
        const pt = clientToMaze(e.clientX, e.clientY);
        mouseSteer.mx = pt.mx;
        mouseSteer.my = pt.my;
        mouseSteer.flashUntil = global.performance.now() + 280;
        steerTowardPoint(pt.mx, pt.my);
      } else if (touchSwipe && e.pointerId === touchSwipe.pointerId) {
        const dx = e.clientX - touchSwipe.lastX;
        const dy = e.clientY - touchSwipe.lastY;
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        const d = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? DIR.right : DIR.left)
          : (dy > 0 ? DIR.down : DIR.up);
        pac.want = { x: d.x, y: d.y };
        touchSwipe.lastX = e.clientX;
        touchSwipe.lastY = e.clientY;
        touchSwipe.swiped = true;
      }
    });

    function clearPointer(e) {
      if (mouseSteer.active && e.pointerId === mouseSteer.pointerId) {
        mouseSteer.active = false;
        mouseSteer.flashUntil = global.performance.now() + 260;
      }
      if (touchSwipe && e.pointerId === touchSwipe.pointerId) {
        if (!touchSwipe.swiped && (state === 'playing' || state === 'ready')) {
          const pt = clientToMaze(e.clientX, e.clientY);
          steerTowardPoint(pt.mx, pt.my);
        }
        touchSwipe = null;
      }
    }

    global.addEventListener('pointerup', clearPointer);
    global.addEventListener('pointercancel', clearPointer);
  }

  /* ---------- Drawing ---------- */

  function drawDots() {
    const pulse = 0.5 + 0.5 * Math.sin(animTime * 5);

    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== '.') continue;
        const x = (c + 0.5) * CELL;
        const y = (r + 0.5) * CELL;
        ctx.moveTo(x + 2.6, y);
        ctx.arc(x, y, 2.6, 0, TAU);
      }
    }
    ctx.fill();

    ctx.save();
    ctx.fillStyle = '#ffeccd';
    ctx.shadowColor = 'rgba(255, 217, 160, 0.95)';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== 'o') continue;
        const x = (c + 0.5) * CELL;
        const y = (r + 0.5) * CELL;
        ctx.shadowBlur = 8 + pulse * 10;
        ctx.beginPath();
        ctx.arc(x, y, 4.4 + pulse * 1.8, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawMouseIndicator() {
    if (state !== 'playing' && state !== 'ready') return;
    const now = global.performance.now();
    if (!mouseSteer.active && now >= mouseSteer.flashUntil) return;

    const alpha = mouseSteer.active ? 0.72 : Math.max(0, (mouseSteer.flashUntil - now) / 260) * 0.72;
    const cx = Math.max(12, Math.min(W - 12, mouseSteer.mx));
    const cy = Math.max(12, Math.min(H - 12, mouseSteer.my));
    const pxPos = px(pac);
    const pyPos = py(pac);

    ctx.save();
    // Subtle tether guide line
    ctx.strokeStyle = `rgba(255, 225, 77, ${alpha * 0.34})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(pxPos, pyPos);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Queued direction chevron beside Pac-Man
    if (pac.want && (pac.want.x || pac.want.y)) {
      const ang = Math.atan2(pac.want.y, pac.want.x);
      ctx.save();
      ctx.translate(pxPos + pac.want.x * CELL * 0.68, pyPos + pac.want.y * CELL * 0.68);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(255, 225, 77, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-3, -4);
      ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Crisp cursor target reticle
    ctx.strokeStyle = `rgba(255, 225, 77, ${alpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 225, 77, ${alpha * 0.9})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPac() {
    const x = px(pac);
    const y = py(pac);
    let r = CELL * 0.45;
    let ang = 0;
    const d = pac.dir;
    if (d.x > 0) ang = 0;
    else if (d.x < 0) ang = Math.PI;
    else if (d.y < 0) ang = -Math.PI / 2;
    else if (d.y > 0) ang = Math.PI / 2;

    let open;
    let alpha = 1;
    if (state === 'dying') {
      const t = Math.min(1, deathTimer / 1.0);
      open = t * Math.PI * 0.96;
      r *= 1 - t * 0.55;
      alpha = 1 - Math.max(0, (t - 0.62) / 0.38);
    } else {
      const beat = pac.moving ? 1 : 0.25;
      open = (0.12 + 0.3 * Math.abs(Math.sin(animTime * 11))) * beat;
    }
    if (alpha <= 0) return;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffe14d';
    ctx.shadowColor = 'rgba(255, 225, 77, 0.75)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, open, TAU - open);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function ghostPath(x, y, r, phase) {
    const w = r * 0.94;
    const top = y - r * 0.16;
    const bottom = y + r * 0.84;
    const seg = (w * 2) / 3;
    ctx.beginPath();
    ctx.arc(x, top, w, Math.PI, 0, false);
    ctx.lineTo(x + w, bottom);
    for (let i = 0; i < 3; i++) {
      const x0 = x + w - i * seg;
      const x1 = x0 - seg;
      const dip = bottom - r * (0.12 + 0.14 * Math.sin(phase + i * 2.1));
      ctx.quadraticCurveTo((x0 + x1) / 2, dip, x1, bottom);
    }
    ctx.closePath();
  }

  function drawGhostEyes(x, y, r, d) {
    const ex = r * 0.36;
    const ey = y - r * 0.18;
    const er = r * 0.29;
    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(x + s * ex, ey, er, er * 1.12, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1b2360';
      ctx.beginPath();
      ctx.arc(x + s * ex + d.x * er * 0.45, ey + d.y * er * 0.52, er * 0.52, 0, TAU);
      ctx.fill();
    }
  }

  function drawGhost() {
    const g = ghost;
    const x = px(g);
    const y = py(g);
    const r = CELL * 0.45;
    const phase = animTime * 9;

    if (g.state === 'eaten') {
      ctx.save();
      ctx.shadowColor = 'rgba(120, 180, 255, 0.8)';
      ctx.shadowBlur = 8;
      drawGhostEyes(x, y, r, g.dir);
      ctx.restore();
      return;
    }

    const frightened = g.state === 'frightened';
    const flashing = frightened && frightTimer < 2.2 && Math.floor(frightTimer * 7) % 2 === 0;
    const body = frightened ? (flashing ? '#f4f7ff' : '#2836cc') : '#ff4b5c';
    const glow = frightened ? 'rgba(70, 110, 255, 0.8)' : 'rgba(255, 75, 92, 0.72)';

    ctx.save();
    ctx.fillStyle = body;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 14;
    ghostPath(x, y, r, phase);
    ctx.fill();
    ctx.restore();

    if (frightened) {
      const ec = flashing ? '#2836cc' : '#ffffff';
      ctx.fillStyle = ec;
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(x + s * r * 0.36, y - r * 0.16, r * 0.15, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = ec;
      ctx.lineWidth = Math.max(1.4, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const zy = y + r * 0.34;
      for (let i = 0; i < 4; i++) {
        const xa = x - r * 0.5 + i * r * 0.32;
        ctx.lineTo(xa, zy + (i % 2 ? -r * 0.12 : r * 0.12));
      }
      ctx.stroke();
    } else {
      drawGhostEyes(x, y, r, g.dir);
    }
  }

  function drawBanner() {
    if (!banner) return;
    const t = (global.performance.now() - banner.t0) / banner.dur;
    if (t >= 1) {
      banner = null;
      return;
    }
    const y = 12.5 * CELL;
    ctx.save();
    ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
    ctx.font = '900 20px Orbitron, ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe14d';
    ctx.shadowColor = 'rgba(255, 225, 77, 0.9)';
    ctx.shadowBlur = 18;
    ctx.fillText(banner.text, W / 2, y - 24);
    ctx.restore();
  }

  function drawReady() {
    const label = level > 1 ? `LEVEL ${level}` : 'READY!';
    const y = 12.5 * CELL;
    ctx.save();
    ctx.font = '900 21px Orbitron, ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;

    ctx.fillStyle = 'rgba(4, 5, 12, 0.92)';
    ctx.beginPath();
    const bx = W / 2 - tw / 2 - 14;
    const by = y - 20;
    const bw = tw + 28;
    const bh = 40;
    const br = 10;
    ctx.moveTo(bx + br, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + bh, br);
    ctx.arcTo(bx + bw, by + bh, bx, by + bh, br);
    ctx.arcTo(bx, by + bh, bx, by, br);
    ctx.arcTo(bx, by, bx + bw, by, br);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffe14d';
    ctx.shadowColor = 'rgba(255, 225, 77, 0.85)';
    ctx.shadowBlur = 16;
    ctx.fillText(label, W / 2, y);
    ctx.restore();
  }

  function render() {
    if (!ctx || !canvas) return;
    const scaleX = canvas.width / W;
    const scaleY = canvas.height / H;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.fillStyle = '#04050a';
    ctx.fillRect(0, 0, W, H);
    if (mazeLayer) ctx.drawImage(mazeLayer, 0, 0, W, H);
    if (!grid) return;

    drawDots();
    drawMouseIndicator();
    if (state !== 'dying') drawGhost();
    drawPac();
    if (state === 'ready' && readyTimer > 0.35) drawReady();
    drawBanner();
  }

  /* ---------- Frame Loop ---------- */

  function update(dt) {
    animTime += dt;

    if (state === 'ready') {
      if (mouseSteer.active) steerTowardPoint(mouseSteer.mx, mouseSteer.my);
      if (awaitingStart) return;
      readyTimer -= dt;
      if (readyTimer <= 0) state = 'playing';
      return;
    }
    if (state === 'dying') {
      deathTimer += dt;
      if (deathTimer > 1.15) afterDeath();
      return;
    }
    if (state === 'intermission') {
      interTimer -= dt;
      if (interTimer <= 0) nextLevel();
      return;
    }
    if (state !== 'playing') return;

    if (mouseSteer.active) {
      steerTowardPoint(mouseSteer.mx, mouseSteer.my);
    }

    if (frightTimer > 0) {
      frightTimer = Math.max(0, frightTimer - dt);
      sirenT += dt;
      if (sirenT > 0.42) {
        sirenT = 0;
        sirenAlt = !sirenAlt;
        if (global.PacmanAudio) global.PacmanAudio.siren(sirenAlt);
      }
    }

    pacUpdate(dt);
    ghostUpdate(dt);
    checkCollision();

    if (state === 'playing' && dotsLeft <= 0) levelClear();
  }

  function frame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    let dt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    if (dt > 0.06) dt = 0.06;
    if (dt < 0) dt = 0;
    update(dt);
    render();
    rafId = global.requestAnimationFrame(frame);
  }

  function ensureLoopRunning() {
    if (rafId !== null) return;
    lastFrameTs = 0;
    rafId = global.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) {
      global.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  /* ---------- Public Game API ---------- */

  function init(options) {
    cfg = global.PacmanModes;
    MAZE = cfg.MAZE;
    ROWS = cfg.ROWS;
    COLS = cfg.COLS;
    CELL = cfg.CELL;
    W = cfg.LOGICAL_WIDTH;
    H = cfg.LOGICAL_HEIGHT;
    HOUSE = cfg.HOUSE;

    canvas = options.canvas;
    viewportEl = options.viewportEl;
    stageEl = options.stageEl;
    onHudUpdate = options.onHudUpdate;
    onGameOver = options.onGameOver;

    ctx = canvas.getContext('2d');
    modeCfg = cfg.getMode('classic');

    bindPointerSteering();

    if (typeof global.ResizeObserver === 'function' && viewportEl) {
      resizeObserver = new global.ResizeObserver(fitCanvas);
      resizeObserver.observe(viewportEl);
    }
    global.addEventListener('resize', fitCanvas);
  }

  function startRun(modeId) {
    modeCfg = cfg.getMode(modeId);
    score = 0;
    highScore = global.PacmanStorage ? global.PacmanStorage.getHighScore(modeCfg.id) : 0;
    isNewHigh = false;
    lives = modeCfg.lives;
    level = 1;
    banner = null;
    mouseSteer.active = false;
    mouseSteer.flashUntil = 0;
    touchSwipe = null;

    if (stageEl) {
      stageEl.classList.toggle('is-plus', modeCfg.id === 'plus');
    }

    loadMaze();
    spawnActors();
    fitCanvas();
    buildMazeLayer();
    emitHud();

    readyTimer = 0.95;
    state = 'ready';
    awaitingStart = true;
    if (global.PacmanAudio) global.PacmanAudio.intro();
    ensureLoopRunning();
  }

  function beginOnInput() {
    if (awaitingStart) awaitingStart = false;
  }

  function setDirection(dirKey) {
    if (!pac || (state !== 'playing' && state !== 'ready')) return;
    const d = DIR[dirKey];
    if (!d) return;
    beginOnInput();
    mouseSteer.active = false;
    pac.want = { x: d.x, y: d.y };
  }

  function pause() {
    if (state === 'playing' || state === 'ready') {
      state = 'paused';
      mouseSteer.active = false;
      touchSwipe = null;
      return true;
    }
    return false;
  }

  function resume() {
    if (state === 'paused') {
      state = 'playing';
      lastFrameTs = 0;
      return true;
    }
    return false;
  }

  function stopToHome() {
    state = 'idle';
    mouseSteer.active = false;
    touchSwipe = null;
    stopLoop();
  }

  function getSnapshot() {
    return {
      state,
      score,
      highScore,
      level,
      lives,
      mode: modeCfg,
      isNewHigh
    };
  }

  global.PacmanGame = {
    init,
    startRun,
    setDirection,
    pause,
    resume,
    stopToHome,
    fitCanvas,
    getSnapshot
  };
})(window);
