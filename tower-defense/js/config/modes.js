(function (global) {
  'use strict';

  const CONSTANTS = {
    W: 960,
    H: 640,
    T: 40,
    COLS: 24,
    ROWS: 16,
    PREP_TIME: 12,
    MAX_WAVE: 20,
    START_GOLD: 180,
    START_LIVES: 20
  };

  const WAYPOINTS = [
    [-1, 2], [3, 2], [3, 7], [8, 7], [8, 2], [13, 2],
    [13, 11], [18, 11], [18, 4], [21, 4], [21, 13], [23, 13]
  ];

  const TOWER_ORDER = ['arrow', 'cannon', 'frost'];

  const TOWERS = {
    arrow: {
      name: 'Archer',
      cost: 50,
      dmg: 10,
      cd: 0.45,
      range: 118,
      proj: 'arrow',
      pspd: 620,
      color: '#7fd1ff',
      desc: 'Fast single target',
      hotkey: '1'
    },
    cannon: {
      name: 'Mortar',
      cost: 95,
      dmg: 28,
      cd: 1.55,
      range: 136,
      splash: 52,
      proj: 'shell',
      pspd: 360,
      color: '#ffcf6b',
      desc: 'Splash damage',
      hotkey: '2'
    },
    frost: {
      name: 'Frost',
      cost: 75,
      dmg: 5,
      cd: 0.8,
      range: 108,
      slow: 0.45,
      slowDur: 1.5,
      proj: 'shard',
      pspd: 480,
      color: '#9be8ff',
      desc: 'Slows enemies',
      hotkey: '3'
    }
  };

  const ENEMIES = {
    grunt: { hp: 44, speed: 86, gold: 8, r: 11, leak: 1, score: 10, color: '#68d97e', light: '#b6f5c2', ring: '#2f7a45' },
    runner: { hp: 30, speed: 150, gold: 7, r: 9, leak: 1, score: 12, color: '#63cdf7', light: '#c2f0ff', ring: '#2a6f92' },
    tank: { hp: 210, speed: 62, gold: 20, r: 14, leak: 2, score: 30, color: '#f7a95c', light: '#ffd9ae', ring: '#8d5322' },
    boss: { hp: 1800, speed: 54, gold: 120, r: 19, leak: 6, score: 200, color: '#ff6f93', light: '#ffc2d2', ring: '#8e2f4b' }
  };

  const WAVES = [
    [{ t: 'grunt', n: 6, gap: 0.9 }],
    [{ t: 'grunt', n: 9, gap: 0.75 }],
    [{ t: 'runner', n: 7, gap: 0.55 }],
    [{ t: 'grunt', n: 8, gap: 0.7 }, { t: 'runner', n: 5, gap: 0.5, at: 5 }],
    [{ t: 'tank', n: 2, gap: 2.4 }, { t: 'grunt', n: 7, gap: 0.7, at: 1.5 }],
    [{ t: 'runner', n: 12, gap: 0.42 }],
    [{ t: 'tank', n: 3, gap: 2.0 }, { t: 'runner', n: 7, gap: 0.5, at: 3 }],
    [{ t: 'grunt', n: 16, gap: 0.45 }],
    [{ t: 'tank', n: 4, gap: 1.8 }, { t: 'grunt', n: 9, gap: 0.6, at: 2 }],
    [{ t: 'runner', n: 16, gap: 0.34 }, { t: 'tank', n: 2, gap: 2, at: 4 }],
    [{ t: 'grunt', n: 18, gap: 0.4 }, { t: 'runner', n: 8, gap: 0.4, at: 6 }],
    [{ t: 'tank', n: 5, gap: 1.6 }, { t: 'runner', n: 10, gap: 0.42, at: 3 }],
    [{ t: 'runner', n: 20, gap: 0.3 }, { t: 'grunt', n: 10, gap: 0.5, at: 4 }],
    [{ t: 'tank', n: 6, gap: 1.5 }, { t: 'grunt', n: 14, gap: 0.4, at: 2 }],
    [{ t: 'runner', n: 24, gap: 0.26 }, { t: 'tank', n: 3, gap: 1.8, at: 5 }],
    [{ t: 'tank', n: 7, gap: 1.4 }, { t: 'runner', n: 14, gap: 0.35, at: 3 }],
    [{ t: 'grunt', n: 26, gap: 0.3 }, { t: 'tank', n: 4, gap: 1.6, at: 4 }],
    [{ t: 'runner', n: 30, gap: 0.22 }, { t: 'tank', n: 5, gap: 1.5, at: 4 }],
    [{ t: 'tank', n: 10, gap: 1.2 }, { t: 'runner', n: 20, gap: 0.3, at: 3 }],
    [{ t: 'boss', n: 1, gap: 1 }, { t: 'tank', n: 6, gap: 1.5, at: 3 }, { t: 'runner', n: 18, gap: 0.3, at: 6 }]
  ];

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC DEFENSE',
      shortLabel: 'CLASSIC',
      badge: 'STANDARD · 20 WAVES',
      siegeWaves: false
    },
    siege: {
      id: 'siege',
      name: 'SIEGE MODE',
      shortLabel: 'SIEGE',
      badge: 'SIEGE · REINFORCED',
      siegeWaves: true
    }
  };

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  global.TowerDefenseConfig = {
    CONSTANTS,
    WAYPOINTS,
    TOWER_ORDER,
    TOWERS,
    ENEMIES,
    WAVES,
    MODES,
    MODE_LIST: ['classic', 'siege'],
    getModeConfig
  };
})(window);
