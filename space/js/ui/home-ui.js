(function (global) {
  'use strict';

  /**
   * Home screen & 3-World Classic Level Select controller.
   */
  const THEME_ORDER = ['gold', 'violet', 'blue', 'mint'];
  let initialized = false;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.playClick === 'function') {
      global.DashWaveAudio.playClick();
    }
  }

  function playUnlock() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.playUnlock === 'function') {
      global.DashWaveAudio.playUnlock();
    }
  }

  function hexToRgba(hex, alpha) {
    if (typeof hex !== 'string' || !hex.startsWith('#')) {
      return `rgba(56, 189, 248, ${alpha})`;
    }
    const clean = hex.slice(1);
    const full = clean.length === 3
      ? clean.split('').map((ch) => ch + ch).join('')
      : clean;
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return `rgba(56, 189, 248, ${alpha})`;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function applyTheme(themeKey) {
    if (!global.DashWaveCatalog) return;
    const theme = global.DashWaveCatalog.getThemeConfig(themeKey);
    const root = global.document.documentElement;

    root.setAttribute('data-theme', theme.key);
    root.style.setProperty('--accent', theme.accent);
    root.style.setProperty('--panel', hexToRgba(theme.panel, 0.82));
    root.style.setProperty('--ink', theme.ink);
    root.style.setProperty('--accent-glow', hexToRgba(theme.accent, 0.42));
    root.style.setProperty('--accent-soft', hexToRgba(theme.accent, 0.16));

    const themeBtn = $('btn-open-themes') || $('btn-theme');
    if (themeBtn) {
      themeBtn.title = `Theme: ${theme.label}`;
    }
  }

  function renderThemesModal() {
    const grid = $('themes-grid');
    if (!grid || !global.DashWaveCatalog || !global.DashWaveStorage) return;

    const themes = global.DashWaveCatalog.THEMES || {};
    const activeKey = global.DashWaveStorage.getTheme();
    grid.innerHTML = '';

    THEME_ORDER.forEach((key) => {
      const t = themes[key];
      if (!t) return;
      const btn = global.document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card' + (t.key === activeKey ? ' active' : '');
      btn.innerHTML = `
        <div class="theme-swatch-bar" style="background: ${t.borderGradient || t.accent};"></div>
        <span class="theme-card-name">${t.label}</span>
        <span class="theme-card-sub">${t.subtitle || ''}</span>
      `;
      btn.addEventListener('click', () => {
        playClick();
        global.DashWaveStorage.setTheme(t.key);
        applyTheme(t.key);
        renderThemesModal();
        if (global.DashWaveScreens) {
          global.DashWaveScreens.showToast(`Theme: ${t.label}`);
        }
      });
      grid.appendChild(btn);
    });
  }

  function cycleTheme() {
    if (!global.DashWaveStorage) return;
    const current = global.DashWaveStorage.getTheme();
    const idx = THEME_ORDER.indexOf(current);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    global.DashWaveStorage.setTheme(next);
    applyTheme(next);

    if (global.DashWaveCatalog && global.DashWaveScreens) {
      const cfg = global.DashWaveCatalog.getThemeConfig(next);
      global.DashWaveScreens.showToast(`Theme: ${cfg.label}`);
    }
  }

  function previewWorld(worldId) {
    if (global.DashWaveGame && typeof global.DashWaveGame.previewWorld === 'function') {
      global.DashWaveGame.previewWorld(worldId);
    }
  }

  function updateWorldPreview(world) {
    if (!world) return;
    const imgEl = $('world-preview-img');
    if (imgEl && world.bgFile) imgEl.src = world.bgFile;
  }

  function renderLevelSelect() {
    const container = $('worlds-container');
    if (!container || !global.DashWaveCatalog || !global.DashWaveStorage) return;

    const worlds = global.DashWaveCatalog.WORLDS || [];
    const levels = global.DashWaveCatalog.CLASSIC_LEVELS || [];
    const unlockedLevel = global.DashWaveStorage.getUnlockedLevel();
    const selectedLevel = global.DashWaveStorage.getSelectedLevel();

    const activeLvlCfg = global.DashWaveCatalog.getLevelConfig(selectedLevel);
    const activeWorld = global.DashWaveCatalog.getWorldById(activeLvlCfg.worldId);
    updateWorldPreview(activeWorld);

    container.innerHTML = '';

    const diffLabels = ['EASY', 'MEDIUM', 'HARD'];

    worlds.forEach((world) => {
      const worldLevels = levels.filter((lvl) => lvl.worldId === world.id);
      const isWorldLocked = worldLevels.every((lvl) => lvl.level > unlockedLevel);
      const isWorldSelected = worldLevels.some((lvl) => lvl.level === selectedLevel);

      const row = global.document.createElement('div');
      row.className = 'world-row-card';
      if (isWorldSelected) row.classList.add('selected');
      if (isWorldLocked) row.classList.add('locked');

      row.addEventListener('click', () => {
        previewWorld(world.id);
        updateWorldPreview(world);
      });

      // Left Thumbnail
      const thumbBox = global.document.createElement('div');
      thumbBox.className = 'world-thumb-box';
      if (isWorldLocked) thumbBox.classList.add('is-locked');

      const thumbImg = global.document.createElement('img');
      thumbImg.src = world.bgFile;
      thumbImg.alt = world.name;
      thumbImg.className = 'world-thumb-img';
      thumbBox.appendChild(thumbImg);

      if (isWorldLocked) {
        const lockOverlay = global.document.createElement('div');
        lockOverlay.className = 'world-lock-overlay';
        lockOverlay.innerHTML = '<img src="assets/icons/lock.svg" alt="Locked" class="world-lock-svg" />';
        thumbBox.appendChild(lockOverlay);
      } else {
        const thumbLabel = global.document.createElement('span');
        thumbLabel.className = 'world-thumb-label';
        thumbLabel.textContent = world.name;
        thumbBox.appendChild(thumbLabel);
      }

      // Right 3 Difficulty Levels
      const diffGrid = global.document.createElement('div');
      diffGrid.className = 'world-diff-grid';

      worldLevels.forEach((lvl, idx) => {
        const isUnlocked = lvl.level <= unlockedLevel;
        const isSelected = lvl.level === selectedLevel;
        const isCompleted = lvl.level < unlockedLevel;

        const btn = global.document.createElement('button');
        btn.type = 'button';
        btn.className = 'world-diff-btn';
        if (!isUnlocked) btn.classList.add('locked');
        if (isSelected) btn.classList.add('selected');
        if (isCompleted) btn.classList.add('completed');
        btn.disabled = !isUnlocked;

        if (!isUnlocked) {
          btn.innerHTML = `
            <div class="diff-lock-overlay">
              <img src="assets/icons/lock.svg" alt="Locked" class="world-lock-svg" />
            </div>
          `;
        } else {
          btn.innerHTML = `
            <img src="assets/icons/star.svg" alt="" class="diff-star-svg ${isCompleted || isSelected ? 'lit' : 'dim'}" />
            <span class="diff-tier-label">${diffLabels[idx] || `${world.id}-${idx + 1}`}</span>
          `;

          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            playClick();
            global.DashWaveStorage.setSelectedLevel(lvl.level);
            previewWorld(lvl.worldId);
            updateWorldPreview(world);
            renderLevelSelect();
            refresh();
            if (global.DashWaveScreens) {
              global.DashWaveScreens.showToast(`${world.name} · ${diffLabels[idx] || lvl.name} selected`);
            }
          });
        }

        diffGrid.appendChild(btn);
      });

      row.appendChild(thumbBox);
      row.appendChild(diffGrid);
      container.appendChild(row);
    });
  }

  function startMode(mode, options) {
    const runCfg = {
      mode,
      level: options && options.level ? options.level : 1,
      raceDifficulty: options && options.raceDifficulty ? options.raceDifficulty : 'easy'
    };

    if (global.DashWaveApp && typeof global.DashWaveApp.startRun === 'function') {
      global.DashWaveApp.startRun(runCfg);
      return;
    }

    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('playing');
    }
    if (global.DashWaveAudio && typeof global.DashWaveAudio.startMusic === 'function') {
      global.DashWaveAudio.startMusic();
    }
    if (global.DashWaveGame && typeof global.DashWaveGame.startRun === 'function') {
      global.DashWaveGame.startRun(runCfg);
    }
  }

  function toggleRaceDifficulty() {
    if (!global.DashWaveStorage) return;
    const current = global.DashWaveStorage.getRaceDifficulty();
    const next = current === 'hard' ? 'easy' : 'hard';
    global.DashWaveStorage.setRaceDifficulty(next);
    refresh();
  }

  function handleMysteryGift() {
    if (!global.DashWaveAds || typeof global.DashWaveAds.watchRewardedAd !== 'function') {
      return;
    }

    global.DashWaveAds.watchRewardedAd({
      title: 'Mystery Space Crate',
      subtitle: 'Watch transmission to unseal 15–45 bonus Gems',
      rewardLabel: '+15 to +45 Gems',
      onComplete: () => {
        const reward = 15 + Math.floor(Math.random() * 31); // 15..45 inclusive
        if (global.DashWaveStorage) {
          global.DashWaveStorage.addGems(reward);
        }
        playUnlock();
        if (typeof global.confetti === 'function') {
          global.confetti({
            particleCount: 90,
            spread: 80,
            origin: { y: 0.6 }
          });
        }
        refresh();
        if (global.DashWaveShopUI && typeof global.DashWaveShopUI.syncGems === 'function') {
          global.DashWaveShopUI.syncGems();
        }
        if (global.DashWaveScreens) {
          global.DashWaveScreens.showToast(`Mystery Gift: +${reward} Gems!`);
        }
      }
    });
  }

  function refresh() {
    if (!global.DashWaveStorage || !global.DashWaveCatalog) return;

    const gems = global.DashWaveStorage.getGems();
    const best = global.DashWaveStorage.getBestDistance();
    const selectedLevelNum = global.DashWaveStorage.getSelectedLevel();
    const levelCfg = global.DashWaveCatalog.getLevelConfig(selectedLevelNum);
    const worldCfg = global.DashWaveCatalog.getWorldById(levelCfg.worldId);
    const subIdx = ((levelCfg.level - 1) % 3) + 1;
    const raceDiff = global.DashWaveStorage.getRaceDifficulty();
    const shipCfg = global.DashWaveCatalog.getShipById(global.DashWaveStorage.getEquippedShip());
    const themeKey = global.DashWaveStorage.getTheme();

    const gemsEl = $('home-gems');
    if (gemsEl) gemsEl.textContent = String(gems);

    const bestEl = $('home-best-distance');
    if (bestEl) bestEl.textContent = `${best} m`;

    const worldBadgeEl = $('home-world-badge');
    if (worldBadgeEl) worldBadgeEl.textContent = `WORLD ${worldCfg.id}`;

    const levelLabelEl = $('home-level-label');
    if (levelLabelEl) levelLabelEl.textContent = `${worldCfg.id}-${subIdx} · ${levelCfg.name}`;

    const raceDiffEl = $('home-race-diff');
    if (raceDiffEl) raceDiffEl.textContent = raceDiff === 'hard' ? 'HARD' : 'EASY';

    const shipImgEl = $('home-ship-img');
    if (shipImgEl && shipCfg) {
      shipImgEl.src = shipCfg.file;
      shipImgEl.alt = shipCfg.name;
    }

    const shipNameEl = $('home-ship-name');
    if (shipNameEl && shipCfg) {
      shipNameEl.textContent = shipCfg.name;
    }

    try { renderHomeExtras(); } catch (e) { /* non-critical home widgets */ }
    applyTheme(themeKey);
    if (global.DashWaveMetaUI && typeof global.DashWaveMetaUI.refresh === 'function') {
      global.DashWaveMetaUI.refresh();
    }
  }

  function renderHomeExtras() {
    const storage = global.DashWaveStorage;
    if (!storage) return;
    const safe = (fn, fallback) => {
      try { const v = fn(); return v === undefined || v === null ? fallback : v; } catch (e) { return fallback; }
    };

    const profile = safe(() => storage.getProfile(), { name: 'Pilot', level: 1, xp: 0 });
    const nextXp = Math.max(1, safe(() => storage.getXpForNextLevel(profile.level), 100));
    const xpPct = Math.max(0, Math.min(100, Math.round(((profile.xp || 0) / nextXp) * 100)));
    const stats = safe(() => storage.getStats(), {});
    const best = safe(() => storage.getBestDistance(), 0);

    const setText = (id, text) => {
      const el = $(id);
      if (el) el.textContent = text;
    };
    setText('home-pilot-name', profile.name || 'Pilot');
    setText('home-pilot-level', `LVL ${profile.level || 1}`);
    setText('home-pilot-xp-text', `${profile.xp || 0} / ${nextXp} XP`);
    setText('home-stardust-val', String(safe(() => stats.totalStardust, 0)));
    setText('home-gems-left', String(safe(() => storage.getGems(), 0)));
    setText('home-tickets-val', String(safe(() => storage.getTickets(), 0)));

    const xpFill = $('home-pilot-xp-fill');
    if (xpFill) xpFill.style.width = `${xpPct}%`;

    const q1 = $('home-quest-1');
    if (q1) q1.style.width = `${Math.min(100, Math.round((best / 500) * 100))}%`;
    const q2 = $('home-quest-2');
    if (q2) q2.style.width = `${Math.min(100, Math.round((safe(() => stats.totalStardust, 0) / 50) * 100))}%`;

    const counts = safe(() => storage.getNotificationCounts(), {});
    const giftDot = $('home-gift-badge');
    if (giftDot) giftDot.classList.toggle('is-on', !!counts.canOpenFreeGift);
  }

  function bindToastButtons() {
    const toast = global.document.getElementById('toast');
    let timer = null;
    global.document.querySelectorAll('[data-toast]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playClick();
        if (!toast) return;
        toast.textContent = btn.getAttribute('data-toast') || '';
        toast.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => toast.classList.remove('show'), 1600);
      });
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;
    bindToastButtons();

    const startClassicBtn = $('btn-start-classic');
    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', () => {
        playClick();
        const level = global.DashWaveStorage ? global.DashWaveStorage.getSelectedLevel() : 1;
        startMode('classic', { level });
      });
    }

    const selectLevelBtn = $('btn-select-level');
    if (selectLevelBtn) {
      selectLevelBtn.addEventListener('click', () => {
        playClick();
        renderLevelSelect();
        if (global.DashWaveShopUI && typeof global.DashWaveShopUI.syncGems === 'function') {
          global.DashWaveShopUI.syncGems();
        }
        if (global.DashWaveScreens) {
          global.DashWaveScreens.openModal('level-select', 'home');
        }
      });
    }

    const levelsBackBtn = $('btn-levels-back');
    if (levelsBackBtn) {
      levelsBackBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveStorage && global.DashWaveCatalog) {
          const levelCfg = global.DashWaveCatalog.getLevelConfig(global.DashWaveStorage.getSelectedLevel());
          previewWorld(levelCfg.worldId);
        }
        if (global.DashWaveScreens) {
          global.DashWaveScreens.closeModal();
        }
      });
    }

    const startEndlessBtn = $('btn-start-endless');
    if (startEndlessBtn) {
      startEndlessBtn.addEventListener('click', () => {
        playClick();
        startMode('endless');
      });
    }

    const raceDiffToggleBtn = $('btn-race-diff-toggle');
    if (raceDiffToggleBtn) {
      raceDiffToggleBtn.addEventListener('click', () => {
        playClick();
        toggleRaceDifficulty();
      });
    }

    const startRaceBtn = $('btn-start-race');
    if (startRaceBtn) {
      startRaceBtn.addEventListener('click', () => {
        playClick();
        const raceDifficulty = global.DashWaveStorage ? global.DashWaveStorage.getRaceDifficulty() : 'easy';
        startMode('race', { raceDifficulty });
      });
    }

    const giftBtn = $('btn-open-gift');
    if (giftBtn) {
      giftBtn.addEventListener('click', () => {
        playClick();
        handleMysteryGift();
      });
    }

    const openSettingsCornerBtn = $('btn-open-settings');
    if (openSettingsCornerBtn) {
      openSettingsCornerBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveSettingsUI) {
          global.DashWaveSettingsUI.open('home');
        }
      });
    }

    const themeBtn = $('btn-theme');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        playClick();
        cycleTheme();
      });
    }

    refresh();
  }

  global.DashWaveHomeUI = {
    init,
    refresh,
    renderLevelSelect,
    applyTheme
  };
})(window);
