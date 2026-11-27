(function (global) {
  'use strict';

  /**
   * Game constants & mode definitions for Bubble Shooter.
   */
  const GAME_CONFIG = {
    W: 480,
    H: 640,
    R: 20,
    SPEED: 14,
    START_ROWS: 7,
    DROP_EVERY: 5,
    SX: 240,
    SY: 594,
    NEXT_X: 314,
    NEXT_Y: 594,
    DANGER: 540,
    PALETTE: ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'],
    PALETTE_NAMES: ['Red', 'Gold', 'Emerald', 'Blue', 'Violet']
  };

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC',
      kicker: 'STANDARD ARCADE',
      badge: 'ORIGINAL',
      keyNum: '1',
      description: 'Precision hex-grid shooting. Match 3+ bubbles to pop clusters and detach floating chains.',
      hudControlHint: 'SPACE / ENTER / ↑ / CLICK: FIRE',
      art: 'assets/ui/mode-classic.svg'
    },
    swap: {
      id: 'swap',
      name: 'POCKET SWAP',
      kicker: 'ARCADE+ VARIANT',
      badge: 'SWAP +1',
      keyNum: '2',
      description: 'Swap your current and next bubble once per shot to set up clutch ricochets and combos.',
      hudControlHint: 'SPACE / R-CLICK / WHEEL: SWAP · ENTER / ↑ / CLICK: FIRE',
      art: 'assets/ui/mode-swap.svg'
    }
  };

  const MODE_ORDER = ['classic', 'swap'];

  function getMode(id) {
    return MODES[id] || MODES.classic;
  }

  global.BubbleModes = {
    GAME_CONFIG,
    MODES,
    MODE_ORDER,
    getMode
  };
})(window);
