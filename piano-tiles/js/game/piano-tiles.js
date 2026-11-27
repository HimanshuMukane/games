(function (global) {
  'use strict';

  /**
   * Core Piano Tiles gameplay engine:
   * - 4-lane descending tile loop with Classic & Offbeat (REST decoy) modes
   * - Forgiving pointerdown + cross-lane glissando + smart Offbeat-safe tapLane()
   * - 60fps canvas particle bursts, lane flashes, combo popups, and HUD sync
   */
  const LANES = 4;

  let board = null;
  let fxCanvas = null;
  let fxCtx = null;
  let laneFlashes = [];
  let keyGuides = [];

  let W = 0;
  let H = 0;
  let laneW = 0;
  let rowH = 0;

  let tiles = [];
  let lastTile = null;
  let particles = [];
  let laneFlashTimers = [0, 0, 0, 0];
  let keyGuideTimers = [0, 0, 0, 0];

  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let speed = 0;
  let baseSpeed = 0;
  let currentMode = null;

  let state = 'idle'; // 'idle' | 'playing' | 'paused' | 'over'
  let lastTime = 0;
  let overAt = 0;
  let rafId = 0;
  let initialized = false;

  let activePointerId = null;
  let lastPointerLane = -1;

  let callbacks = {
    onGameOver: null,
    onPause: null,
    onResume: null
  };

  function $(id) {
    return global.document.getElementById(id);
  }

  function resize() {
    if (!board) return;
    const rect = board.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const prevH = H;
    W = rect.width;
    H = rect.height;
    laneW = W / LANES;
    rowH = H / 4;

    if (prevH > 0 && prevH !== H) {
      const ratio = H / prevH;
      speed *= ratio;
      baseSpeed *= ratio;
      for (let i = 0; i < tiles.length; i++) {
        tiles[i].y *= ratio;
      }
    }

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      t.el.style.width = `${laneW}px`;
      t.el.style.height = `${rowH}px`;
      t.el.style.left = `${t.lane * laneW}px`;
      positionTile(t);
    }

    if (fxCanvas) {
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      fxCanvas.width = Math.max(1, Math.round(W * dpr));
      fxCanvas.height = Math.max(1, Math.round(H * dpr));
      fxCtx = fxCanvas.getContext('2d');
      if (fxCtx) {
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  function positionTile(tile) {
    tile.el.style.transform = `translate3d(0, ${tile.y}px, 0)`;
  }

  function clearBoardElements() {
    for (let i = 0; i < tiles.length; i++) {
      tiles[i].el.remove();
    }
    tiles = [];
    lastTile = null;
    particles = [];

    if (board) {
      board.classList.remove('shake');
      const popups = board.querySelectorAll('.combo-popup');
      popups.forEach((p) => p.remove());
    }

    for (let i = 0; i < laneFlashes.length; i++) {
      if (laneFlashes[i]) {
        laneFlashes[i].classList.remove('is-active', 'is-error');
      }
    }

    for (let i = 0; i < keyGuides.length; i++) {
      if (keyGuides[i]) {
        keyGuides[i].classList.remove('is-pressed');
      }
    }

    if (fxCtx && W > 0 && H > 0) {
      fxCtx.clearRect(0, 0, W, H);
    }
  }

  function updateHud(bumpScore) {
    const scoreEl = $('hud-score');
    if (scoreEl) {
      scoreEl.textContent = String(score);
      if (bumpScore) {
        scoreEl.classList.remove('bump');
        void scoreEl.offsetWidth;
        scoreEl.classList.add('bump');
        global.setTimeout(() => {
          scoreEl.classList.remove('bump');
        }, 90);
      }
    }

    const comboEl = $('hud-combo');
    if (comboEl) {
      comboEl.textContent = `x${combo}`;
      comboEl.classList.toggle('visible', combo >= 2);
    }

    const bestEl = $('hud-best');
    if (bestEl && global.PianoStorage && currentMode) {
      const storedBest = global.PianoStorage.getBest(currentMode.id);
      bestEl.textContent = String(Math.max(storedBest, score));
    }
  }

  function syncModeTag() {
    const modeEl = $('hud-mode');
    if (!modeEl || !currentMode) return;
    modeEl.textContent = currentMode.name;
    modeEl.classList.toggle('is-offbeat', currentMode.id === 'offbeat');
  }

  function flashLane(lane, isError) {
    const el = laneFlashes[lane];
    if (!el) return;
    if (laneFlashTimers[lane]) {
      global.clearTimeout(laneFlashTimers[lane]);
    }
    el.classList.remove('is-active', 'is-error');
    void el.offsetWidth;
    el.classList.add(isError ? 'is-error' : 'is-active');
    laneFlashTimers[lane] = global.setTimeout(() => {
      el.classList.remove('is-active', 'is-error');
      laneFlashTimers[lane] = 0;
    }, isError ? 280 : 120);
  }

  function pulseKeyGuide(lane) {
    const btn = keyGuides[lane];
    if (!btn) return;
    if (keyGuideTimers[lane]) {
      global.clearTimeout(keyGuideTimers[lane]);
    }
    btn.classList.add('is-pressed');
    keyGuideTimers[lane] = global.setTimeout(() => {
      btn.classList.remove('is-pressed');
      keyGuideTimers[lane] = 0;
    }, 115);
  }

  function spawnParticles(x, y, palette, count, speedScale) {
    const spd = speedScale || 1;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (70 + Math.random() * 190) * spd;
      const life = 0.28 + Math.random() * 0.26;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 40,
        radius: 1.8 + Math.random() * 2.6,
        color: palette[i % palette.length],
        life,
        maxLife: life
      });
    }
  }

  function showComboPopup(comboCount) {
    if (!board) return;
    const pop = global.document.createElement('div');
    pop.className = 'combo-popup';
    pop.textContent = `x${comboCount} COMBO`;
    board.appendChild(pop);
    global.setTimeout(() => pop.remove(), 760);
  }

  function spawnTile(y) {
    if (!board) return;
    const lane = (Math.random() * LANES) | 0;
    const el = global.document.createElement('div');
    el.className = 'tile';
    el.style.width = `${laneW}px`;
    el.style.height = `${rowH}px`;
    el.style.left = `${lane * laneW}px`;

    const isRest = Boolean(
      currentMode &&
      currentMode.hasRestNotes &&
      score >= currentMode.restMinScore &&
      Math.random() < currentMode.restChance &&
      (!lastTile || !lastTile.rest)
    );

    if (isRest) {
      el.classList.add('rest-note');
      const glyph = global.document.createElement('span');
      glyph.className = 'rest-glyph';
      glyph.textContent = '𝄽';
      const label = global.document.createElement('span');
      label.className = 'rest-label';
      label.textContent = 'REST';
      el.appendChild(glyph);
      el.appendChild(label);
    }

    board.appendChild(el);
    const tile = {
      lane,
      y,
      el,
      hit: false,
      rest: isRest,
      passed: false
    };
    tiles.push(tile);
    lastTile = tile;
    positionTile(tile);
  }

  function start(modeId) {
    const modes = global.PianoModes;
    currentMode = modes ? modes.getModeConfig(modeId) : {
      id: 'classic',
      name: 'CLASSIC',
      hasRestNotes: false,
      restChance: 0,
      restMinScore: 0
    };

    clearBoardElements();
    resize();

    score = 0;
    combo = 0;
    maxCombo = 0;
    baseSpeed = Math.max(240, H * 0.45);
    speed = baseSpeed;
    activePointerId = null;
    lastPointerLane = -1;

    syncModeTag();
    updateHud(false);

    // First tile enters partially visible so frame-0 hits & reaction are natural.
    spawnTile(-rowH * 0.25);

    state = 'playing';
    lastTime = performance.now();
    ensureLoop();
  }

  function triggerGameOver(badTile, reason, badLane) {
    if (state !== 'playing') return;
    state = 'over';
    overAt = performance.now();
    activePointerId = null;
    lastPointerLane = -1;

    if (badTile) {
      badTile.el.classList.add('missed');
      const cx = badTile.lane * laneW + laneW * 0.5;
      const cy = Math.min(H - 12, Math.max(12, badTile.y + rowH * 0.5));
      spawnParticles(cx, cy, ['#ff5e6c', '#fb7185', '#fde68a'], 18, 1.25);
    } else if (typeof badLane === 'number' && badLane >= 0 && badLane < LANES) {
      flashLane(badLane, true);
      spawnParticles(badLane * laneW + laneW * 0.5, H * 0.72, ['#ff5e6c', '#fb7185'], 14, 1.1);
    }

    if (board) {
      board.classList.remove('shake');
      void board.offsetWidth;
      board.classList.add('shake');
      global.setTimeout(() => {
        if (board) board.classList.remove('shake');
      }, 360);
    }

    if (global.PianoAudio) {
      global.PianoAudio.playError();
    }

    const storageResult = global.PianoStorage && currentMode
      ? global.PianoStorage.submitScore(currentMode.id, score, maxCombo)
      : { isNewBest: false, bestScore: score, bestCombo: maxCombo };

    if (storageResult.isNewBest && score > 0 && global.PianoAudio) {
      global.setTimeout(() => {
        if (state === 'over') global.PianoAudio.playNewBest();
      }, 280);
    }

    const tempoMultiplier = baseSpeed > 0 ? (speed / baseSpeed) : 1;

    if (typeof callbacks.onGameOver === 'function') {
      callbacks.onGameOver({
        mode: currentMode,
        score,
        maxCombo,
        bestScore: storageResult.bestScore,
        isNewBest: storageResult.isNewBest && score > 0,
        tempoMultiplier,
        reason: reason || 'RUN ENDED'
      });
    }
  }

  function hitTile(tile) {
    if (!tile || tile.hit || state !== 'playing') return;

    if (tile.rest) {
      triggerGameOver(tile, 'HIT A REST DECOY');
      return;
    }

    tile.hit = true;
    tile.el.classList.add('hit');
    score += 1;
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;

    speed = Math.min(speed + 4, H * 1.4);

    if (global.PianoAudio) {
      global.PianoAudio.playNote(score);
    }

    flashLane(tile.lane, false);
    pulseKeyGuide(tile.lane);
    updateHud(true);

    const cx = tile.lane * laneW + laneW * 0.5;
    const cy = Math.min(H - 12, Math.max(16, tile.y + rowH * 0.5));
    spawnParticles(cx, cy, ['#59d8ff', '#3a7bff', '#a78bfa', '#ffffff'], 12, 1);

    if (combo > 0 && combo % 10 === 0) {
      showComboPopup(combo);
      spawnParticles(cx, cy, ['#fbbf24', '#f472b6', '#59d8ff'], 18, 1.35);
      if (global.PianoAudio) {
        global.PianoAudio.playComboMilestone(combo);
      }
    }
  }

  function findLowestTile(lane, predicate) {
    let best = null;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.lane === lane && predicate(t)) {
        if (!best || t.y > best.y) {
          best = t;
        }
      }
    }
    return best;
  }

  function isVisible(t) {
    return t.y + rowH > 0 && t.y < H;
  }

  /**
   * Keyboard / Lane-Button action:
   * In Offbeat mode, prioritizes any reachable solid tile in the lane so
   * REST decoy tiles never block a valid solid tile above or below them.
   */
  function tapLane(lane) {
    if (state !== 'playing') return;
    if (lane < 0 || lane >= LANES) return;

    pulseKeyGuide(lane);

    const solidTarget = findLowestTile(lane, (t) => !t.hit && !t.rest && isVisible(t));
    if (solidTarget) {
      hitTile(solidTarget);
      return;
    }

    // REST decoys are never targeted by lane input: no solid tile means a miss.
    triggerGameOver(null, 'TAPPED EMPTY LANE', lane);
  }

  /**
   * Forgiving pointerdown hit resolver:
   * 1. Generous vertical tolerance around active solid tiles in that lane.
   * 2. Explicit tap directly inside a REST decoy triggers Game Over.
   * 3. Tapping anywhere else in a lane hits the lowest active solid tile in that lane.
   * 4. Direct tap on an already-hit tile is safely ignored.
   */
  function tapAt(lane, py) {
    if (state !== 'playing') return;
    if (lane < 0 || lane >= LANES) return;

    pulseKeyGuide(lane);

    const tolerance = rowH * 0.45;
    const nearSolid = findLowestTile(
      lane,
      (t) => !t.hit && !t.rest && isVisible(t) && py >= t.y - tolerance && py <= t.y + rowH + tolerance
    );
    if (nearSolid) {
      hitTile(nearSolid);
      return;
    }

    // REST decoys are skipped: a tap resolves to the lowest solid tile only.
    const lowestSolid = findLowestTile(lane, (t) => !t.hit && !t.rest && isVisible(t));
    if (lowestSolid) {
      hitTile(lowestSolid);
      return;
    }

    const alreadyHit = findLowestTile(
      lane,
      (t) => t.hit && py >= t.y && py <= t.y + rowH
    );
    if (alreadyHit) {
      return;
    }

    triggerGameOver(null, 'TAPPED EMPTY LANE', lane);
  }

  function handleSlideLane(lane, py) {
    if (state !== 'playing') return;
    const directRest = findLowestTile(
      lane,
      (t) => !t.hit && t.rest && py >= t.y && py <= t.y + rowH
    );
    if (directRest) return;

    const solidTarget = findLowestTile(lane, (t) => !t.hit && !t.rest && isVisible(t));
    if (solidTarget) {
      hitTile(solidTarget);
    }
  }

  function pause() {
    if (state !== 'playing') return false;
    state = 'paused';
    activePointerId = null;
    lastPointerLane = -1;
    if (typeof callbacks.onPause === 'function') {
      callbacks.onPause();
    }
    return true;
  }

  function resume() {
    if (state !== 'paused') return false;
    state = 'playing';
    lastTime = performance.now();
    if (typeof callbacks.onResume === 'function') {
      callbacks.onResume();
    }
    return true;
  }

  function stop() {
    state = 'idle';
    activePointerId = null;
    lastPointerLane = -1;
    clearBoardElements();
  }

  function stepParticles(dt) {
    if (!fxCtx || W <= 0 || H <= 0) return;
    fxCtx.clearRect(0, 0, W, H);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      p.vx *= 0.94;
      p.vy += 280 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const alpha = Math.max(0, p.life / p.maxLife);
      fxCtx.globalAlpha = alpha;
      fxCtx.fillStyle = p.color;
      fxCtx.beginPath();
      fxCtx.arc(p.x, p.y, p.radius * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      fxCtx.fill();
    }
    fxCtx.globalAlpha = 1;
  }

  function frame(now) {
    rafId = global.requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000 || 0));
    lastTime = now;

    if (state === 'paused') return;

    if (state === 'playing') {
      for (let i = tiles.length - 1; i >= 0; i--) {
        const tl = tiles[i];
        tl.y += speed * dt;
        positionTile(tl);

        if (tl.rest && !tl.passed && tl.y >= H) {
          tl.passed = true;
          tl.el.classList.add('rest-passed');
        }

        if (!tl.hit && !tl.rest && tl.y >= H) {
          triggerGameOver(tl, 'MISSED A TILE');
          break;
        }

        if (tl.y > H + rowH) {
          tl.el.remove();
          tiles.splice(i, 1);
        }
      }

      if (state === 'playing') {
        while (!lastTile || lastTile.y >= 0) {
          spawnTile(lastTile ? lastTile.y - rowH : -rowH);
        }
      }
    }

    if (particles.length > 0 || state === 'playing') {
      stepParticles(dt);
    }
  }

  function ensureLoop() {
    if (!rafId) {
      lastTime = performance.now();
      rafId = global.requestAnimationFrame(frame);
    }
  }

  function getLaneFromPointer(ev) {
    const rect = board.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const lane = Math.min(LANES - 1, Math.max(0, Math.floor(px / laneW)));
    return { lane, py };
  }

  function bindBoardEvents() {
    board.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (state !== 'playing') return;
      const { lane, py } = getLaneFromPointer(ev);
      activePointerId = ev.pointerId;
      lastPointerLane = lane;
      tapAt(lane, py);
    });

    board.addEventListener('pointermove', (ev) => {
      if (state !== 'playing' || activePointerId !== ev.pointerId) return;
      if ((ev.buttons & 1) === 0 && ev.pointerType === 'mouse') return;
      const { lane, py } = getLaneFromPointer(ev);
      if (lane !== lastPointerLane) {
        lastPointerLane = lane;
        handleSlideLane(lane, py);
      }
    });

    const clearPointer = (ev) => {
      if (activePointerId === ev.pointerId) {
        activePointerId = null;
        lastPointerLane = -1;
      }
    };
    board.addEventListener('pointerup', clearPointer);
    board.addEventListener('pointercancel', clearPointer);

    keyGuides.forEach((btn, idx) => {
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        tapLane(idx);
      });
    });

    global.addEventListener('resize', resize);
  }

  function init(opts) {
    if (initialized) return;
    initialized = true;
    if (opts) {
      callbacks = { ...callbacks, ...opts };
    }

    board = $('board');
    fxCanvas = $('fx-canvas');
    laneFlashes = Array.from(board ? board.querySelectorAll('.lane-flash') : []);
    keyGuides = Array.from(global.document.querySelectorAll('.key-guide'));

    if (board) {
      bindBoardEvents();
      resize();
    }
  }

  function getState() {
    return state;
  }

  function getOverElapsedMs() {
    return performance.now() - overAt;
  }

  function getCurrentModeId() {
    return currentMode ? currentMode.id : 'classic';
  }

  global.PianoGame = {
    init,
    start,
    pause,
    resume,
    stop,
    resize,
    tapLane,
    getState,
    getOverElapsedMs,
    getCurrentModeId
  };
})(window);
