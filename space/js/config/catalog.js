(function (global) {
  'use strict';

  /**
   * Static game catalog: economy rates, ships, asteroids, worlds,
   * classic levels, race difficulties, gem packs, and UI themes.
   */
  const CONVERSION_RATE = 100;

  const SHIPS = [
    {
      id: 'blaze-fighter',
      name: 'Blaze Fighter',
      file: 'assets/ships/blaze-fighter.svg',
      key: 'ship_blaze',
      price: 0,
      trailColor: 0xff8a2b,
      trailHex: '#ff8a2b',
      displayHeight: 84,
      hitboxRadius: 28
    },
    {
      id: 'phantom-dart',
      name: 'Phantom Dart',
      file: 'assets/ships/phantom-dart.svg',
      key: 'ship_phantom',
      price: 50,
      trailColor: 0xc084fc,
      trailHex: '#c084fc',
      displayHeight: 84,
      hitboxRadius: 28
    },
    {
      id: 'aero-cruiser',
      name: 'Aero Cruiser',
      file: 'assets/ships/aero-cruiser.svg',
      key: 'ship_aero',
      price: 80,
      trailColor: 0x38bdf8,
      trailHex: '#38bdf8',
      displayHeight: 80,
      hitboxRadius: 28
    },
    {
      id: 'cyclops-pod',
      name: 'Cyclops Pod',
      file: 'assets/ships/cyclops-pod.svg',
      key: 'ship_cyclops',
      price: 110,
      trailColor: 0xf87171,
      trailHex: '#f87171',
      displayHeight: 84,
      hitboxRadius: 28
    },
    {
      id: 'nebula-saucer',
      name: 'Nebula Saucer',
      file: 'assets/ships/nebula-saucer.svg',
      key: 'ship_nebula',
      price: 140,
      trailColor: 0xa855f7,
      trailHex: '#a855f7',
      displayHeight: 76,
      hitboxRadius: 28
    },
    {
      id: 'mantis-wing',
      name: 'Mantis Wing',
      file: 'assets/ships/mantis-wing.svg',
      key: 'ship_mantis',
      price: 180,
      trailColor: 0xfacc15,
      trailHex: '#facc15',
      displayHeight: 88,
      hitboxRadius: 28
    },
    {
      id: 'valkyrie-interceptor',
      name: 'Valkyrie',
      file: 'assets/ships/valkyrie-interceptor.svg',
      key: 'ship_valkyrie',
      price: 220,
      trailColor: 0xec4899,
      trailHex: '#ec4899',
      displayHeight: 80,
      hitboxRadius: 28
    },
    {
      id: 'lunar-lander',
      name: 'Lunar Lander',
      file: 'assets/ships/lunar-lander.svg',
      key: 'ship_lunar',
      price: 260,
      trailColor: 0x818cf8,
      trailHex: '#818cf8',
      displayHeight: 88,
      hitboxRadius: 28
    },
    {
      id: 'orbital-dreadnought',
      name: 'Dreadnought',
      file: 'assets/ships/orbital-dreadnought.svg',
      key: 'ship_dreadnought',
      price: 320,
      trailColor: 0x22d3ee,
      trailHex: '#22d3ee',
      displayHeight: 84,
      hitboxRadius: 28
    },
    {
      id: 'solar-vanguard',
      name: 'Solar Vanguard',
      file: 'assets/ships/solar-vanguard.svg',
      key: 'ship_solar',
      price: 380,
      trailColor: 0xfb923c,
      trailHex: '#fb923c',
      displayHeight: 84,
      hitboxRadius: 28
    },
    {
      id: 'crimson-apex',
      name: 'Crimson Apex',
      file: 'assets/ships/crimson-apex.svg',
      key: 'ship_crimson',
      price: 450,
      trailColor: 0xef4444,
      trailHex: '#ef4444',
      displayHeight: 88,
      hitboxRadius: 28
    }
  ];

  const ASTEROIDS = [
    { id: 'crag', key: 'ast_crag', file: 'assets/asteroids/asteroid-crag.svg' },
    { id: 'orb', key: 'ast_orb', file: 'assets/asteroids/asteroid-orb.svg' }
  ];

  const GAMEPLAY_BACKGROUNDS = [
    {
      id: 'world_1',
      key: 'bg_world_1',
      file: 'assets/backgrounds/Purple Nebula with Planets.png',
      name: 'Purple Nebula'
    },
    {
      id: 'world_2',
      key: 'bg_world_2',
      file: 'assets/backgrounds/Cosmic Nebula with Glowing Planets (1).png',
      name: 'Cosmic Nebula'
    },
    {
      id: 'world_3',
      key: 'bg_world_3',
      file: 'assets/backgrounds/Nebula Stripes and Three Planets.png',
      name: 'Nebula Stripes'
    },
    {
      id: 'world_4',
      key: 'bg_world_4',
      file: 'assets/backgrounds/Vibrant Nebula Starfield with Planets.png',
      name: 'Vibrant Starfield'
    }
  ];

  const WORLDS = [
    {
      id: 1,
      name: 'Nebula Frontier',
      subtitle: 'Deep Indigo Drift',
      bgKey: 'bg_world_1',
      bgFile: 'assets/backgrounds/Purple Nebula with Planets.png',
      bgTop: '#050b24',
      bgBottom: '#0e254d',
      nebulaColor: 0x22d3ee,
      borderColor: 0x38bdf8,
      starTint: 0xe0f7ff,
      accentHex: '#38bdf8'
    },
    {
      id: 2,
      name: 'Crimson Asteroid Belt',
      subtitle: 'Ember Dust Sector',
      bgKey: 'bg_world_2',
      bgFile: 'assets/backgrounds/Cosmic Nebula with Glowing Planets (1).png',
      bgTop: '#190814',
      bgBottom: '#3e121f',
      nebulaColor: 0xf97316,
      borderColor: 0xfb7185,
      starTint: 0xffedd5,
      accentHex: '#fb7185'
    },
    {
      id: 3,
      name: 'Void Singularity',
      subtitle: 'Ultraviolet Abyss',
      bgKey: 'bg_world_3',
      bgFile: 'assets/backgrounds/Nebula Stripes and Three Planets.png',
      bgTop: '#090418',
      bgBottom: '#1f0b42',
      nebulaColor: 0xc084fc,
      borderColor: 0xe879f9,
      starTint: 0xf3e8ff,
      accentHex: '#e879f9'
    }
  ];

  const CLASSIC_LEVELS = [
    { level: 1, worldId: 1, name: 'Orbit Gate', lengthMeters: 220, speed: 290, spawnInterval: 1000, rewardGems: 5 },
    { level: 2, worldId: 1, name: 'Cyan Drift', lengthMeters: 260, speed: 315, spawnInterval: 940, rewardGems: 7 },
    { level: 3, worldId: 1, name: 'Nebula Core', lengthMeters: 300, speed: 335, spawnInterval: 890, rewardGems: 10 },
    { level: 4, worldId: 2, name: 'Red Entry', lengthMeters: 320, speed: 355, spawnInterval: 850, rewardGems: 12 },
    { level: 5, worldId: 2, name: 'Meteor Swarm', lengthMeters: 360, speed: 375, spawnInterval: 810, rewardGems: 14 },
    { level: 6, worldId: 2, name: 'Inferno Ring', lengthMeters: 400, speed: 395, spawnInterval: 770, rewardGems: 16 },
    { level: 7, worldId: 3, name: 'Event Horizon', lengthMeters: 420, speed: 410, spawnInterval: 740, rewardGems: 18 },
    { level: 8, worldId: 3, name: 'Warp Fracture', lengthMeters: 470, speed: 428, spawnInterval: 710, rewardGems: 22 },
    { level: 9, worldId: 3, name: 'Singularity', lengthMeters: 520, speed: 445, spawnInterval: 680, rewardGems: 30 }
  ];

  const RACE_DIFFICULTIES = {
    easy: {
      key: 'easy',
      label: 'EASY',
      speed: 325,
      spawnInterval: 930,
      lengthMeters: 300,
      aiSpeedMult: [0.87, 0.93, 0.98],
      rewardFirst: 15,
      rewardSecond: 8,
      rewardThird: 4
    },
    hard: {
      key: 'hard',
      label: 'HARD',
      speed: 415,
      spawnInterval: 730,
      lengthMeters: 420,
      aiSpeedMult: [0.96, 1.02, 1.06],
      rewardFirst: 35,
      rewardSecond: 18,
      rewardThird: 9
    }
  };

  const GEM_PACKS = [
    { id: 'pack_small', name: 'Meteor Pouch', gems: 100, priceLabel: '$0.99', badge: '' },
    { id: 'pack_medium', name: 'Nebula Chest', gems: 350, priceLabel: '$2.99', badge: 'POPULAR' },
    { id: 'pack_large', name: 'Galaxy Vault', gems: 900, priceLabel: '$6.99', badge: 'BEST VALUE' }
  ];

  const THEMES = {
    gold: {
      key: 'gold',
      label: 'Solar Gold',
      subtitle: 'Sunflare Amber',
      accent: '#facc15',
      accent2: '#fb923c',
      glow: 'rgba(250, 204, 21, 0.45)',
      borderGradient: 'linear-gradient(135deg, #fde047, #f97316)',
      panel: '#14192d',
      ink: '#f8fafc'
    },
    violet: {
      key: 'violet',
      label: 'Nebula Violet',
      subtitle: 'Ultraviolet Pulse',
      accent: '#c084fc',
      accent2: '#f472b6',
      glow: 'rgba(192, 132, 252, 0.45)',
      borderGradient: 'linear-gradient(135deg, #d8b4fe, #ec4899)',
      panel: '#18112b',
      ink: '#f5f3ff'
    },
    blue: {
      key: 'blue',
      label: 'Quantum Blue',
      subtitle: 'Cryo Hyperdrive',
      accent: '#38bdf8',
      accent2: '#818cf8',
      glow: 'rgba(56, 189, 248, 0.45)',
      borderGradient: 'linear-gradient(135deg, #7dd3fc, #6366f1)',
      panel: '#0d1b32',
      ink: '#f0f9ff'
    },
    mint: {
      key: 'mint',
      label: 'Ion Mint',
      subtitle: 'Emerald Plasma',
      accent: '#34d399',
      accent2: '#22d3ee',
      glow: 'rgba(52, 211, 153, 0.45)',
      borderGradient: 'linear-gradient(135deg, #6ee7b7, #06b6d4)',
      panel: '#0c2123',
      ink: '#ecfdf5'
    }
  };

  function getShipById(id) {
    return SHIPS.find((ship) => ship.id === id) || SHIPS[0];
  }

  function getWorldById(id) {
    return WORLDS.find((world) => world.id === Number(id)) || WORLDS[0];
  }

  function getLevelConfig(num) {
    const levelNum = Number(num);
    return CLASSIC_LEVELS.find((lvl) => lvl.level === levelNum) || CLASSIC_LEVELS[0];
  }

  function getRaceConfig(key) {
    return RACE_DIFFICULTIES[key] || RACE_DIFFICULTIES.easy;
  }

  function getThemeConfig(key) {
    return THEMES[key] || THEMES.gold;
  }

  global.DashWaveCatalog = {
    CONVERSION_RATE,
    SHIPS,
    ASTEROIDS,
    GAMEPLAY_BACKGROUNDS,
    WORLDS,
    CLASSIC_LEVELS,
    RACE_DIFFICULTIES,
    GEM_PACKS,
    THEMES,
    getShipById,
    getWorldById,
    getLevelConfig,
    getRaceConfig,
    getThemeConfig
  };
})(window);
