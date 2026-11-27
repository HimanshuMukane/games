(function (global) {
  'use strict';

  /**
   * Main Dash Wave application bootstrapper:
   * initializes UI modules, Phaser engine, HUD updates, fail/victory flows,
   * stardust-to-gem conversion, rewarded ads, and keyboard shortcuts.
   */
  const FAIL_KEY_GUARD_MS = 400;

  let activeRunConfig = { mode: 'classic', level: 1, raceDifficulty: 'easy' };
  let runDustConverted = 0;
  let runGemsEarned = 0;
  let doubledThisRun = false;
  let failShownAt = 0;
  let lastFailData = null;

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

  function fireConfetti(options) {
    if (typeof global.confetti === 'function') {
      global.confetti({
        particleCount: 85,
        spread: 76,
        origin: { y: 0.6 },
        ...(options || {})
      });
    }
  }

  function formatOrdinal(rank) {
    const n = Number(rank) || 1;
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return `${n}th`;
  }

  function syncAllUICounters() {
    if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
      global.DashWaveHomeUI.refresh();
    }
    if (global.DashWaveShopUI && typeof global.DashWaveShopUI.syncGems === 'function') {
      global.DashWaveShopUI.syncGems();
    }
  }

  function configureHudForRun(cfg) {
    const modeTag = $('hud-mode-tag');
    const distEl = $('hud-distance');
    const dustEl = $('hud-stardust');
    const progressWrap = $('hud-progress-wrap');
    const progressFill = $('hud-progress-fill');
    const progressLabel = $('hud-progress-label');
    const rankBadge = $('hud-rank-badge');

    if (modeTag) {
      if (cfg.mode === 'classic') {
        const worldId = global.DashWaveCatalog
          ? global.DashWaveCatalog.getLevelConfig(cfg.level).worldId
          : Math.ceil(cfg.level / 3);
        const sub = ((cfg.level - 1) % 3) + 1;
        modeTag.textContent = `CLASSIC ${worldId}-${sub}`;
      } else if (cfg.mode === 'race') {
        modeTag.textContent = `RACE · ${(cfg.raceDifficulty || 'easy').toUpperCase()}`;
      } else {
        modeTag.textContent = 'ENDLESS';
      }
    }

    if (distEl) distEl.textContent = '0 m';
    if (dustEl) {
      dustEl.textContent = '0';
      const dustStat = dustEl.closest('.hud-stat-dust');
      if (dustStat) dustStat.style.display = cfg.mode === 'race' ? 'none' : '';
    }
    if (progressFill) progressFill.style.width = '0%';
    if (progressLabel) progressLabel.textContent = '0%';

    if (progressWrap) {
      progressWrap.style.display = cfg.mode === 'endless' ? 'none' : '';
    }
    if (rankBadge) {
      rankBadge.style.display = cfg.mode === 'race' ? '' : 'none';
      rankBadge.textContent = '1ST';
    }
  }

  function startRun(options) {
    const cfg = {
      mode: options && options.mode ? options.mode : 'classic',
      level: options && options.level ? Number(options.level) : 1,
      raceDifficulty: options && options.raceDifficulty === 'hard' ? 'hard' : 'easy'
    };

    activeRunConfig = cfg;
    runDustConverted = 0;
    runGemsEarned = 0;
    doubledThisRun = false;
    lastFailData = null;

    configureHudForRun(cfg);

    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('playing');
    }
    if (global.DashWaveAudio && typeof global.DashWaveAudio.startMusic === 'function') {
      global.DashWaveAudio.startMusic();
    }
    if (global.DashWaveGame && typeof global.DashWaveGame.startRun === 'function') {
      global.DashWaveGame.startRun(cfg);
    }
  }

  function handleProgress(data) {
    if (!data) return;

    const distEl = $('hud-distance');
    const dustEl = $('hud-stardust');
    const progressFill = $('hud-progress-fill');
    const progressLabel = $('hud-progress-label');
    const rankBadge = $('hud-rank-badge');

    if (distEl) distEl.textContent = `${data.distance} m`;
    if (dustEl) dustEl.textContent = String(data.stardustRun);

    const pct = Math.min(100, Math.max(0, Math.round((data.progress || 0) * 100)));
    if (progressFill) progressFill.style.width = `${pct}%`;
    if (progressLabel) progressLabel.textContent = `${pct}%`;

    if (rankBadge && activeRunConfig.mode === 'race') {
      rankBadge.textContent = formatOrdinal(data.rank).toUpperCase();
    }
  }

  function convertDeltaStardust(totalStardustRun) {
    const delta = Math.max(0, Math.floor(Number(totalStardustRun) || 0) - runDustConverted);
    runDustConverted += delta;

    if (!global.DashWaveStorage || typeof global.DashWaveStorage.convertStardust !== 'function') {
      return { gemsFromDust: 0, remainder: 0, totalPool: 0 };
    }
    return global.DashWaveStorage.convertStardust(delta);
  }

  function updateDoubleButtonState(btn, gemsAvailable) {
    if (!btn) return;
    if (doubledThisRun) {
      btn.disabled = true;
      btn.title = '2X Gems Claimed';
      return;
    }
    if (gemsAvailable <= 0) {
      btn.disabled = true;
      btn.title = 'Watch Ad: 2X Gems';
      return;
    }
    btn.disabled = false;
    btn.title = `Watch Ad: 2X Gems (+${gemsAvailable})`;
  }

  function handleFail(data) {
    lastFailData = data || {};
    failShownAt = global.performance ? global.performance.now() : Date.now();

    const mode = data.mode || activeRunConfig.mode;
    const distance = Math.floor(Number(data.distance) || 0);
    const stardustRun = Math.floor(Number(data.stardustRun) || 0);

    if (mode === 'endless' && global.DashWaveStorage) {
      global.DashWaveStorage.submitEndlessDistance(distance);
    }

    const conversion = convertDeltaStardust(stardustRun);
    runGemsEarned += conversion.gemsFromDust;

    if (global.DashWaveStorage && typeof global.DashWaveStorage.recordRunResult === 'function') {
      global.DashWaveStorage.recordRunResult({
        mode,
        won: false,
        distance,
        stardust: stardustRun,
        gemsEarned: conversion.gemsFromDust,
        nearMisses: Number(data.nearMisses) || 0,
        level: activeRunConfig.level
      });
    }

    const bestDist = global.DashWaveStorage ? global.DashWaveStorage.getBestDistance() : distance;
    const dustBank = global.DashWaveStorage ? global.DashWaveStorage.getStardustBank() : conversion.remainder;

    const failDistEl = $('fail-distance');
    const failBestEl = $('fail-best');
    const failDustEl = $('fail-stardust');
    const failGemsEl = $('fail-gems-earned');
    const failBankEl = $('fail-dust-bank');

    if (failDistEl) failDistEl.textContent = `${distance} m`;
    if (failBestEl) failBestEl.textContent = `${bestDist} m`;
    if (failDustEl) failDustEl.textContent = String(stardustRun);
    if (failGemsEl) failGemsEl.textContent = `+${runGemsEarned}`;
    if (failBankEl) failBankEl.textContent = `${dustBank} / ${global.DashWaveCatalog ? global.DashWaveCatalog.CONVERSION_RATE : 10}`;

    const reviveBtn = $('btn-ad-revive');
    if (reviveBtn) {
      const canRevive = Boolean(data.canRevive);
      reviveBtn.disabled = !canRevive;
      reviveBtn.style.display = canRevive ? '' : 'none';
    }

    updateDoubleButtonState($('btn-ad-double-fail'), runGemsEarned);
    syncAllUICounters();

    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('fail');
    }
  }

  function handleComplete(data) {
    if (!data) return;

    const mode = data.mode || activeRunConfig.mode;
    const stardustRun = Math.floor(Number(data.stardustRun) || 0);
    const bonusGems = Math.floor(Number(data.rewardGems) || 0);

    const conversion = convertDeltaStardust(stardustRun);
    if (bonusGems > 0 && global.DashWaveStorage) {
      global.DashWaveStorage.addGems(bonusGems);
    }
    runGemsEarned += conversion.gemsFromDust + bonusGems;

    if (global.DashWaveStorage && typeof global.DashWaveStorage.recordRunResult === 'function') {
      global.DashWaveStorage.recordRunResult({
        mode,
        won: mode === 'classic' || (mode === 'race' && (Number(data.rank) || 1) === 1),
        rank: Number(data.rank) || 1,
        distance: Math.floor(Number(data.distance) || 0),
        stardust: stardustRun,
        gemsEarned: conversion.gemsFromDust + bonusGems,
        nearMisses: Number(data.nearMisses) || 0,
        level: Number(data.level) || activeRunConfig.level
      });
    }

    const titleEl = $('victory-title');
    const subtitleEl = $('victory-subtitle');
    const dustEl = $('victory-stardust');
    const gemsEl = $('victory-gems-earned');
    const nextBtn = $('btn-victory-next');

    if (mode === 'classic') {
      const levelNum = Number(data.level) || activeRunConfig.level;
      if (global.DashWaveStorage) {
        global.DashWaveStorage.completeClassicLevel(levelNum);
      }

      const maxLevel = global.DashWaveCatalog && global.DashWaveCatalog.CLASSIC_LEVELS
        ? global.DashWaveCatalog.CLASSIC_LEVELS.length
        : 9;
      const hasNext = levelNum < maxLevel;

      if (titleEl) {
        titleEl.textContent = hasNext ? 'VICTORY!' : 'GALAXY CONQUERED!';
      }
      if (subtitleEl) {
        subtitleEl.textContent = hasNext
          ? `Sector ${levelNum} cleared · +${bonusGems} Bonus Gems`
          : `Final sector cleared · +${bonusGems} Bonus Gems`;
      }
      if (nextBtn) {
        nextBtn.title = hasNext ? 'Next Sector' : 'Replay Sector';
      }

      fireConfetti({ particleCount: 100, spread: 80 });
    } else if (mode === 'race') {
      const rank = Number(data.rank) || 1;
      const rankLabel = formatOrdinal(rank);

      if (titleEl) {
        titleEl.textContent = `${rankLabel.toUpperCase()} PLACE!`;
      }
      if (subtitleEl) {
        const diffLabel = (data.raceDifficulty || activeRunConfig.raceDifficulty || 'easy').toUpperCase();
        subtitleEl.textContent = rank <= 3
          ? `${diffLabel} Race podium · +${bonusGems} Bonus Gems`
          : `${diffLabel} Race finished · Better luck next warp!`;
      }
      if (nextBtn) {
        nextBtn.title = 'Race Again';
      }

      if (rank <= 3) {
        fireConfetti({ particleCount: rank === 1 ? 110 : 70, spread: 75 });
      }
    }

    if (dustEl) dustEl.textContent = String(stardustRun);
    if (gemsEl) gemsEl.textContent = `+${runGemsEarned}`;

    updateDoubleButtonState($('btn-ad-double-win'), runGemsEarned);
    syncAllUICounters();

    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('victory');
    }
  }

  function handleDoubleGemsAd(targetBtn, gemsDisplayEl) {
    if (doubledThisRun || runGemsEarned <= 0) return;
    if (!global.DashWaveAds || typeof global.DashWaveAds.watchRewardedAd !== 'function') return;

    const bonus = runGemsEarned;
    global.DashWaveAds.watchRewardedAd({
      title: 'Double Gem Multiplier',
      subtitle: 'Watch sponsor transmission to double run Gems',
      rewardLabel: `+${bonus} Gems`,
      onComplete: () => {
        if (doubledThisRun) return;
        doubledThisRun = true;
        if (global.DashWaveStorage) {
          global.DashWaveStorage.addGems(bonus);
        }
        runGemsEarned += bonus;
        playUnlock();
        fireConfetti({ particleCount: 75, spread: 70 });

        if (gemsDisplayEl) {
          gemsDisplayEl.textContent = `+${runGemsEarned}`;
        }
        updateDoubleButtonState(targetBtn, runGemsEarned);
        syncAllUICounters();

        if (global.DashWaveScreens) {
          global.DashWaveScreens.showToast(`2X Gems! +${bonus} bonus Gems added.`);
        }
      }
    });
  }

  function pauseGame() {
    if (!global.DashWaveScreens || global.DashWaveScreens.getCurrent() !== 'playing') return;
    if (global.DashWaveGame && typeof global.DashWaveGame.pauseRun === 'function') {
      global.DashWaveGame.pauseRun();
    }
    global.DashWaveScreens.openModal('pause', 'playing');
  }

  function resumeGame() {
    if (!global.DashWaveScreens || global.DashWaveScreens.getCurrent() !== 'pause') return;
    global.DashWaveScreens.closeModal();
    if (global.DashWaveGame && typeof global.DashWaveGame.resumeRun === 'function') {
      global.DashWaveGame.resumeRun();
    }
  }

  function restartGame() {
    startRun(activeRunConfig);
  }

  function returnToHome() {
    if (global.DashWaveGame && typeof global.DashWaveGame.goHome === 'function') {
      global.DashWaveGame.goHome();
    }
    if (global.DashWaveStorage && global.DashWaveCatalog && global.DashWaveGame) {
      const levelCfg = global.DashWaveCatalog.getLevelConfig(global.DashWaveStorage.getSelectedLevel());
      if (typeof global.DashWaveGame.previewWorld === 'function') {
        global.DashWaveGame.previewWorld(levelCfg.worldId);
      }
    }
    syncAllUICounters();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('home');
    }
  }

  function bindControls() {
    // Home screen navigation buttons
    const openShopBtn = $('btn-open-shop');
    if (openShopBtn) {
      openShopBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveShopUI) {
          global.DashWaveShopUI.openShop('home');
        }
      });
    }

    const openSettingsBtn = $('btn-open-settings');
    if (openSettingsBtn) {
      openSettingsBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveSettingsUI) {
          global.DashWaveSettingsUI.open('home');
        }
      });
    }

    const openProfileBtn = $('btn-open-profile');
    if (openProfileBtn) {
      openProfileBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveMetaUI) global.DashWaveMetaUI.openProfile('home');
      });
    }

    const openQuestsBtn = $('btn-open-quests');
    if (openQuestsBtn) {
      openQuestsBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveMetaUI) global.DashWaveMetaUI.openQuests('home');
      });
    }

    const openAchievementsBtn = $('btn-open-achievements');
    if (openAchievementsBtn) {
      openAchievementsBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveMetaUI) global.DashWaveMetaUI.openAchievements('home');
      });
    }

    const openStatsBtn = $('btn-open-stats');
    if (openStatsBtn) {
      openStatsBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveMetaUI) global.DashWaveMetaUI.openStats('home');
      });
    }

    // HUD & Pause buttons
    const pauseBtn = $('btn-pause');
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        playClick();
        pauseGame();
      });
    }

    const resumeBtn = $('btn-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        playClick();
        resumeGame();
      });
    }

    const restartBtn = $('btn-restart');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }

    const pauseSettingsBtn = $('btn-pause-settings');
    if (pauseSettingsBtn) {
      pauseSettingsBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveSettingsUI) {
          global.DashWaveSettingsUI.open('pause');
        }
      });
    }

    const pauseHomeBtn = $('btn-pause-home');
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    // Fail screen buttons
    const reviveBtn = $('btn-ad-revive');
    if (reviveBtn) {
      reviveBtn.addEventListener('click', () => {
        if (!lastFailData || !lastFailData.canRevive) return;
        playClick();
        if (!global.DashWaveAds || typeof global.DashWaveAds.watchRewardedAd !== 'function') return;

        global.DashWaveAds.watchRewardedAd({
          title: 'Emergency Warp Shield',
          subtitle: 'Watch transmission to revive with temporary shield',
          rewardLabel: 'Revive + 1.5s Shield',
          onComplete: () => {
            if (global.DashWaveScreens) {
              global.DashWaveScreens.show('playing');
            }
            if (global.DashWaveGame && typeof global.DashWaveGame.reviveRun === 'function') {
              global.DashWaveGame.reviveRun();
            }
          }
        });
      });
    }

    const doubleFailBtn = $('btn-ad-double-fail');
    if (doubleFailBtn) {
      doubleFailBtn.addEventListener('click', () => {
        playClick();
        handleDoubleGemsAd(doubleFailBtn, $('fail-gems-earned'));
      });
    }

    const failRetryBtn = $('btn-fail-retry');
    if (failRetryBtn) {
      failRetryBtn.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }

    const failShopBtn = $('btn-fail-shop');
    if (failShopBtn) {
      failShopBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveShopUI) {
          global.DashWaveShopUI.openShop('fail');
        }
      });
    }

    const failHomeBtn = $('btn-fail-home');
    if (failHomeBtn) {
      failHomeBtn.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    // Victory screen buttons
    const doubleWinBtn = $('btn-ad-double-win');
    if (doubleWinBtn) {
      doubleWinBtn.addEventListener('click', () => {
        playClick();
        handleDoubleGemsAd(doubleWinBtn, $('victory-gems-earned'));
      });
    }

    const victoryHomeBtn = $('btn-victory-home');
    if (victoryHomeBtn) {
      victoryHomeBtn.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    const victoryNextBtn = $('btn-victory-next');
    if (victoryNextBtn) {
      victoryNextBtn.addEventListener('click', () => {
        playClick();
        if (activeRunConfig.mode === 'classic') {
          const maxLevel = global.DashWaveCatalog && global.DashWaveCatalog.CLASSIC_LEVELS
            ? global.DashWaveCatalog.CLASSIC_LEVELS.length
            : 9;
          const nextLevel = activeRunConfig.level < maxLevel
            ? activeRunConfig.level + 1
            : activeRunConfig.level;
          if (global.DashWaveStorage) {
            global.DashWaveStorage.setSelectedLevel(nextLevel);
          }
          startRun({ mode: 'classic', level: nextLevel });
        } else {
          startRun(activeRunConfig);
        }
      });
    }
  }

  function bindKeyboardShortcuts() {
    global.addEventListener('keydown', (ev) => {
      const adOverlay = $('screen-ad');
      if (adOverlay && adOverlay.classList.contains('active')) {
        return;
      }

      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (ev.key === 'Escape' && global.DashWaveScreens) {
          global.DashWaveScreens.closeModal();
        }
        return;
      }

      const current = global.DashWaveScreens ? global.DashWaveScreens.getCurrent() : 'home';

      if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
        if (current === 'playing') {
          ev.preventDefault();
          pauseGame();
          return;
        }
        if (current === 'pause') {
          ev.preventDefault();
          resumeGame();
          return;
        }
        if (ev.key === 'Escape' && current !== 'home' && current !== 'fail' && current !== 'victory') {
          ev.preventDefault();
          if (global.DashWaveScreens) {
            global.DashWaveScreens.closeModal();
          }
          return;
        }
      }

      if ((ev.key === ' ' || ev.code === 'Space' || ev.key === 'Enter') && current === 'fail') {
        ev.preventDefault();
        const now = global.performance ? global.performance.now() : Date.now();
        if (now - failShownAt >= FAIL_KEY_GUARD_MS) {
          restartGame();
        }
      }
    });
  }

  function bootstrap() {
    if (global.DashWaveSettingsUI) global.DashWaveSettingsUI.init();
    if (global.DashWaveShopUI) global.DashWaveShopUI.init();
    if (global.DashWaveMetaUI) global.DashWaveMetaUI.init();
    if (global.DashWaveHomeUI) global.DashWaveHomeUI.init();

    bindControls();
    bindKeyboardShortcuts();

    if (global.DashWaveScreens) {
      global.DashWaveScreens.show('home');
    }

    if (global.DashWaveGame && typeof global.DashWaveGame.init === 'function') {
      global.DashWaveGame.init({
        onReady: () => {
          if (global.DashWaveStorage && global.DashWaveCatalog) {
            const levelCfg = global.DashWaveCatalog.getLevelConfig(global.DashWaveStorage.getSelectedLevel());
            if (typeof global.DashWaveGame.previewWorld === 'function') {
              global.DashWaveGame.previewWorld(levelCfg.worldId);
            }
          }
          if (typeof global.DashWaveGame.applySettings === 'function') {
            global.DashWaveGame.applySettings();
          }
        },
        onProgress: handleProgress,
        onFail: handleFail,
        onComplete: handleComplete
      });
    }
  }

  global.DashWaveApp = {
    startRun,
    pauseGame,
    resumeGame,
    restartGame,
    returnToHome
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
