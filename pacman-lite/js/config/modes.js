(function (global) {
  'use strict';

  /**
   * Pac-Man Lite — Maze Definition, Speed Constants & Arcade Mode Configs.
   */
  const MAZE = [
    '#####################',
    '#.........#.........#',
    '#.###.###.#.###.###.#',
    '#o###.###.#.###.###o#',
    '#...................#',
    '#.###.#.#####.#.###.#',
    '#.....#...#...#.....#',
    '#####.###.#.###.#####',
    '#...................#',
    '#......###-###......#',
    '#.####.#     #.####.#',
    '#....#.#  G  #.#....#',
    '#......#######......#',
    '#####.###.#.###.#####',
    '#.....#...#...#.....#',
    '#.###.#.#####.#.###.#',
    '#o........P.........#',
    '###.###.#.###.#.###.#',
    '#.....#.#...#.#.....#',
    '#.#####.#####.#####.#',
    '#...................#',
    '#####################'
  ];

  const ROWS = MAZE.length;
  const COLS = MAZE[0].length;
  const CELL = 26;
  const LOGICAL_WIDTH = COLS * CELL;
  const LOGICAL_HEIGHT = ROWS * CELL;
  const HOUSE = { col: 10, row: 11 };

  const SPEEDS = {
    PAC_BASE: 7.4,
    PAC_PER_LEVEL: 0.35,
    PAC_MAX: 9.8,
    GHOST_BASE: 6.15,
    GHOST_PER_LEVEL: 0.4,
    GHOST_FRIGHT: 4.1,
    GHOST_EATEN: 13,
    FRIGHT_BASE: 6.5,
    FRIGHT_PER_LEVEL: 0.4
  };

  const MODES = {
    classic: {
      id: 'classic',
      label: 'CLASSIC',
      badge: 'ARCADE',
      subtitle: 'Original Maze Rules',
      description: 'Eat every dot, outsmart the ghost, and grab power pellets to strike back.',
      lives: 3,
      ghostSpeedBonus: 0,
      ghostMaxRatio: 0.97,
      frightPenalty: 0,
      frightMin: 3.0,
      highScoreKey: 'pacman-lite-high',
      specs: ['3 Lives', 'Standard Ghost', '6.5s Power'],
      art: 'assets/ui/mode-classic.svg'
    },
    plus: {
      id: 'plus',
      label: 'CHASER RUSH',
      badge: 'ARCADE+',
      subtitle: 'Relentless Pursuit',
      description: 'Only two lives, shorter power windows, and a ghost closing in near player speed.',
      lives: 2,
      ghostSpeedBonus: 0.55,
      ghostMaxRatio: 0.995,
      frightPenalty: 2.4,
      frightMin: 2.4,
      highScoreKey: 'pacman-lite-high_plus',
      specs: ['2 Lives', 'Faster Chaser', '4.1s Power'],
      art: 'assets/ui/mode-rush.svg'
    }
  };

  const MODE_ORDER = ['classic', 'plus'];

  function getMode(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  global.PacmanModes = {
    MAZE,
    ROWS,
    COLS,
    CELL,
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT,
    HOUSE,
    SPEEDS,
    MODES,
    MODE_ORDER,
    getMode
  };
})(window);
