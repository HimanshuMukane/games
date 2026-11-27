(function (global) {
  'use strict';

  const PALETTE = [
    { name: 'RED', hex: '#f87171' },
    { name: 'BLUE', hex: '#60a5fa' },
    { name: 'GREEN', hex: '#4ade80' },
    { name: 'YELLOW', hex: '#fde047' },
    { name: 'PURPLE', hex: '#c084fc' }
  ];

  const RULES = {
    ROUND_DURATION_SEC: 40,
    HARD_THRESHOLD_ANSWERS: 15,
    MATCH_PROB_BASE: 0.5,
    MATCH_PROB_HARD: 0.4,
    REVERSE_INTERVAL: 6,
    BASE_POINTS_NORMAL: 10,
    BASE_POINTS_REVERSE: 15,
    PENALTY_WRONG: 5,
    MAX_MULTIPLIER: 5,
    STREAK_PER_TIER: 4,
    WARNING_SECONDS: 5
  };

  const MODES = [
    {
      id: 'classic',
      keyHint: '1',
      badge: '40S RUSH',
      title: 'CLASSIC STROOP',
      subtitle: 'Word Meaning vs Ink Color',
      description: '40s rush: does the word meaning match its ink color? Build streaks up to x5 multiplier!',
      previewWord: 'GREEN',
      previewColor: '#4ade80',
      previewCaption: 'WORD = INK -> MATCH',
      reverseEnabled: false
    },
    {
      id: 'reverse',
      keyHint: '2',
      badge: 'TWIST MODE',
      title: 'REVERSE RULE',
      subtitle: 'Every 6th Answer Flips!',
      description: 'Every 6th prompt flips the rule to REVERSE — Yes means a mismatch! +15 base pts on flips.',
      previewWord: 'BLUE',
      previewColor: '#f87171',
      previewCaption: 'ON REVERSE: MISMATCH = MATCH',
      reverseEnabled: true
    }
  ];

  const MODE_MAP = MODES.reduce((acc, mode) => {
    acc[mode.id] = mode;
    return acc;
  }, {});

  function getMode(id) {
    return MODE_MAP[id] || MODE_MAP.classic;
  }

  global.ColorMatchConfig = {
    PALETTE,
    RULES,
    MODES,
    getMode
  };
})(window);
