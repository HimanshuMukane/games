(function (global) {
  'use strict';

  const cfg = global.TowerDefenseConfig;
  const C = cfg.CONSTANTS;
  const W = C.W, H = C.H, T = C.T, COLS = C.COLS, ROWS = C.ROWS;
  const PREP_TIME = C.PREP_TIME;
  const MAX_WAVE = C.MAX_WAVE;
  const START_GOLD = C.START_GOLD;
  const START_LIVES = C.START_LIVES;
  const TDEF = cfg.TOWERS;
  const EDEF = cfg.ENEMIES;
  const WAVES = cfg.WAVES;
  const WPT = cfg.WAYPOINTS;
  const TOWER_ORDER = cfg.TOWER_ORDER;

  const $ = (id) => global.document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function rotToward(a, b, max) {
    const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    if (Math.abs(d) <= max) return b;
    return a + Math.sign(d) * max;
  }

  /* ============================ road geometry ============================ */
  const WP = WPT.map((p) => ({ x: p[0] * T + T / 2, y: p[1] * T + T / 2 }));
  const CUM = [0];
  for (let i = 1; i < WP.length; i++) {
    CUM.push(CUM[i - 1] + Math.hypot(WP[i].x - WP[i - 1].x, WP[i].y - WP[i - 1].y));
  }
  const PATH_LEN = CUM[CUM.length - 1];

  function posAt(d) {
    if (d <= 0) return { x: WP[0].x, y: WP[0].y, a: 0 };
    if (d >= PATH_LEN) {
      const p = WP[WP.length - 1];
      return { x: p.x, y: p.y, a: 0 };
    }
    let i = 1;
    while (i < WP.length - 1 && d > CUM[i]) i++;
    const seg = CUM[i] - CUM[i - 1] || 1;
    const t = (d - CUM[i - 1]) / seg;
    const a = WP[i - 1], b = WP[i];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      a: Math.atan2(b.y - a.y, b.x - a.x)
    };
  }

  const blocked = new Uint8Array(COLS * ROWS);
  (function markPath() {
    for (let s = 0; s < WPT.length - 1; s++) {
      let x = WPT[s][0], y = WPT[s][1];
      const x2 = WPT[s + 1][0], y2 = WPT[s + 1][1];
      const dx = Math.sign(x2 - x), dy = Math.sign(y2 - y);
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) blocked[y * COLS + x] = 1;
      while (x !== x2 || y !== y2) {
        x += dx;
        y += dy;
        if (x >= 0 && x < COLS && y >= 0 && y < ROWS) blocked[y * COLS + x] = 1;
      }
    }
  })();

  /* ============================ state ============================ */
  function newState() {
    return {
      gold: START_GOLD,
      lives: START_LIVES,
      wave: 0,
      score: 0,
      mode: 'prep', // prep | wave | over | win
      enemies: [],
      towers: [],
      shots: [],
      parts: [],
      texts: [],
      queue: [],
      qt: 0,
      cool: 0,
      speed: 1,
      paused: false,
      banner: null
    };
  }

  let G = newState();
  let activeModeId = 'classic';
  let siegeWaves = false;
  let started = false;
  let clockArmed = false; // timed phases only advance after the first player input
  let buildType = null;
  let selected = null;
  let hoverCell = null;
  const cursor = { cx: 4, cy: 6, active: false };
  let shake = 0;
  let screenFlash = { alpha: 0, color: '#5fe0a0' };
  let lastT = 0;
  let animT = 0;
  let rafId = null;
  let lastWheelAt = 0;
  let lastPlacedTower = null;
  let lastPlacedAt = 0;
  let onEndCallback = null;
  let initialized = false;

  /* ============================ DOM refs ============================ */
  let cv, ctx, stageWrap, stageEl;
  const bgCanvas = global.document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const hintCanvas = global.document.createElement('canvas');
  const hintCtx = hintCanvas.getContext('2d');
  let cardEls = [];
  let el = {};

  function sfx(name) {
    if (global.TowerDefenseAudio) global.TowerDefenseAudio.play(name);
  }

  function sting(isWin) {
    if (global.TowerDefenseAudio) global.TowerDefenseAudio.playSting(isWin);
  }

  /* ============================ canvas fitting & caches ============================ */
  function fitStage() {
    if (!stageWrap || !stageEl || !cv || !ctx) return;

    const cs = global.getComputedStyle(stageWrap);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const availW = Math.max(240, stageWrap.clientWidth - padX);
    const availH = Math.max(160, stageWrap.clientHeight - padY);

    let stageW = Math.floor(Math.min(availW, availH * (W / H)));
    let stageH = Math.floor(stageW * (H / W));
    if (stageH > availH) {
      stageH = Math.floor(availH);
      stageW = Math.floor(stageH * (W / H));
    }

    stageEl.style.width = stageW + 'px';
    stageEl.style.height = stageH + 'px';

    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const bufW = Math.max(W, Math.round(stageW * dpr));
    const bufH = Math.max(H, Math.round(stageH * dpr));

    if (cv.width !== bufW || cv.height !== bufH) {
      cv.width = bufW;
      cv.height = bufH;
    }

    ctx.setTransform(bufW / W, 0, 0, bufH / H, 0, 0);
    ctx.imageSmoothingEnabled = true;

    if (selected && el.tinfo && !el.tinfo.hidden) {
      el.tinfo._posKey = '';
      positionTowerPopover();
    }
  }

  function strokeRoad(c, color, width) {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(WP[0].x, WP[0].y);
    for (let i = 1; i < WP.length; i++) c.lineTo(WP[i].x, WP[i].y);
    c.stroke();
    c.restore();
  }

  function drawKeep(c) {
    const p = WP[WP.length - 1];
    c.save();
    c.translate(p.x, p.y);

    const glow = c.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, 'rgba(110,200,255,.32)');
    glow.addColorStop(1, 'rgba(110,200,255,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 46, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#15222f';
    roundRect(c, -17, -17, 34, 34, 7);
    c.fill();
    c.strokeStyle = '#5ea8d8';
    c.lineWidth = 2.5;
    c.stroke();

    c.fillStyle = '#5ea8d8';
    for (let i = -1; i <= 1; i++) c.fillRect(i * 11 - 3, -22, 6, 7);

    c.fillStyle = '#0b131b';
    roundRect(c, -6, 1, 12, 16, 5);
    c.fill();

    c.strokeStyle = 'rgba(140,215,255,.75)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, -16);
    c.lineTo(0, -27);
    c.stroke();

    c.fillStyle = '#8fd8ff';
    c.beginPath();
    c.moveTo(0, -27);
    c.lineTo(11, -23);
    c.lineTo(0, -19);
    c.closePath();
    c.fill();

    c.restore();
  }

  function buildBackground() {
    const cacheScale = 2;
    bgCanvas.width = W * cacheScale;
    bgCanvas.height = H * cacheScale;
    const c = bgCtx;
    c.setTransform(cacheScale, 0, 0, cacheScale, 0, 0);

    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#16242e');
    g.addColorStop(0.55, '#122029');
    g.addColorStop(1, '#0d1820');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    for (let i = 0; i < 5; i++) {
      const x = rnd(80, W - 80), y = rnd(80, H - 80), r = rnd(130, 280);
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(90,160,200,.055)');
      rg.addColorStop(1, 'rgba(90,160,200,0)');
      c.fillStyle = rg;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    for (let i = 0; i < 2400; i++) {
      const x = rnd(0, W), y = rnd(0, H);
      c.fillStyle = Math.random() < 0.55 ? 'rgba(120,190,160,.06)' : 'rgba(0,0,0,.16)';
      c.fillRect(x, y, rnd(1, 2.4), rnd(1, 2.4));
    }

    c.strokeStyle = 'rgba(150,200,255,.04)';
    c.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      c.beginPath();
      c.moveTo(x * T + 0.5, 0);
      c.lineTo(x * T + 0.5, H);
      c.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      c.beginPath();
      c.moveTo(0, y * T + 0.5);
      c.lineTo(W, y * T + 0.5);
      c.stroke();
    }

    strokeRoad(c, '#0a1219', 46);
    strokeRoad(c, '#2a3446', 40);
    strokeRoad(c, '#35415a', 33);

    c.save();
    c.setLineDash([13, 19]);
    strokeRoad(c, 'rgba(190,215,255,.15)', 2.5);
    c.restore();

    /* Spawn gate at left edge */
    c.save();
    c.translate(0, WP[0].y);
    c.fillStyle = '#0a1219';
    roundRect(c, -10, -24, 22, 48, 9);
    c.fill();
    c.strokeStyle = 'rgba(255,120,150,.32)';
    c.lineWidth = 2;
    c.stroke();
    const gg = c.createLinearGradient(0, -24, 0, 24);
    gg.addColorStop(0, 'rgba(255,110,140,0)');
    gg.addColorStop(0.5, 'rgba(255,110,140,.18)');
    gg.addColorStop(1, 'rgba(255,110,140,0)');
    c.fillStyle = gg;
    c.fillRect(-10, -24, 22, 48);
    c.restore();

    drawKeep(c);

    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  function buildHint() {
    const cacheScale = 2;
    hintCanvas.width = W * cacheScale;
    hintCanvas.height = H * cacheScale;
    const c = hintCtx;
    c.setTransform(cacheScale, 0, 0, cacheScale, 0, 0);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (blocked[y * COLS + x]) continue;
        roundRect(c, x * T + 4, y * T + 4, T - 8, T - 8, 6);
        c.fillStyle = 'rgba(95,224,160,.055)';
        c.fill();
        c.strokeStyle = 'rgba(95,224,160,.13)';
        c.lineWidth = 1;
        c.stroke();
      }
    }
  }

  /* ============================ tower stats ============================ */
  function stats(t) {
    const d = TDEF[t.type];
    const L = t.level - 1;
    return {
      dmg: d.dmg * Math.pow(1.6, L),
      cd: d.cd * Math.pow(0.86, L),
      range: d.range * Math.pow(1.07, L),
      splash: d.splash ? d.splash * Math.pow(1.12, L) : 0,
      slow: d.slow ? Math.min(0.75, d.slow + 0.07 * L) : 0,
      slowDur: d.slowDur || 0
    };
  }

  function upCost(t) {
    if (t.level >= 3) return null;
    return Math.round(TDEF[t.type].cost * (0.8 + 0.55 * (t.level - 1)));
  }

  function sellValue(t) {
    return Math.floor(t.invested * 0.6);
  }

  function towerAt(cx, cy) {
    for (let i = 0; i < G.towers.length; i++) {
      const t = G.towers[i];
      if (t.cx === cx && t.cy === cy) return t;
    }
    return null;
  }

  function inBounds(cx, cy) {
    return cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS;
  }

  /* ============================ particles / text ============================ */
  function burst(x, y, color, n) {
    n = n || 10;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(25, 130);
      G.parts.push({
        kind: 'dot',
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rnd(0.25, 0.6),
        max: 0.6,
        r: rnd(1.4, 3.2),
        color
      });
    }
  }

  function spark(x, y, color) {
    for (let i = 0; i < 4; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(20, 70);
      G.parts.push({
        kind: 'dot',
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rnd(0.12, 0.3),
        max: 0.3,
        r: rnd(1, 2.2),
        color
      });
    }
  }

  function ring(x, y, radius, color) {
    G.parts.push({ kind: 'ring', x, y, r: radius, life: 0.38, max: 0.38, color });
  }

  function addText(x, y, text, color) {
    G.texts.push({ x, y, text, color, vy: -28, life: 0.85, max: 0.85 });
  }

  function banner(text, color, dur) {
    G.banner = { text, color, life: dur, max: dur };
  }

  /* ============================ gameplay ============================ */
  function spawnEnemy(type) {
    const d = EDEF[type];
    const scale = 1 + 0.16 * (G.wave - 1);
    const hp = Math.round(d.hp * scale);
    G.enemies.push({
      type,
      x: WP[0].x,
      y: WP[0].y,
      a: 0,
      dist: 0,
      hp,
      maxhp: hp,
      speed: d.speed * (1 + 0.012 * (G.wave - 1)),
      r: d.r,
      color: d.color,
      light: d.light,
      ring: d.ring,
      gold: d.gold,
      score: d.score,
      leak: d.leak,
      slow: 0,
      slowT: 0,
      flash: 0,
      alive: true
    });
  }

  function startWave() {
    if (!started || G.paused || G.mode !== 'prep') return false;
    const bonus = Math.floor(G.cool) * 2;
    if (bonus > 0) {
      G.gold += bonus;
      addText(WP[0].x + 70, WP[0].y - 14, '+' + bonus, '#ffcc57');
    }
    G.wave++;
    const groups = WAVES[G.wave - 1];
    const events = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const start = g.at || 0;
      for (let k = 0; k < g.n; k++) events.push({ t: start + k * g.gap, type: g.t });
    }
    if (siegeWaves && G.wave % 4 === 0 && events.length) {
      const lastEvent = events.reduce((last, ev) => (ev.t > last.t ? ev : last));
      events.push(
        { t: lastEvent.t + 0.7, type: lastEvent.type },
        { t: lastEvent.t + 1.4, type: lastEvent.type }
      );
    }
    events.sort((a, b) => a.t - b.t);
    G.queue = events;
    G.qt = 0;
    G.cool = 0;
    G.mode = 'wave';
    banner('WAVE ' + G.wave, siegeWaves && G.wave % 4 === 0 ? '#fbbf24' : '#6fc6ff', 1.6);
    sfx('waveStart');
    return true;
  }

  function damage(e, dmg) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 0.14;
    if (e.hp <= 0) {
      e.alive = false;
      G.gold += e.gold;
      G.score += e.score;
      burst(e.x, e.y, e.color, e.type === 'boss' ? 34 : 12);
      addText(e.x, e.y - e.r, '+' + e.gold, '#ffd479');
      sfx('kill');
    }
  }

  function fire(t, s, target) {
    const def = TDEF[t.type];
    const ang = Math.atan2(target.y - t.y, target.x - t.x);
    t.aim = ang;
    G.shots.push({
      x: t.x + Math.cos(ang) * 13,
      y: t.y + Math.sin(ang) * 13,
      tx: target.x,
      ty: target.y,
      target,
      ang,
      speed: def.pspd,
      dmg: s.dmg,
      splash: s.splash,
      slow: s.slow,
      slowDur: s.slowDur,
      kind: def.proj,
      color: def.color,
      alive: true
    });
    t.flash = 1;
    sfx(t.type === 'cannon' ? 'boom' : t.type === 'frost' ? 'frost' : 'shoot');
  }

  function impact(p, x, y) {
    if (p.splash > 0) {
      for (let i = 0; i < G.enemies.length; i++) {
        const e = G.enemies[i];
        if (!e.alive) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d <= p.splash + e.r) damage(e, p.dmg * (1 - 0.4 * Math.min(1, d / p.splash)));
      }
      ring(x, y, p.splash, '#ffcf6b');
      burst(x, y, '#ffd79a', 8);
      sfx('boom');
    } else if (p.target && p.target.alive) {
      damage(p.target, p.dmg);
      if (p.slow > 0) {
        p.target.slow = Math.max(p.target.slow, p.slow);
        p.target.slowT = Math.max(p.target.slowT, p.slowDur);
      }
      spark(x, y, p.color);
    }
  }

  function updateEnemies(dt) {
    let leak = 0;
    const base = WP[WP.length - 1];
    for (let i = 0; i < G.enemies.length; i++) {
      const e = G.enemies[i];
      if (!e.alive) continue;
      if (e.slowT > 0) e.slowT -= dt;
      if (e.flash > 0) e.flash -= dt;
      const mul = e.slowT > 0 ? 1 - e.slow : 1;
      e.dist += e.speed * mul * dt;
      if (e.dist >= PATH_LEN) {
        e.dist = PATH_LEN;
        e.x = base.x;
        e.y = base.y;
        e.alive = false;
        leak += e.leak;
        burst(base.x, base.y, '#ff6b8a', 16);
        ring(base.x, base.y, 34, '#ff6b8a');
        continue;
      }
      const p = posAt(e.dist);
      e.x = p.x;
      e.y = p.y;
      e.a = p.a;
    }

    if (leak > 0) {
      G.lives = Math.max(0, G.lives - leak);
      shake = Math.max(shake, 8);
      sfx('leak');
      if (G.lives <= 0) gameOver();
    }

    let anyDead = false;
    for (let i = 0; i < G.enemies.length; i++) {
      if (!G.enemies[i].alive) {
        anyDead = true;
        break;
      }
    }
    if (anyDead) G.enemies = G.enemies.filter((e) => e.alive);
  }

  function updateTowers(dt) {
    for (let i = 0; i < G.towers.length; i++) {
      const t = G.towers[i];
      const s = stats(t);
      t.cool -= dt;
      if (t.flash > 0) t.flash -= dt * 5;

      let target = null, best = -1;
      for (let k = 0; k < G.enemies.length; k++) {
        const e = G.enemies[k];
        if (!e.alive) continue;
        const dx = e.x - t.x, dy = e.y - t.y;
        const rr = s.range + e.r * 0.6;
        const priority =
          t.type === 'arrow'
            ? e.dist + (e.hp < s.dmg ? s.range * 0.58 : 0)
            : t.type === 'frost'
              ? e.dist + (e.slow <= 0 ? s.range * 0.55 : 0)
              : e.dist;
        if (dx * dx + dy * dy <= rr * rr && priority > best) {
          best = priority;
          target = e;
        }
      }

      if (target) {
        const want = Math.atan2(target.y - t.y, target.x - t.x);
        t.aim = rotToward(t.aim, want, 10 * dt);
        if (t.cool <= 0) {
          fire(t, s, target);
          t.cool = s.cd;
        }
      }
      if (t.cool < -1) t.cool = -1;
    }
  }

  function updateShots(dt) {
    for (let i = 0; i < G.shots.length; i++) {
      const p = G.shots[i];
      if (!p.alive) continue;
      if (p.target && p.target.alive) {
        p.tx = p.target.x;
        p.ty = p.target.y;
      }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = p.speed * dt;
      if (d <= step + 2) {
        impact(p, p.tx, p.ty);
        p.alive = false;
        continue;
      }
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      p.ang = Math.atan2(dy, dx);
    }

    let anyDead = false;
    for (let i = 0; i < G.shots.length; i++) {
      if (!G.shots[i].alive) {
        anyDead = true;
        break;
      }
    }
    if (anyDead) G.shots = G.shots.filter((p) => p.alive);
  }

  function updateFx(dt) {
    for (let i = 0; i < G.parts.length; i++) {
      const p = G.parts[i];
      p.life -= dt;
      if (p.kind === 'dot') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
      }
    }
    G.parts = G.parts.filter((p) => p.life > 0);

    for (let i = 0; i < G.texts.length; i++) {
      const t = G.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
    G.texts = G.texts.filter((t) => t.life > 0);

    if (G.banner) {
      G.banner.life -= dt;
      if (G.banner.life <= 0) G.banner = null;
    }
  }

  function checkWaveEnd() {
    if (G.mode !== 'wave') return;
    if (G.queue.length > 0 || G.enemies.length > 0) return;
    const bonus = 25 + G.wave * 6;
    G.gold += bonus;
    G.score += 50 * G.wave;
    if (G.wave >= MAX_WAVE) {
      win();
      return;
    }
    G.mode = 'prep';
    G.cool = PREP_TIME;
    banner('WAVE ' + G.wave + ' CLEARED  +' + bonus + 'g', '#5fe0a0', 2.2);
    sfx('waveClear');
  }

  function update(dt) {
    if (G.mode === 'prep' && G.cool > 0) {
      G.cool -= dt;
      if (G.cool <= 0) {
        G.cool = 0;
        startWave();
      }
    }
    if (G.mode === 'wave') {
      G.qt += dt;
      while (G.queue.length > 0 && G.queue[0].t <= G.qt) {
        spawnEnemy(G.queue.shift().type);
      }
    }
    updateEnemies(dt);
    updateTowers(dt);
    updateShots(dt);
    updateFx(dt);
    checkWaveEnd();
  }

  function finishGame(isWin) {
    selected = null;
    buildType = null;
    syncUI();

    let result = { improved: false, best: { score: G.score, wave: G.wave } };
    if (global.TowerDefenseStorage) {
      result = global.TowerDefenseStorage.recordBest(activeModeId, G.score, G.wave);
    }

    if (typeof onEndCallback === 'function') {
      onEndCallback({
        isWin,
        modeId: activeModeId,
        score: G.score,
        wave: G.wave,
        lives: G.lives,
        improved: result.improved,
        best: result.best
      });
    }
  }

  function gameOver() {
    if (G.mode === 'over' || G.mode === 'win') return;
    G.mode = 'over';
    screenFlash = { alpha: 0.34, color: '#ff6b8a' };
    const base = WP[WP.length - 1];
    ring(base.x, base.y, 110, '#ff6b8a');
    sfx('leak');
    sting(false);
    finishGame(false);
  }

  function win() {
    if (G.mode === 'win' || G.mode === 'over') return;
    G.mode = 'win';
    banner('VICTORY', '#5fe0a0', 3);
    screenFlash = { alpha: 0.28, color: '#5fe0a0' };
    ring(W / 2, H / 2, 240, '#5fe0a0');
    sfx('waveClear');
    sting(true);
    finishGame(true);
  }

  /* ============================ drawing ============================ */
  function drawTower(c, x, y, type, level, aim, flash, ghost) {
    const def = TDEF[type];
    c.save();
    c.translate(x, y);

    if (!ghost) {
      c.fillStyle = 'rgba(0,0,0,.32)';
      c.beginPath();
      c.ellipse(0, 4, 15, 9, 0, 0, Math.PI * 2);
      c.fill();
    }

    c.globalAlpha = ghost ? 0.68 : 1;

    c.beginPath();
    c.arc(0, 0, 15, 0, Math.PI * 2);
    c.fillStyle = '#16212d';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = def.color;
    c.stroke();

    c.beginPath();
    c.arc(0, 0, 10.5, 0, Math.PI * 2);
    c.fillStyle = '#1f2e3e';
    c.fill();

    c.save();
    c.rotate(aim);

    if (type === 'arrow') {
      c.fillStyle = '#cfeaff';
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(-1, 6.5);
      c.lineTo(1.5, 0);
      c.lineTo(-1, -6.5);
      c.closePath();
      c.fill();
      c.fillStyle = '#3d7fa8';
      c.beginPath();
      c.arc(0, 0, 5.5, 0, Math.PI * 2);
      c.fill();
    } else if (type === 'cannon') {
      c.fillStyle = '#7a5c33';
      roundRect(c, -2, -6, 17, 12, 4);
      c.fill();
      c.fillStyle = '#ffcf6b';
      roundRect(c, 0, -3.5, 13, 7, 3);
      c.fill();
      c.fillStyle = '#2a231a';
      c.beginPath();
      c.arc(0, 0, 6, 0, Math.PI * 2);
      c.fill();
    } else {
      c.fillStyle = '#bff3ff';
      c.beginPath();
      c.moveTo(13, 0);
      c.lineTo(0, 6);
      c.lineTo(-4, 0);
      c.lineTo(0, -6);
      c.closePath();
      c.fill();
      c.fillStyle = '#2b6f8c';
      c.beginPath();
      c.arc(0, 0, 5.5, 0, Math.PI * 2);
      c.fill();
    }

    if (flash > 0.02 && !ghost) {
      c.globalAlpha = Math.min(1, flash);
      const fg = c.createRadialGradient(18, 0, 0, 18, 0, 13);
      fg.addColorStop(0, 'rgba(255,255,255,.85)');
      fg.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = fg;
      c.beginPath();
      c.arc(18, 0, 13, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = ghost ? 0.68 : 1;
    }

    c.restore();

    for (let i = 0; i < level; i++) {
      const ang = -Math.PI / 2 + (i - (level - 1) / 2) * 0.55;
      c.beginPath();
      c.arc(Math.cos(ang) * 17.4, Math.sin(ang) * 17.4, 1.8, 0, Math.PI * 2);
      c.fillStyle = def.color;
      c.fill();
    }

    c.restore();
  }

  function drawEnemy(c, e, t) {
    const r = e.r;

    c.fillStyle = 'rgba(0,0,0,.3)';
    c.beginPath();
    c.ellipse(e.x, e.y + r * 0.5, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    c.fill();

    if (e.type === 'boss') {
      c.save();
      c.translate(e.x, e.y);
      c.rotate(t * 0.9);
      c.fillStyle = 'rgba(255,212,121,.85)';
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(r + 3, -3.5);
        c.lineTo(r + 11, 0);
        c.lineTo(r + 3, 3.5);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    const g = c.createRadialGradient(e.x - r * 0.35, e.y - r * 0.4, r * 0.15, e.x, e.y, r);
    g.addColorStop(0, e.flash > 0 ? '#ffffff' : e.light);
    g.addColorStop(1, e.flash > 0 ? '#ffe0e0' : e.color);
    c.beginPath();
    c.arc(e.x, e.y, r, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = e.ring;
    c.stroke();

    if (e.type === 'tank') {
      c.beginPath();
      c.arc(e.x, e.y, r - 4.5, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,225,180,.55)';
      c.lineWidth = 2;
      c.stroke();
    }

    const ex = Math.cos(e.a) * r * 0.3, ey = Math.sin(e.a) * r * 0.3;
    const px = -Math.sin(e.a) * r * 0.33, py = Math.cos(e.a) * r * 0.33;
    c.fillStyle = '#0b1218';
    c.beginPath();
    c.arc(e.x + ex + px, e.y + ey + py, r * 0.17, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(e.x + ex - px, e.y + ey - py, r * 0.17, 0, Math.PI * 2);
    c.fill();

    if (e.slowT > 0) {
      c.beginPath();
      c.arc(e.x, e.y, r + 3, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(155,232,255,.85)';
      c.lineWidth = 2;
      c.stroke();
    }

    if (e.hp < e.maxhp || e.type === 'boss') {
      const w = Math.max(24, r * 2.3), h = 4;
      const bx = e.x - w / 2, by = e.y - r - 10;
      c.fillStyle = 'rgba(0,0,0,.6)';
      roundRect(c, bx - 1.5, by - 1.5, w + 3, h + 3, 3.5);
      c.fill();
      const f = clamp(e.hp / e.maxhp, 0, 1);
      c.fillStyle = f > 0.5 ? '#6ee08a' : f > 0.25 ? '#ffd166' : '#ff6b8a';
      roundRect(c, bx, by, w * f, h, 2);
      c.fill();
    }
  }

  function drawShots(c) {
    for (let i = 0; i < G.shots.length; i++) {
      const p = G.shots[i];
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.ang);

      if (p.kind === 'arrow') {
        c.strokeStyle = 'rgba(223,244,255,.9)';
        c.lineWidth = 2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-9, 0);
        c.lineTo(6, 0);
        c.stroke();
        c.fillStyle = '#9fd8ff';
        c.beginPath();
        c.moveTo(9, 0);
        c.lineTo(3, -3);
        c.lineTo(3, 3);
        c.closePath();
        c.fill();
      } else if (p.kind === 'shell') {
        c.strokeStyle = 'rgba(255,180,80,.45)';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-11, 0);
        c.lineTo(0, 0);
        c.stroke();
        c.fillStyle = '#ffd479';
        c.beginPath();
        c.arc(0, 0, 4.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#fff3c9';
        c.beginPath();
        c.arc(-1, -1, 1.6, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = '#c9f4ff';
        c.beginPath();
        c.moveTo(8, 0);
        c.lineTo(0, 4);
        c.lineTo(-7, 0);
        c.lineTo(0, -4);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  function drawParts(c) {
    for (let i = 0; i < G.parts.length; i++) {
      const p = G.parts[i];
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'ring') {
        const rad = p.r * (1 - p.life / p.max) + 4;
        c.globalAlpha = a * 0.8;
        c.strokeStyle = p.color;
        c.lineWidth = 3 * a + 0.6;
        c.beginPath();
        c.arc(p.x, p.y, rad, 0, Math.PI * 2);
        c.stroke();
      } else {
        c.globalAlpha = a;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.r * (0.4 + a * 0.6), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  function drawTexts(c) {
    c.save();
    c.textAlign = 'center';
    c.font = 'bold 13px "Chakra Petch", "Segoe UI", system-ui, sans-serif';
    for (let i = 0; i < G.texts.length; i++) {
      const t = G.texts[i];
      c.globalAlpha = clamp((t.life / t.max) * 1.4, 0, 1);
      c.fillStyle = 'rgba(0,0,0,.55)';
      c.fillText(t.text, t.x + 1, t.y + 1);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, t.y);
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function getActivePreviewCell() {
    if (cursor.active && inBounds(cursor.cx, cursor.cy)) return cursor;
    if (hoverCell && inBounds(hoverCell.cx, hoverCell.cy)) return hoverCell;
    return null;
  }

  function drawRanges() {
    if (selected) {
      const s = stats(selected);
      ctx.save();
      ctx.beginPath();
      ctx.arc(selected.x, selected.y, s.range, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(111,198,255,.08)';
      ctx.fill();
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(111,198,255,.6)';
      ctx.stroke();
      ctx.restore();
    }

    if (!buildType) {
      const cell = getActivePreviewCell();
      if (cell) {
        const hoveredTower = towerAt(cell.cx, cell.cy);
        if (hoveredTower && hoveredTower !== selected) {
          const hs = stats(hoveredTower);
          ctx.save();
          ctx.beginPath();
          ctx.arc(hoveredTower.x, hoveredTower.y, hs.range, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(148, 224, 255, 0.045)';
          ctx.fill();
          ctx.setLineDash([4, 6]);
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = 'rgba(148, 224, 255, 0.36)';
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawPreview() {
    if (!buildType) return;
    const cell = getActivePreviewCell();
    if (!cell) return;
    const cx = cell.cx, cy = cell.cy;
    if (!inBounds(cx, cy)) return;

    const isPath = blocked[cy * COLS + cx];
    const occupied = !!towerAt(cx, cy);
    const def = TDEF[buildType];
    const ok = !isPath && !occupied && G.gold >= def.cost;
    const x = cx * T + T / 2, y = cy * T + T / 2;

    ctx.save();
    roundRect(ctx, cx * T + 3, cy * T + 3, T - 6, T - 6, 7);
    ctx.fillStyle = ok ? 'rgba(95,224,160,.13)' : 'rgba(255,90,110,.15)';
    ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(95,224,160,.75)' : 'rgba(255,90,110,.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, def.range, 0, Math.PI * 2);
    ctx.fillStyle = ok ? 'rgba(95,224,160,.07)' : 'rgba(255,90,110,.06)';
    ctx.fill();
    ctx.setLineDash([5, 7]);
    ctx.strokeStyle = ok ? 'rgba(95,224,160,.5)' : 'rgba(255,90,110,.5)';
    ctx.stroke();
    ctx.setLineDash([]);

    if (!isPath && !occupied) {
      drawTower(ctx, x, y, buildType, 1, -Math.PI / 2, 0, true);
    } else {
      ctx.strokeStyle = 'rgba(255,90,110,.9)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const s = 9;
      ctx.beginPath();
      ctx.moveTo(x - s, y - s);
      ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s);
      ctx.lineTo(x - s, y + s);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawKeyboardCursor(t) {
    if (!cursor.active || !inBounds(cursor.cx, cursor.cy)) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    const pad = 2 + pulse * 1.5;
    const x0 = cursor.cx * T + pad;
    const y0 = cursor.cy * T + pad;
    const x1 = (cursor.cx + 1) * T - pad;
    const y1 = (cursor.cy + 1) * T - pad;
    const len = 8;

    ctx.save();
    ctx.strokeStyle = buildType ? '#fbbf24' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0);
    // Top-right
    ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
    // Bottom-right
    ctx.moveTo(x1, y1 - len); ctx.lineTo(x1, y1); ctx.lineTo(x1 - len, y1);
    // Bottom-left
    ctx.moveTo(x0 + len, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - len);
    ctx.stroke();
    ctx.restore();
  }

  function drawBanner() {
    const b = G.banner;
    if (!b) return;
    const a = clamp(b.life / 0.45, 0, 1) * clamp((b.max - b.life) / 0.18, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = '800 30px "Orbitron", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillText(b.text, W / 2 + 2, 152);
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 18;
    ctx.fillText(b.text, W / 2, 150);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.fillStyle = '#05080c';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (shake > 0.2) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));

    ctx.drawImage(bgCanvas, 0, 0, W, H);
    if (buildType) ctx.drawImage(hintCanvas, 0, 0, W, H);

    drawRanges();
    drawPreview();

    for (let i = 0; i < G.towers.length; i++) {
      const tw = G.towers[i];
      drawTower(ctx, tw.x, tw.y, tw.type, tw.level, tw.aim, tw.flash, false);
    }
    for (let i = 0; i < G.enemies.length; i++) drawEnemy(ctx, G.enemies[i], t);
    drawShots(ctx);
    drawParts(ctx);
    drawTexts(ctx);

    if (selected) {
      ctx.save();
      ctx.strokeStyle = 'rgba(111,198,255,.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(selected.x, selected.y, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawKeyboardCursor(t);
    drawBanner();

    if (screenFlash.alpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = screenFlash.alpha;
      ctx.fillStyle = screenFlash.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ============================ loop ============================ */
  function loop(now) {
    const raw = Math.min(0.05, (now - lastT) / 1000 || 0);
    lastT = now;
    animT += raw;

    if (started && clockArmed && !G.paused && (G.mode === 'prep' || G.mode === 'wave')) {
      update(raw * G.speed);
    }

    shake = Math.max(0, shake - raw * 42);
    screenFlash.alpha = Math.max(0, screenFlash.alpha - raw * 1.1);
    render(animT);
    syncUI();
    rafId = global.requestAnimationFrame(loop);
  }

  /* ============================ UI & Contextual Popover ============================ */
  function setText(node, v) {
    if (node && node._txt !== v) {
      node._txt = v;
      node.textContent = v;
    }
  }

  function positionTowerPopover() {
    if (!selected || !el.tinfo || !stageEl) return;
    const stageW = stageEl.clientWidth || W;
    const stageH = stageEl.clientHeight || H;
    const popW = el.tinfo.offsetWidth || 198;
    const popH = el.tinfo.offsetHeight || 168;
    const margin = 8;

    const towerX = (selected.x / W) * stageW;
    const towerY = (selected.y / H) * stageH;
    const tilePx = (T / W) * stageW;
    const gap = Math.max(10, tilePx * 0.65);

    let left = towerX + gap;
    if (left + popW > stageW - margin) {
      left = towerX - gap - popW;
    }
    left = clamp(left, margin, Math.max(margin, stageW - popW - margin));
    const top = clamp(towerY - popH / 2, margin, Math.max(margin, stageH - popH - margin));

    const posKey = `${Math.round(left)},${Math.round(top)}`;
    if (el.tinfo._posKey !== posKey) {
      el.tinfo._posKey = posKey;
      el.tinfo.style.left = Math.round(left) + 'px';
      el.tinfo.style.top = Math.round(top) + 'px';
    }
  }

  function syncTowerPanel() {
    if (!el.tinfo) return;
    if (!selected || !started) {
      if (!el.tinfo.hidden) {
        el.tinfo.hidden = true;
        el.tinfo._posKey = '';
      }
      return;
    }

    const wasHidden = el.tinfo.hidden;
    if (wasHidden) el.tinfo.hidden = false;
    el.tinfo.dataset.tower = selected.type;

    const s = stats(selected);
    const def = TDEF[selected.type];
    setText(el.tiName, def.name);
    setText(el.tiLv, 'Lv ' + selected.level);
    setText(el.tiDmg, s.dmg.toFixed(1));
    setText(el.tiRange, String(Math.round(s.range)));
    setText(el.tiRate, (1 / s.cd).toFixed(1) + '/s');

    if (el.tiSpecialRow) {
      if (s.splash > 0) {
        el.tiSpecialRow.hidden = false;
        setText(el.tiSpecialLabel, 'SPLASH');
        setText(el.tiSpecialVal, Math.round(s.splash) + 'px');
      } else if (s.slow > 0) {
        el.tiSpecialRow.hidden = false;
        setText(el.tiSpecialLabel, 'SLOW');
        setText(el.tiSpecialVal, Math.round(s.slow * 100) + '%');
      } else {
        el.tiSpecialRow.hidden = true;
      }
    }

    const cost = upCost(selected);
    if (cost === null) {
      el.tiUp.disabled = true;
      setText(el.tiUp, 'Max Level');
    } else {
      el.tiUp.disabled = G.gold < cost;
      setText(el.tiUp, 'Upgrade · ' + cost + 'g [U]');
    }
    setText(el.tiSell, 'Sell · +' + sellValue(selected) + 'g [X]');

    if (wasHidden || el.tinfo._towerRef !== selected || el.tinfo._lvRef !== selected.level) {
      el.tinfo._towerRef = selected;
      el.tinfo._lvRef = selected.level;
      el.tinfo._posKey = '';
      positionTowerPopover();
    }
  }

  function syncUI() {
    if (!initialized) return;

    setText(el.gold, String(Math.floor(G.gold)));
    setText(el.lives, String(G.lives));
    setText(el.wave, String(G.wave));
    setText(el.score, String(G.score));

    for (let i = 0; i < cardEls.length; i++) {
      const card = cardEls[i];
      const type = card.dataset.type;
      card.classList.toggle('active', buildType === type);
      card.classList.toggle('poor', G.gold < TDEF[type].cost);
    }

    if (G.mode === 'prep') {
      el.waveBtn.disabled = false;
      if (G.cool > 0) {
        setText(
          el.waveBtn,
          'Wave ' + (G.wave + 1) + ' · ' + Math.ceil(G.cool) + 's · +' + (Math.floor(G.cool) * 2) + 'g [N]'
        );
      } else {
        setText(el.waveBtn, 'Send Wave ' + (G.wave + 1) + ' [N]');
      }
    } else if (G.mode === 'wave') {
      el.waveBtn.disabled = true;
      setText(el.waveBtn, 'Wave ' + G.wave + ' · ' + (G.enemies.length + G.queue.length) + ' left');
    } else {
      el.waveBtn.disabled = true;
      setText(el.waveBtn, 'Wave ' + G.wave);
    }

    setText(el.speedBtn, G.speed + '× [F]');
    el.pauseBtn.classList.toggle('on', G.paused);

    let s;
    if (G.mode === 'over') s = 'Game over — press Play Again or R to retry.';
    else if (G.mode === 'win') s = 'Victory! Every wave cleared.';
    else if (G.paused) s = 'Paused.';
    else if (buildType) s = 'Click grass to build ' + TDEF[buildType].name + ' · Right-click to cancel.';
    else if (selected) s = TDEF[selected.type].name + ' Lv ' + selected.level + ' — [U] Upgrade, [X] Sell, or Dbl-click.';
    else if (G.mode === 'wave') s = 'Wave ' + G.wave + ' — ' + (G.enemies.length + G.queue.length) + ' creeps remaining.';
    else if (G.cool > 0) s = 'Next wave in ' + Math.ceil(G.cool) + 's — press [N] for bonus gold.';
    else s = 'Pick a tower [1–3] or click a built tower to inspect.';
    setText(el.status, s);

    syncTowerPanel();
  }

  /* ============================ interaction helpers ============================ */
  function toGame(ev) {
    const r = cv.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (W / r.width),
      y: (ev.clientY - r.top) * (H / r.height)
    };
  }

  function cellOf(p) {
    return { cx: Math.floor(p.x / T), cy: Math.floor(p.y / T) };
  }

  function selectBuild(type) {
    if (!TDEF[type]) return;
    if (buildType === type) {
      buildType = null;
    } else {
      buildType = type;
      selected = null;
    }
    sfx('place');
    syncUI();
  }

  function cycleBuild(dir) {
    const idx = buildType ? TOWER_ORDER.indexOf(buildType) : -1;
    let nextIdx;
    if (idx === -1) {
      nextIdx = dir > 0 ? 0 : TOWER_ORDER.length - 1;
    } else {
      nextIdx = (idx + dir + TOWER_ORDER.length) % TOWER_ORDER.length;
    }
    buildType = TOWER_ORDER[nextIdx];
    selected = null;
    sfx('place');
    syncUI();
  }

  function tryPlace(cx, cy) {
    const def = TDEF[buildType];
    if (!def || !inBounds(cx, cy)) return false;
    if (blocked[cy * COLS + cx] || towerAt(cx, cy)) {
      sfx('deny');
      shake = Math.max(shake, 3);
      return false;
    }
    if (G.gold < def.cost) {
      sfx('deny');
      addText(cx * T + T / 2, cy * T + T / 2 - 12, 'Need ' + def.cost + 'g', '#ff6b8a');
      return false;
    }
    G.gold -= def.cost;
    const tower = {
      cx, cy,
      x: cx * T + T / 2,
      y: cy * T + T / 2,
      type: buildType,
      level: 1,
      invested: def.cost,
      cool: 0,
      aim: -Math.PI / 2,
      flash: 0
    };
    G.towers.push(tower);
    lastPlacedTower = tower;
    lastPlacedAt = global.performance ? global.performance.now() : Date.now();
    burst(tower.x, tower.y, def.color, 9);
    sfx('place');
    syncUI();
    return true;
  }

  function upgradeTower(tw) {
    if (!tw) return false;
    const cost = upCost(tw);
    if (cost === null || G.gold < cost) {
      sfx('deny');
      return false;
    }
    G.gold -= cost;
    tw.invested += cost;
    tw.level++;
    burst(tw.x, tw.y, '#9fe8ff', 14);
    ring(tw.x, tw.y, 26, '#9fe8ff');
    addText(tw.x, tw.y - 22, 'Lv ' + tw.level, '#9fe8ff');
    sfx('upgrade');
    syncUI();
    return true;
  }

  function sellTower(tw) {
    if (!tw) return false;
    const val = sellValue(tw);
    G.gold += val;
    addText(tw.x, tw.y - 18, '+' + val, '#ffd479');
    burst(tw.x, tw.y, '#8fa6bd', 10);
    G.towers = G.towers.filter((t) => t !== tw);
    if (selected === tw) selected = null;
    sfx('kill');
    syncUI();
    return true;
  }

  function upgradeSelected() {
    return upgradeTower(selected);
  }

  function sellSelected() {
    return sellTower(selected);
  }

  function handlePrimaryAt(cx, cy) {
    if (!started || G.paused) return;
    if (G.mode === 'over' || G.mode === 'win') return;
    if (!inBounds(cx, cy)) return;

    const existing = towerAt(cx, cy);
    if (existing) {
      selected = existing;
      buildType = null;
      sfx('place');
      syncUI();
      return;
    }
    if (buildType) {
      tryPlace(cx, cy);
      return;
    }
    selected = null;
    syncUI();
  }

  /* ============================ keyboard cursor actions ============================ */
  function moveCursor(dx, dy) {
    if (!started || G.paused || (G.mode !== 'prep' && G.mode !== 'wave')) return;
    if (!cursor.active && hoverCell && inBounds(hoverCell.cx, hoverCell.cy)) {
      cursor.cx = hoverCell.cx;
      cursor.cy = hoverCell.cy;
    }
    cursor.cx = clamp(cursor.cx + dx, 0, COLS - 1);
    cursor.cy = clamp(cursor.cy + dy, 0, ROWS - 1);
    cursor.active = true;
    hoverCell = null;
  }

  function activateAtCursor() {
    if (!started || G.paused || (G.mode !== 'prep' && G.mode !== 'wave')) return;
    if (!cursor.active) {
      if (hoverCell && inBounds(hoverCell.cx, hoverCell.cy)) {
        cursor.cx = hoverCell.cx;
        cursor.cy = hoverCell.cy;
      }
      cursor.active = true;
    }
    const existing = towerAt(cursor.cx, cursor.cy);
    if (existing) {
      if (selected === existing) {
        upgradeTower(existing);
      } else {
        selected = existing;
        buildType = null;
        sfx('place');
        syncUI();
      }
      return;
    }
    if (buildType) {
      tryPlace(cursor.cx, cursor.cy);
      return;
    }
    selected = null;
    syncUI();
  }

  function upgradeSelectedOrCursor() {
    if (selected) return upgradeTower(selected);
    if (cursor.active) {
      const tw = towerAt(cursor.cx, cursor.cy);
      if (tw) {
        selected = tw;
        return upgradeTower(tw);
      }
    }
    return false;
  }

  function sellSelectedOrCursor() {
    if (selected) return sellTower(selected);
    if (cursor.active) {
      const tw = towerAt(cursor.cx, cursor.cy);
      if (tw) return sellTower(tw);
    }
    return false;
  }

  function clearSelectionOrBuild() {
    if (buildType || selected) {
      buildType = null;
      selected = null;
      sfx('click');
      syncUI();
      return true;
    }
    return false;
  }

  function cycleSpeed() {
    G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 3 : 1;
    sfx('click');
    syncUI();
  }

  function setPaused(v) {
    G.paused = Boolean(v);
    syncUI();
  }

  /* ============================ lifecycle ============================ */
  function startRun(modeId) {
    const modeCfg = cfg.getModeConfig(modeId);
    activeModeId = modeCfg.id;
    siegeWaves = Boolean(modeCfg.siegeWaves);

    G = newState();
    selected = null;
    buildType = null;
    hoverCell = null;
    cursor.cx = 4;
    cursor.cy = 6;
    cursor.active = false;
    shake = 0;
    screenFlash = { alpha: 0, color: '#5fe0a0' };
    lastPlacedTower = null;
    lastPlacedAt = 0;
    started = true;
    clockArmed = false;
    lastT = global.performance ? global.performance.now() : Date.now();

    if (el.modeTag) {
      el.modeTag.textContent = modeCfg.shortLabel;
      el.modeTag.classList.toggle('is-siege', siegeWaves);
    }

    fitStage();
    syncUI();
    if (global.TowerDefenseAudio) global.TowerDefenseAudio.unlock();
  }

  function armClock() {
    if (started) clockArmed = true;
  }

  function stopToHome() {
    started = false;
    clockArmed = false;
    G.paused = false;
    selected = null;
    buildType = null;
    hoverCell = null;
    cursor.active = false;
    syncTowerPanel();
  }

  function drawIcon(canvas, type) {
    const c = canvas.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(1.65, 1.65);
    drawTower(c, 0, 0, type, 1, -Math.PI / 2, 0, false);
    c.restore();
  }

  function init(options) {
    if (initialized) return;
    initialized = true;
    onEndCallback = options && options.onEnd ? options.onEnd : null;

    cv = $('game');
    ctx = cv.getContext('2d');
    stageWrap = $('stage-wrap');
    stageEl = $('stage');

    el = {
      modeTag: $('hud-mode-tag'),
      gold: $('hud-gold'),
      lives: $('hud-lives'),
      wave: $('hud-wave'),
      score: $('hud-score'),
      status: $('hud-status'),
      tinfo: $('tinfo'),
      tiName: $('ti-name'),
      tiLv: $('ti-lv'),
      tiDmg: $('ti-dmg'),
      tiRange: $('ti-range'),
      tiRate: $('ti-rate'),
      tiSpecialRow: $('ti-special-row'),
      tiSpecialLabel: $('ti-special-label'),
      tiSpecialVal: $('ti-special-val'),
      tiUp: $('ti-up'),
      tiSell: $('ti-sell'),
      tiClose: $('ti-close'),
      waveBtn: $('btn-wave'),
      pauseBtn: $('btn-pause'),
      speedBtn: $('btn-speed')
    };

    cardEls = Array.prototype.slice.call(global.document.querySelectorAll('.tcard'));
    cardEls.forEach((card) => {
      const type = card.dataset.type;
      const iconCanvas = card.querySelector('canvas');
      if (iconCanvas) drawIcon(iconCanvas, type);
      card.addEventListener('click', () => {
        if (!started || G.paused) return;
        selectBuild(type);
      });
    });

    if (el.tinfo) {
      el.tinfo.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      el.tinfo.addEventListener('dblclick', (ev) => ev.stopPropagation());
      el.tinfo.addEventListener('contextmenu', (ev) => ev.preventDefault());
    }
    if (el.tiUp) el.tiUp.addEventListener('click', upgradeSelected);
    if (el.tiSell) el.tiSell.addEventListener('click', sellSelected);
    if (el.tiClose) {
      el.tiClose.addEventListener('click', () => {
        selected = null;
        sfx('click');
        syncUI();
      });
    }

    if (el.waveBtn) el.waveBtn.addEventListener('click', startWave);
    if (el.speedBtn) el.speedBtn.addEventListener('click', cycleSpeed);

    cv.addEventListener('pointermove', (ev) => {
      hoverCell = cellOf(toGame(ev));
      cursor.active = false;
    });

    cv.addEventListener('pointerleave', () => {
      hoverCell = null;
    });

    cv.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const cell = cellOf(toGame(ev));
      hoverCell = cell;
      cursor.active = false;
      handlePrimaryAt(cell.cx, cell.cy);
    });

    cv.addEventListener('dblclick', (ev) => {
      if (!started || G.paused || (G.mode !== 'prep' && G.mode !== 'wave')) return;
      ev.preventDefault();
      const cell = cellOf(toGame(ev));
      const existing = towerAt(cell.cx, cell.cy);
      if (!existing) return;

      const now = global.performance ? global.performance.now() : Date.now();
      if (lastPlacedTower === existing && now - lastPlacedAt < 320) return;

      selected = existing;
      buildType = null;
      upgradeTower(existing);
    });

    const handleContextMenu = (ev) => {
      ev.preventDefault();
      if (!started || G.paused || (G.mode !== 'prep' && G.mode !== 'wave')) return;
      const cell = cellOf(toGame(ev));
      const hovered = inBounds(cell.cx, cell.cy) ? towerAt(cell.cx, cell.cy) : null;

      if (ev.shiftKey) {
        const target = hovered || selected;
        if (target) sellTower(target);
        return;
      }

      if (buildType) {
        buildType = null;
        sfx('click');
        syncUI();
      } else if (selected) {
        selected = null;
        sfx('click');
        syncUI();
      }
    };

    cv.addEventListener('contextmenu', handleContextMenu);
    if (stageEl) {
      stageEl.addEventListener('contextmenu', (ev) => {
        if (ev.target !== cv) ev.preventDefault();
      });
    }

    cv.addEventListener('pointerdown', armClock);
    cv.addEventListener('wheel', (ev) => {
      armClock();
      if (!started || G.paused || (G.mode !== 'prep' && G.mode !== 'wave')) return;
      ev.preventDefault();
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - lastWheelAt < 95) return;
      const dir = ev.deltaY > 0 ? 1 : ev.deltaY < 0 ? -1 : 0;
      if (dir !== 0) {
        lastWheelAt = now;
        cycleBuild(dir);
      }
    }, { passive: false });

    buildBackground();
    buildHint();
    fitStage();

    if (typeof global.ResizeObserver === 'function' && stageWrap) {
      const ro = new global.ResizeObserver(() => fitStage());
      ro.observe(stageWrap);
    }
    global.addEventListener('resize', fitStage);

    lastT = global.performance ? global.performance.now() : Date.now();
    if (!rafId) rafId = global.requestAnimationFrame(loop);
  }

  global.TowerDefenseGame = {
    init,
    startRun,
    stopToHome,
    fitStage,
    setPaused,
    isPaused: () => G.paused,
    getModeId: () => activeModeId,
    getWave: () => G.wave,
    selectBuild,
    cycleBuild,
    moveCursor,
    activateAtCursor,
    upgradeSelected: upgradeSelectedOrCursor,
    sellSelected: sellSelectedOrCursor,
    clearSelectionOrBuild,
    startWave,
    cycleSpeed,
    armClock
  };
})(window);
