(function (global) {
  'use strict';

  const PIXELS_PER_METER = 30;
  const BORDER_MARGIN = 18;
  const REVIVE_CLEAR_RADIUS = 380;
  const REVIVE_INVULN_MS = 1500;
  const STAR_COUNT = 30;
  const SHIP_DISPLAY_SCALE = 1.125;
  const TRAIL_EMIT_INTERVAL = 0.018;
  const TRAIL_MAX_POINTS = 20;
  const NEAR_MISS_MAX_GAP = 26;
  const GEO_PARTICLE_KEYS = ['geo_square', 'geo_diamond', 'geo_triangle'];

  const ENDLESS_BG_SEQUENCE = [
    { worldId: 1, bgKey: 'bg_world_4' },
    { worldId: 1, bgKey: 'bg_world_1' },
    { worldId: 2, bgKey: 'bg_world_2' },
    { worldId: 3, bgKey: 'bg_world_3' }
  ];

  const FALLBACK_BACKGROUNDS = [
    { id: 'world_1', key: 'bg_world_1', file: 'assets/backgrounds/Purple Nebula with Planets.png' },
    { id: 'world_2', key: 'bg_world_2', file: 'assets/backgrounds/Cosmic Nebula with Glowing Planets (1).png' },
    { id: 'world_3', key: 'bg_world_3', file: 'assets/backgrounds/Nebula Stripes and Three Planets.png' },
    { id: 'world_4', key: 'bg_world_4', file: 'assets/backgrounds/Vibrant Nebula Starfield with Planets.png' }
  ];

  function blurActiveElement() {
    if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  function isInteractiveUiTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(target.closest('button, #btn-pause, [role="button"], a, input, select, textarea'));
  }

  // Fallback palettes used only if DashWaveCatalog is unavailable.
  const FALLBACK_WORLDS = [
    { id: 1, bgKey: 'bg_world_1', bgTop: '#050b24', bgBottom: '#0e254d', nebulaColor: 0x22d3ee, borderColor: 0x38bdf8, starTint: 0xe0f7ff },
    { id: 2, bgKey: 'bg_world_2', bgTop: '#190814', bgBottom: '#3e121f', nebulaColor: 0xf97316, borderColor: 0xfb7185, starTint: 0xffedd5 },
    { id: 3, bgKey: 'bg_world_3', bgTop: '#090418', bgBottom: '#1f0b42', nebulaColor: 0xc084fc, borderColor: 0xe879f9, starTint: 0xf3e8ff }
  ];

  /**
   * Convert a CSS hex string or integer color into an RGB object { r, g, b }.
   */
  function colorToRgb(color) {
    if (typeof color === 'number' && Number.isFinite(color)) {
      return {
        r: (color >> 16) & 0xff,
        g: (color >> 8) & 0xff,
        b: color & 0xff
      };
    }
    if (typeof color === 'string') {
      const clean = color.replace('#', '').trim();
      if (clean.length === 6) {
        const num = parseInt(clean, 16);
        if (Number.isFinite(num)) {
          return {
            r: (num >> 16) & 0xff,
            g: (num >> 8) & 0xff,
            b: num & 0xff
          };
        }
      }
    }
    return { r: 8, g: 16, b: 40 };
  }

  function rgbToInt(rgb) {
    const r = Math.max(0, Math.min(255, Math.round(rgb.r)));
    const g = Math.max(0, Math.min(255, Math.round(rgb.g)));
    const b = Math.max(0, Math.min(255, Math.round(rgb.b)));
    return (r << 16) | (g << 8) | b;
  }

  function lerpRgb(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t
    };
  }

  function getCatalog() {
    return global.DashWaveCatalog || null;
  }

  function getStorage() {
    return global.DashWaveStorage || null;
  }

  function playSfx(methodNames) {
    const audio = global.DashWaveAudio;
    if (!audio) return;
    for (let i = 0; i < methodNames.length; i++) {
      const fn = audio[methodNames[i]];
      if (typeof fn === 'function') {
        fn.call(audio);
        return;
      }
    }
  }

  function getWorldConfig(worldId) {
    const catalog = getCatalog();
    if (catalog && typeof catalog.getWorldById === 'function') {
      return catalog.getWorldById(worldId);
    }
    const id = Number(worldId) || 1;
    return FALLBACK_WORLDS.find((w) => w.id === id) || FALLBACK_WORLDS[0];
  }

  function getEquippedShipConfig() {
    const catalog = getCatalog();
    const storage = getStorage();
    const equippedId = storage && typeof storage.getEquippedShip === 'function'
      ? storage.getEquippedShip()
      : 'blaze-fighter';

    if (catalog && typeof catalog.getShipById === 'function') {
      return catalog.getShipById(equippedId);
    }
    if (catalog && Array.isArray(catalog.SHIPS) && catalog.SHIPS.length > 0) {
      return catalog.SHIPS.find((s) => s.id === equippedId) || catalog.SHIPS[0];
    }
    return {
      id: 'blaze-fighter',
      key: 'ship_blaze',
      file: 'assets/ships/blaze-fighter.svg',
      trailColor: 0xff8a2b,
      displayHeight: 84,
      hitboxRadius: 28
    };
  }

  function getSettingsSafe() {
    const storage = getStorage();
    if (storage && typeof storage.getSettings === 'function') {
      return storage.getSettings();
    }
    return { sfx: true, music: true, particles: true, screenShake: true, volume: 0.7 };
  }

  /**
   * Main Phaser Scene powering the Dash Wave background, physics, obstacles,
   * race rivals, stardust pickups, and warp portal finish gate.
   */
  class DashWaveScene extends Phaser.Scene {
    constructor(controller) {
      super({ key: 'DashWaveScene' });
      this.ctrl = controller;

      this.runState = 'idle'; // 'idle' | 'playing' | 'paused' | 'fail' | 'complete'
      this.runConfig = { mode: 'classic', level: 1, raceDifficulty: 'easy' };
      this.hasRevived = false;

      // Viewport & playfield bounds
      this.viewW = window.innerWidth || 1280;
      this.viewH = window.innerHeight || 720;
      this.topY = BORDER_MARGIN;
      this.bottomY = this.viewH - BORDER_MARGIN;
      this.playerX = Math.min(220, this.viewW * 0.22);

      // Background world color & image state for smooth transitions
      this.activeWorldId = 1;
      this.targetWorldId = 1;
      this.activeBgKey = 'bg_world_1';
      this.targetBgKey = 'bg_world_1';
      this.worldBlend = 1;
      this.currentColors = this.extractWorldRgb(getWorldConfig(1));
      this.fromColors = this.extractWorldRgb(getWorldConfig(1));
      this.toColors = this.extractWorldRgb(getWorldConfig(1));

      // Background entities
      this.stars = [];
      this.borderTickOffset = 0;

      // Gameplay state
      this.shipConfig = getEquippedShipConfig();
      this.settings = getSettingsSafe();
      this.currentSpeed = 300;
      this.distanceMeters = 0;
      this.stardustRun = 0;
      this.nearMissCount = 0;
      this.lastMilestone25m = 0;
      this.lastEndlessWorldStep = 0;
      this.targetLengthMeters = 220;
      this.currentRank = 1;

      // Input state
      this.pointerHold = false;
      this.keys = null;
      this.windowKeys = { space: false, up: false, w: false };
      this.wasClimbing = false;

      // Trail & spawn tracking
      this.trailPoints = [];
      this.trailEmitAcc = 0;
      this.spawnDistRemainingPx = 0;
      this.stardustDistRemainingPx = 0;
      this.lastSafeY = this.viewH * 0.5;
      this.lastSafeWorldX = 0;
      this.portalActive = false;
      this.portalX = 0;
      this.portalPhase = 0;
      this.invulnTimer = 0;
      this.progressEmitAcc = 0;
      this.lastEmittedDist = -1;
      this.lastEmittedDust = -1;
      this.lastEmittedRank = -1;

      // Entity lists
      this.asteroids = [];
      this.stardustItems = [];
      this.rivals = [];
      this.fxParticles = [];
    }

    extractWorldRgb(worldCfg) {
      return {
        bgTop: colorToRgb(worldCfg.bgTop || '#050b24'),
        bgBottom: colorToRgb(worldCfg.bgBottom || '#0e254d'),
        nebula: colorToRgb(worldCfg.nebulaColor !== undefined ? worldCfg.nebulaColor : 0x22d3ee),
        border: colorToRgb(worldCfg.borderColor !== undefined ? worldCfg.borderColor : 0x38bdf8),
        starTint: colorToRgb(worldCfg.starTint !== undefined ? worldCfg.starTint : 0xe0f7ff)
      };
    }

    preload() {
      const catalog = getCatalog();
      const ships = catalog && Array.isArray(catalog.SHIPS) ? catalog.SHIPS : [];
      const asteroids = catalog && Array.isArray(catalog.ASTEROIDS) ? catalog.ASTEROIDS : [];
      const backgrounds = catalog && Array.isArray(catalog.GAMEPLAY_BACKGROUNDS)
        ? catalog.GAMEPLAY_BACKGROUNDS
        : FALLBACK_BACKGROUNDS;

      for (let i = 0; i < ships.length; i++) {
        const ship = ships[i];
        this.load.svg(ship.key, ship.file, { scale: 1.05 });
      }

      for (let i = 0; i < asteroids.length; i++) {
        const ast = asteroids[i];
        this.load.svg(ast.key, ast.file, { scale: 1.35 });
      }

      for (let i = 0; i < backgrounds.length; i++) {
        const bg = backgrounds[i];
        this.load.image(bg.key, bg.file);
      }
    }

    create() {
      this.viewW = this.scale.width || window.innerWidth;
      this.viewH = this.scale.height || window.innerHeight;
      this.topY = BORDER_MARGIN;
      this.bottomY = Math.max(this.topY + 120, this.viewH - BORDER_MARGIN);
      this.playerX = Math.min(220, this.viewW * 0.22);
      this.lastSafeY = this.viewH * 0.5;

      this.createProceduralTextures();

      // Layered display pipeline
      this.bgGraphics = this.add.graphics().setDepth(0);
      this.bgSpriteOut = this.add.image(this.viewW * 0.5, this.viewH * 0.5, 'bg_world_1')
        .setDepth(1)
        .setVisible(false)
        .setAlpha(0);
      this.bgSprite = this.add.image(this.viewW * 0.5, this.viewH * 0.5, 'bg_world_1')
        .setDepth(2);
      this.bgScrimGraphics = this.add.graphics().setDepth(3);
      this.initStars();

      this.boundsGraphics = this.add.graphics().setDepth(15);
      this.portalGraphics = this.add.graphics().setDepth(16);
      this.trailGraphics = this.add.graphics().setDepth(18);
      this.shieldGraphics = this.add.graphics().setDepth(24);

      // Player ship sprite with Arcade Physics body (hidden on idle home screen)
      this.shipConfig = getEquippedShipConfig();
      this.player = this.physics.add.sprite(this.playerX, this.viewH * 0.5, this.shipConfig.key);
      this.player.setDepth(22);
      this.applyShipAppearance();
      this.player.setVisible(false);

      // Input setup
      this.setupInputs();

      // Viewport resize listener
      this.scale.on('resize', this.handleResize, this);

      // Initial render of world & borders
      if (this.ctrl.pendingWorldId) {
        this.previewWorld(this.ctrl.pendingWorldId, true);
      } else {
        this.previewWorld(1, true);
      }
      this.redrawBackground();
      this.redrawBorders();

      this.ctrl.markSceneReady(this);
    }

    /**
     * Generate crisp flat geometric GPU textures for stardust pickups and particle bursts.
     */
    createProceduralTextures() {
      // Crisp 4-point geometric Stardust pickup
      if (!this.textures.exists('stardust_pickup')) {
        const s = 40;
        const cTex = this.textures.createCanvas('stardust_pickup', s, s);
        const ctx = cTex.getContext();
        const cx = s / 2;
        const cy = s / 2;

        const drawStar4 = (outerR, innerR, color) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4 - Math.PI / 2;
            const r = i % 2 === 0 ? outerR : innerR;
            const px = cx + Math.cos(angle) * r;
            const py = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        };

        drawStar4(16, 5, '#facc15');
        drawStar4(10, 3, '#fffbeb');
        cTex.refresh();
      }

      // 12x12 solid white square
      if (!this.textures.exists('geo_square')) {
        const s = 12;
        const tex = this.textures.createCanvas('geo_square', s, s);
        const ctx = tex.getContext();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, s, s);
        tex.refresh();
      }

      // 14x14 rotated solid white diamond
      if (!this.textures.exists('geo_diamond')) {
        const s = 14;
        const half = s / 2;
        const tex = this.textures.createCanvas('geo_diamond', s, s);
        const ctx = tex.getContext();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(half, 0);
        ctx.lineTo(s, half);
        ctx.lineTo(half, s);
        ctx.lineTo(0, half);
        ctx.closePath();
        ctx.fill();
        tex.refresh();
      }

      // 14x14 sharp solid white triangle
      if (!this.textures.exists('geo_triangle')) {
        const s = 14;
        const tex = this.textures.createCanvas('geo_triangle', s, s);
        const ctx = tex.getContext();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(s / 2, 1);
        ctx.lineTo(s - 1, s - 1);
        ctx.lineTo(1, s - 1);
        ctx.closePath();
        ctx.fill();
        tex.refresh();
      }
    }

    initStars() {
      if (this.starGraphics) this.starGraphics.destroy();
      this.starGraphics = this.add.graphics().setDepth(4);
      this.stars = [];

      for (let i = 0; i < STAR_COUNT; i++) {
        const isSparkle = i < 7 || Math.random() < 0.18;
        const normX = Math.random();
        const normY = Math.random();
        this.stars.push({
          kind: isSparkle ? 'sparkle' : 'dot',
          normX,
          normY,
          x: normX * this.viewW,
          y: normY * this.viewH,
          size: isSparkle ? Phaser.Math.FloatBetween(2.6, 5.2) : Phaser.Math.FloatBetween(0.9, 2.0),
          baseAlpha: isSparkle ? Phaser.Math.FloatBetween(0.45, 0.92) : Phaser.Math.FloatBetween(0.28, 0.78),
          twinkleSpeed: Phaser.Math.FloatBetween(1.1, 3.4),
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
          tintMix: Math.random()
        });
      }
    }

    setupInputs() {
      this.keys = {
        space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false),
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false)
      };

      this.input.on('pointerdown', (pointer) => {
        if (this.runState !== 'playing') return;
        const target = pointer.event ? pointer.event.target : null;
        if (isInteractiveUiTarget(target)) return;
        this.pointerHold = true;
      });

      const releasePointer = () => {
        this.pointerHold = false;
      };
      this.input.on('pointerup', releasePointer);
      this.input.on('pointerupoutside', releasePointer);
      this.input.on('gameout', releasePointer);

      this._onWindowKeyDown = (e) => {
        const code = e.code;
        const key = e.key;
        const isSpace = code === 'Space' || key === ' ';
        const isUp = code === 'ArrowUp' || key === 'ArrowUp';
        const isW = code === 'KeyW' || key === 'w' || key === 'W';

        if (!isSpace && !isUp && !isW) return;
        if (this.runState !== 'playing') return;

        e.preventDefault();
        if (isSpace) this.windowKeys.space = true;
        if (isUp) this.windowKeys.up = true;
        if (isW) this.windowKeys.w = true;
      };

      this._onWindowKeyUp = (e) => {
        const code = e.code;
        const key = e.key;
        if (code === 'Space' || key === ' ') this.windowKeys.space = false;
        if (code === 'ArrowUp' || key === 'ArrowUp') this.windowKeys.up = false;
        if (code === 'KeyW' || key === 'w' || key === 'W') this.windowKeys.w = false;
      };

      this._onWindowPointerDown = (e) => {
        if (this.runState !== 'playing') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (isInteractiveUiTarget(e.target)) return;
        this.pointerHold = true;
      };

      this._onWindowPointerUp = () => {
        this.pointerHold = false;
      };

      this._onWindowBlur = () => {
        this.clearInputHolds();
      };

      global.addEventListener('keydown', this._onWindowKeyDown, { passive: false });
      global.addEventListener('keyup', this._onWindowKeyUp);
      global.addEventListener('pointerdown', this._onWindowPointerDown);
      global.addEventListener('pointerup', this._onWindowPointerUp);
      global.addEventListener('pointercancel', this._onWindowPointerUp);
      global.addEventListener('blur', this._onWindowBlur);

      const teardownWindowListeners = () => {
        global.removeEventListener('keydown', this._onWindowKeyDown);
        global.removeEventListener('keyup', this._onWindowKeyUp);
        global.removeEventListener('pointerdown', this._onWindowPointerDown);
        global.removeEventListener('pointerup', this._onWindowPointerUp);
        global.removeEventListener('pointercancel', this._onWindowPointerUp);
        global.removeEventListener('blur', this._onWindowBlur);
      };
      this.events.once('shutdown', teardownWindowListeners);
      this.events.once('destroy', teardownWindowListeners);
    }

    clearInputHolds() {
      this.pointerHold = false;
      this.wasClimbing = false;
      if (this.windowKeys) {
        this.windowKeys.space = false;
        this.windowKeys.up = false;
        this.windowKeys.w = false;
      }
      if (this.keys) {
        this.keys.space.isDown = false;
        this.keys.up.isDown = false;
        this.keys.w.isDown = false;
      }
    }

    isClimbInputActive() {
      if (this.runState !== 'playing') return false;
      if (this.pointerHold) return true;
      if (this.windowKeys && (this.windowKeys.space || this.windowKeys.up || this.windowKeys.w)) {
        return true;
      }
      if (!this.keys) return false;
      return this.keys.space.isDown || this.keys.up.isDown || this.keys.w.isDown;
    }

    getEffectiveCorridor() {
      const playableH = this.bottomY - this.topY;
      const shipH = ((this.shipConfig && this.shipConfig.displayHeight) || 84) * SHIP_DISPLAY_SCALE;
      const required = Math.max(176, shipH * 2);
      return Math.min(required, Math.max(80, playableH - 28));
    }

    handleResize(gameSize) {
      const nextW = Math.max(320, gameSize.width || window.innerWidth);
      const nextH = Math.max(240, gameSize.height || window.innerHeight);
      const prevH = this.viewH || nextH;

      this.viewW = nextW;
      this.viewH = nextH;
      this.topY = BORDER_MARGIN;
      this.bottomY = Math.max(this.topY + 120, nextH - BORDER_MARGIN);
      this.playerX = Math.min(220, nextW * 0.22);

      if (this.physics && this.physics.world) {
        this.physics.world.setBounds(0, 0, nextW, nextH);
      }

      // Update fixed normalized star coordinates cleanly for the new viewport
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        s.x = s.normX * nextW;
        s.y = s.normY * nextH;
      }

      this.layoutBgSprite(this.bgSprite);
      this.layoutBgSprite(this.bgSpriteOut);

      const hitRadius = ((this.shipConfig && this.shipConfig.hitboxRadius) || 28) * SHIP_DISPLAY_SCALE;
      if (this.player) {
        this.player.x = this.playerX;
        this.player.y = Phaser.Math.Clamp(this.player.y, this.topY + hitRadius + 8, this.bottomY - hitRadius - 8);
      }

      const scaleY = nextH / Math.max(1, prevH);
      const halfCorridor = this.getEffectiveCorridor() * 0.5;
      this.lastSafeY = Phaser.Math.Clamp(
        this.lastSafeY * scaleY,
        this.topY + halfCorridor,
        Math.max(this.topY + halfCorridor, this.bottomY - halfCorridor)
      );

      this.redrawBackground();
      this.redrawBorders();
      if (this.portalActive) {
        this.drawPortal();
      }
    }

    applyShipAppearance() {
      this.shipConfig = getEquippedShipConfig();
      if (!this.player) return;

      this.player.setTexture(this.shipConfig.key);
      const targetHeight = (this.shipConfig.displayHeight || 84) * SHIP_DISPLAY_SCALE;
      const texHeight = Math.max(1, this.player.height);
      const scale = targetHeight / texHeight;
      this.player.setScale(scale);

      const radius = (this.shipConfig.hitboxRadius || 28) * SHIP_DISPLAY_SCALE;
      if (this.player.body) {
        const unscaledRadius = radius / Math.max(0.1, scale);
        const offX = this.player.width * 0.5 - unscaledRadius;
        const offY = this.player.height * 0.5 - unscaledRadius;
        this.player.body.setCircle(unscaledRadius, offX, offY);
      }
    }

    layoutBgSprite(sprite) {
      if (!sprite) return;
      const texW = Math.max(1, sprite.width);
      const texH = Math.max(1, sprite.height);
      const scale = Math.max(this.viewW / texW, this.viewH / texH);
      sprite.setPosition(this.viewW * 0.5, this.viewH * 0.5);
      sprite.setScale(scale);
    }

    previewWorld(worldId, instant, bgKeyOverride) {
      const id = Number(worldId) || 1;
      const worldCfg = getWorldConfig(id);
      const nextBgKey = bgKeyOverride || worldCfg.bgKey || `bg_world_${worldCfg.id}`;
      this.targetWorldId = worldCfg.id;
      this.targetBgKey = nextBgKey;

      if (instant) {
        this.activeWorldId = worldCfg.id;
        this.activeBgKey = nextBgKey;
        this.currentColors = this.extractWorldRgb(worldCfg);
        this.fromColors = this.extractWorldRgb(worldCfg);
        this.toColors = this.extractWorldRgb(worldCfg);
        this.worldBlend = 1;
        if (this.bgSprite && this.textures.exists(nextBgKey)) {
          this.bgSprite.setTexture(nextBgKey);
          this.bgSprite.setAlpha(1);
          this.bgSprite.setVisible(true);
          this.layoutBgSprite(this.bgSprite);
        }
        if (this.bgSpriteOut) {
          this.bgSpriteOut.setVisible(false);
          this.bgSpriteOut.setAlpha(0);
        }
        this.redrawBackground();
        this.redrawBorders();
        return;
      }

      if (this.targetWorldId !== this.activeWorldId || this.targetBgKey !== this.activeBgKey || this.worldBlend < 1) {
        const prevBgKey = this.activeBgKey;
        this.activeWorldId = worldCfg.id;
        this.activeBgKey = nextBgKey;

        if (
          this.bgSprite &&
          this.bgSpriteOut &&
          prevBgKey &&
          prevBgKey !== nextBgKey &&
          this.textures.exists(prevBgKey) &&
          this.textures.exists(nextBgKey)
        ) {
          const outKey = this.worldBlend >= 0.45
            ? prevBgKey
            : (this.bgSpriteOut.texture ? this.bgSpriteOut.texture.key : prevBgKey);
          this.bgSpriteOut.setTexture(outKey);
          this.bgSpriteOut.setAlpha(1);
          this.bgSpriteOut.setVisible(true);
          this.layoutBgSprite(this.bgSpriteOut);

          this.bgSprite.setTexture(nextBgKey);
          this.bgSprite.setAlpha(0);
          this.bgSprite.setVisible(true);
          this.layoutBgSprite(this.bgSprite);
        } else if (this.bgSprite && this.textures.exists(nextBgKey)) {
          this.bgSprite.setTexture(nextBgKey);
          this.bgSprite.setAlpha(1);
          this.bgSprite.setVisible(true);
          this.layoutBgSprite(this.bgSprite);
        }

        this.fromColors = {
          bgTop: { ...this.currentColors.bgTop },
          bgBottom: { ...this.currentColors.bgBottom },
          nebula: { ...this.currentColors.nebula },
          border: { ...this.currentColors.border },
          starTint: { ...this.currentColors.starTint }
        };
        this.toColors = this.extractWorldRgb(worldCfg);
        this.worldBlend = 0;
      }
    }

    redrawBackground() {
      if (this.bgGraphics) {
        const g = this.bgGraphics;
        g.clear();
        const bgCol = rgbToInt(this.currentColors.bgTop);
        g.fillStyle(bgCol, 1);
        g.fillRect(0, 0, this.viewW, this.viewH);
      }

      // Subtle atmospheric contrast scrim over background PNG so foreground entities pop cleanly
      if (this.bgScrimGraphics) {
        const sg = this.bgScrimGraphics;
        sg.clear();
        sg.fillStyle(0x020617, 0.18);
        sg.fillRect(0, 0, this.viewW, this.viewH);
      }
    }

    redrawBorders() {
      if (!this.boundsGraphics) return;
      const g = this.boundsGraphics;
      g.clear();

      const borderCol = rgbToInt(this.currentColors.border);

      // Sleek cosmic glass gutters outside playable rails
      g.fillStyle(0x020617, 0.78);
      g.fillRect(0, 0, this.viewW, this.topY);
      g.fillRect(0, this.bottomY, this.viewW, this.viewH - this.bottomY);

      // Subtle inner glass tint bands hugging each plasma rail
      g.fillStyle(borderCol, 0.14);
      g.fillRect(0, Math.max(0, this.topY - 6), this.viewW, 6);
      g.fillRect(0, this.bottomY, this.viewW, Math.min(6, this.viewH - this.bottomY));

      // Sleek slanted glass ticks inside the gutters
      const tickSpacing = 56;
      const tickOffset = ((this.borderTickOffset % tickSpacing) + tickSpacing) % tickSpacing;
      g.lineStyle(1.2, borderCol, 0.34);
      g.beginPath();
      for (let x = -tickOffset; x < this.viewW + tickSpacing; x += tickSpacing) {
        g.moveTo(x, this.topY - 8);
        g.lineTo(x - 7, this.topY - 1);
        g.moveTo(x, this.bottomY + 8);
        g.lineTo(x - 7, this.bottomY + 1);
      }
      g.strokePath();

      const strokeRails = (width, color, alpha) => {
        g.lineStyle(width, color, alpha);
        g.beginPath();
        g.moveTo(0, this.topY);
        g.lineTo(this.viewW, this.topY);
        g.moveTo(0, this.bottomY);
        g.lineTo(this.viewW, this.bottomY);
        g.strokePath();
      };

      // Multi-layer glowing neon plasma boundary rails + white specular hairline
      strokeRails(10, borderCol, 0.15);
      strokeRails(5, borderCol, 0.36);
      strokeRails(2, borderCol, 0.98);
      strokeRails(1, 0xffffff, 0.86);

      // Smooth animated directional light pulses gliding along top & bottom rails
      const pulseSpacing = 260;
      const pulseOffset = ((this.borderTickOffset % pulseSpacing) + pulseSpacing) % pulseSpacing;
      for (let x = -pulseOffset; x < this.viewW + pulseSpacing; x += pulseSpacing) {
        const tailLen = 44;
        const coreLen = 16;

        g.lineStyle(4, borderCol, 0.45);
        g.beginPath();
        g.moveTo(x, this.topY);
        g.lineTo(x + tailLen, this.topY);
        g.moveTo(x, this.bottomY);
        g.lineTo(x + tailLen, this.bottomY);
        g.strokePath();

        g.lineStyle(2, 0xffffff, 0.94);
        g.beginPath();
        g.moveTo(x, this.topY);
        g.lineTo(x + coreLen, this.topY);
        g.moveTo(x, this.bottomY);
        g.lineTo(x + coreLen, this.bottomY);
        g.strokePath();

        g.fillStyle(0xffffff, 0.96);
        g.fillCircle(x, this.topY, 2.1);
        g.fillCircle(x, this.bottomY, 2.1);
      }
    }

    /**
     * Destroy all transient run entities (asteroids, stardust, AI rivals, FX, portal, trail).
     */
    clearRunEntities() {
      for (let i = 0; i < this.asteroids.length; i++) {
        this.asteroids[i].sprite.destroy();
      }
      this.asteroids.length = 0;

      for (let i = 0; i < this.stardustItems.length; i++) {
        this.stardustItems[i].sprite.destroy();
      }
      this.stardustItems.length = 0;

      for (let i = 0; i < this.rivals.length; i++) {
        this.rivals[i].sprite.destroy();
      }
      this.rivals.length = 0;

      for (let i = 0; i < this.fxParticles.length; i++) {
        this.fxParticles[i].sprite.destroy();
      }
      this.fxParticles.length = 0;

      this.trailPoints.length = 0;
      this.trailEmitAcc = 0;
      if (this.trailGraphics) this.trailGraphics.clear();
      if (this.portalGraphics) this.portalGraphics.clear();
      if (this.shieldGraphics) this.shieldGraphics.clear();

      this.portalActive = false;
      this.invulnTimer = 0;
      if (this.player) {
        this.player.setAlpha(1);
      }
    }

    startRun(options) {
      blurActiveElement();
      const cfg = options || {};
      const catalog = getCatalog();
      const mode = cfg.mode === 'endless' || cfg.mode === 'race' ? cfg.mode : 'classic';
      const level = Number(cfg.level) || 1;
      const raceDifficulty = cfg.raceDifficulty === 'hard' ? 'hard' : 'easy';

      this.runConfig = { mode, level, raceDifficulty };
      this.hasRevived = false;
      this.clearInputHolds();
      this.clearRunEntities();

      this.settings = getSettingsSafe();
      this.applyShipAppearance();

      this.distanceMeters = 0;
      this.stardustRun = 0;
      this.nearMissCount = 0;
      this.lastMilestone25m = 0;
      this.lastEndlessWorldStep = 0;
      this.currentRank = 1;
      this.progressEmitAcc = 0;
      this.lastEmittedDist = -1;
      this.lastEmittedDust = -1;
      this.lastEmittedRank = -1;

      if (mode === 'classic') {
        const levelCfg = catalog && typeof catalog.getLevelConfig === 'function'
          ? catalog.getLevelConfig(level)
          : { level, worldId: Math.min(3, Math.ceil(level / 3)), lengthMeters: 240 + level * 30, speed: 290 + level * 18, spawnInterval: 950, rewardGems: 10 };
        this.activeLevelCfg = levelCfg;
        this.targetLengthMeters = levelCfg.lengthMeters;
        this.baseSpeed = levelCfg.speed;
        this.currentSpeed = levelCfg.speed;
        this.spawnIntervalMs = levelCfg.spawnInterval || 860;
        this.previewWorld(levelCfg.worldId, false);
      } else if (mode === 'race') {
        const raceCfg = catalog && typeof catalog.getRaceConfig === 'function'
          ? catalog.getRaceConfig(raceDifficulty)
          : {
            speed: raceDifficulty === 'hard' ? 415 : 325,
            spawnInterval: raceDifficulty === 'hard' ? 730 : 930,
            lengthMeters: raceDifficulty === 'hard' ? 420 : 300,
            aiSpeedMult: raceDifficulty === 'hard' ? [0.96, 1.02, 1.06] : [0.87, 0.93, 0.98],
            rewardFirst: raceDifficulty === 'hard' ? 35 : 15,
            rewardSecond: raceDifficulty === 'hard' ? 18 : 8,
            rewardThird: raceDifficulty === 'hard' ? 9 : 4
          };
        this.activeRaceCfg = raceCfg;
        this.targetLengthMeters = raceCfg.lengthMeters;
        this.baseSpeed = raceCfg.speed;
        this.currentSpeed = raceCfg.speed;
        this.spawnIntervalMs = raceCfg.spawnInterval || 840;
        const raceBgKey = raceDifficulty === 'hard' ? 'bg_world_3' : 'bg_world_4';
        const raceWorldId = raceDifficulty === 'hard' ? 3 : 1;
        this.previewWorld(raceWorldId, false, raceBgKey);
        this.spawnRaceRivals(raceCfg);
      } else {
        // Endless mode starts on bg_world_4 and cycles through all 4 backgrounds every 250m
        this.targetLengthMeters = 0;
        this.baseSpeed = 325;
        this.currentSpeed = 325;
        this.spawnIntervalMs = 900;
        this.previewWorld(1, false, 'bg_world_4');
      }

      // Pick a random gameplay background and re-roll the star field for this run (fixed while playing)
      const bgList = catalog && Array.isArray(catalog.GAMEPLAY_BACKGROUNDS) ? catalog.GAMEPLAY_BACKGROUNDS : [];
      if (bgList.length) {
        const pick = bgList[Math.floor(Math.random() * bgList.length)];
        this.previewWorld(this.targetWorldId || 1, true, pick.key);
      }
      this.initStars();

      // Position player at safe vertical center and show ship for active gameplay
      this.playerX = Math.min(220, this.viewW * 0.22);
      this.player.setPosition(this.playerX, this.viewH * 0.5);
      this.player.setAngle(0);
      this.player.setVelocity(0, 0);
      this.player.setAlpha(1);
      this.player.setVisible(true);

      this.lastSafeY = this.viewH * 0.5;
      this.lastSafeWorldX = 0;
      this.spawnDistRemainingPx = Math.max(240, this.currentSpeed * 0.7);
      this.stardustDistRemainingPx = Phaser.Math.Between(220, 320);

      this.physics.resume();
      this.runState = 'playing';
      this.emitProgress(true);
    }

    spawnRaceRivals(raceCfg) {
      const catalog = getCatalog();
      const allShips = catalog && Array.isArray(catalog.SHIPS) ? catalog.SHIPS : [];
      const pool = allShips.filter((s) => s.id !== this.shipConfig.id);
      Phaser.Utils.Array.Shuffle(pool);

      const mults = Array.isArray(raceCfg.aiSpeedMult) && raceCfg.aiSpeedMult.length >= 3
        ? raceCfg.aiSpeedMult
        : [0.88, 0.94, 1.0];

      const playableH = this.bottomY - this.topY;
      const laneOffsets = [-0.24, 0.04, 0.24];
      const minRivalY = this.topY + 52;
      const maxRivalY = Math.max(minRivalY, this.bottomY - 52);

      for (let i = 0; i < 3; i++) {
        const rivalShip = pool[i % Math.max(1, pool.length)] || this.shipConfig;
        const startY = Phaser.Math.Clamp(
          this.viewH * 0.5 + laneOffsets[i] * playableH,
          minRivalY,
          maxRivalY
        );
        const sprite = this.add.image(this.playerX, startY, rivalShip.key);
        sprite.setDepth(20);
        const scale = ((rivalShip.displayHeight || 80) * SHIP_DISPLAY_SCALE) / Math.max(1, sprite.height);
        sprite.setScale(scale);
        sprite.setAlpha(0.88);

        this.rivals.push({
          ship: rivalShip,
          sprite,
          progressMeters: Phaser.Math.FloatBetween(0.2, 1.5),
          baseMult: mults[i],
          paceFreq: Phaser.Math.FloatBetween(0.6, 1.15),
          pacePhase: Phaser.Math.FloatBetween(0, Math.PI * 2),
          weaveFreq: Phaser.Math.FloatBetween(1.6, 2.5),
          weavePhase: Phaser.Math.FloatBetween(0, Math.PI * 2),
          weaveAmp: Phaser.Math.FloatBetween(playableH * 0.14, playableH * 0.25),
          centerNorm: 0.5 + laneOffsets[i] * 0.55,
          prevY: startY
        });
      }
    }

    pauseRun() {
      if (this.runState !== 'playing') return;
      this.runState = 'paused';
      this.clearInputHolds();
      this.physics.pause();
    }

    resumeRun() {
      if (this.runState !== 'paused') return;
      blurActiveElement();
      this.physics.resume();
      this.runState = 'playing';
    }

    reviveRun() {
      if (this.runState !== 'fail' || this.hasRevived) return;
      blurActiveElement();
      this.hasRevived = true;
      this.clearInputHolds();

      // Clear asteroids within 380px of the player
      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const ast = this.asteroids[i];
        const dx = ast.sprite.x - this.player.x;
        const dy = ast.sprite.y - this.player.y;
        if (Math.hypot(dx, dy) <= REVIVE_CLEAR_RADIUS || Math.abs(dx) <= REVIVE_CLEAR_RADIUS) {
          this.spawnExplosionParticles(ast.sprite.x, ast.sprite.y, 0x38bdf8, 6);
          ast.sprite.destroy();
          this.asteroids.splice(i, 1);
        }
      }

      // Reset player to safe vertical center with 1.5s blinking shield
      this.player.setPosition(this.playerX, this.viewH * 0.5);
      this.player.setVelocity(0, 0);
      this.player.setAngle(0);
      this.player.setAlpha(1);
      this.player.setVisible(true);
      this.trailPoints.length = 0;
      this.trailEmitAcc = 0;
      if (this.trailGraphics) this.trailGraphics.clear();

      this.invulnTimer = REVIVE_INVULN_MS;
      this.lastSafeY = this.viewH * 0.5;
      this.lastSafeWorldX = this.distanceMeters * PIXELS_PER_METER;
      this.spawnDistRemainingPx = Math.max(this.spawnDistRemainingPx, 180);

      playSfx(['playRevive', 'playPickup', 'playClick']);
      this.physics.resume();
      this.runState = 'playing';
    }

    restartRun() {
      this.startRun(this.runConfig);
    }

    goHome() {
      this.clearInputHolds();
      this.clearRunEntities();
      this.physics.resume();
      this.runState = 'idle';

      if (this.player) {
        this.applyShipAppearance();
        this.player.setPosition(this.playerX, this.viewH * 0.5);
        this.player.setVelocity(0, 0);
        this.player.setAngle(0);
        this.player.setAlpha(1);
        this.player.setVisible(false);
      }
    }

    refreshShip() {
      this.applyShipAppearance();
    }

    applySettings() {
      this.settings = getSettingsSafe();
    }

    update(time, delta) {
      const dt = Math.min(0.05, Math.max(0.001, delta / 1000));

      // Smoothly interpolate world color palette & background crossfade
      this.updateWorldColorBlend(dt);

      // Fixed-position twinkling stars & plasma rail pulse animation in all states
      this.updateBackground(time, dt);

      // Update particle bursts even during fail/complete overlays
      this.updateParticles(dt);

      if (this.runState === 'idle') {
        this.updateIdleShip(time);
        return;
      }

      if (this.runState === 'exiting') {
        this.updateExitSequence(dt);
        return;
      }

      if (this.runState !== 'playing') {
        return;
      }

      this.updateActiveRun(time, dt);
    }

    updateWorldColorBlend(dt) {
      if (this.worldBlend >= 1) return;
      this.worldBlend = Math.min(1, this.worldBlend + dt * 0.85);
      const t = Phaser.Math.Easing.Sine.InOut(this.worldBlend);

      if (this.bgSprite && this.bgSpriteOut && this.bgSpriteOut.visible) {
        this.bgSprite.setAlpha(t);
        if (this.worldBlend >= 1) {
          this.bgSprite.setAlpha(1);
          this.bgSpriteOut.setVisible(false);
          this.bgSpriteOut.setAlpha(0);
        }
      }

      this.currentColors = {
        bgTop: lerpRgb(this.fromColors.bgTop, this.toColors.bgTop, t),
        bgBottom: lerpRgb(this.fromColors.bgBottom, this.toColors.bgBottom, t),
        nebula: lerpRgb(this.fromColors.nebula, this.toColors.nebula, t),
        border: lerpRgb(this.fromColors.border, this.toColors.border, t),
        starTint: lerpRgb(this.fromColors.starTint, this.toColors.starTint, t)
      };

      this.redrawBackground();
      this.redrawBorders();
      if (this.portalActive) {
        this.drawPortal();
      }
    }

    updateBackground(time, dt) {
      const railSpeed = this.runState === 'playing' ? this.currentSpeed : 58;
      this.borderTickOffset += railSpeed * dt;
      this.redrawBorders();

      // Fixed-position randomly aligned twinkling stars (pinpoint dots + 4-point sparkles)
      const g = this.starGraphics;
      if (!g) return;
      g.clear();
      const starCol = rgbToInt(this.currentColors.starTint);
      const timeSec = time * 0.001;

      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const wave = 0.5 + 0.5 * Math.sin(timeSec * s.twinkleSpeed + s.phase);
        const alpha = s.baseAlpha * (0.32 + 0.68 * wave);
        const sizePulse = 0.86 + 0.28 * wave;
        const col = s.tintMix < 0.35 ? 0xffffff : starCol;

        if (s.kind === 'dot') {
          g.fillStyle(col, alpha);
          g.fillCircle(s.x, s.y, s.size * sizePulse);
        } else {
          const r = s.size * sizePulse;
          const inner = r * 0.24;
          g.fillStyle(col, alpha);
          g.fillPoints([
            { x: s.x, y: s.y - r },
            { x: s.x + inner, y: s.y - inner },
            { x: s.x + r, y: s.y },
            { x: s.x + inner, y: s.y + inner },
            { x: s.x, y: s.y + r },
            { x: s.x - inner, y: s.y + inner },
            { x: s.x - r, y: s.y },
            { x: s.x - inner, y: s.y - inner }
          ], true);
          g.fillStyle(0xffffff, Math.min(1, alpha * 1.15));
          g.fillCircle(s.x, s.y, Math.max(0.7, inner * 0.85));
        }
      }
    }

    updateIdleShip() {
      if (!this.player) return;
      if (this.player.visible) {
        this.player.setVisible(false);
      }
    }

    updateActiveRun(time, dt) {
      const mode = this.runConfig.mode;

      // Speed curve (Endless ramps gently with distance)
      if (mode === 'endless') {
        this.currentSpeed = Math.min(540, 325 + this.distanceMeters * 0.16);
      } else {
        this.currentSpeed = this.baseSpeed;
      }

      const scrollDx = this.currentSpeed * dt;
      this.distanceMeters += scrollDx / PIXELS_PER_METER;

      // Endless: cycle smoothly across all 4 backgrounds every 250m
      if (mode === 'endless') {
        const worldStep = Math.floor(this.distanceMeters / 250);
        if (worldStep > this.lastEndlessWorldStep) {
          this.lastEndlessWorldStep = worldStep;
          const stepCfg = ENDLESS_BG_SEQUENCE[worldStep % ENDLESS_BG_SEQUENCE.length];
          this.previewWorld(stepCfg.worldId, false, stepCfg.bgKey);
        }
      }

      // +1 Stardust per 25m traveled (disabled in Race mode)
      if (mode !== 'race') {
        const milestone25 = Math.floor(this.distanceMeters / 25);
        if (milestone25 > this.lastMilestone25m) {
          const gained = milestone25 - this.lastMilestone25m;
          this.lastMilestone25m = milestone25;
          this.stardustRun += gained;
        }
      }

      // Player vertical Dash Wave kinematics (45° climb/dive + smooth ±36° tilt)
      const climbing = this.isClimbInputActive();
      if (climbing !== this.wasClimbing) {
        this.wasClimbing = climbing;
        playSfx([climbing ? 'playDashUp' : 'playDashDown']);
      }
      const targetVy = climbing ? -this.currentSpeed : this.currentSpeed;
      const targetAngle = climbing ? -36 : 36;

      this.player.body.setVelocityY(targetVy);
      this.player.x = this.playerX;
      this.player.angle = Phaser.Math.Linear(
        this.player.angle,
        targetAngle,
        1 - Math.exp(-18 * dt)
      );

      // Revive invulnerability timer & blinking shield
      if (this.invulnTimer > 0) {
        this.invulnTimer = Math.max(0, this.invulnTimer - dt * 1000);
        const blink = Math.sin(time * 0.032) > 0 ? 1 : 0.42;
        this.player.setAlpha(this.invulnTimer > 0 ? blink : 1);
      } else {
        this.player.setAlpha(1);
      }
      this.drawInvulnShield(time);

      // Glowing multi-pass plasma ribbon trail + geometric particles behind the player
      this.updateWaveTrail(scrollDx, dt);

      // Top / bottom boundary rail check
      const hitRadius = (this.shipConfig.hitboxRadius || 28) * SHIP_DISPLAY_SCALE;
      if (this.player.y - hitRadius <= this.topY || this.player.y + hitRadius >= this.bottomY) {
        if (this.invulnTimer > 0) {
          this.player.y = Phaser.Math.Clamp(
            this.player.y,
            this.topY + hitRadius + 4,
            this.bottomY - hitRadius - 4
          );
        } else {
          this.handleFail();
          return;
        }
      }

      // Stop spawning obstacles/collectibles before the invisible finish line
      let stopSpawning = false;
      if ((mode === 'classic' || mode === 'race') && this.targetLengthMeters > 0) {
        const horizonMeters = this.distanceMeters + (this.viewW + 160 - this.playerX) / PIXELS_PER_METER;
        if (horizonMeters >= this.targetLengthMeters - 6) {
          stopSpawning = true;
        }
      }

      // Decoupled distance-based obstacle spawning & rarer independent stardust spawning
      if (!stopSpawning) {
        this.spawnDistRemainingPx -= scrollDx;
        if (this.spawnDistRemainingPx <= 0) {
          const extraSpacePx = this.spawnObstaclePattern();
          const intervalSec = mode === 'endless'
            ? Math.max(0.58, 0.92 - this.distanceMeters * 0.00024)
            : this.spawnIntervalMs / 1000;
          this.spawnDistRemainingPx = intervalSec * this.currentSpeed + extraSpacePx;
        }

        if (mode !== 'race') {
          this.stardustDistRemainingPx -= scrollDx;
          if (this.stardustDistRemainingPx <= 0) {
            this.stardustDistRemainingPx = Phaser.Math.Between(200, 300);
            if (Math.random() < 0.72) {
              this.spawnRandomStardust();
            }
          }
        }
      }

      // Move & collide asteroids
      if (!this.updateAsteroids(scrollDx, dt, hitRadius)) {
        return; // Crashed
      }

      // Move & collect stardust pickups
      this.updateStardust(time, dt, scrollDx, hitRadius);

      // Update AI rivals & live ranking in Race mode
      if (mode === 'race') {
        this.updateRaceRivals(time, dt);
      }

      // Invisible finish line reached -> freeze controls, center ship, fly off right
      if ((mode === 'classic' || mode === 'race') && this.distanceMeters >= this.targetLengthMeters) {
        this.startExitSequence();
        return;
      }

      // Throttled progress callbacks to HUD (~20Hz or on value change)
      this.progressEmitAcc += dt;
      if (this.progressEmitAcc >= 0.05) {
        this.progressEmitAcc = 0;
        this.emitProgress(false);
      }
    }

    updateWaveTrail(scrollDx, dt) {
      const tailOffset = this.player && this.player.displayWidth
        ? Math.max(32, this.player.displayWidth * 0.36)
        : 36;
      const rad = Phaser.Math.DegToRad(this.player.angle);
      const tailX = this.player.x - Math.cos(rad) * tailOffset;
      const tailY = this.player.y - Math.sin(rad) * tailOffset;

      for (let i = 0; i < this.trailPoints.length; i++) {
        this.trailPoints[i].x -= scrollDx;
      }
      this.trailPoints.push({ x: tailX, y: tailY });

      while (this.trailPoints.length > TRAIL_MAX_POINTS) {
        this.trailPoints.shift();
      }
      while (this.trailPoints.length > 0 && this.trailPoints[0].x < -80) {
        this.trailPoints.shift();
      }

      const trailColor = this.shipConfig.trailColor || 0x38bdf8;
      const g = this.trailGraphics;
      g.clear();
      if (this.trailPoints.length >= 2) {
        // Multi-pass glowing plasma ribbon (soft outer aura + mid glow + bright crisp core + white filament)
        g.lineStyle(12, trailColor, 0.16);
        this.strokeTrailPath(g);

        g.lineStyle(6, trailColor, 0.42);
        this.strokeTrailPath(g);

        g.lineStyle(2.8, trailColor, 0.96);
        this.strokeTrailPath(g);

        g.lineStyle(1.3, 0xffffff, 0.9);
        this.strokeTrailPath(g);
      }

      // Emit crisp geometric particles every ~18ms drifting left
      this.trailEmitAcc += dt;
      let emitted = 0;
      while (this.trailEmitAcc >= TRAIL_EMIT_INTERVAL && emitted < 2) {
        this.trailEmitAcc -= TRAIL_EMIT_INTERVAL;
        emitted++;
        const color = Math.random() < 0.25 ? 0xffffff : trailColor;
        this.spawnGeoParticle({
          x: tailX + Phaser.Math.FloatBetween(-3, 3),
          y: tailY + Phaser.Math.FloatBetween(-5, 5),
          color,
          vx: -this.currentSpeed * 0.9,
          vy: Phaser.Math.FloatBetween(-32, 32),
          drag: 1,
          startScale: Phaser.Math.FloatBetween(0.45, 0.82),
          rotSpeed: Phaser.Math.FloatBetween(-380, 380),
          maxLife: Phaser.Math.FloatBetween(0.24, 0.36),
          depth: 18
        });
      }
      if (this.trailEmitAcc > TRAIL_EMIT_INTERVAL) {
        this.trailEmitAcc = 0;
      }
    }

    strokeTrailPath(g) {
      g.beginPath();
      g.moveTo(this.trailPoints[0].x, this.trailPoints[0].y);
      for (let i = 1; i < this.trailPoints.length; i++) {
        g.lineTo(this.trailPoints[i].x, this.trailPoints[i].y);
      }
      g.strokePath();
    }

    drawInvulnShield(time) {
      const g = this.shieldGraphics;
      g.clear();
      if (this.invulnTimer <= 0 || !this.player) return;

      const pulse = 1 + 0.08 * Math.sin(time * 0.02);
      const r = 54 * pulse;
      g.lineStyle(3, 0x38bdf8, 0.78);
      g.strokeCircle(this.player.x, this.player.y, r);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeCircle(this.player.x, this.player.y, r - 6);
    }

    getAsteroidHitRadius(key, scale) {
      const frame = this.textures.getFrame(key);
      const texWidth = frame && frame.width ? frame.width : 155;
      return texWidth * scale * 0.35;
    }

    pickRandomAsteroidSpec(maxAllowedRadius) {
      const key = Math.random() < 0.5 ? 'ast_crag' : 'ast_orb';
      const unitRadius = this.getAsteroidHitRadius(key, 1);
      const maxScale = maxAllowedRadius > 0
        ? Math.min(1.18, maxAllowedRadius / Math.max(1, unitRadius))
        : 1.18;
      if (maxScale < 0.42) return null;
      const minScale = Math.min(0.48, maxScale);
      const scale = Phaser.Math.FloatBetween(minScale, maxScale);
      return {
        key,
        scale,
        hitRadius: unitRadius * scale
      };
    }

    canPlaceAsteroid(x, y, hitRadius, safeY, corridor) {
      for (let i = 0; i < this.asteroids.length; i++) {
        const ast = this.asteroids[i];
        const dx = x - ast.sprite.x;
        const dy = y - ast.sprite.y;
        const dist = Math.hypot(dx, dy);
        const minSep = hitRadius + ast.hitRadius;

        if (dist < minSep + 20) {
          return false;
        }
        // Keep edge-to-edge distance across the flight corridor >= 2 * shipDisplayHeight
        if ((ast.sprite.y - safeY) * (y - safeY) <= 0 && dist - minSep < corridor) {
          return false;
        }
      }
      return true;
    }

    tryPlaceSideAsteroid(x, side, safeY, corridor) {
      const halfCorridor = corridor * 0.5;
      const corridorTop = safeY - halfCorridor;
      const corridorBottom = safeY + halfCorridor;
      const sideSpace = side === 'above'
        ? (corridorTop - this.topY)
        : (this.bottomY - corridorBottom);

      const maxAllowedRadius = sideSpace / 1.45;
      const spec = this.pickRandomAsteroidSpec(maxAllowedRadius);
      if (!spec) return false;

      const minY = side === 'above'
        ? this.topY + spec.hitRadius * 0.45
        : corridorBottom + spec.hitRadius;
      const maxY = side === 'above'
        ? corridorTop - spec.hitRadius
        : this.bottomY - spec.hitRadius * 0.45;

      if (maxY < minY) return false;

      for (let attempt = 0; attempt < 5; attempt++) {
        const candY = attempt < 4
          ? Phaser.Math.FloatBetween(minY, maxY)
          : (side === 'above' ? minY : maxY);
        if (this.canPlaceAsteroid(x, candY, spec.hitRadius, safeY, corridor)) {
          this.createAsteroid(x, candY, spec.scale, spec.key);
          return true;
        }
      }
      return false;
    }

    spawnObstaclePattern() {
      const playableH = this.bottomY - this.topY;
      const corridor = this.getEffectiveCorridor();
      const halfCorridor = corridor * 0.5;
      const safeMinY = this.topY + halfCorridor;
      const safeMaxY = Math.max(safeMinY, this.bottomY - halfCorridor);

      const spawnX = this.viewW + 110;
      const worldX = this.distanceMeters * PIXELS_PER_METER + (spawnX - this.playerX);
      const dx = Math.max(100, worldX - this.lastSafeWorldX);
      const maxShift = dx * 0.72;
      const reachMin = Math.max(safeMinY, this.lastSafeY - maxShift);
      const reachMax = Math.min(safeMaxY, this.lastSafeY + maxShift);

      const roll = Math.random();

      if (roll < 0.34) {
        // Formation 1: Random Single Boulder leaving >= 2x-ship corridor clear
        let safeY = Phaser.Math.FloatBetween(reachMin, Math.max(reachMin, reachMax));
        const aboveAvail = (safeY - halfCorridor) - this.topY;
        const belowAvail = this.bottomY - (safeY + halfCorridor);
        if (Math.max(aboveAvail, belowAvail) < 55) {
          const distToTop = reachMin - safeMinY;
          const distToBot = safeMaxY - reachMax;
          safeY = distToTop > distToBot ? reachMin : reachMax;
        }

        const canAbove = (safeY - halfCorridor) - this.topY >= 40;
        const canBelow = this.bottomY - (safeY + halfCorridor) >= 40;
        let side = Math.random() < 0.5 ? 'above' : 'below';
        if (side === 'above' && !canAbove && canBelow) side = 'below';
        if (side === 'below' && !canBelow && canAbove) side = 'above';

        if (!this.tryPlaceSideAsteroid(spawnX, side, safeY, corridor)) {
          const altSide = side === 'above' ? 'below' : 'above';
          this.tryPlaceSideAsteroid(spawnX, altSide, safeY, corridor);
        }

        this.lastSafeY = safeY;
        this.lastSafeWorldX = worldX;
        return 0;
      }

      if (roll < 0.68 && playableH >= corridor + 96) {
        // Formation 2: Asymmetric Vertical / Diagonal Pair with guaranteed >= 2x-ship gap
        const pairPad = Math.min(54, (playableH - corridor) * 0.28);
        const pairMin = Math.max(reachMin, safeMinY + pairPad);
        const pairMax = Math.min(reachMax, safeMaxY - pairPad);
        const safeY = pairMax >= pairMin
          ? Phaser.Math.FloatBetween(pairMin, pairMax)
          : Phaser.Math.FloatBetween(reachMin, Math.max(reachMin, reachMax));

        const dxTop = Phaser.Math.Between(-35, 45);
        const dxBot = Phaser.Math.Between(-35, 45);
        this.tryPlaceSideAsteroid(spawnX + dxTop, 'above', safeY, corridor);
        this.tryPlaceSideAsteroid(spawnX + dxBot, 'below', safeY, corridor);

        const maxDx = Math.max(dxTop, dxBot);
        this.lastSafeY = safeY;
        this.lastSafeWorldX = worldX + maxDx;
        return Math.max(0, maxDx);
      }

      // Formation 3: Staggered Wave (2 or 3 random boulders inviting a 45° weave)
      const count = Math.random() < 0.42 ? 3 : 2;
      const stepDx = Phaser.Math.Between(235, 290);
      let curSafeY = this.lastSafeY;
      let curWorldX = this.lastSafeWorldX;
      let preferAbove = Math.random() < 0.5;

      for (let i = 0; i < count; i++) {
        const bx = spawnX + i * stepDx;
        const bWorldX = this.distanceMeters * PIXELS_PER_METER + (bx - this.playerX);
        const bDx = Math.max(120, bWorldX - curWorldX);
        const bMaxShift = bDx * 0.72;
        const bReachMin = Math.max(safeMinY, curSafeY - bMaxShift);
        const bReachMax = Math.min(safeMaxY, curSafeY + bMaxShift);
        const span = Math.max(0, bReachMax - bReachMin);

        let nextSafeY = preferAbove
          ? Phaser.Math.FloatBetween(bReachMin + span * 0.45, bReachMax)
          : Phaser.Math.FloatBetween(bReachMin, bReachMin + span * 0.55);

        const primarySide = preferAbove ? 'above' : 'below';
        const fallbackSide = preferAbove ? 'below' : 'above';
        if (!this.tryPlaceSideAsteroid(bx, primarySide, nextSafeY, corridor)) {
          this.tryPlaceSideAsteroid(bx, fallbackSide, nextSafeY, corridor);
        }

        curSafeY = nextSafeY;
        curWorldX = bWorldX;
        preferAbove = !preferAbove;
      }

      this.lastSafeY = curSafeY;
      this.lastSafeWorldX = curWorldX;
      return (count - 1) * stepDx * 0.82;
    }

    isBeyondFinish(worldX) {
      const mode = this.runConfig && this.runConfig.mode;
      if ((mode !== 'classic' && mode !== 'race') || this.targetLengthMeters <= 0) {
        return false;
      }
      const xMeters = this.distanceMeters + (worldX - this.playerX) / PIXELS_PER_METER;
      return xMeters >= this.targetLengthMeters - 4;
    }

    createAsteroid(x, y, scale, keyOverride) {
      if (this.isBeyondFinish(x)) return;
      const key = keyOverride || (Math.random() < 0.5 ? 'ast_crag' : 'ast_orb');
      const sprite = this.add.image(x, y, key);
      sprite.setDepth(19);
      sprite.setScale(scale);
      sprite.setAngle(Phaser.Math.Between(0, 360));

      const visualWidth = sprite.displayWidth || 120;
      const hitRadius = visualWidth * 0.35; // Forgiving circular hitbox

      this.asteroids.push({
        sprite,
        hitRadius,
        rotSpeed: Phaser.Math.FloatBetween(-55, 55),
        nearMissed: false
      });
    }

    isStardustClearOfAsteroids(sx, sy) {
      for (let i = 0; i < this.asteroids.length; i++) {
        const ast = this.asteroids[i];
        const dx = sx - ast.sprite.x;
        const dy = sy - ast.sprite.y;
        const minClear = ast.hitRadius + 56;
        if (dx * dx + dy * dy <= minClear * minClear) {
          return false;
        }
      }
      return true;
    }

    spawnRandomStardust() {
      if (this.runConfig && this.runConfig.mode === 'race') return;

      const corridor = this.getEffectiveCorridor();
      const pathSpread = Math.min(corridor * 0.28, (this.bottomY - this.topY) * 0.24);
      const minY = this.topY + 54;
      const maxY = Math.max(minY, this.bottomY - 54);
      const count = Math.random() < 0.35 ? 2 : 1;
      const baseX = this.viewW + Phaser.Math.Between(80, 140);
      const pathCenterY = Phaser.Math.Clamp(this.lastSafeY || (this.topY + this.bottomY) * 0.5, minY, maxY);

      for (let i = 0; i < count; i++) {
        const sx = baseX + i * Phaser.Math.Between(52, 72);
        if (this.isBeyondFinish(sx)) continue;

        let chosenY = null;
        for (let attempt = 0; attempt < 12; attempt++) {
          const candY = attempt < 9
            ? Phaser.Math.Clamp(
              pathCenterY + Phaser.Math.FloatBetween(-pathSpread, pathSpread),
              minY,
              maxY
            )
            : pathCenterY;

          if (this.isStardustClearOfAsteroids(sx, candY)) {
            chosenY = candY;
            break;
          }
        }

        if (chosenY === null) continue;

        const sprite = this.add.image(sx, chosenY, 'stardust_pickup');
        sprite.setDepth(17);
        sprite.setScale(1.0);

        this.stardustItems.push({
          sprite,
          baseY: chosenY,
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
          collected: false
        });
      }
    }

    updateAsteroids(scrollDx, dt, playerHitRadius) {
      const px = this.player.x;
      const py = this.player.y;

      for (let i = this.asteroids.length - 1; i >= 0; i--) {
        const ast = this.asteroids[i];
        ast.sprite.x -= scrollDx;
        ast.sprite.angle += ast.rotSpeed * dt;

        if (ast.sprite.x < -160) {
          ast.sprite.destroy();
          this.asteroids.splice(i, 1);
          continue;
        }

        if (this.invulnTimer <= 0) {
          const dx = ast.sprite.x - px;
          const dy = ast.sprite.y - py;
          const combined = ast.hitRadius + playerHitRadius;
          const distSq = dx * dx + dy * dy;

          if (distSq <= combined * combined) {
            this.handleFail();
            return false;
          }

          if (!ast.nearMissed && ast.sprite.x <= px + combined) {
            const dist = Math.sqrt(distSq);
            const gap = dist - combined;
            if (gap > 0 && gap <= NEAR_MISS_MAX_GAP) {
              ast.nearMissed = true;
              this.nearMissCount += 1;
              if (!this.settings || this.settings.screenShake !== false) {
                this.cameras.main.shake(85, 0.0045);
              }
              const midX = (px + ast.sprite.x) * 0.5;
              const midY = (py + ast.sprite.y) * 0.5;
              this.spawnNearMissParticles(midX, midY);
              playSfx(['playNearMiss', 'playClick']);
            }
          }
        }
      }
      return true;
    }

    updateStardust(time, dt, scrollDx, playerHitRadius) {
      const px = this.player.x;
      const py = this.player.y;
      const pickupRadius = playerHitRadius + 24;
      const pickupRadiusSq = pickupRadius * pickupRadius;

      for (let i = this.stardustItems.length - 1; i >= 0; i--) {
        const item = this.stardustItems[i];
        item.sprite.x -= scrollDx;
        item.sprite.y = item.baseY + Math.sin(time * 0.005 + item.phase) * 5;
        item.sprite.angle += 85 * dt;

        if (item.sprite.x < -60) {
          item.sprite.destroy();
          this.stardustItems.splice(i, 1);
          continue;
        }

        const dx = item.sprite.x - px;
        const dy = item.sprite.y - py;
        if (dx * dx + dy * dy <= pickupRadiusSq) {
          this.stardustRun += 2;
          playSfx(['playPickup', 'playStardust', 'playCoin']);
          this.spawnExplosionParticles(item.sprite.x, item.sprite.y, 0xfacc15, 6);
          item.sprite.destroy();
          this.stardustItems.splice(i, 1);
          this.emitProgress(true);
        }
      }
    }

    updateRaceRivals(time, dt) {
      let aheadCount = 0;
      const playableH = this.bottomY - this.topY;
      const minRivalY = this.topY + 52;
      const maxRivalY = Math.max(minRivalY, this.bottomY - 52);

      for (let i = 0; i < this.rivals.length; i++) {
        const rival = this.rivals[i];
        const paceJitter = Math.sin(time * 0.001 * rival.paceFreq + rival.pacePhase) * 0.045;
        const effectiveSpeed = this.currentSpeed * (rival.baseMult + paceJitter);
        rival.progressMeters += (effectiveSpeed * dt) / PIXELS_PER_METER;

        if (rival.progressMeters > this.distanceMeters) {
          aheadCount++;
        }

        const rawX = this.playerX + (rival.progressMeters - this.distanceMeters) * 4;
        const clampedX = Phaser.Math.Clamp(rawX, -70, this.viewW + 70);
        const edgeFade = rawX < 0 || rawX > this.viewW ? 0.35 : 0.88;

        const targetY = Phaser.Math.Clamp(
          this.topY + playableH * rival.centerNorm + Math.sin(time * 0.001 * rival.weaveFreq + rival.weavePhase) * rival.weaveAmp,
          minRivalY,
          maxRivalY
        );

        const vy = (targetY - rival.prevY) / dt;
        rival.prevY = targetY;

        rival.sprite.setPosition(clampedX, targetY);
        rival.sprite.setAlpha(edgeFade);
        const tilt = Phaser.Math.Clamp((vy / Math.max(1, this.currentSpeed)) * 36, -34, 34);
        rival.sprite.angle = Phaser.Math.Linear(rival.sprite.angle, tilt, 1 - Math.exp(-12 * dt));
      }

      this.currentRank = 1 + aheadCount;
    }

    maybeSpawnPortal() {
      if (this.portalActive) return;
      const remainingPx = Math.max(80, (this.targetLengthMeters - this.distanceMeters) * PIXELS_PER_METER);
      if (this.playerX + remainingPx <= this.viewW + 180) {
        this.portalActive = true;
        this.portalX = this.playerX + remainingPx;
        this.portalPhase = 0;
      }
    }

    drawPortal() {
      const g = this.portalGraphics;
      g.clear();
      if (!this.portalActive) return;

      const x = this.portalX;
      const centerY = (this.topY + this.bottomY) * 0.5;
      const borderCol = rgbToInt(this.currentColors.border);

      // Sharp vertical warp beam spanning the playable corridor
      g.fillStyle(borderCol, 0.16);
      g.fillRect(x - 10, this.topY, 20, this.bottomY - this.topY);

      g.lineStyle(2, borderCol, 0.9);
      g.beginPath();
      g.moveTo(x - 10, this.topY);
      g.lineTo(x - 10, this.bottomY);
      g.moveTo(x + 10, this.topY);
      g.lineTo(x + 10, this.bottomY);
      g.strokePath();

      g.lineStyle(2.5, 0xffffff, 0.95);
      g.beginPath();
      g.moveTo(x, this.topY);
      g.lineTo(x, this.bottomY);
      g.strokePath();

      // Rotating geometric diamond/square gate frames
      const outerRadius = Math.min(58, (this.bottomY - this.topY) * 0.15);
      const innerRadius = outerRadius * 0.62;
      const angleOuter = this.portalPhase * 2.1;
      const angleInner = -this.portalPhase * 3.0 + Math.PI / 4;

      const makeSquarePts = (cx, cy, r, angle) => {
        const pts = [];
        for (let i = 0; i < 4; i++) {
          const a = angle + (i * Math.PI) / 2;
          pts.push({
            x: cx + Math.cos(a) * r,
            y: cy + Math.sin(a) * r
          });
        }
        return pts;
      };

      g.lineStyle(2.5, borderCol, 0.95);
      g.strokePoints(makeSquarePts(x, centerY, outerRadius, angleOuter), true);

      g.lineStyle(2, 0xffffff, 0.95);
      g.strokePoints(makeSquarePts(x, centerY, innerRadius, angleInner), true);

      const coreR = outerRadius * 0.22;
      g.fillStyle(0xffffff, 0.9);
      g.fillPoints(makeSquarePts(x, centerY, coreR, 0), true);
    }

    spawnGeoParticle(opts) {
      if (this.settings && this.settings.particles === false) return null;
      const key = GEO_PARTICLE_KEYS[Math.floor(Math.random() * GEO_PARTICLE_KEYS.length)];
      const sprite = this.add.image(opts.x, opts.y, key);
      const startScale = opts.startScale || 0.7;

      sprite.setDepth(opts.depth !== undefined ? opts.depth : 28);
      sprite.setTint(opts.color !== undefined ? opts.color : 0xffffff);
      sprite.setScale(startScale);
      sprite.setAngle(Phaser.Math.Between(0, 360));
      sprite.setBlendMode(Phaser.BlendModes.NORMAL);

      this.fxParticles.push({
        sprite,
        vx: opts.vx || 0,
        vy: opts.vy || 0,
        drag: opts.drag !== undefined ? opts.drag : 0.93,
        rotSpeed: opts.rotSpeed !== undefined ? opts.rotSpeed : Phaser.Math.FloatBetween(-420, 420),
        startScale,
        life: 0,
        maxLife: opts.maxLife || 0.4
      });
      return sprite;
    }

    spawnExplosionParticles(x, y, color, count) {
      if (this.settings && this.settings.particles === false) return;
      for (let i = 0; i < count; i++) {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const speed = Phaser.Math.FloatBetween(95, 330);
        this.spawnGeoParticle({
          x,
          y,
          color,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.93,
          startScale: Phaser.Math.FloatBetween(0.45, 1.0),
          rotSpeed: Phaser.Math.FloatBetween(-450, 450),
          maxLife: Phaser.Math.FloatBetween(0.28, 0.56),
          depth: 28
        });
      }
    }

    spawnNearMissParticles(x, y) {
      if (this.settings && this.settings.particles === false) return;
      for (let i = 0; i < 7; i++) {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const speed = Phaser.Math.FloatBetween(75, 215);
        const color = i % 2 === 0 ? 0xffffff : 0x38bdf8;
        this.spawnGeoParticle({
          x,
          y,
          color,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.91,
          startScale: Phaser.Math.FloatBetween(0.38, 0.68),
          rotSpeed: Phaser.Math.FloatBetween(-500, 500),
          maxLife: Phaser.Math.FloatBetween(0.2, 0.36),
          depth: 28
        });
      }
    }

    updateParticles(dt) {
      for (let i = this.fxParticles.length - 1; i >= 0; i--) {
        const p = this.fxParticles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.sprite.destroy();
          this.fxParticles.splice(i, 1);
          continue;
        }
        p.sprite.x += p.vx * dt;
        p.sprite.y += p.vy * dt;
        if (p.drag !== 1) {
          const damp = Math.pow(p.drag, dt * 60);
          p.vx *= damp;
          p.vy *= damp;
        }
        p.sprite.angle += p.rotSpeed * dt;
        const progress = p.life / p.maxLife;
        p.sprite.alpha = 1 - progress;
        p.sprite.setScale(Math.max(0.02, p.startScale * (1 - progress)));
      }
    }

    emitProgress(force) {
      const distInt = Math.floor(this.distanceMeters);
      const progress = this.targetLengthMeters > 0
        ? Phaser.Math.Clamp(this.distanceMeters / this.targetLengthMeters, 0, 1)
        : 0;

      if (
        !force &&
        distInt === this.lastEmittedDist &&
        this.stardustRun === this.lastEmittedDust &&
        this.currentRank === this.lastEmittedRank
      ) {
        return;
      }

      this.lastEmittedDist = distInt;
      this.lastEmittedDust = this.stardustRun;
      this.lastEmittedRank = this.currentRank;

      if (typeof this.ctrl.callbacks.onProgress === 'function') {
        this.ctrl.callbacks.onProgress({
          distance: distInt,
          stardustRun: this.stardustRun,
          progress,
          rank: this.currentRank,
          totalRacers: this.runConfig.mode === 'race' ? 4 : 1
        });
      }
    }

    handleFail() {
      if (this.runState !== 'playing') return;
      this.runState = 'fail';
      this.clearInputHolds();
      this.physics.pause();

      const burstColor = this.shipConfig.trailColor || 0xf87171;
      this.spawnExplosionParticles(this.player.x, this.player.y, burstColor, 22);
      this.spawnExplosionParticles(this.player.x, this.player.y, 0xffffff, 10);

      if (!this.settings || this.settings.screenShake !== false) {
        this.cameras.main.shake(260, 0.012);
      }
      playSfx(['playCrash', 'playFail', 'playExplosion']);

      if (typeof this.ctrl.callbacks.onFail === 'function') {
        this.ctrl.callbacks.onFail({
          mode: this.runConfig.mode,
          level: this.runConfig.level,
          raceDifficulty: this.runConfig.raceDifficulty,
          distance: Math.floor(this.distanceMeters),
          stardustRun: this.stardustRun,
          nearMisses: this.nearMissCount,
          canRevive: !this.hasRevived
        });
      }
    }

    startExitSequence() {
      if (this.runState !== 'playing') return;
      this.runState = 'exiting';
      this.clearInputHolds();
      this.physics.pause();
      if (this.player && this.player.body) {
        this.player.body.setVelocity(0, 0);
      }

      // Clear any remaining obstacles or collectibles so nothing appears past finish
      for (let i = 0; i < this.asteroids.length; i++) {
        this.asteroids[i].sprite.destroy();
      }
      this.asteroids.length = 0;

      for (let i = 0; i < this.stardustItems.length; i++) {
        this.stardustItems[i].sprite.destroy();
      }
      this.stardustItems.length = 0;

      this.exitRank = this.currentRank;
      this.exitSpeed = Math.max(this.currentSpeed || 320, 420);
      this.exitMaxSpeed = Math.max(960, this.viewW * 1.15);
      this.emitProgress(true);
    }

    updateExitSequence(dt) {
      if (!this.player) {
        this.handleComplete();
        return;
      }

      const centerY = this.viewH * 0.5;
      const yFactor = 1 - Math.exp(-10 * dt);
      this.player.y = Phaser.Math.Linear(this.player.y, centerY, yFactor);
      this.player.angle = Phaser.Math.Linear(this.player.angle, 0, 1 - Math.exp(-14 * dt));

      // Wait briefly until near vertical center, then zoom left-to-right off screen
      const centered = Math.abs(this.player.y - centerY) < 18;
      if (centered) {
        this.exitSpeed = Math.min(this.exitMaxSpeed, this.exitSpeed + 1250 * dt);
        this.player.x += this.exitSpeed * dt;
      } else {
        this.player.x += this.currentSpeed * 0.35 * dt;
      }

      this.updateWaveTrail(this.exitSpeed * dt, dt);

      for (let i = 0; i < this.rivals.length; i++) {
        const rival = this.rivals[i];
        rival.sprite.x += this.exitSpeed * 0.85 * dt;
        rival.sprite.angle = Phaser.Math.Linear(rival.sprite.angle, 0, 1 - Math.exp(-10 * dt));
      }

      if (this.player.x >= this.viewW + 140) {
        this.handleComplete();
      }
    }

    handleComplete() {
      if (this.runState !== 'playing' && this.runState !== 'exiting') return;
      this.runState = 'complete';
      this.clearInputHolds();
      this.physics.pause();

      const burstColor = rgbToInt(this.currentColors.border);
      this.spawnExplosionParticles(this.player.x, this.player.y, burstColor, 26);
      this.spawnExplosionParticles(this.player.x, this.player.y, 0xfacc15, 14);
      playSfx(['playVictory', 'playComplete', 'playWin']);

      this.emitProgress(true);

      const mode = this.runConfig.mode;
      if (mode === 'classic') {
        const levelCfg = this.activeLevelCfg || {};
        if (typeof this.ctrl.callbacks.onComplete === 'function') {
          this.ctrl.callbacks.onComplete({
            mode: 'classic',
            level: this.runConfig.level,
            worldId: levelCfg.worldId || this.activeWorldId,
            distance: Math.round(this.targetLengthMeters),
            stardustRun: this.stardustRun,
            nearMisses: this.nearMissCount,
            rewardGems: Number(levelCfg.rewardGems) || 0
          });
        }
        return;
      }

      if (mode === 'race') {
        const raceCfg = this.activeRaceCfg || {};
        let rewardGems = 0;
        if (this.currentRank === 1) rewardGems = Number(raceCfg.rewardFirst) || 0;
        else if (this.currentRank === 2) rewardGems = Number(raceCfg.rewardSecond) || 0;
        else if (this.currentRank === 3) rewardGems = Number(raceCfg.rewardThird) || 0;

        if (typeof this.ctrl.callbacks.onComplete === 'function') {
          this.ctrl.callbacks.onComplete({
            mode: 'race',
            raceDifficulty: this.runConfig.raceDifficulty,
            rank: this.currentRank,
            distance: Math.round(this.targetLengthMeters),
            stardustRun: this.stardustRun,
            nearMisses: this.nearMissCount,
            rewardGems
          });
        }
      }
    }
  }

  /**
   * Public controller exposed as window.DashWaveGame.
   */
  const controller = {
    game: null,
    scene: null,
    callbacks: {},
    pendingWorldId: null,
    pendingStartOptions: null,
    isReady: false,

    init(callbacks) {
      this.callbacks = callbacks || {};

      if (this.game) {
        if (this.isReady && typeof this.callbacks.onReady === 'function') {
          this.callbacks.onReady();
        }
        return;
      }

      const scene = new DashWaveScene(this);
      this.game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: 'game',
        width: window.innerWidth,
        height: window.innerHeight,
        backgroundColor: '#050816',
        scale: {
          mode: Phaser.Scale.RESIZE,
          width: window.innerWidth,
          height: window.innerHeight,
          autoCenter: Phaser.Scale.NO_CENTER
        },
        physics: {
          default: 'arcade',
          arcade: {
            gravity: { y: 0 },
            debug: false
          }
        },
        render: {
          antialias: true,
          powerPreference: 'high-performance'
        },
        scene: [scene]
      });
    },

    markSceneReady(scene) {
      this.scene = scene;
      this.isReady = true;
      if (typeof this.callbacks.onReady === 'function') {
        this.callbacks.onReady();
      }
      if (this.pendingStartOptions) {
        const opts = this.pendingStartOptions;
        this.pendingStartOptions = null;
        scene.startRun(opts);
      }
    },

    startRun(options) {
      if (!this.scene) {
        this.pendingStartOptions = options || {};
        return;
      }
      this.pendingStartOptions = null;
      this.scene.startRun(options);
    },

    pauseRun() {
      if (!this.scene) return;
      this.scene.pauseRun();
    },

    resumeRun() {
      if (!this.scene) return;
      this.scene.resumeRun();
    },

    reviveRun() {
      if (!this.scene) return;
      this.scene.reviveRun();
    },

    restartRun() {
      if (!this.scene) return;
      this.scene.restartRun();
    },

    goHome() {
      this.pendingStartOptions = null;
      if (!this.scene) return;
      this.scene.goHome();
    },

    previewWorld(worldId) {
      this.pendingWorldId = worldId;
      if (!this.scene) return;
      this.scene.previewWorld(worldId, false);
    },

    refreshShip() {
      if (!this.scene) return;
      this.scene.refreshShip();
    },

    applySettings() {
      if (!this.scene) return;
      this.scene.applySettings();
    }
  };

  global.DashWaveGame = controller;
})(window);
