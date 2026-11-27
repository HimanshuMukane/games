(function (global) {
  'use strict';

  const STORAGE_KEY = 'dashwave_v2';

  const AVATAR_IDS = [
    'astro-cyan',
    'astro-gold',
    'astro-violet',
    'astro-emerald',
    'astro-crimson',
    'astro-nebula'
  ];

  const DAILY_QUEST_DEFS = [
    {
      id: 'q_runs',
      icon: '▲',
      title: 'Play 3 runs',
      target: 3,
      rewardGems: 15,
      rewardXp: 80,
      rewardTickets: 0
    },
    {
      id: 'q_dust',
      icon: '✦',
      title: 'Collect 30 stardust',
      target: 30,
      rewardGems: 20,
      rewardXp: 100,
      rewardTickets: 0
    },
    {
      id: 'q_win',
      icon: '★',
      title: 'Beat 1 level',
      target: 1,
      rewardGems: 25,
      rewardXp: 140,
      rewardTickets: 1
    }
  ];

  const ACHIEVEMENT_DEFS = [
    {
      id: 'first_flight',
      icon: '▲',
      title: 'First Flight',
      desc: 'Complete your first flight in any mode',
      target: 1,
      rewardGems: 15,
      rewardTickets: 0,
      getProgress: (s) => Math.min(1, s.stats.totalRuns)
    },
    {
      id: 'sector_3',
      icon: '★',
      title: 'Nebula Explorer',
      desc: 'Clear 3 Classic sectors',
      target: 3,
      rewardGems: 25,
      rewardTickets: 1,
      getProgress: (s) => Math.min(3, Math.max(s.stats.classicWins, s.highestClassicCleared, Math.max(0, s.unlockedLevel - 1)))
    },
    {
      id: 'sector_9',
      icon: '★',
      title: 'Galaxy Conqueror',
      desc: 'Conquer Sector 9 (Singularity)',
      target: 9,
      rewardGems: 60,
      rewardTickets: 2,
      getProgress: (s) => Math.min(9, Math.max(s.stats.classicWins, s.highestClassicCleared, Math.max(0, s.unlockedLevel - 1)))
    },
    {
      id: 'endless_400',
      icon: '⚡',
      title: 'Warp Drifter',
      desc: 'Reach 400 m in Endless mode',
      target: 400,
      rewardGems: 25,
      rewardTickets: 1,
      getProgress: (s) => Math.min(400, s.bestDistance)
    },
    {
      id: 'endless_1000',
      icon: '☄️',
      title: 'Hyperspace Legend',
      desc: 'Reach 1,000 m in Endless mode',
      target: 1000,
      rewardGems: 50,
      rewardTickets: 2,
      getProgress: (s) => Math.min(1000, s.bestDistance)
    },
    {
      id: 'race_winner',
      icon: '★',
      title: 'Grand Prix Ace',
      desc: 'Finish 1st place in a Race',
      target: 1,
      rewardGems: 25,
      rewardTickets: 1,
      getProgress: (s) => Math.min(1, s.stats.raceWins)
    },
    {
      id: 'ship_collector',
      icon: '★',
      title: 'Fleet Commander',
      desc: 'Unlock 3 ships in the Hangar',
      target: 3,
      rewardGems: 30,
      rewardTickets: 1,
      getProgress: (s) => Math.min(3, s.unlockedShips.length)
    },
    {
      id: 'stardust_pro',
      icon: '✦',
      title: 'Stardust Harvester',
      desc: 'Collect 200 total stardust',
      target: 200,
      rewardGems: 25,
      rewardTickets: 1,
      getProgress: (s) => Math.min(200, s.stats.totalStardust)
    }
  ];

  function getTodayDateKey() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function createDefaultDailyQuests(dateKey) {
    return {
      dateKey: dateKey || getTodayDateKey(),
      quests: DAILY_QUEST_DEFS.map((def) => ({
        id: def.id,
        icon: def.icon,
        title: def.title,
        target: def.target,
        progress: 0,
        rewardGems: def.rewardGems,
        rewardXp: def.rewardXp,
        rewardTickets: def.rewardTickets,
        claimed: false
      }))
    };
  }

  const DEFAULT_STATE = {
    gems: 125,
    stardustBank: 0,
    bestDistance: 0,
    unlockedLevel: 1,
    selectedLevel: 1,
    highestClassicCleared: 0,
    raceDifficulty: 'easy',
    unlockedShips: ['blaze-fighter'],
    equippedShip: 'blaze-fighter',
    theme: 'gold',
    tickets: 1,
    lastFreeGiftDate: '',
    profile: {
      name: 'Pryot',
      avatarId: 'astro-cyan',
      xp: 0,
      level: 1
    },
    stats: {
      totalRuns: 0,
      totalDistance: 0,
      totalStardust: 0,
      classicWins: 0,
      raceWins: 0,
      raceRuns: 0,
      endlessRuns: 0,
      nearMisses: 0,
      totalGemsEarned: 0
    },
    dailyQuests: createDefaultDailyQuests(),
    achievements: {
      unlocked: [],
      claimed: []
    },
    settings: {
      sfx: true,
      music: true,
      particles: true,
      screenShake: true,
      volume: 0.7
    }
  };

  function cloneDefaults() {
    return {
      ...DEFAULT_STATE,
      unlockedShips: [...DEFAULT_STATE.unlockedShips],
      profile: { ...DEFAULT_STATE.profile },
      stats: { ...DEFAULT_STATE.stats },
      dailyQuests: createDefaultDailyQuests(),
      achievements: {
        unlocked: [],
        claimed: []
      },
      settings: { ...DEFAULT_STATE.settings }
    };
  }

  function getMaxLevel() {
    const catalog = global.DashWaveCatalog;
    return catalog && Array.isArray(catalog.CLASSIC_LEVELS) ? catalog.CLASSIC_LEVELS.length : 9;
  }

  function getConversionRate() {
    const catalog = global.DashWaveCatalog;
    return catalog && catalog.CONVERSION_RATE ? catalog.CONVERSION_RATE : 10;
  }

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizePilotName(name) {
    if (typeof name !== 'string') return DEFAULT_STATE.profile.name;
    const cleaned = name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 16);
    return cleaned || DEFAULT_STATE.profile.name;
  }

  function sanitizeAvatarId(avatarId) {
    if (typeof avatarId !== 'string') return DEFAULT_STATE.profile.avatarId;
    const trimmed = avatarId.trim();
    if (AVATAR_IDS.includes(trimmed)) return trimmed;
    if (/^[a-z0-9_-]{1,32}$/i.test(trimmed)) return trimmed;
    return DEFAULT_STATE.profile.avatarId;
  }

  function sanitizeProfile(rawProfile) {
    const raw = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
    return {
      name: sanitizePilotName(raw.name),
      avatarId: sanitizeAvatarId(raw.avatarId),
      xp: Math.max(0, Math.floor(clampNumber(raw.xp, 0, Number.MAX_SAFE_INTEGER, 0))),
      level: Math.max(1, Math.floor(clampNumber(raw.level, 1, 999, 1)))
    };
  }

  function sanitizeStats(rawStats) {
    const raw = rawStats && typeof rawStats === 'object' ? rawStats : {};
    return {
      totalRuns: Math.max(0, Math.floor(clampNumber(raw.totalRuns, 0, Number.MAX_SAFE_INTEGER, 0))),
      totalDistance: Math.max(0, Math.floor(clampNumber(raw.totalDistance, 0, Number.MAX_SAFE_INTEGER, 0))),
      totalStardust: Math.max(0, Math.floor(clampNumber(raw.totalStardust, 0, Number.MAX_SAFE_INTEGER, 0))),
      classicWins: Math.max(0, Math.floor(clampNumber(raw.classicWins, 0, Number.MAX_SAFE_INTEGER, 0))),
      raceWins: Math.max(0, Math.floor(clampNumber(raw.raceWins, 0, Number.MAX_SAFE_INTEGER, 0))),
      raceRuns: Math.max(0, Math.floor(clampNumber(raw.raceRuns, 0, Number.MAX_SAFE_INTEGER, 0))),
      endlessRuns: Math.max(0, Math.floor(clampNumber(raw.endlessRuns, 0, Number.MAX_SAFE_INTEGER, 0))),
      nearMisses: Math.max(0, Math.floor(clampNumber(raw.nearMisses, 0, Number.MAX_SAFE_INTEGER, 0))),
      totalGemsEarned: Math.max(0, Math.floor(clampNumber(raw.totalGemsEarned, 0, Number.MAX_SAFE_INTEGER, 0)))
    };
  }

  function sanitizeDailyQuests(rawDQ) {
    const today = getTodayDateKey();
    if (!rawDQ || typeof rawDQ !== 'object' || rawDQ.dateKey !== today) {
      return createDefaultDailyQuests(today);
    }

    const rawList = Array.isArray(rawDQ.quests) ? rawDQ.quests : [];
    const byId = {};
    rawList.forEach((item) => {
      if (item && typeof item === 'object' && typeof item.id === 'string') {
        byId[item.id] = item;
      }
    });

    return {
      dateKey: today,
      quests: DAILY_QUEST_DEFS.map((def) => {
        const stored = byId[def.id] || {};
        const progress = Math.floor(clampNumber(stored.progress, 0, def.target, 0));
        const claimed = Boolean(stored.claimed) && progress >= def.target;
        return {
          id: def.id,
          icon: def.icon,
          title: def.title,
          target: def.target,
          progress,
          rewardGems: def.rewardGems,
          rewardXp: def.rewardXp,
          rewardTickets: def.rewardTickets,
          claimed
        };
      })
    };
  }

  function sanitizeAchievements(rawAch) {
    const validIds = new Set(ACHIEVEMENT_DEFS.map((d) => d.id));
    const raw = rawAch && typeof rawAch === 'object' ? rawAch : {};
    const unlocked = Array.isArray(raw.unlocked)
      ? Array.from(new Set(raw.unlocked.filter((id) => typeof id === 'string' && validIds.has(id))))
      : [];
    const unlockedSet = new Set(unlocked);
    const claimed = Array.isArray(raw.claimed)
      ? Array.from(new Set(raw.claimed.filter((id) => typeof id === 'string' && unlockedSet.has(id))))
      : [];
    return { unlocked, claimed };
  }

  function sanitizeState(raw) {
    const base = cloneDefaults();
    if (!raw || typeof raw !== 'object') return base;

    const maxLevel = getMaxLevel();
    const gems = Math.max(0, Math.floor(clampNumber(raw.gems, 0, Number.MAX_SAFE_INTEGER, base.gems)));
    const stardustBank = Math.max(0, Math.floor(clampNumber(raw.stardustBank, 0, Number.MAX_SAFE_INTEGER, 0)));
    const bestDistance = Math.max(0, Math.floor(clampNumber(raw.bestDistance, 0, Number.MAX_SAFE_INTEGER, 0)));
    const unlockedLevel = Math.floor(clampNumber(raw.unlockedLevel, 1, maxLevel, 1));
    const selectedLevel = Math.floor(clampNumber(raw.selectedLevel, 1, unlockedLevel, 1));
    const highestClassicCleared = Math.floor(
      clampNumber(raw.highestClassicCleared, Math.max(0, unlockedLevel - 1), maxLevel, Math.max(0, unlockedLevel - 1))
    );

    const raceDifficulty = raw.raceDifficulty === 'hard' ? 'hard' : 'easy';

    const unlockedShips = Array.isArray(raw.unlockedShips)
      ? Array.from(new Set(['blaze-fighter', ...raw.unlockedShips.filter((id) => typeof id === 'string')]))
      : [...base.unlockedShips];

    const equippedShip = typeof raw.equippedShip === 'string' && unlockedShips.includes(raw.equippedShip)
      ? raw.equippedShip
      : 'blaze-fighter';

    const validThemes = global.DashWaveCatalog && global.DashWaveCatalog.THEMES
      ? Object.keys(global.DashWaveCatalog.THEMES)
      : ['gold', 'violet', 'blue', 'mint'];
    const theme = validThemes.includes(raw.theme) ? raw.theme : base.theme;

    const tickets = Math.max(0, Math.floor(clampNumber(raw.tickets, 0, Number.MAX_SAFE_INTEGER, base.tickets)));
    const lastFreeGiftDate = typeof raw.lastFreeGiftDate === 'string' ? raw.lastFreeGiftDate : '';

    const profile = sanitizeProfile(raw.profile);
    const stats = sanitizeStats(raw.stats);
    const dailyQuests = sanitizeDailyQuests(raw.dailyQuests);
    const achievements = sanitizeAchievements(raw.achievements);

    const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const settings = {
      sfx: typeof rawSettings.sfx === 'boolean' ? rawSettings.sfx : base.settings.sfx,
      music: typeof rawSettings.music === 'boolean' ? rawSettings.music : base.settings.music,
      particles: typeof rawSettings.particles === 'boolean' ? rawSettings.particles : base.settings.particles,
      screenShake: typeof rawSettings.screenShake === 'boolean' ? rawSettings.screenShake : base.settings.screenShake,
      volume: clampNumber(rawSettings.volume, 0, 1, base.settings.volume)
    };

    const sanitized = {
      gems,
      stardustBank,
      bestDistance,
      unlockedLevel,
      selectedLevel,
      highestClassicCleared,
      raceDifficulty,
      unlockedShips,
      equippedShip,
      theme,
      tickets,
      lastFreeGiftDate,
      profile,
      stats,
      dailyQuests,
      achievements,
      settings
    };

    // Migrate legacy pre-meta saves so prior milestones unlock retroactively once.
    if (raw.achievements === undefined) {
      evaluateAchievementsOnState(sanitized);
    }

    return sanitized;
  }

  function buildAchievementRecord(def, targetState) {
    const unlockedSet = new Set(targetState.achievements.unlocked);
    const claimedSet = new Set(targetState.achievements.claimed);
    const rawProgress = Math.max(0, Math.floor(def.getProgress(targetState)));
    const unlocked = unlockedSet.has(def.id) || rawProgress >= def.target;
    const progress = unlocked ? def.target : Math.min(def.target, rawProgress);
    return {
      id: def.id,
      icon: def.icon,
      title: def.title,
      desc: def.desc,
      target: def.target,
      progress,
      rewardGems: def.rewardGems,
      rewardTickets: def.rewardTickets,
      unlocked,
      claimed: claimedSet.has(def.id)
    };
  }

  function evaluateAchievementsOnState(targetState) {
    const unlockedSet = new Set(targetState.achievements.unlocked);
    const newlyUnlocked = [];

    ACHIEVEMENT_DEFS.forEach((def) => {
      if (unlockedSet.has(def.id)) return;
      const progress = Math.max(0, Math.floor(def.getProgress(targetState)));
      if (progress >= def.target) {
        targetState.achievements.unlocked.push(def.id);
        unlockedSet.add(def.id);
        newlyUnlocked.push(buildAchievementRecord(def, targetState));
      }
    });

    return newlyUnlocked;
  }

  let state = loadState();

  function loadState() {
    try {
      const serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) return cloneDefaults();
      return sanitizeState(JSON.parse(serialized));
    } catch (_err) {
      return cloneDefaults();
    }
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota or private-mode errors gracefully.
    }
  }

  function ensureDailyQuestsCurrent() {
    const today = getTodayDateKey();
    if (!state.dailyQuests || state.dailyQuests.dateKey !== today) {
      state.dailyQuests = createDefaultDailyQuests(today);
      saveState();
    }
  }

  function getState() {
    ensureDailyQuestsCurrent();
    return {
      ...state,
      unlockedShips: [...state.unlockedShips],
      profile: { ...state.profile },
      stats: { ...state.stats },
      dailyQuests: {
        dateKey: state.dailyQuests.dateKey,
        quests: state.dailyQuests.quests.map((q) => ({ ...q }))
      },
      achievements: {
        unlocked: [...state.achievements.unlocked],
        claimed: [...state.achievements.claimed]
      },
      settings: { ...state.settings }
    };
  }

  function getGems() {
    return state.gems;
  }

  function addGems(n) {
    const amount = Math.max(0, Math.floor(Number(n) || 0));
    state.gems += amount;
    saveState();
    return state.gems;
  }

  function spendGems(n) {
    const cost = Math.max(0, Math.floor(Number(n) || 0));
    if (state.gems < cost) return false;
    state.gems -= cost;
    saveState();
    return true;
  }

  function getStardustBank() {
    return state.stardustBank;
  }

  function convertStardust(earned) {
    const dust = Math.max(0, Math.floor(Number(earned) || 0));
    const rate = getConversionRate();
    const totalPool = state.stardustBank + dust;
    const gemsFromDust = Math.floor(totalPool / rate);
    const remainder = totalPool % rate;

    state.stardustBank = remainder;
    state.gems += gemsFromDust;
    saveState();

    return { gemsFromDust, remainder, totalPool };
  }

  function getBestDistance() {
    return state.bestDistance;
  }

  function submitEndlessDistance(m) {
    const distance = Math.max(0, Math.floor(Number(m) || 0));
    if (distance <= state.bestDistance) return false;
    state.bestDistance = distance;
    saveState();
    return true;
  }

  function getUnlockedLevel() {
    return state.unlockedLevel;
  }

  function completeClassicLevel(level) {
    const maxLevel = getMaxLevel();
    const completed = Math.floor(Number(level) || 0);
    let dirty = false;

    if (completed > state.highestClassicCleared && completed <= maxLevel) {
      state.highestClassicCleared = completed;
      dirty = true;
    }
    if (completed >= state.unlockedLevel && state.unlockedLevel < maxLevel) {
      state.unlockedLevel = Math.min(maxLevel, completed + 1);
      dirty = true;
    }
    if (dirty) {
      saveState();
    }
    return state.unlockedLevel;
  }

  function getSelectedLevel() {
    return state.selectedLevel;
  }

  function setSelectedLevel(level) {
    const target = Math.floor(clampNumber(level, 1, state.unlockedLevel, state.selectedLevel));
    state.selectedLevel = target;
    saveState();
    return state.selectedLevel;
  }

  function getRaceDifficulty() {
    return state.raceDifficulty;
  }

  function setRaceDifficulty(key) {
    state.raceDifficulty = key === 'hard' ? 'hard' : 'easy';
    saveState();
    return state.raceDifficulty;
  }

  function isShipUnlocked(id) {
    return state.unlockedShips.includes(id);
  }

  function unlockShip(id, price) {
    if (typeof id !== 'string' || !id) return false;
    if (isShipUnlocked(id)) return true;

    const cost = Math.max(0, Math.floor(Number(price) || 0));
    if (!spendGems(cost)) return false;

    state.unlockedShips.push(id);
    state.equippedShip = id;
    evaluateAchievementsOnState(state);
    saveState();
    return true;
  }

  function equipShip(id) {
    if (!isShipUnlocked(id)) return false;
    state.equippedShip = id;
    saveState();
    return true;
  }

  function getEquippedShip() {
    return state.equippedShip;
  }

  function getTheme() {
    return state.theme;
  }

  function setTheme(key) {
    const validThemes = global.DashWaveCatalog && global.DashWaveCatalog.THEMES
      ? Object.keys(global.DashWaveCatalog.THEMES)
      : ['gold', 'violet', 'blue', 'mint'];
    if (!validThemes.includes(key)) return state.theme;
    state.theme = key;
    saveState();
    return state.theme;
  }

  function getSettings() {
    return { ...state.settings };
  }

  function updateSettings(patch) {
    if (!patch || typeof patch !== 'object') return getSettings();
    const next = { ...state.settings };

    if (typeof patch.sfx === 'boolean') next.sfx = patch.sfx;
    if (typeof patch.music === 'boolean') next.music = patch.music;
    if (typeof patch.particles === 'boolean') next.particles = patch.particles;
    if (typeof patch.screenShake === 'boolean') next.screenShake = patch.screenShake;
    if (patch.volume !== undefined) {
      next.volume = clampNumber(patch.volume, 0, 1, next.volume);
    }

    state.settings = next;
    saveState();
    return getSettings();
  }

  function getProfile() {
    return { ...state.profile };
  }

  function updateProfile(patch) {
    if (!patch || typeof patch !== 'object') return getProfile();
    if (patch.name !== undefined) {
      state.profile.name = sanitizePilotName(patch.name);
    }
    if (patch.avatarId !== undefined) {
      state.profile.avatarId = sanitizeAvatarId(patch.avatarId);
    }
    if (patch.customAvatar !== undefined) {
      state.profile.customAvatar = typeof patch.customAvatar === 'string' ? patch.customAvatar : '';
    }
    saveState();
    return getProfile();
  }

  function getXpForNextLevel(level) {
    const lvl = Math.max(1, Math.floor(Number(level !== undefined ? level : state.profile.level) || 1));
    return 120 + (lvl - 1) * 40;
  }

  function addXp(amount) {
    const xpGained = Math.max(0, Math.floor(Number(amount) || 0));
    const prevLevel = state.profile.level;
    state.profile.xp += xpGained;

    let levelsGained = 0;
    let nextLevelXp = getXpForNextLevel(state.profile.level);
    while (state.profile.xp >= nextLevelXp) {
      state.profile.xp -= nextLevelXp;
      state.profile.level += 1;
      levelsGained += 1;
      nextLevelXp = getXpForNextLevel(state.profile.level);
    }

    let bonusGems = 0;
    let bonusTickets = 0;
    if (levelsGained > 0) {
      bonusGems = levelsGained * 10;
      bonusTickets = levelsGained;
      state.gems += bonusGems;
      state.tickets += bonusTickets;
      state.stats.totalGemsEarned += bonusGems;
    }

    saveState();
    return {
      xpGained,
      xp: state.profile.xp,
      level: state.profile.level,
      prevLevel,
      levelsGained,
      leveledUp: levelsGained > 0,
      nextLevelXp,
      bonusGems,
      bonusTickets
    };
  }

  function getTickets() {
    return state.tickets;
  }

  function addTickets(n) {
    const amount = Math.max(0, Math.floor(Number(n) || 0));
    state.tickets += amount;
    saveState();
    return state.tickets;
  }

  function spendTicket(n) {
    const cost = n === undefined ? 1 : Math.max(0, Math.floor(Number(n) || 0));
    if (cost <= 0 || state.tickets < cost) return false;
    state.tickets -= cost;
    saveState();
    return true;
  }

  function getStats() {
    return { ...state.stats };
  }

  function getDailyQuests() {
    ensureDailyQuestsCurrent();
    return {
      dateKey: state.dailyQuests.dateKey,
      quests: state.dailyQuests.quests.map((q) => ({ ...q }))
    };
  }

  function claimDailyQuest(questId) {
    ensureDailyQuestsCurrent();
    const quest = state.dailyQuests.quests.find((q) => q.id === questId);
    if (!quest || quest.claimed || quest.progress < quest.target) {
      return {
        ok: false,
        rewardGems: 0,
        rewardXp: 0,
        rewardTickets: 0,
        levelUp: false
      };
    }

    quest.claimed = true;
    state.gems += quest.rewardGems;
    state.stats.totalGemsEarned += quest.rewardGems;
    state.tickets += quest.rewardTickets;

    const xpResult = addXp(quest.rewardXp);
    return {
      ok: true,
      rewardGems: quest.rewardGems,
      rewardXp: quest.rewardXp,
      rewardTickets: quest.rewardTickets,
      levelUp: xpResult.leveledUp,
      xpResult
    };
  }

  function getAchievements() {
    return ACHIEVEMENT_DEFS.map((def) => buildAchievementRecord(def, state));
  }

  function claimAchievement(id) {
    const def = ACHIEVEMENT_DEFS.find((item) => item.id === id);
    if (!def) {
      return { ok: false, rewardGems: 0, rewardTickets: 0 };
    }

    // Ensure achievements driven outside runs (e.g. ships unlocked) are up to date.
    evaluateAchievementsOnState(state);

    const unlocked = state.achievements.unlocked.includes(id);
    const claimed = state.achievements.claimed.includes(id);
    if (!unlocked || claimed) {
      return { ok: false, rewardGems: 0, rewardTickets: 0 };
    }

    state.achievements.claimed.push(id);
    state.gems += def.rewardGems;
    state.stats.totalGemsEarned += def.rewardGems;
    state.tickets += def.rewardTickets;
    saveState();

    return {
      ok: true,
      id: def.id,
      title: def.title,
      rewardGems: def.rewardGems,
      rewardTickets: def.rewardTickets
    };
  }

  function recordRunResult(input) {
    const payload = input && typeof input === 'object' ? input : {};
    const mode = payload.mode === 'race' || payload.mode === 'endless' ? payload.mode : 'classic';
    const distance = Math.max(0, Math.floor(Number(payload.distance) || 0));
    const stardust = Math.max(0, Math.floor(Number(payload.stardust) || 0));
    const rank = Math.max(0, Math.floor(Number(payload.rank) || 0));
    const nearMisses = Math.max(0, Math.floor(Number(payload.nearMisses) || 0));
    const gemsEarned = Math.max(0, Math.floor(Number(payload.gemsEarned) || 0));
    const level = Math.max(0, Math.floor(Number(payload.level) || 0));
    const won = Boolean(payload.won);

    state.stats.totalRuns += 1;
    state.stats.totalDistance += distance;
    state.stats.totalStardust += stardust;
    state.stats.nearMisses += nearMisses;
    state.stats.totalGemsEarned += gemsEarned;

    if (mode === 'classic' && won) {
      state.stats.classicWins += 1;
      if (level > state.highestClassicCleared) {
        state.highestClassicCleared = Math.min(getMaxLevel(), level);
      }
    } else if (mode === 'race') {
      state.stats.raceRuns += 1;
      if (rank === 1 || (won && rank === 0)) {
        state.stats.raceWins += 1;
      }
    } else if (mode === 'endless') {
      state.stats.endlessRuns += 1;
      if (distance > state.bestDistance) {
        state.bestDistance = distance;
      }
    }

    ensureDailyQuestsCurrent();
    const completedQuests = [];
    const wonAnyLevel = won || (mode === 'race' && rank === 1);

    state.dailyQuests.quests.forEach((quest) => {
      const wasComplete = quest.progress >= quest.target;
      if (quest.id === 'q_runs') {
        quest.progress = Math.min(quest.target, quest.progress + 1);
      } else if (quest.id === 'q_dust') {
        quest.progress = Math.min(quest.target, quest.progress + stardust);
      } else if (quest.id === 'q_win' && wonAnyLevel) {
        quest.progress = Math.min(quest.target, quest.progress + 1);
      }

      if (!wasComplete && quest.progress >= quest.target) {
        completedQuests.push({ ...quest });
      }
    });

    const newlyUnlockedAchievements = evaluateAchievementsOnState(state);
    const runXp = Math.max(15, Math.floor(distance / 8) + stardust + (won ? 45 : 0));
    const xpResult = addXp(runXp);

    return {
      xpResult,
      newlyUnlockedAchievements,
      completedQuests
    };
  }

  function markFreeGiftOpened() {
    state.lastFreeGiftDate = getTodayDateKey();
    saveState();
    return state.lastFreeGiftDate;
  }

  function getNotificationCounts() {
    ensureDailyQuestsCurrent();
    const unclaimedQuests = state.dailyQuests.quests.filter(
      (q) => q.progress >= q.target && !q.claimed
    ).length;

    const unclaimedAchievements = getAchievements().filter(
      (a) => a.unlocked && !a.claimed
    ).length;

    const canOpenFreeGift = state.lastFreeGiftDate !== getTodayDateKey();

    return {
      unclaimedQuests,
      unclaimedAchievements,
      canOpenFreeGift
    };
  }

  function resetAll() {
    state = cloneDefaults();
    saveState();
    return getState();
  }

  global.DashWaveStorage = {
    getState,
    getGems,
    addGems,
    spendGems,
    getStardustBank,
    convertStardust,
    getBestDistance,
    submitEndlessDistance,
    getUnlockedLevel,
    completeClassicLevel,
    getSelectedLevel,
    setSelectedLevel,
    getRaceDifficulty,
    setRaceDifficulty,
    isShipUnlocked,
    unlockShip,
    equipShip,
    getEquippedShip,
    getTheme,
    setTheme,
    getSettings,
    updateSettings,
    getProfile,
    updateProfile,
    getXpForNextLevel,
    addXp,
    getTickets,
    addTickets,
    spendTicket,
    getStats,
    getDailyQuests,
    claimDailyQuest,
    getAchievements,
    claimAchievement,
    recordRunResult,
    markFreeGiftOpened,
    getNotificationCounts,
    resetAll
  };
})(window);
