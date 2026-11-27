(function (global) {
  'use strict';

  const BOARD_SIZE = 4;
  const SETTLE_MS = 125;
  const DEAD_REMOVE_MS = 115;
  const SWIPE_THRESHOLD_PX = 24;
  const DAILY_MAX_MOVES = 120;
  const MODE_ORDER = ['classic', 'daily', 'practice'];
  const PRACTICE_UNDO_OPTIONS = ['3', 'unlimited'];

  const MODES = {
    classic: {
      id: 'classic',
      label: 'CLASSIC',
      badge: 'STANDARD 4×4',
      targetTile: 2048,
      allowKeepGoing: true,
      seeded: false,
      maxMoves: null,
      undoEnabled: false,
      saveToRanked: true
    },
    daily: {
      id: 'daily',
      label: 'DAILY SPRINT',
      badge: 'DAILY SEED',
      targetTile: 1024,
      allowKeepGoing: false,
      seeded: true,
      maxMoves: DAILY_MAX_MOVES,
      undoEnabled: false,
      saveToRanked: true
    },
    practice: {
      id: 'practice',
      label: 'PRACTICE',
      badge: 'UNDO SANDBOX',
      targetTile: 2048,
      allowKeepGoing: true,
      seeded: false,
      maxMoves: null,
      undoEnabled: true,
      saveToRanked: false
    }
  };

  const TILE_COLORS = {
    2:    { bg: 'linear-gradient(145deg,#4a5568,#3a4456)', fg: '#e8edf5', glow: 'none' },
    4:    { bg: 'linear-gradient(145deg,#6a5f8f,#544a78)', fg: '#efe9ff', glow: 'none' },
    8:    { bg: 'linear-gradient(145deg,#8f6ab8,#755a9e)', fg: '#ffffff', glow: '0 0 14px rgba(160,120,220,.4)' },
    16:   { bg: 'linear-gradient(145deg,#b05ab8,#8f46a0)', fg: '#ffffff', glow: '0 0 16px rgba(200,110,220,.45)' },
    32:   { bg: 'linear-gradient(145deg,#e05a8a,#c04370)', fg: '#ffffff', glow: '0 0 18px rgba(240,110,160,.5)' },
    64:   { bg: 'linear-gradient(145deg,#f06a5a,#d04a3c)', fg: '#ffffff', glow: '0 0 20px rgba(255,120,100,.55)' },
    128:  { bg: 'linear-gradient(145deg,#f0904a,#d07030)', fg: '#ffffff', glow: '0 0 22px rgba(255,160,90,.6)' },
    256:  { bg: 'linear-gradient(145deg,#f0b040,#d89020)', fg: '#ffffff', glow: '0 0 24px rgba(255,190,80,.65)' },
    512:  { bg: 'linear-gradient(145deg,#ffd050,#e8aa20)', fg: '#3a2800', glow: '0 0 26px rgba(255,210,90,.7)' },
    1024: { bg: 'linear-gradient(145deg,#ffe070,#f0c030)', fg: '#3a2800', glow: '0 0 30px rgba(255,225,120,.8)' },
    2048: { bg: 'linear-gradient(145deg,#fff090,#ffd850)', fg: '#3a2800', glow: '0 0 36px rgba(255,240,150,.9)' }
  };

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  function getTileStyle(value) {
    if (TILE_COLORS[value]) return TILE_COLORS[value];
    return {
      bg: 'linear-gradient(145deg,#ffffff,#ffe8a0)',
      fg: '#3a2800',
      glow: '0 0 40px rgba(255,245,180,.95)'
    };
  }

  function getUtcDateString() {
    return new Date().toISOString().slice(0, 10);
  }

  function getDailySeed(dayStr) {
    const clean = String(dayStr || getUtcDateString()).replace(/-/g, '');
    return Number(clean) >>> 0;
  }

  global.Game2048Config = {
    BOARD_SIZE,
    SETTLE_MS,
    DEAD_REMOVE_MS,
    SWIPE_THRESHOLD_PX,
    DAILY_MAX_MOVES,
    MODE_ORDER,
    PRACTICE_UNDO_OPTIONS,
    MODES,
    TILE_COLORS,
    getModeConfig,
    getTileStyle,
    getUtcDateString,
    getDailySeed
  };
})(window);
