(function (global) {
  'use strict';

  /**
   * Local persistence for per-mode high scores, selected mode, and audio mute state.
   */
  const UI_STATE_KEY = 'pacman_lite_ui_v1';
  const SFX_LEGACY_KEY = 'aaa_sfx';

  function getModeConfig(modeId) {
    if (global.PacmanModes && typeof global.PacmanModes.getMode === 'function') {
      return global.PacmanModes.getMode(modeId);
    }
    return {
      id: modeId === 'plus' ? 'plus' : 'classic',
      highScoreKey: modeId === 'plus' ? 'pacman-lite-high_plus' : 'pacman-lite-high'
    };
  }

  function safeRead(key) {
    try {
      return global.localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, String(value));
    } catch (_err) {
      // Ignore storage quota or private-mode errors.
    }
  }

  function readUiState() {
    try {
      const raw = safeRead(UI_STATE_KEY);
      if (!raw) return { selectedMode: 'classic' };
      const parsed = JSON.parse(raw);
      return {
        selectedMode: parsed && parsed.selectedMode === 'plus' ? 'plus' : 'classic'
      };
    } catch (_err) {
      return { selectedMode: 'classic' };
    }
  }

  function writeUiState(next) {
    safeWrite(UI_STATE_KEY, JSON.stringify(next));
  }

  function getHighScore(modeId) {
    const cfg = getModeConfig(modeId);
    const val = parseInt(safeRead(cfg.highScoreKey) || '0', 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }

  function submitScore(modeId, score) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const current = getHighScore(modeId);
    if (cleanScore > current) {
      const cfg = getModeConfig(modeId);
      safeWrite(cfg.highScoreKey, String(cleanScore));
      return { highScore: cleanScore, isNewHigh: true };
    }
    return { highScore: current, isNewHigh: false };
  }

  function isMuted() {
    return safeRead(SFX_LEGACY_KEY) === '0';
  }

  function setMuted(muted) {
    safeWrite(SFX_LEGACY_KEY, muted ? '0' : '1');
    return Boolean(muted);
  }

  function toggleMuted() {
    return setMuted(!isMuted());
  }

  function getSelectedMode() {
    return readUiState().selectedMode;
  }

  function setSelectedMode(modeId) {
    const selectedMode = modeId === 'plus' ? 'plus' : 'classic';
    writeUiState({ selectedMode });
    return selectedMode;
  }

  global.PacmanStorage = {
    getHighScore,
    submitScore,
    isMuted,
    setMuted,
    toggleMuted,
    getSelectedMode,
    setSelectedMode
  };
})(window);
