(function (global) {
  'use strict';

  /**
   * Game mode definitions, grid size options, and shared formatting helpers.
   */
  const GRID_SIZES = [3, 4, 5];
  const DEFAULT_SIZE = 4;
  const DEFAULT_MODE = 'classic';

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC SLIDE',
      shortLabel: 'CLASSIC',
      allowLineSlide: true,
      allowHints: true,
      scrambleType: 'parity',
      hintText: 'ARROWS / WASD TO SLIDE · CLICK OR DRAG MOVABLE TILES TOWARD GAP · H HINT · R SHUFFLE · P PAUSE'
    },
    single: {
      id: 'single',
      name: 'SINGLE-STEP SLIDE',
      shortLabel: 'SINGLE-STEP',
      allowLineSlide: false,
      allowHints: false,
      scrambleType: 'walk',
      hintText: 'ADJACENT TILES ONLY · ARROWS / WASD OR CLICK / DRAG TOWARD GAP · R SHUFFLE · P PAUSE'
    }
  };

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES[DEFAULT_MODE];
  }

  function isValidSize(size) {
    return GRID_SIZES.includes(Number(size));
  }

  function normalizeSize(size) {
    const n = Number(size);
    return isValidSize(n) ? n : DEFAULT_SIZE;
  }

  function normalizeMode(modeId) {
    return Object.prototype.hasOwnProperty.call(MODES, modeId) ? modeId : DEFAULT_MODE;
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function formatBest(record) {
    if (!record || typeof record.m !== 'number' || typeof record.t !== 'number') {
      return '—';
    }
    return `${record.m} / ${formatTime(record.t)}`;
  }

  global.SlidingPuzzleConfig = {
    GRID_SIZES,
    DEFAULT_SIZE,
    DEFAULT_MODE,
    MODES,
    getModeConfig,
    isValidSize,
    normalizeSize,
    normalizeMode,
    formatTime,
    formatBest
  };
})(window);
