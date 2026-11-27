(function (global) {
  'use strict';

  const DIFFICULTIES = {
    easy: {
      key: 'easy',
      label: 'Easy',
      shortLabel: 'Easy',
      givens: 42
    },
    medium: {
      key: 'medium',
      label: 'Medium',
      shortLabel: 'Med',
      givens: 34
    },
    hard: {
      key: 'hard',
      label: 'Hard',
      shortLabel: 'Hard',
      givens: 28
    }
  };

  const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];

  const MODES = {
    classic: {
      id: 'classic',
      name: 'CLASSIC',
      badge: 'UNLIMITED',
      maxMistakes: Infinity,
      auditTokens: Infinity,
      description: 'Unlimited checks & mistakes. Pure logic at your own pace.'
    },
    strikes: {
      id: 'strikes',
      name: 'THREE STRIKES',
      badge: '3 STRIKES · 2 AUDITS',
      maxMistakes: 3,
      auditTokens: 2,
      description: '3 mistakes end the run. Only 2 Audit checks per board.'
    }
  };

  const MODE_ORDER = ['classic', 'strikes'];

  function getMode(id) {
    return MODES[id] || MODES.classic;
  }

  function getDifficulty(key) {
    return DIFFICULTIES[key] || DIFFICULTIES.medium;
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  global.SudokuConfig = {
    DIFFICULTIES,
    DIFFICULTY_ORDER,
    MODES,
    MODE_ORDER,
    getMode,
    getDifficulty,
    formatTime
  };
})(window);
