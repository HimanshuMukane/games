(function (global) {
  'use strict';

  /**
   * Core Dance Arrows canvas engine: chart/music generation, WebAudio-synced clock,
   * timing judgments, hold notes, particles/rings, and DPR-aware playfield rendering.
   */
  const C = global.DanceArrowsConfig;
  const Audio = global.DanceArrowsAudio;

  let cv = null;
  let g = null;
  let judgeEl = null;
  let comboBigEl = null;
  let comboBigN = null;

  let state = 'menu'; // 'menu' | 'playing' | 'paused' | 'done'
  let activeModeId = 'classic';
  let activeDiffKey = 'normal';
  let activeWin = C.MODES.classic.win;

  let notes = [];
  let music = [];
  let musicIdx = 0;
  let songStart = 0;
  let perfStart = 0;
  let pausedSongT = 0;
  let audioSyncedThisRun = false;
  let schedTimer = null;

  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let accWeight = 0;
  let judgedCount = 0;
  let energy = 70;
  let counts = { perfect: 0, great: 0, good: 0, miss: 0, broken: 0 };

  let particles = [];
  let rings = [];
  let laneFx = [null, null, null, null];
  const laneTokens = [new Set(), new Set(), new Set(), new Set()];
  let shake = 0;

  let dpr = 1;
  let stageW = 0;
  let stageH = 0;
  let trackX = 0;
  let trackW = 480;
  let laneW = 120;
  let receptorY = 110;
  let noteSize = 72;
  let lastFrame = 0;
  let rafId = 0;

  let callbacks = {
    onHudUpdate: null,
    onFinish: null,
    onPadStateChange: null,
    onTrackResize: null
  };

  /* ---------- helpers ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function rr(x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function arrowPath() {
    g.beginPath();
    g.moveTo(0, -52);
    g.lineTo(52, -2);
    g.lineTo(24, -2);
    g.lineTo(24, 46);
    g.lineTo(-24, 46);
    g.lineTo(-24, -2);
    g.lineTo(-52, -2);
    g.closePath();
  }

  function drawArrow(cx, cy, size, lane, mode, color) {
    const rot = [-Math.PI / 2, Math.PI, 0, Math.PI / 2][lane];
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.scale(size / 100, size / 100);
    arrowPath();
    g.lineJoin = 'round';
    if (mode === 'note') {
      const grd = g.createLinearGradient(0, -52, 0, 46);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.45, color);
      grd.addColorStop(1, color);
      g.fillStyle = grd;
      g.shadowColor = color;
      g.shadowBlur = 16;
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,.65)';
      g.lineWidth = 3;
      g.stroke();
    } else if (mode === 'active') {
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = 26;
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,.92)';
      g.lineWidth = 4;
      g.stroke();
    } else {
      g.fillStyle = 'rgba(9,14,26,.82)';
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.stroke();
    }
    g.restore();
  }

  function sectionAt(bar) {
    for (const s of C.SECTIONS) {
      if (bar >= s.a && bar <= s.b) return s.k;
    }
    return 'outro';
  }

  /* ---------- chart + music ---------- */
  function buildChart(diffKey, isMirror) {
    const D = C.getDiff(diffKey);
    const rng = mulberry32(D.seed);
    const out = [];
    let lastT = -99;
    let lastLane = -1;

    for (const [a, b, poolKey] of C.PLAN) {
      const pool = D.cells[poolKey];
      let prev = -1;
      for (let bar = a; bar <= b; bar++) {
        let idx;
        if (poolKey === 'break' || poolKey === 'outro') {
          idx = (bar - a) % pool.length;
        } else {
          idx = Math.floor(rng() * pool.length);
          if (pool.length > 1 && idx === prev) idx = (idx + 1) % pool.length;
          prev = idx;
        }
        const cell = pool[idx];
        const barT = bar * C.BAR;
        let k = (poolKey === 'break' || poolKey === 'outro') ? 0 : Math.floor(rng() * 4);
        for (let tries = 0; tries < 4; tries++) {
          const clash = cell.some((n) => n[0] === 0 && ((n[1] + k) % 4) === lastLane) && (barT - lastT) < 0.14;
          if (!clash) break;
          k = (k + 1) % 4;
        }
        let maxT = -1;
        let maxLane = -1;
        for (const c of cell) {
          const t = barT + (c[0] * C.BEAT) / 4;
          const rawLane = (c[1] + k) % 4;
          const lane = isMirror ? 3 - rawLane : rawLane;
          const dur = (c[2] || 0) * C.BEAT;
          out.push({ t, lane, dur, state: 'idle', judge: null, lastTick: 0 });
          if (t >= maxT) {
            maxT = t;
            maxLane = rawLane;
          }
        }
        lastT = maxT;
        lastLane = maxLane;
      }
    }
    out.sort((x, y) => x.t - y.t || x.lane - y.lane);
    return out;
  }

  function buildMusic() {
    const m = [];
    const add = (t, k, f, d, v) => m.push({ t, k, f, d, v });
    for (let bar = 0; bar < C.SONG_BARS; bar++) {
      const sec = sectionAt(bar);
      const t0 = bar * C.BAR;
      const ch = C.CHORDS[bar % 4];
      add(t0, 'pad', ch.pad, C.BAR * 0.98);
      for (let i = 0; i < 8; i++) {
        add(t0 + (i * C.BEAT) / 2, 'hat', null, 0, i % 2 ? 0.5 : 0.9);
      }
      if (sec === 'chorus') {
        for (let i = 0; i < 16; i += 2) {
          add(t0 + (i * C.BEAT) / 4 + C.BEAT / 8, 'hat', null, 0, 0.32);
        }
      }
      if (sec === 'intro') {
        if (bar === 1) {
          for (let i = 0; i < 4; i++) add(t0 + i * C.BEAT, 'kick');
        }
      } else if (sec === 'break') {
        add(t0, 'kick');
        if (bar % 2 === 1) add(t0 + 2 * C.BEAT, 'kick');
      } else if (sec === 'outro') {
        add(t0, 'kick');
        if (bar === 26) add(t0 + 2 * C.BEAT, 'kick');
      } else {
        for (let i = 0; i < 4; i++) add(t0 + i * C.BEAT, 'kick');
      }
      if (sec === 'verse' || sec === 'chorus') {
        add(t0 + C.BEAT, 'snare');
        add(t0 + 3 * C.BEAT, 'snare');
      } else if (sec === 'break' && bar % 2 === 1) {
        add(t0 + 3 * C.BEAT, 'snare');
      } else if (sec === 'outro' && bar === 26) {
        add(t0 + 2 * C.BEAT, 'snare');
      }
      if (sec === 'verse' || sec === 'chorus') {
        for (let i = 0; i < 8; i++) {
          add(t0 + (i * C.BEAT) / 2, 'bass', ch.bass * (i % 2 ? 2 : 1));
        }
      } else if (sec === 'break') {
        add(t0, 'bass', ch.bass);
        add(t0 + 2 * C.BEAT, 'bass', ch.bass * 1.5);
      } else if (sec === 'outro') {
        add(t0, 'bass', ch.bass);
        if (bar === 26) add(t0 + 2 * C.BEAT, 'bass', ch.bass * 2);
      }
      if (sec === 'chorus') {
        for (let i = 0; i < 8; i++) {
          add(t0 + (i * C.BEAT) / 2, 'lead', ch.lead[i % 4]);
        }
      }
      if (sec === 'outro' && bar === 25) {
        for (let i = 0; i < 8; i++) {
          add(t0 + (i * C.BEAT) / 2, 'lead', ch.lead[i % 4]);
        }
      }
    }
    for (const bar of [2, 8, 15, 19, 25]) {
      add(bar * C.BAR, 'crash');
      add(bar * C.BAR, 'impact');
    }
    add(13 * C.BAR, 'crash');
    add(7 * C.BAR, 'riser', null, 4 * C.BEAT);
    add(18 * C.BAR, 'riser', null, 4 * C.BEAT);
    add(24 * C.BAR, 'riser', null, 4 * C.BEAT);
    m.sort((a, b) => a.t - b.t);
    return m;
  }

  /* ---------- clock + scheduler ---------- */
  function now() {
    if (state === 'paused') return pausedSongT;
    const actx = Audio.getContext();
    if (actx && actx.state === 'running') {
      if (!audioSyncedThisRun) {
        const elapsed = (global.performance.now() - perfStart) / 1000;
        songStart = actx.currentTime - elapsed;
        audioSyncedThisRun = true;
      }
      return actx.currentTime - songStart;
    }
    return (global.performance.now() - perfStart) / 1000;
  }

  function stopTimer() {
    if (schedTimer) {
      global.clearInterval(schedTimer);
      schedTimer = null;
    }
  }

  function scheduler() {
    if (state !== 'playing') return;
    const actx = Audio.getContext();
    if (!actx || actx.state !== 'running') return;
    const t = now();
    const ahead = t + 0.18;
    while (musicIdx < music.length && music[musicIdx].t < ahead) {
      const e = music[musicIdx++];
      const at = songStart + e.t;
      if (at < actx.currentTime - 0.02) continue;
      Audio.playEvent(e, at);
    }
  }

  /* ---------- hud + popups ---------- */
  function emitHud(songT) {
    const t = typeof songT === 'number' ? songT : now();
    const acc = judgedCount ? (accWeight / judgedCount) * 100 : 100;
    const progress = Math.max(0, Math.min(1, t / C.SONG_LEN));
    if (typeof callbacks.onHudUpdate === 'function') {
      callbacks.onHudUpdate({
        score,
        combo,
        acc,
        energy,
        progress
      });
    }
    if (combo >= 2 && comboBigEl && comboBigN) {
      comboBigN.textContent = String(combo);
      comboBigEl.classList.add('on');
    } else if (comboBigEl) {
      comboBigEl.classList.remove('on');
    }
  }

  function popCombo() {
    if (combo < 2 || !comboBigEl) return;
    comboBigEl.classList.remove('pop');
    void comboBigEl.offsetWidth;
    comboBigEl.classList.add('pop');
  }

  function popJudge(text, color) {
    if (!judgeEl) return;
    judgeEl.textContent = text;
    judgeEl.style.color = color;
    judgeEl.classList.remove('pop');
    void judgeEl.offsetWidth;
    judgeEl.classList.add('pop');
  }

  /* ---------- fx ---------- */
  function spawnHit(lane, j) {
    const cx = trackX + (lane + 0.5) * laneW;
    const cy = receptorY;
    const n = j === 'perfect' ? 14 : j === 'great' ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 240;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70,
        g: 420,
        life: 0.3 + Math.random() * 0.35,
        max: 0.65,
        s: 2 + Math.random() * 3.5,
        c: Math.random() < 0.45 ? '#ffffff' : C.COLORS[lane]
      });
    }
    rings.push({ x: cx, y: cy, r: 14, vr: 240, life: 0.3, max: 0.3, c: C.COLORS[lane] });
  }

  function tickFx(lane) {
    const cx = trackX + (lane + 0.5) * laneW;
    const cy = receptorY;
    for (let i = 0; i < 2; i++) {
      particles.push({
        x: cx + (Math.random() - 0.5) * 20,
        y: cy + 10,
        vx: (Math.random() - 0.5) * 60,
        vy: -40 - Math.random() * 60,
        g: 120,
        life: 0.25,
        max: 0.25,
        s: 2,
        c: C.COLORS[lane]
      });
    }
  }

  function updateFx(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
    for (const r of rings) {
      r.r += r.vr * dt;
      r.life -= dt;
    }
    rings = rings.filter((r) => r.life > 0);
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }

  /* ---------- judging ---------- */
  function tryHit(lane) {
    const t = now();
    let n = null;
    for (const x of notes) {
      if (x.lane !== lane || x.state !== 'idle') continue;
      if (!n || x.t < n.t) n = x;
    }
    if (!n) {
      laneFx[lane] = { t: global.performance.now(), c: C.COLORS[lane] };
      return;
    }
    const d = t - n.t;
    const ad = Math.abs(d);
    if (ad > activeWin.miss) {
      laneFx[lane] = { t: global.performance.now(), c: C.COLORS[lane] };
    } else if (ad <= activeWin.perfect) {
      judge(n, 'perfect', t);
    } else if (ad <= activeWin.great) {
      judge(n, 'great', t);
    } else if (ad <= activeWin.good) {
      judge(n, 'good', t);
    } else if (d > 0) {
      missNote(n);
    } else {
      laneFx[lane] = { t: global.performance.now(), c: C.COLORS[lane] };
    }
  }

  function judge(n, j, t) {
    n.judge = j;
    n.state = n.dur > 0 ? 'holding' : 'done';
    n.lastTick = t;
    counts[j]++;
    judgedCount++;
    accWeight += C.WT[j];
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    score += C.VAL[j];
    energy = Math.min(100, energy + C.EN[j]);
    popJudge(j.toUpperCase(), C.JCOL[j]);
    laneFx[n.lane] = { t: global.performance.now(), c: C.COLORS[n.lane] };
    spawnHit(n.lane, j);
    Audio.hitSnd(n.lane);
    emitHud(t);
    popCombo();
  }

  function missNote(n) {
    n.state = 'done';
    n.judge = 'miss';
    counts.miss++;
    judgedCount++;
    combo = 0;
    energy = Math.max(0, energy - 4.5);
    popJudge('MISS', C.JCOL.miss);
    laneFx[n.lane] = { t: global.performance.now(), c: '#ff5d8f' };
    shake = 7;
    Audio.missSnd();
    emitHud();
    if (energy <= 0) finish(true);
  }

  function completeHold(n) {
    n.state = 'done';
    score += 200;
    energy = Math.min(100, energy + 1.2);
    spawnHit(n.lane, 'good');
    emitHud();
  }

  function breakHold(n) {
    n.state = 'broken';
    const w = C.WT[n.judge] || 0;
    accWeight = accWeight - w + 0.15;
    if (counts[n.judge]) counts[n.judge]--;
    counts.broken++;
    combo = 0;
    energy = Math.max(0, energy - 4.5);
    popJudge('BROKEN', C.JCOL.broken);
    laneFx[n.lane] = { t: global.performance.now(), c: '#ff5d8f' };
    shake = 7;
    Audio.missSnd();
    emitHud();
    if (energy <= 0) finish(true);
  }

  function releaseHold(lane) {
    if (state !== 'playing') return;
    const t = now();
    for (const n of notes) {
      if (n.lane !== lane || n.state !== 'holding') continue;
      if (t >= n.t + n.dur - 0.16) completeHold(n);
      else breakHold(n);
      return;
    }
  }

  function updateNotes(t) {
    for (const n of notes) {
      if (state !== 'playing') return;
      if (n.state === 'idle') {
        if (t > n.t + activeWin.miss) missNote(n);
      } else if (n.state === 'holding') {
        if (t >= n.t + n.dur - 0.02) {
          completeHold(n);
        } else if (t - n.lastTick > 0.12) {
          n.lastTick = t;
          score += 5;
          energy = Math.min(100, energy + 0.06);
          tickFx(n.lane);
          emitHud(t);
        }
      }
    }
  }

  /* ---------- input ---------- */
  function syncPadVisual(lane) {
    if (typeof callbacks.onPadStateChange === 'function') {
      callbacks.onPadStateChange(lane, laneTokens[lane].size > 0);
    }
  }

  function clearAllLaneTokens() {
    for (let i = 0; i < 4; i++) {
      if (laneTokens[i].size > 0) {
        laneTokens[i].clear();
        syncPadVisual(i);
      }
    }
  }

  function pressLane(lane, token) {
    if (lane < 0 || lane > 3) return;
    if (laneTokens[lane].has(token)) return;
    laneTokens[lane].add(token);
    syncPadVisual(lane);
    if (state === 'ready') beginClock();
    if (laneTokens[lane].size > 1) return;
    if (state === 'playing') tryHit(lane);
  }

  function releaseLane(lane, token) {
    if (lane < 0 || lane > 3) return;
    if (!laneTokens[lane].has(token)) return;
    laneTokens[lane].delete(token);
    syncPadVisual(lane);
    if (laneTokens[lane].size === 0 && state === 'playing') {
      releaseHold(lane);
    }
  }

  /* ---------- flow ---------- */
  function startRun(options) {
    const modeId = options && options.modeId === 'mirror' ? 'mirror' : 'classic';
    const diffKey = options && options.diffKey ? options.diffKey : 'normal';
    const modeCfg = C.getMode(modeId);

    activeModeId = modeId;
    activeDiffKey = diffKey;
    activeWin = modeCfg.win;

    Audio.ensureUnlocked();
    Audio.resetMusicBus();
    Audio.syncMute();
    Audio.resume();
    stopTimer();

    notes = buildChart(diffKey, modeCfg.mirror);
    music = buildMusic();
    musicIdx = 0;

    score = 0;
    combo = 0;
    maxCombo = 0;
    accWeight = 0;
    judgedCount = 0;
    energy = 70;
    counts = { perfect: 0, great: 0, good: 0, miss: 0, broken: 0 };
    particles = [];
    rings = [];
    laneFx = [null, null, null, null];
    shake = 0;
    clearAllLaneTokens();

    // Clock starts on the first lane input (see beginClock), not on START.
    perfStart = 0;
    pausedSongT = 0;
    songStart = 0;
    audioSyncedThisRun = false;

    state = 'ready';
    if (comboBigEl) comboBigEl.classList.remove('on');
    if (judgeEl) judgeEl.classList.remove('pop');
    resize();
    emitHud(-C.LEAD);
  }

  /* Ready -> playing: first lane input starts the clock and the 1.5s lead-in. */
  function beginClock() {
    if (state !== 'ready') return;
    const actx = Audio.getContext();
    perfStart = global.performance.now() + C.LEAD * 1000;
    pausedSongT = 0;

    if (actx) {
      const c0 = actx.currentTime + 0.04;
      songStart = c0 + C.LEAD;
      audioSyncedThisRun = actx.state === 'running';
      for (let i = 0; i < 3; i++) {
        Audio.beep(c0 + i * 0.5, 660, 0.07, 0.045);
      }
      Audio.beep(songStart, 990, 0.18, 0.06);
      schedTimer = global.setInterval(scheduler, 35);
    } else {
      songStart = 0;
      audioSyncedThisRun = false;
    }

    state = 'playing';
  }

  function finish(failed) {
    if (state !== 'playing') return;
    state = 'done';
    stopTimer();
    clearAllLaneTokens();

    for (const n of notes) {
      if (n.state === 'holding') {
        n.state = 'done';
      } else if (n.state === 'idle' && !failed) {
        n.state = 'done';
        n.judge = 'miss';
        counts.miss++;
        judgedCount++;
      }
    }

    const acc = judgedCount ? (accWeight / judgedCount) * 100 : 0;
    let grade = 'F';
    if (!failed) {
      if (acc >= 97) grade = 'SS';
      else if (acc >= 92) grade = 'S';
      else if (acc >= 86) grade = 'A';
      else if (acc >= 76) grade = 'B';
      else if (acc >= 66) grade = 'C';
      else if (acc >= 50) grade = 'D';
    }

    if (failed) Audio.failSnd();
    else Audio.winSnd();

    if (comboBigEl) comboBigEl.classList.remove('on');
    emitHud(failed ? now() : C.SONG_LEN);

    if (typeof callbacks.onFinish === 'function') {
      callbacks.onFinish({
        failed: Boolean(failed),
        modeId: activeModeId,
        diffKey: activeDiffKey,
        score,
        maxCombo,
        acc,
        grade,
        counts: { ...counts }
      });
    }
  }

  function pauseRun() {
    if (state !== 'playing') return;
    pausedSongT = now();
    state = 'paused';
    stopTimer();
    clearAllLaneTokens();
    for (const n of notes) {
      if (n.state === 'holding') n.state = 'done';
    }
    Audio.suspend();
  }

  function resumeRun() {
    if (state !== 'paused') return;
    state = 'playing';
    perfStart = global.performance.now() - pausedSongT * 1000;
    const actx = Audio.getContext();
    if (actx) {
      songStart = actx.currentTime - pausedSongT;
      audioSyncedThisRun = actx.state === 'running';
      Audio.resume().then(() => {
        if (state === 'playing') {
          const ctx = Audio.getContext();
          if (ctx) {
            songStart = ctx.currentTime - pausedSongT;
            audioSyncedThisRun = ctx.state === 'running';
          }
        }
      });
      schedTimer = global.setInterval(scheduler, 35);
    }
  }

  function stopToMenu() {
    state = 'menu';
    stopTimer();
    Audio.resetMusicBus();
    Audio.suspend();
    notes = [];
    music = [];
    musicIdx = 0;
    particles = [];
    rings = [];
    laneFx = [null, null, null, null];
    clearAllLaneTokens();
    if (comboBigEl) comboBigEl.classList.remove('on');
  }

  /* ---------- rendering ---------- */
  function resize() {
    if (!cv || !g) return;
    dpr = Math.min(global.devicePixelRatio || 1, 2.5);
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (cv.width !== targetW || cv.height !== targetH) {
      cv.width = targetW;
      cv.height = targetH;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    stageW = w;
    stageH = h;
    trackW = Math.round(Math.min(w - 16, Math.max(292, Math.min(580, h * 0.9))));
    trackX = Math.round((w - trackW) / 2);
    laneW = trackW / 4;
    receptorY = Math.round(h * 0.19);
    noteSize = Math.min(laneW * 0.72, 78);

    if (judgeEl) {
      judgeEl.style.top = Math.round(receptorY + noteSize * 0.72) + 'px';
    }
    if (typeof callbacks.onTrackResize === 'function') {
      callbacks.onTrackResize({ trackX, trackW, laneW, stageW, stageH });
    }
  }

  function draw(t) {
    const W = stageW;
    const H = stageH;
    if (!W || !H || !g) return;

    const dist = H + 60 - receptorY;
    const perf = global.performance.now();
    const beatPhase = (state === 'menu' ? perf / 1000 : t) / C.BEAT;
    const bp = Math.pow(1 - (beatPhase - Math.floor(beatPhase)), 3);
    const modeAccent = activeModeId === 'mirror' ? '#ff5d8f' : '#29c7ff';

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    g.save();
    g.translate(sx, sy);

    // Full-canvas backdrop gradient
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1122');
    bg.addColorStop(0.55, '#070b17');
    bg.addColorStop(1, '#04060c');
    g.fillStyle = bg;
    g.fillRect(-20, -20, W + 40, H + 40);

    // Subtle side synth wings on wide viewports
    if (trackX > 24) {
      const sideGlowL = g.createLinearGradient(0, 0, trackX, 0);
      sideGlowL.addColorStop(0, 'rgba(4, 6, 12, 0)');
      sideGlowL.addColorStop(1, hexA(modeAccent, 0.04 + bp * 0.04));
      g.fillStyle = sideGlowL;
      g.fillRect(0, 0, trackX, H);

      const sideGlowR = g.createLinearGradient(trackX + trackW, 0, W, 0);
      sideGlowR.addColorStop(0, hexA(modeAccent, 0.04 + bp * 0.04));
      sideGlowR.addColorStop(1, 'rgba(4, 6, 12, 0)');
      g.fillStyle = sideGlowR;
      g.fillRect(trackX + trackW, 0, W - (trackX + trackW), H);

      // Subtle equalizer pulse ticks flanking the 4-lane track
      const barCount = 14;
      const stepY = H / barCount;
      for (let b = 0; b < barCount; b++) {
        const y = b * stepY + stepY * 0.35;
        const amp = 0.25 + 0.75 * Math.abs(Math.sin(beatPhase * 1.4 + b * 0.55)) * (0.45 + bp * 0.55);
        const w = Math.min(trackX - 18, 56) * amp;
        g.fillStyle = hexA(C.COLORS[b % 4], 0.14);
        g.fillRect(trackX - 12 - w, y, w, 3);
        g.fillRect(trackX + trackW + 12, y, w, 3);
      }
    }

    // Track column base & receptor radial glow
    g.fillStyle = 'rgba(7, 11, 22, 0.85)';
    g.fillRect(trackX, 0, trackW, H);

    const glow = g.createRadialGradient(W / 2, receptorY, 0, W / 2, receptorY, trackW * 0.9);
    glow.addColorStop(0, hexA(modeAccent, 0.07 + bp * 0.06));
    glow.addColorStop(1, hexA(modeAccent, 0));
    g.fillStyle = glow;
    g.fillRect(trackX, 0, trackW, H);

    // 4 lanes + dividers
    for (let i = 0; i < 4; i++) {
      const pressed = laneTokens[i].size > 0;
      const lx = trackX + i * laneW;
      g.fillStyle = hexA(C.COLORS[i], pressed ? 0.095 : 0.03);
      g.fillRect(lx, 0, laneW, H);
      if (i > 0) {
        g.strokeStyle = 'rgba(90,120,180,.16)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(lx, 0);
        g.lineTo(lx, H);
        g.stroke();
      }
    }

    // Track side rails
    g.strokeStyle = hexA(modeAccent, 0.32 + bp * 0.18);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(trackX, 0);
    g.lineTo(trackX, H);
    g.moveTo(trackX + trackW, 0);
    g.lineTo(trackX + trackW, H);
    g.stroke();

    // Measure / beat grid lines scrolling upward
    if (state !== 'menu') {
      const from = Math.max(0, Math.floor(t / C.BAR) - 1);
      const to = Math.ceil((t + C.APPROACH) / C.BAR);
      for (let b = from; b <= to; b++) {
        const y = receptorY + ((b * C.BAR - t) / C.APPROACH) * dist;
        if (y < -20 || y > H + 20) continue;
        g.strokeStyle = 'rgba(120,150,210,' + (b % 4 === 0 ? 0.15 : 0.06) + ')';
        g.lineWidth = b % 4 === 0 ? 1.4 : 1;
        g.beginPath();
        g.moveTo(trackX, y);
        g.lineTo(trackX + trackW, y);
        g.stroke();
      }
    }

    // Receptor guide line
    g.strokeStyle = 'rgba(120,170,240,.22)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(trackX, receptorY);
    g.lineTo(trackX + trackW, receptorY);
    g.stroke();

    // Pressed lane upward beam
    for (let i = 0; i < 4; i++) {
      if (laneTokens[i].size === 0) continue;
      const lx = trackX + i * laneW;
      const beam = g.createLinearGradient(0, receptorY, 0, receptorY + dist * 0.32);
      beam.addColorStop(0, hexA(C.COLORS[i], 0.15));
      beam.addColorStop(1, hexA(C.COLORS[i], 0));
      g.fillStyle = beam;
      g.fillRect(lx + 4, receptorY, laneW - 8, dist * 0.32);
    }

    // Notes & freeze holds
    if (state === 'ready' || state === 'playing' || state === 'paused' || state === 'done') {
      for (const n of notes) {
        if (n.dur <= 0 || n.state === 'done' || n.state === 'broken') continue;
        const headBase = receptorY + ((n.t - t) / C.APPROACH) * dist;
        const tailY = receptorY + ((n.t + n.dur - t) / C.APPROACH) * dist;
        if (headBase > H + noteSize || tailY < receptorY - 10) continue;
        const headY = n.state === 'holding' ? receptorY : headBase;
        const cx = trackX + (n.lane + 0.5) * laneW;
        const col = C.COLORS[n.lane];
        const bw = Math.max(8, noteSize * 0.2);
        const y0 = Math.min(headY + noteSize * 0.08, tailY);
        const h = Math.max(0, tailY - y0);
        if (h > 2) {
          g.fillStyle = hexA(col, 0.22);
          rr(cx - bw / 2, y0, bw, h, bw / 2);
          g.fill();
          g.strokeStyle = hexA(col, 0.72);
          g.lineWidth = 2;
          rr(cx - bw / 2, y0, bw, h, bw / 2);
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.32)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(cx, y0);
          g.lineTo(cx, y0 + h);
          g.stroke();
        }
        drawArrow(cx, headY, noteSize, n.lane, n.state === 'holding' ? 'active' : 'note', col);
      }

      for (const n of notes) {
        if (n.dur > 0 || n.state !== 'idle') continue;
        const y = receptorY + ((n.t - t) / C.APPROACH) * dist;
        if (y < -noteSize || y > H + noteSize) continue;
        drawArrow(trackX + (n.lane + 0.5) * laneW, y, noteSize, n.lane, 'note', C.COLORS[n.lane]);
      }
    }

    // Lane hit flash
    for (let i = 0; i < 4; i++) {
      const fx = laneFx[i];
      if (!fx) continue;
      const age = perf - fx.t;
      if (age > 240) {
        laneFx[i] = null;
        continue;
      }
      const p = 1 - age / 240;
      const lx = trackX + i * laneW;
      const flash = g.createLinearGradient(0, receptorY - 70, 0, receptorY + 70);
      flash.addColorStop(0, hexA(fx.c, 0));
      flash.addColorStop(0.5, hexA(fx.c, 0.24 * p));
      flash.addColorStop(1, hexA(fx.c, 0));
      g.fillStyle = flash;
      g.fillRect(lx, receptorY - 70, laneW, 140);
    }

    // Receptor outlines
    for (let i = 0; i < 4; i++) {
      const cx = trackX + (i + 0.5) * laneW;
      const pressed = laneTokens[i].size > 0;
      if (pressed) {
        g.save();
        g.globalAlpha = 0.35;
        drawArrow(cx, receptorY, noteSize * 1.25, i, 'note', C.COLORS[i]);
        g.restore();
      }
      drawArrow(cx, receptorY, noteSize, i, pressed ? 'active' : 'receptor', C.COLORS[i]);
    }

    // Particles & expanding rings
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      g.globalAlpha = Math.max(0, p.life / p.max);
      g.fillStyle = p.c;
      g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    for (const r of rings) {
      g.globalAlpha = Math.max(0, r.life / r.max);
      g.strokeStyle = r.c;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();

    g.restore();

    if (state === 'ready') {
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(234,242,255,.9)';
      g.font = '800 ' + Math.round(Math.min(18, H * 0.035)) + 'px Orbitron, "Cascadia Mono", sans-serif';
      g.fillText('PRESS A LANE TO START', W / 2, H * 0.46);
      g.restore();
    }

    // Brisk 1.5s Countdown (3 -> 2 -> 1 -> GO!)
    if (state === 'playing' && t < 0) {
      const countNum = Math.min(3, Math.max(1, Math.ceil((-t) * 2)));
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(234,242,255,.97)';
      g.font = '900 ' + Math.round(Math.min(78, H * 0.14)) + 'px Orbitron, "Cascadia Mono", sans-serif';
      g.shadowColor = modeAccent;
      g.shadowBlur = 32;
      g.fillText(String(countNum), W / 2, H * 0.46);
      g.shadowBlur = 0;
      g.font = '800 12px Orbitron, "Cascadia Mono", sans-serif';
      g.fillStyle = 'rgba(142,161,200,.95)';
      g.fillText('GET READY', W / 2, H * 0.46 + 32);
      g.restore();
    } else if (state === 'playing' && t < 0.6) {
      g.save();
      g.globalAlpha = Math.max(0, 1 - t / 0.6);
      g.textAlign = 'center';
      g.fillStyle = '#7cffb2';
      g.font = '900 ' + Math.round(Math.min(58, H * 0.11)) + 'px Orbitron, "Cascadia Mono", sans-serif';
      g.shadowColor = '#7cffb2';
      g.shadowBlur = 28;
      g.fillText('GO!', W / 2, H * 0.46);
      g.restore();
    }
  }

  function frame(ts) {
    rafId = global.requestAnimationFrame(frame);
    if (!ts) ts = global.performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrame) / 1000 || 0.016));
    lastFrame = ts;

    resize();
    const t = state === 'menu' ? 0 : (state === 'ready' ? -C.LEAD : now());
    if (state === 'playing') {
      updateNotes(t);
      if (state === 'playing' && t > C.SONG_LEN + 0.3) {
        finish(false);
      } else if (state === 'playing') {
        emitHud(t);
      }
    }
    updateFx(dt);
    if (shake > 0.05) shake *= Math.pow(0.002, dt);
    else shake = 0;
    draw(t);
  }

  function getLaneFromClientX(clientX) {
    if (!cv) return 0;
    const r = cv.getBoundingClientRect();
    const relX = clientX - r.left - trackX;
    return Math.max(0, Math.min(3, Math.floor((relX / trackW) * 4)));
  }

  function init(opts) {
    callbacks = {
      onHudUpdate: opts && opts.onHudUpdate ? opts.onHudUpdate : null,
      onFinish: opts && opts.onFinish ? opts.onFinish : null,
      onPadStateChange: opts && opts.onPadStateChange ? opts.onPadStateChange : null,
      onTrackResize: opts && opts.onTrackResize ? opts.onTrackResize : null
    };

    cv = global.document.getElementById('cv');
    g = cv ? cv.getContext('2d') : null;
    judgeEl = global.document.getElementById('judgment');
    comboBigEl = global.document.getElementById('comboBig');
    comboBigN = global.document.getElementById('comboBigN');

    global.addEventListener('resize', resize);
    resize();
    if (!rafId) {
      rafId = global.requestAnimationFrame(frame);
    }
  }

  function getState() {
    return state;
  }

  function isActive() {
    return state === 'ready' || state === 'playing';
  }

  function getRunConfig() {
    return { modeId: activeModeId, diffKey: activeDiffKey };
  }

  global.DanceArrowsGame = {
    init,
    startRun,
    pauseRun,
    resumeRun,
    stopToMenu,
    pressLane,
    releaseLane,
    clearAllLaneTokens,
    getLaneFromClientX,
    getState,
    isActive,
    getRunConfig,
    resize
  };
})(window);
