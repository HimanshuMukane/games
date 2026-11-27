(function (global) {
  'use strict';

  /**
   * Game mode metadata for Classic & Hard Wordle modes.
   */
  const MODE_ORDER = ['classic', 'hard'];

  const MODES = {
    classic: {
      id: 'classic',
      keyNumber: '1',
      name: 'CLASSIC',
      shortLabel: 'CLASSIC',
      badge: '1 · STANDARD · 6 TRIES',
      description: 'Crack the hidden 5-letter word in 6 attempts with classic green & gold clues.',
      previewCaption: 'Free guess flexibility on every row',
      hardMode: false,
      accent: 'emerald'
    },
    hard: {
      id: 'hard',
      keyNumber: '2',
      name: 'HARD WORDLE',
      shortLabel: 'HARD WORDLE',
      badge: '2 · ARCADE+ · STRICT',
      description: 'Every later guess must lock revealed green positions and include all yellow clues.',
      previewCaption: 'Strict clue lock — no throwing away hits',
      hardMode: true,
      accent: 'gold'
    }
  };

  function getMode(id) {
    return MODES[id] || MODES.classic;
  }

  function isValidMode(id) {
    return Object.prototype.hasOwnProperty.call(MODES, id);
  }

  global.WordleModes = {
    MODE_ORDER,
    MODES,
    getMode,
    isValidMode
  };
})(window);
