(function (global) {
  'use strict';

  /**
   * Game modes and exact level progression parameters for Chain Reaction.
   */
  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC',
      badge: 'OPEN GRIDS',
      keyHint: '1',
      description: 'Open reactor grids across escalating levels. Obstacles enter from Level 3.',
      rulesSummary: '8 Base Moves · Obstacles From Lvl 3',
      arcadeVariant: false
    },
    chambers: {
      id: 'chambers',
      name: 'REACTOR CHAMBERS',
      badge: 'ARCADE+ VARIANT',
      keyHint: '2',
      description: 'Every chamber starts with blocked cells. One fewer move and extra primed orbs reward smart chain placement.',
      rulesSummary: '7 Base Moves · Blocked Chambers · Extra Primed Orbs',
      arcadeVariant: true
    }
  };

  const MODE_ORDER = ['classic', 'chambers'];

  const DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  const TIMING = {
    WAVE_FLASH_MS: 190,
    WAVE_GAP_MS: 70,
    MAX_WAVES: 250,
    MOVES_BONUS_MULTIPLIER: 50,
    SCORE_PER_WAVE_CELL: 10
  };

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  function getLevelConfig(modeId, level) {
    const l = Math.max(1, Math.floor(Number(level) || 1));
    const isChambers = modeId === 'chambers';

    return {
      level: l,
      size: Math.min(6 + Math.floor((l - 1) / 2), 9),
      moves: Math.max(4, (isChambers ? 7 : 8) - Math.floor((l - 1) / 3)),
      target: 220 + 160 * (l - 1),
      density: Math.min((isChambers ? 0.46 : 0.30) + 0.045 * l, isChambers ? 0.65 : 0.62),
      hotBias: Math.min(0.42 + 0.05 * l, 0.75),
      blocked: isChambers
        ? Math.min(3 + Math.floor(l / 3), 8)
        : (l >= 3 ? Math.min(2 + Math.floor(l / 3), 7) : 0)
    };
  }

  global.ChainModes = {
    MODES,
    MODE_ORDER,
    DIRS,
    TIMING,
    getModeConfig,
    getLevelConfig
  };
})(window);
