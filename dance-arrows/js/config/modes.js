(function (global) {
  'use strict';

  /**
   * Dance Arrows configuration, charts, song structure, judgment windows, and key presets.
   */
  const BPM = 140;
  const BEAT = 60 / BPM;
  const BAR = BEAT * 4;
  const SONG_BARS = 27;
  const SONG_LEN = SONG_BARS * BAR;
  const APPROACH = 1.25;
  const LEAD = 1.5;

  const COLORS = ['#ff5d8f', '#29c7ff', '#7cffb2', '#ffd166'];
  const LANE_ARROWS = ['\u2190', '\u2193', '\u2191', '\u2192'];
  const JCOL = {
    perfect: '#7cffb2',
    great: '#29c7ff',
    good: '#ffd166',
    miss: '#ff5d8f',
    broken: '#ff5d8f'
  };
  const VAL = { perfect: 300, great: 200, good: 100 };
  const WT = { perfect: 1, great: 0.7, good: 0.35 };
  const EN = { perfect: 1.1, great: 0.8, good: 0.4 };

  const KEY_PRESETS = {
    dfjk: {
      id: 'dfjk',
      label: 'ARROWS + DFJK',
      shortLabel: 'DFJK',
      keys: {
        ArrowLeft: 0,
        ArrowDown: 1,
        ArrowUp: 2,
        ArrowRight: 3,
        KeyD: 0,
        KeyF: 1,
        KeyJ: 2,
        KeyK: 3
      },
      padLabels: ['\u2190 / D', '\u2193 / F', '\u2191 / J', '\u2192 / K']
    },
    wasd: {
      id: 'wasd',
      label: 'ARROWS + WASD',
      shortLabel: 'WASD',
      keys: {
        ArrowLeft: 0,
        ArrowDown: 1,
        ArrowUp: 2,
        ArrowRight: 3,
        KeyA: 0,
        KeyS: 1,
        KeyW: 2,
        KeyD: 3
      },
      padLabels: ['\u2190 / A', '\u2193 / S', '\u2191 / W', '\u2192 / D']
    }
  };

  /* Single merged input map: arrows, D/F/J/K and WASD all hit lanes at once.
     D is shared by DFJK (lane 0) and WASD (lane 3); it resolves to lane 0. */
  KEY_PRESETS.all = {
    id: 'all',
    label: 'ARROWS + DFJK + WASD',
    shortLabel: 'ALL',
    keys: {
      ArrowLeft: 0,
      ArrowDown: 1,
      ArrowUp: 2,
      ArrowRight: 3,
      KeyD: 0,
      KeyF: 1,
      KeyJ: 2,
      KeyK: 3,
      KeyA: 0,
      KeyS: 1,
      KeyW: 2
    },
    padLabels: ['← / D / A', '↓ / F / S', '↑ / J / W', '→ / K']
  };

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC',
      badge: 'STANDARD',
      mirror: false,
      desc: 'Standard 4-lane synth step charts · Classic timing windows',
      win: { perfect: 0.055, great: 0.11, good: 0.165, miss: 0.2 }
    },
    mirror: {
      id: 'mirror',
      name: 'MIRROR STEPS',
      badge: 'ARCADE +',
      mirror: true,
      desc: 'Mirrored left-to-right patterns · Tighter timing windows',
      win: { perfect: 0.038, great: 0.085, good: 0.133, miss: 0.18 }
    }
  };

  /* [step16, lane, holdBeats] - lanes: 0 left, 1 down, 2 up, 3 right */
  const CELLS = {
    easy: {
      intro: [[[0, 0], [8, 2]]],
      verse: [
        [[0, 0], [4, 1], [8, 2], [12, 3]],
        [[0, 3], [4, 2], [8, 1], [12, 0]],
        [[0, 1], [4, 2], [8, 3], [12, 2]],
        [[0, 0], [4, 2], [8, 1], [12, 3]],
        [[0, 0], [0, 3], [8, 1], [8, 2]],
        [[0, 2], [4, 3], [8, 2], [12, 1]]
      ],
      chorus: [
        [[0, 0], [4, 1], [8, 2], [12, 3]],
        [[0, 1], [4, 3], [8, 2], [12, 0]],
        [[0, 0], [0, 3], [8, 1], [8, 2]],
        [[0, 3], [4, 1], [6, 2], [8, 0], [12, 2]],
        [[0, 2], [4, 1], [8, 0], [10, 3], [12, 1]]
      ],
      break: [
        [[0, 1, 3], [8, 3, 2]],
        [[0, 2, 2], [8, 0, 2]]
      ],
      outro: [[[0, 0], [0, 3], [8, 1, 3], [12, 2]]]
    },
    normal: {
      intro: [[[0, 0], [4, 2], [8, 1], [12, 3]]],
      verse: [
        [[0, 0], [2, 1], [4, 2], [6, 3], [8, 2], [10, 1], [12, 0], [14, 1]],
        [[0, 2], [2, 3], [4, 1], [6, 0], [8, 1], [10, 3], [12, 2], [14, 0]],
        [[0, 0], [2, 1], [4, 1], [6, 2], [8, 3], [10, 2], [12, 1], [14, 3]],
        [[0, 1], [4, 3], [6, 2], [8, 0], [12, 3], [14, 2]],
        [[0, 0], [0, 3], [4, 2], [6, 1], [8, 2], [12, 3], [14, 0]],
        [[0, 2], [2, 0], [4, 1], [6, 2], [8, 3], [10, 1], [12, 0], [14, 2]]
      ],
      chorus: [
        [[0, 0], [1, 1], [2, 2], [4, 3], [6, 2], [8, 1], [10, 0], [12, 2], [13, 3], [14, 1]],
        [[0, 0], [0, 3], [4, 1], [5, 2], [6, 3], [8, 0], [10, 2], [11, 1], [12, 3], [14, 2]],
        [[0, 2], [2, 3], [4, 1], [6, 0], [8, 1], [9, 2], [10, 3], [12, 0], [14, 1]],
        [[0, 1], [1, 3], [2, 0], [4, 2], [6, 1], [8, 0], [8, 3], [12, 2], [13, 1], [14, 0]],
        [[0, 3], [2, 2], [4, 0], [6, 1], [8, 2], [10, 3], [12, 1], [14, 0]]
      ],
      break: [
        [[0, 0, 4], [4, 2], [8, 3], [12, 1]],
        [[0, 2, 4], [4, 1], [8, 0], [12, 3]]
      ],
      outro: [[[0, 0], [0, 3], [8, 1, 4], [12, 2]]]
    },
    hard: {
      intro: [[[0, 0], [2, 1], [4, 2], [6, 3], [8, 2], [10, 1], [12, 0], [14, 1]]],
      verse: [
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 2], [5, 1], [6, 0], [8, 1], [8, 3], [9, 2], [10, 3], [12, 2], [14, 1]],
        [[0, 2], [2, 3], [3, 1], [4, 0], [6, 2], [8, 3], [9, 1], [10, 0], [12, 1], [13, 2], [14, 3]],
        [[0, 0], [0, 3], [2, 1], [4, 2], [6, 3], [8, 0], [10, 2], [12, 1], [13, 3], [14, 0]],
        [[0, 1], [1, 2], [2, 3], [4, 0], [5, 2], [6, 1], [8, 3], [8, 2], [10, 0], [11, 2], [12, 1], [14, 3]],
        [[0, 3], [2, 0], [4, 1], [6, 2], [7, 3], [8, 1], [8, 2], [10, 0], [12, 2], [13, 1], [14, 0]]
      ],
      chorus: [
        [[0, 0], [1, 1], [2, 2], [3, 3], [4, 2], [5, 1], [6, 0], [7, 1], [8, 2], [8, 0], [9, 3], [10, 2], [11, 1], [12, 0], [13, 1], [14, 2], [15, 3]],
        [[0, 0], [0, 3], [2, 1], [3, 2], [4, 3], [6, 0], [8, 1], [8, 2], [10, 3], [11, 0], [12, 2], [14, 1]],
        [[0, 2], [1, 3], [2, 1], [4, 0], [4, 3], [5, 2], [6, 3], [8, 1], [9, 0], [10, 2], [12, 3], [13, 1], [14, 0]],
        [[0, 1], [1, 0], [2, 3], [4, 2], [6, 1], [7, 3], [8, 0], [8, 1], [10, 2], [11, 1], [12, 3], [14, 0], [15, 2]],
        [[0, 3], [2, 2], [4, 1], [5, 0], [6, 2], [8, 3], [8, 0], [9, 1], [10, 0], [12, 2], [14, 1], [15, 3]]
      ],
      break: [
        [[0, 0, 4], [2, 2], [4, 3], [6, 1], [8, 3], [10, 2], [12, 1]],
        [[0, 2, 4], [2, 1], [4, 0], [6, 3], [8, 0], [10, 3], [12, 1]]
      ],
      outro: [[[0, 0], [0, 3], [4, 1], [5, 2], [6, 3], [8, 1, 4], [12, 0], [13, 2], [14, 3]]]
    }
  };

  const DIFFS = {
    easy: { key: 'easy', name: 'EASY', seed: 1337, desc: 'quarter notes \u00b7 gentle freeze holds', cells: CELLS.easy },
    normal: { key: 'normal', name: 'NORMAL', seed: 2024, desc: 'eighth notes \u00b7 jumps \u00b7 freeze holds', cells: CELLS.normal },
    hard: { key: 'hard', name: 'HARD', seed: 90210, desc: '16th streams \u00b7 dense jumps \u00b7 long holds', cells: CELLS.hard }
  };

  const DIFF_ORDER = ['easy', 'normal', 'hard'];
  const MODE_ORDER = ['classic', 'mirror'];

  const SECTIONS = [
    { a: 0, b: 1, k: 'intro' },
    { a: 2, b: 7, k: 'verse' },
    { a: 8, b: 12, k: 'chorus' },
    { a: 13, b: 14, k: 'break' },
    { a: 15, b: 18, k: 'verse' },
    { a: 19, b: 24, k: 'chorus' },
    { a: 25, b: 26, k: 'outro' }
  ];

  const PLAN = [
    [1, 1, 'intro'],
    [2, 7, 'verse'],
    [8, 12, 'chorus'],
    [13, 14, 'break'],
    [15, 18, 'verse'],
    [19, 24, 'chorus'],
    [25, 25, 'outro']
  ];

  const CHORDS = [
    { bass: 110.0, pad: [220.0, 261.63, 329.63], lead: [440.0, 523.25, 659.25, 523.25] },
    { bass: 87.31, pad: [174.61, 220.0, 261.63], lead: [349.23, 440.0, 523.25, 440.0] },
    { bass: 130.81, pad: [261.63, 329.63, 392.0], lead: [523.25, 659.25, 783.99, 659.25] },
    { bass: 98.0, pad: [196.0, 246.94, 293.66], lead: [392.0, 493.88, 587.33, 493.88] }
  ];

  const GRADE_ORDER = { SS: 7, S: 6, A: 5, B: 4, C: 3, D: 2, F: 1 };

  function getMode(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  function getDiff(diffKey) {
    return DIFFS[diffKey] || DIFFS.normal;
  }

  function getKeyPreset(presetId) {
    return KEY_PRESETS.all;
  }

  function gradeRank(grade) {
    return GRADE_ORDER[grade] || 0;
  }

  global.DanceArrowsConfig = {
    BPM,
    BEAT,
    BAR,
    SONG_BARS,
    SONG_LEN,
    APPROACH,
    LEAD,
    COLORS,
    LANE_ARROWS,
    JCOL,
    VAL,
    WT,
    EN,
    KEY_PRESETS,
    MODES,
    DIFFS,
    DIFF_ORDER,
    MODE_ORDER,
    SECTIONS,
    PLAN,
    CHORDS,
    getMode,
    getDiff,
    getKeyPreset,
    gradeRank
  };
})(window);
