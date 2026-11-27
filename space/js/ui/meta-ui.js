(function (global) {
  'use strict';

  /**
   * Meta-progression UI controller:
   * drives Home Pilot HUD, Daily Quests HUD & Modal, Pilot Profile & XP/Leveling,
   * Career Achievements, Flight Telemetry Stats, and notification badges.
   */
  const AVATARS = [
    {
      id: 'astro-cyan',
      label: 'Cyan Cadet',
      bg: '#0b1b34',
      suit: '#0ea5e9',
      trim: '#38bdf8',
      visor: '#041226',
      visorGlow: '#7dd3fc'
    },
    {
      id: 'astro-gold',
      label: 'Solar Ace',
      bg: '#231708',
      suit: '#d97706',
      trim: '#fbbf24',
      visor: '#1a1004',
      visorGlow: '#fde68a'
    },
    {
      id: 'astro-violet',
      label: 'Void Walker',
      bg: '#1c1033',
      suit: '#9333ea',
      trim: '#c084fc',
      visor: '#110824',
      visorGlow: '#e9d5ff'
    },
    {
      id: 'astro-emerald',
      label: 'Ion Scout',
      bg: '#08241d',
      suit: '#059669',
      trim: '#34d399',
      visor: '#041712',
      visorGlow: '#a7f3d0'
    },
    {
      id: 'astro-crimson',
      label: 'Apex Pilot',
      bg: '#2a0b16',
      suit: '#e11d48',
      trim: '#fb7185',
      visor: '#1a050d',
      visorGlow: '#fecdd3'
    },
    {
      id: 'astro-nebula',
      label: 'Nebula Star',
      bg: '#280e29',
      suit: '#db2777',
      trim: '#f472b6',
      visor: '#19061b',
      visorGlow: '#fbcfe8'
    }
  ];

  let initialized = false;
  let pendingAvatarId = AVATARS[0].id;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.playClick === 'function') {
      global.DashWaveAudio.playClick();
    }
  }

  function playUnlock() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.playUnlock === 'function') {
      global.DashWaveAudio.playUnlock();
    }
  }

  function fireConfetti(options) {
    if (typeof global.confetti === 'function') {
      global.confetti({
        particleCount: 80,
        spread: 74,
        origin: { y: 0.6 },
        ...(options || {})
      });
    }
  }

  function showToast(msg) {
    if (global.DashWaveScreens && typeof global.DashWaveScreens.showToast === 'function') {
      global.DashWaveScreens.showToast(msg);
    }
  }

  function formatNumber(n) {
    const val = Math.floor(Number(n) || 0);
    return val.toLocaleString('en-US');
  }

  function getAvatarConfig(avatarId) {
    return AVATARS.find((item) => item.id === avatarId) || AVATARS[0];
  }

  function buildAvatarSvg(avatarId) {
    const cfg = getAvatarConfig(avatarId);
    return [
      '<svg class="pilot-avatar-svg" viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">',
      `<rect x="3" y="3" width="58" height="58" rx="14" fill="${cfg.bg}" stroke="${cfg.trim}" stroke-width="3" />`,
      `<path d="M14 58 C16 46 23 42 32 42 C41 42 48 46 50 58 Z" fill="${cfg.suit}" stroke="${cfg.trim}" stroke-width="2" />`,
      `<rect x="26" y="45" width="12" height="6" rx="2" fill="${cfg.bg}" stroke="${cfg.trim}" stroke-width="1.5" />`,
      `<rect x="12" y="25" width="5" height="12" rx="2" fill="${cfg.trim}" />`,
      `<rect x="47" y="25" width="5" height="12" rx="2" fill="${cfg.trim}" />`,
      `<line x1="32" y1="7" x2="32" y2="14" stroke="${cfg.trim}" stroke-width="2.5" stroke-linecap="round" />`,
      `<circle cx="32" cy="7" r="2.5" fill="${cfg.visorGlow}" />`,
      '<circle cx="32" cy="29" r="16" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2" />',
      `<rect x="20" y="21" width="24" height="16" rx="7" fill="${cfg.visor}" stroke="${cfg.trim}" stroke-width="2" />`,
      `<path d="M24 25 L31 24 L26 31 Z" fill="${cfg.visorGlow}" opacity="0.85" />`,
      `<circle cx="39" cy="28" r="2" fill="${cfg.visorGlow}" opacity="0.9" />`,
      '</svg>'
    ].join('');
  }

  function renderAvatarIntoElement(el, avatarId, customAvatar) {
    if (!el) return;
    if (customAvatar) {
      el.innerHTML = `<img src="${customAvatar}" alt="Pilot Avatar" class="pilot-custom-avatar-img" />`;
      return;
    }
    const svg = buildAvatarSvg(avatarId);
    if (el.tagName === 'IMG') {
      el.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
      return;
    }
    el.innerHTML = svg;
  }

  function getDailyQuestsArray() {
    if (!global.DashWaveStorage || typeof global.DashWaveStorage.getDailyQuests !== 'function') {
      return [];
    }
    const dq = global.DashWaveStorage.getDailyQuests();
    if (Array.isArray(dq)) return dq;
    return dq && Array.isArray(dq.quests) ? dq.quests : [];
  }

  function getDailyDateKey() {
    if (!global.DashWaveStorage || typeof global.DashWaveStorage.getDailyQuests !== 'function') {
      return '';
    }
    const dq = global.DashWaveStorage.getDailyQuests();
    return dq && typeof dq.dateKey === 'string' ? dq.dateKey : '';
  }

  function getTimeUntilMidnightLabel() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const diffMs = Math.max(0, midnight.getTime() - now.getTime());
    const totalMins = Math.floor(diffMs / 60000);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${hours}h ${mins}m`;
  }

  function notifyOtherUIs() {
    if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
      global.DashWaveHomeUI.refresh();
    }
    if (global.DashWaveShopUI && typeof global.DashWaveShopUI.syncGems === 'function') {
      global.DashWaveShopUI.syncGems();
    }
    refresh();
  }

  function handleClaimQuest(questId) {
    if (!global.DashWaveStorage || typeof global.DashWaveStorage.claimDailyQuest !== 'function') {
      return;
    }
    const result = global.DashWaveStorage.claimDailyQuest(questId);
    if (!result || !result.ok) return;

    playUnlock();
    fireConfetti({ particleCount: 85, spread: 75 });
    notifyOtherUIs();

    const parts = [`+${result.rewardGems} Gems`, `+${result.rewardXp} XP`];
    if (result.rewardTickets > 0) {
      parts.push(`+${result.rewardTickets} Ticket${result.rewardTickets > 1 ? 's' : ''}`);
    }
    let msg = `Quest claimed! ${parts.join(' · ')}`;
    if (result.levelUp) {
      const profile = global.DashWaveStorage.getProfile();
      msg += ` · LEVEL UP! LVL ${profile.level} (+10 Gems, +1 Ticket)`;
    }
    showToast(msg);
  }

  function handleClaimAchievement(id) {
    if (!global.DashWaveStorage || typeof global.DashWaveStorage.claimAchievement !== 'function') {
      return;
    }
    const result = global.DashWaveStorage.claimAchievement(id);
    if (!result || !result.ok) return;

    playUnlock();
    fireConfetti({ particleCount: 95, spread: 80 });
    notifyOtherUIs();

    const parts = [`+${result.rewardGems} Gems`];
    if (result.rewardTickets > 0) {
      parts.push(`+${result.rewardTickets} Ticket${result.rewardTickets > 1 ? 's' : ''}`);
    }
    showToast(`${result.title} claimed! ${parts.join(' · ')}`);
  }

  function updateNotificationBadge(el, count) {
    if (!el) return;
    const active = Number(count) > 0;
    el.textContent = active ? String(count) : '';
    el.style.display = active ? '' : 'none';
    el.classList.toggle('active', active);
    el.classList.toggle('is-visible', active);
    el.setAttribute('aria-hidden', active ? 'false' : 'true');
  }

  function renderHomeQuestsList() {
    const listEl = $('home-quests-list');
    if (!listEl) return;

    const quests = getDailyQuestsArray();
    listEl.innerHTML = '';

    quests.forEach((quest) => {
      const progress = Math.min(quest.target, Math.max(0, Number(quest.progress) || 0));
      const pct = Math.min(100, Math.round((progress / Math.max(1, quest.target)) * 100));
      const isComplete = progress >= quest.target;
      const isClaimed = Boolean(quest.claimed);
      const isClaimable = isComplete && !isClaimed;

      const row = global.document.createElement('button');
      row.type = 'button';
      row.className = 'home-quest-row';
      if (isComplete) row.classList.add('is-complete');
      if (isClaimable) row.classList.add('is-claimable');
      if (isClaimed) row.classList.add('is-claimed');
      row.dataset.questId = quest.id;

      const top = global.document.createElement('div');
      top.className = 'home-quest-top';

      const iconEl = global.document.createElement('span');
      iconEl.className = 'home-quest-icon';
      iconEl.setAttribute('aria-hidden', 'true');
      iconEl.textContent = quest.icon || '✦';

      const titleEl = global.document.createElement('span');
      titleEl.className = 'home-quest-title';
      titleEl.textContent = quest.title;

      const rightEl = global.document.createElement('span');
      rightEl.className = 'home-quest-status';

      const progText = global.document.createElement('span');
      progText.className = 'home-quest-count';
      progText.textContent = `${progress}/${quest.target}`;
      rightEl.appendChild(progText);

      if (isComplete) {
        const checkEl = global.document.createElement('span');
        checkEl.className = 'home-quest-check';
        checkEl.textContent = '✓';
        checkEl.style.color = '#34d399';
        checkEl.style.fontWeight = '900';
        checkEl.style.marginLeft = '4px';
        rightEl.appendChild(checkEl);
      }

      top.appendChild(iconEl);
      top.appendChild(titleEl);
      top.appendChild(rightEl);

      const track = global.document.createElement('div');
      track.className = 'home-quest-bar';

      const fill = global.document.createElement('div');
      fill.className = 'home-quest-fill';
      fill.style.width = `${pct}%`;
      if (isComplete) {
        fill.style.backgroundColor = '#34d399';
      }
      track.appendChild(fill);

      row.appendChild(top);
      row.appendChild(track);

      row.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isClaimable) {
          handleClaimQuest(quest.id);
        } else {
          playClick();
          openQuests('home');
        }
      });

      listEl.appendChild(row);
    });
  }

  function renderHomeHud() {
    if (!global.DashWaveStorage) return;

    const storage = global.DashWaveStorage;
    const profile = storage.getProfile();
    const stats = storage.getStats();
    const nextXp = storage.getXpForNextLevel(profile.level);
    const xpPct = Math.max(0, Math.min(100, Math.round((profile.xp / Math.max(1, nextXp)) * 100)));
    const stardustBank = storage.getStardustBank();
    const conversionRate = global.DashWaveCatalog && global.DashWaveCatalog.CONVERSION_RATE
      ? global.DashWaveCatalog.CONVERSION_RATE
      : 100;
    const bestDistance = storage.getBestDistance();
    const gems = storage.getGems();
    const tickets = storage.getTickets();

    renderAvatarIntoElement($('home-pilot-avatar'), profile.avatarId, profile.customAvatar);

    const nameEl = $('home-pilot-name');
    if (nameEl) nameEl.textContent = profile.name;

    const levelEl = $('home-pilot-level');
    if (levelEl) levelEl.textContent = `LVL ${profile.level}`;

    const xpFillEl = $('home-pilot-xp-fill');
    if (xpFillEl) xpFillEl.style.width = `${xpPct}%`;

    const xpTextEl = $('home-pilot-xp-text');
    if (xpTextEl) xpTextEl.textContent = `${profile.xp} / ${nextXp} XP`;

    const stardustEl = $('home-stardust-val');
    if (stardustEl) {
      stardustEl.textContent = formatNumber(stats.totalStardust);
      stardustEl.title = `Bank: ${stardustBank} / ${conversionRate} (Total: ${formatNumber(stats.totalStardust)})`;
    }

    const bestValEl = $('home-best-val');
    if (bestValEl) bestValEl.textContent = `${formatNumber(bestDistance)} m`;

    const bestLeftEl = $('home-best-left');
    if (bestLeftEl) bestLeftEl.textContent = `${formatNumber(bestDistance)} m`;

    const gemsLeftEl = $('home-gems-left');
    if (gemsLeftEl) gemsLeftEl.textContent = formatNumber(gems);

    const ticketsEl = $('home-tickets-val');
    if (ticketsEl) ticketsEl.textContent = formatNumber(tickets);

    renderHomeQuestsList();

    const counts = storage.getNotificationCounts();
    updateNotificationBadge($('home-quests-badge'), counts.unclaimedQuests);
    updateNotificationBadge($('home-trophy-badge'), counts.unclaimedAchievements);

    const giftBadge = $('home-gift-badge');
    if (giftBadge) {
      updateNotificationBadge(giftBadge, counts.canOpenFreeGift ? 1 : 0);
    }
  }

  let pendingCustomAvatar = '';

  function renderAvatarGrid(selectedId) {
    const grid = $('profile-avatar-grid');
    if (!grid) return;

    grid.innerHTML = '';
    AVATARS.forEach((avatar) => {
      const isSelected = !pendingCustomAvatar && avatar.id === selectedId;
      const btn = global.document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-option';
      if (isSelected) btn.classList.add('selected', 'is-selected');
      btn.dataset.avatarId = avatar.id;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

      const art = global.document.createElement('div');
      art.className = 'avatar-option-art';
      renderAvatarIntoElement(art, avatar.id);

      const label = global.document.createElement('span');
      label.className = 'avatar-option-label';
      label.textContent = avatar.label;

      btn.appendChild(art);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        playClick();
        pendingAvatarId = avatar.id;
        pendingCustomAvatar = '';
        renderAvatarGrid(pendingAvatarId);
        renderAvatarIntoElement($('profile-avatar-preview'), pendingAvatarId, '');
      });

      grid.appendChild(btn);
    });
  }

  function renderProfileModal(syncInput) {
    if (!global.DashWaveStorage) return;
    const profile = global.DashWaveStorage.getProfile();
    const nextXp = global.DashWaveStorage.getXpForNextLevel(profile.level);
    const xpPct = Math.max(0, Math.min(100, Math.round((profile.xp / Math.max(1, nextXp)) * 100)));

    const screenEl = $('screen-profile');
    const isOpen = Boolean(screenEl && screenEl.classList.contains('active'));
    if (syncInput || !isOpen) {
      pendingAvatarId = profile.avatarId;
      pendingCustomAvatar = profile.customAvatar || '';
      const nameInput = $('profile-name-input');
      if (nameInput) {
        nameInput.value = profile.name;
        if (!nameInput.maxLength || nameInput.maxLength < 1) {
          nameInput.maxLength = 16;
        }
      }
    }

    const levelLabel = $('profile-level-label');
    if (levelLabel) levelLabel.textContent = `LEVEL ${profile.level}`;

    const xpFill = $('profile-xp-fill');
    if (xpFill) xpFill.style.width = `${xpPct}%`;

    const xpText = $('profile-xp-text');
    if (xpText) xpText.textContent = `${profile.xp} / ${nextXp} XP`;

    renderAvatarIntoElement($('profile-avatar-preview'), pendingAvatarId, pendingCustomAvatar);
    renderAvatarGrid(pendingAvatarId);
  }

  function saveProfileFromModal() {
    if (!global.DashWaveStorage) return;

    const nameInput = $('profile-name-input');
    const rawName = nameInput ? nameInput.value : '';
    const updated = global.DashWaveStorage.updateProfile({
      name: rawName,
      avatarId: pendingAvatarId,
      customAvatar: pendingCustomAvatar
    });

    playClick();
    refresh();
    if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
      global.DashWaveHomeUI.refresh();
    }
    showToast(`Pilot profile saved: ${updated.name}`);

    if (global.DashWaveScreens) {
      global.DashWaveScreens.closeModal();
    }
  }

  function renderQuestsModal() {
    const listEl = $('quests-list');
    const resetNoteEl = $('quests-reset-note');
    const quests = getDailyQuestsArray();
    const dateKey = getDailyDateKey();

    if (resetNoteEl) {
      const remaining = getTimeUntilMidnightLabel();
      resetNoteEl.textContent = dateKey
        ? `Resets daily in ${remaining} · ${dateKey}`
        : `Resets daily in ${remaining}`;
    }

    if (!listEl) return;
    listEl.innerHTML = '';

    quests.forEach((quest) => {
      const progress = Math.min(quest.target, Math.max(0, Number(quest.progress) || 0));
      const pct = Math.min(100, Math.round((progress / Math.max(1, quest.target)) * 100));
      const isComplete = progress >= quest.target;
      const isClaimed = Boolean(quest.claimed);
      const isClaimable = isComplete && !isClaimed;

      const card = global.document.createElement('article');
      card.className = 'quest-card';
      if (isClaimable) card.classList.add('is-claimable', 'is-complete');
      else if (isClaimed) card.classList.add('is-claimed', 'is-complete');

      const header = global.document.createElement('div');
      header.className = 'quest-card-head';

      const titleGroup = global.document.createElement('div');
      titleGroup.className = 'quest-title-group';

      const iconEl = global.document.createElement('span');
      iconEl.className = 'quest-icon';
      iconEl.setAttribute('aria-hidden', 'true');
      iconEl.textContent = quest.icon || '✦';

      const titleEl = global.document.createElement('h3');
      titleEl.className = 'quest-title';
      titleEl.textContent = quest.title;

      titleGroup.appendChild(iconEl);
      titleGroup.appendChild(titleEl);

      const countEl = global.document.createElement('span');
      countEl.className = 'quest-progress-text';
      countEl.textContent = `${progress} / ${quest.target}`;

      header.appendChild(titleGroup);
      header.appendChild(countEl);

      const barTrack = global.document.createElement('div');
      barTrack.className = 'quest-progress-track';
      const barFill = global.document.createElement('div');
      barFill.className = 'quest-progress-fill';
      barFill.style.width = `${pct}%`;
      if (isComplete) barFill.style.backgroundColor = '#34d399';
      barTrack.appendChild(barFill);

      const footer = global.document.createElement('div');
      footer.className = 'quest-card-footer';

      const rewardsWrap = global.document.createElement('div');
      rewardsWrap.className = 'quest-rewards';

      const gemReward = global.document.createElement('span');
      gemReward.className = 'ship-badge quest-reward-pill';
      gemReward.textContent = `+${quest.rewardGems} ◆`;
      rewardsWrap.appendChild(gemReward);

      const xpReward = global.document.createElement('span');
      xpReward.className = 'ship-badge quest-reward-pill';
      xpReward.textContent = `+${quest.rewardXp} XP`;
      rewardsWrap.appendChild(xpReward);

      if (quest.rewardTickets > 0) {
        const ticketReward = global.document.createElement('span');
        ticketReward.className = 'ship-badge quest-reward-pill';
        ticketReward.textContent = `+${quest.rewardTickets} ◈`;
        rewardsWrap.appendChild(ticketReward);
      }

      const actionBtn = global.document.createElement('button');
      actionBtn.type = 'button';

      if (isClaimed) {
        actionBtn.className = 'btn btn-secondary btn-sm';
        actionBtn.textContent = 'CLAIMED ✓';
        actionBtn.disabled = true;
      } else if (isClaimable) {
        actionBtn.className = 'btn btn-gold btn-sm';
        actionBtn.textContent = 'CLAIM';
        actionBtn.addEventListener('click', () => handleClaimQuest(quest.id));
      } else {
        actionBtn.className = 'btn btn-ghost btn-sm';
        actionBtn.textContent = 'IN PROGRESS';
        actionBtn.disabled = true;
      }

      footer.appendChild(rewardsWrap);
      footer.appendChild(actionBtn);

      card.appendChild(header);
      card.appendChild(barTrack);
      card.appendChild(footer);
      listEl.appendChild(card);
    });
  }

  function renderAchievementsModal() {
    const listEl = $('achievements-list');
    if (!listEl || !global.DashWaveStorage) return;

    const items = global.DashWaveStorage.getAchievements();
    listEl.innerHTML = '';

    items.forEach((ach) => {
      const progress = Math.min(ach.target, Math.max(0, Number(ach.progress) || 0));
      const pct = Math.min(100, Math.round((progress / Math.max(1, ach.target)) * 100));
      const isClaimable = ach.unlocked && !ach.claimed;

      const card = global.document.createElement('article');
      card.className = 'achievement-card';
      if (isClaimable) card.classList.add('is-claimable', 'is-unlocked');
      else if (ach.claimed) card.classList.add('is-claimed', 'is-unlocked');
      else card.classList.add('is-locked');

      const header = global.document.createElement('div');
      header.className = 'achievement-head';

      const titleGroup = global.document.createElement('div');
      titleGroup.className = 'achievement-title-group';

      const iconEl = global.document.createElement('span');
      iconEl.className = 'achievement-icon';
      iconEl.setAttribute('aria-hidden', 'true');
      iconEl.textContent = ach.icon || '★';

      const textGroup = global.document.createElement('div');
      const titleEl = global.document.createElement('h3');
      titleEl.className = 'achievement-title';
      titleEl.textContent = ach.title;

      const descEl = global.document.createElement('p');
      descEl.className = 'achievement-desc';
      descEl.textContent = ach.desc;

      textGroup.appendChild(titleEl);
      textGroup.appendChild(descEl);
      titleGroup.appendChild(iconEl);
      titleGroup.appendChild(textGroup);

      const countEl = global.document.createElement('span');
      countEl.className = 'achievement-progress-text';
      countEl.textContent = `${formatNumber(progress)} / ${formatNumber(ach.target)}`;

      header.appendChild(titleGroup);
      header.appendChild(countEl);

      const barTrack = global.document.createElement('div');
      barTrack.className = 'achievement-progress-track';
      const barFill = global.document.createElement('div');
      barFill.className = 'achievement-progress-fill';
      barFill.style.width = `${pct}%`;
      if (ach.unlocked) barFill.style.backgroundColor = '#34d399';
      barTrack.appendChild(barFill);

      const footer = global.document.createElement('div');
      footer.className = 'achievement-footer';

      const rewardsWrap = global.document.createElement('div');
      rewardsWrap.className = 'achievement-rewards';

      const gemReward = global.document.createElement('span');
      gemReward.className = 'ship-badge';
      gemReward.textContent = `+${ach.rewardGems} ◆`;
      rewardsWrap.appendChild(gemReward);

      if (ach.rewardTickets > 0) {
        const ticketReward = global.document.createElement('span');
        ticketReward.className = 'ship-badge';
        ticketReward.textContent = `+${ach.rewardTickets} ◈`;
        rewardsWrap.appendChild(ticketReward);
      }

      const actionBtn = global.document.createElement('button');
      actionBtn.type = 'button';

      if (ach.claimed) {
        actionBtn.className = 'btn btn-secondary btn-sm';
        actionBtn.textContent = 'CLAIMED ✓';
        actionBtn.disabled = true;
      } else if (isClaimable) {
        actionBtn.className = 'btn btn-gold btn-sm';
        actionBtn.textContent = 'CLAIM';
        actionBtn.addEventListener('click', () => handleClaimAchievement(ach.id));
      } else {
        actionBtn.className = 'btn btn-ghost btn-sm';
        actionBtn.textContent = 'LOCKED';
        actionBtn.disabled = true;
      }

      footer.appendChild(rewardsWrap);
      footer.appendChild(actionBtn);

      card.appendChild(header);
      card.appendChild(barTrack);
      card.appendChild(footer);
      listEl.appendChild(card);
    });
  }

  function renderStatsModal() {
    const grid = $('stats-grid');
    if (!grid || !global.DashWaveStorage) return;

    const storage = global.DashWaveStorage;
    const stats = storage.getStats();
    const state = storage.getState();
    const totalShips = global.DashWaveCatalog && Array.isArray(global.DashWaveCatalog.SHIPS)
      ? global.DashWaveCatalog.SHIPS.length
      : state.unlockedShips.length;

    const rows = [
      { label: 'TOTAL FLIGHTS', value: formatNumber(stats.totalRuns) },
      { label: 'TOTAL DISTANCE', value: `${formatNumber(stats.totalDistance)} m` },
      { label: 'BEST ENDLESS', value: `${formatNumber(storage.getBestDistance())} m` },
      { label: 'STARDUST COLLECTED', value: formatNumber(stats.totalStardust) },
      { label: 'CLASSIC WINS', value: formatNumber(stats.classicWins) },
      { label: 'RACE WINS / RUNS', value: `${formatNumber(stats.raceWins)} / ${formatNumber(stats.raceRuns)}` },
      { label: 'ENDLESS FLIGHTS', value: formatNumber(stats.endlessRuns) },
      { label: 'NEAR MISSES', value: formatNumber(stats.nearMisses) },
      { label: 'GEMS EARNED', value: formatNumber(stats.totalGemsEarned) },
      { label: 'WARP TICKETS', value: formatNumber(storage.getTickets()) },
      { label: 'FLEET UNLOCKED', value: `${state.unlockedShips.length} / ${totalShips}` },
      { label: 'PILOT LEVEL', value: `LVL ${state.profile.level}` }
    ];

    grid.innerHTML = '';
    rows.forEach((item) => {
      const box = global.document.createElement('div');
      box.className = 'stat-box';

      const labelEl = global.document.createElement('span');
      labelEl.className = 'stat-label';
      labelEl.textContent = item.label;

      const valEl = global.document.createElement('strong');
      valEl.className = 'stat-val';
      valEl.textContent = item.value;

      box.appendChild(labelEl);
      box.appendChild(valEl);
      grid.appendChild(box);
    });
  }

  function refresh() {
    renderHomeHud();
    renderProfileModal(false);
    renderQuestsModal();
    renderAchievementsModal();
    renderStatsModal();
  }

  function openProfile(returnTo) {
    renderProfileModal(true);
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('profile', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function openQuests(returnTo) {
    renderQuestsModal();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('quests', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function openAchievements(returnTo) {
    renderAchievementsModal();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('achievements', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function openStats(returnTo) {
    renderStatsModal();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('stats', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function bindCloseButton(id) {
    const btn = $(id);
    if (!btn) return;
    btn.addEventListener('click', () => {
      playClick();
      if (global.DashWaveScreens) {
        global.DashWaveScreens.closeModal();
      }
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const saveProfileBtn = $('btn-save-profile');
    if (saveProfileBtn) {
      saveProfileBtn.addEventListener('click', saveProfileFromModal);
    }

    const uploadInput = $('profile-avatar-upload');
    if (uploadInput) {
      uploadInput.addEventListener('change', (ev) => {
        const file = ev.target && ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new global.FileReader();
        reader.onload = () => {
          const img = new global.Image();
          img.onload = () => {
            const maxDim = 140;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const canvas = global.document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              pendingCustomAvatar = canvas.toDataURL('image/png');
              renderAvatarIntoElement($('profile-avatar-preview'), pendingAvatarId, pendingCustomAvatar);
              renderAvatarGrid(pendingAvatarId);
              showToast('Custom photo loaded! Click SAVE to apply.');
            }
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
        uploadInput.value = '';
      });
    }

    const nameInput = $('profile-name-input');
    if (nameInput) {
      nameInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          saveProfileFromModal();
        }
      });
    }

    bindCloseButton('btn-profile-close');
    bindCloseButton('btn-quests-close');
    bindCloseButton('btn-achievements-close');
    bindCloseButton('btn-stats-close');

    refresh();
  }

  global.DashWaveMetaUI = {
    init,
    refresh,
    openProfile,
    openQuests,
    openAchievements,
    openStats
  };
})(window);
