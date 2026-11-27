(function (global) {
  'use strict';

  /**
   * Game constants, mode definitions, musical scale, and keyboard lane bindings.
   */
  const LANES = 4;
  const LANE_LABELS = ['D', 'F', 'J', 'K'];
  const LANE_ALT_LABELS = ['1 / ←', '2 / ↓', '3 / ↑', '4 / →'];

  const PENTATONIC_SCALE = [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0
  ];

  const KEY_TO_LANE = {
    d: 0,
    '1': 0,
    arrowleft: 0,
    f: 1,
    '2': 1,
    arrowdown: 1,
    j: 2,
    '3': 2,
    arrowup: 2,
    k: 3,
    '4': 3,
    arrowright: 3
  };

  const CODE_TO_LANE = {
    KeyD: 0,
    Digit1: 0,
    Numpad1: 0,
    ArrowLeft: 0,
    KeyF: 1,
    Digit2: 1,
    Numpad2: 1,
    ArrowDown: 1,
    KeyJ: 2,
    Digit3: 2,
    Numpad3: 2,
    ArrowUp: 2,
    KeyK: 3,
    Digit4: 3,
    Numpad4: 3,
    ArrowRight: 3
  };

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC',
      badge: 'STANDARD',
      tagline: 'Pure Accelerating Tempo',
      description: 'Hit every glowing solid tile before it reaches the bottom. Speed builds with every note.',
      hasRestNotes: false,
      restChance: 0,
      restMinScore: 0
    },
    offbeat: {
      id: 'offbeat',
      name: 'OFFBEAT',
      badge: 'ARCADE+',
      tagline: 'Syncopated Rest Decoys',
      description: 'Outlined REST decoys appear in the chart. Let rests pass untouched and hit only solid tiles!',
      hasRestNotes: true,
      restChance: 0.2,
      restMinScore: 2
    }
  };

  const MODE_ORDER = ['classic', 'offbeat'];

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  function resolveLaneFromEvent(ev) {
    if (!ev) return -1;
    const key = typeof ev.key === 'string' ? ev.key.toLowerCase() : '';
    if (Object.prototype.hasOwnProperty.call(KEY_TO_LANE, key)) {
      return KEY_TO_LANE[key];
    }
    if (typeof ev.code === 'string' && Object.prototype.hasOwnProperty.call(CODE_TO_LANE, ev.code)) {
      return CODE_TO_LANE[ev.code];
    }
    return -1;
  }

  global.PianoModes = {
    LANES,
    LANE_LABELS,
    LANE_ALT_LABELS,
    PENTATONIC_SCALE,
    MODES,
    MODE_ORDER,
    getModeConfig,
    resolveLaneFromEvent
  };
})(window);
