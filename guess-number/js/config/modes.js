(function (global) {
  'use strict';

  /**
   * Game constants, mode definitions, and thermal closeness tiers.
   */
  const RANGE_MIN = 1;
  const RANGE_MAX = 100;
  const MAX_TRIES = 10;
  const SCAN_BUCKET_SIZE = 20;

  const MODES = {
    classic: {
      id: 'classic',
      hotkey: '1',
      badge: 'STANDARD',
      name: 'CLASSIC (1–100)',
      shortName: 'CLASSIC',
      subtitle: 'Higher / Lower + Thermal Clues',
      description: 'Use direction arrows, temperature tiers, and warmer/colder trends to pinpoint the secret number.',
      maxTries: MAX_TRIES,
      showDirection: true,
      hasScanner: false,
      legacyBestKey: 'gn_best',
      glyph: '1–100'
    },
    blind: {
      id: 'blind',
      hotkey: '2',
      badge: 'BLIND (+)',
      name: 'BLIND SEARCH',
      shortName: 'BLIND SEARCH',
      subtitle: 'No Arrows · Warmer/Colder + Scanner',
      description: 'Higher/lower clues removed. Track warmer/colder shifts and deploy a one-use 20-number scanner.',
      maxTries: MAX_TRIES,
      showDirection: false,
      hasScanner: true,
      legacyBestKey: 'gn_best_plus',
      glyph: '◎'
    }
  };

  const MODE_ORDER = ['classic', 'blind'];

  // Exact closeness thresholds & temperature bar % from source game
  const TEMP_TIERS = [
    { maxDist: 0,        id: 'exact',    label: 'Exact!',    temp: 100 },
    { maxDist: 3,        id: 'boiling',  label: 'Boiling',   temp: 95 },
    { maxDist: 6,        id: 'veryhot',  label: 'Very hot',  temp: 82 },
    { maxDist: 10,       id: 'hot',      label: 'Hot',       temp: 68 },
    { maxDist: 16,       id: 'warm',     label: 'Warm',      temp: 52 },
    { maxDist: 25,       id: 'cool',     label: 'Cool',      temp: 36 },
    { maxDist: 40,       id: 'cold',     label: 'Cold',      temp: 20 },
    { maxDist: Infinity, id: 'freezing', label: 'Freezing',  temp: 6 }
  ];

  function getModeConfig(modeId) {
    return MODES[modeId] || MODES.classic;
  }

  function getTierForDistance(distance) {
    const dist = Math.max(0, Math.abs(Number(distance) || 0));
    for (let i = 0; i < TEMP_TIERS.length; i += 1) {
      if (dist <= TEMP_TIERS[i].maxDist) {
        return TEMP_TIERS[i];
      }
    }
    return TEMP_TIERS[TEMP_TIERS.length - 1];
  }

  global.GuessNumberConfig = {
    RANGE_MIN,
    RANGE_MAX,
    MAX_TRIES,
    SCAN_BUCKET_SIZE,
    MODES,
    MODE_ORDER,
    TEMP_TIERS,
    getModeConfig,
    getTierForDistance
  };
})(window);
