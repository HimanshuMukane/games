(function (global) {
  'use strict';

  /**
   * Core constants and playable mode definitions for Math Blocks.
   */
  const ROWS = 6;
  const COLS = 6;
  const RUN_DURATION_SEC = 90;
  const HINT_CHARGES = 2;

  const TILE_COLORS = [
    '',
    '#f87171', // 1 - Coral Red
    '#fb923c', // 2 - Tangerine
    '#fde047', // 3 - Solar Yellow
    '#4ade80', // 4 - Emerald
    '#2dd4bf', // 5 - Neon Teal
    '#60a5fa', // 6 - Sky Blue
    '#818cf8', // 7 - Indigo
    '#c084fc', // 8 - Violet
    '#f472b6'  // 9 - Magenta Pink
  ];

  const MODE_ORDER = ['classic', 'plus'];

  const MODES = {
    classic: {
      id: 'classic',
      key: '1',
      name: 'CLASSIC (2+ CHAIN)',
      shortName: 'CLASSIC 2+',
      badge: 'STANDARD · 90S',
      minChain: 2,
      durationSec: RUN_DURATION_SEC,
      accent: '#2dd4bf',
      description: 'Connect 2 or more touching blocks to match the target sum. Longer chains pay more!'
    },
    plus: {
      id: 'plus',
      key: '2',
      name: 'CHAIN 3+',
      shortName: 'CHAIN 3+',
      badge: 'ARCADE+ · 90S',
      minChain: 3,
      durationSec: RUN_DURATION_SEC,
      accent: '#38bdf8',
      description: 'Exact 3+ chain challenge! Plan deeper paths across the 6×6 grid for bigger clears.'
    }
  };

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  global.MathBlocksConfig = {
    ROWS,
    COLS,
    RUN_DURATION_SEC,
    HINT_CHARGES,
    TILE_COLORS,
    MODE_ORDER,
    MODES,
    getModeConfig
  };
})(window);
