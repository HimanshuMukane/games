(function (global) {
  'use strict';

  /**
   * Ship Hangar (#screen-shop) & Gem Store IAP modal (#screen-gem-store) controller.
   */
  let initialized = false;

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
        particleCount: 70,
        spread: 68,
        origin: { y: 0.62 },
        ...(options || {})
      });
    }
  }

  function syncGems() {
    if (!global.DashWaveStorage) return;
    const gems = String(global.DashWaveStorage.getGems());
    ['home-gems', 'shop-gems', 'levels-gems', 'store-gems'].forEach((id) => {
      const el = $(id);
      if (el) el.textContent = gems;
    });
  }

  let inspectedShipId = null;

  function updateSpotlight(ship) {
    if (!ship) return;
    inspectedShipId = ship.id;

    const imgEl = $('shop-spotlight-img');
    const nameEl = $('shop-spotlight-name');
    const statusEl = $('shop-spotlight-status');
    const trailEl = $('shop-spotlight-trail');

    if (imgEl) imgEl.src = ship.file;
    if (nameEl) nameEl.textContent = ship.name;
    if (trailEl) {
      trailEl.textContent = (ship.trailHex || '#38bdf8').toUpperCase();
      trailEl.style.color = ship.trailHex || '#38bdf8';
    }

    if (statusEl && global.DashWaveStorage) {
      const equippedId = global.DashWaveStorage.getEquippedShip();
      const owned = global.DashWaveStorage.isShipUnlocked(ship.id);
      if (ship.id === equippedId) {
        statusEl.textContent = 'EQUIPPED';
        statusEl.style.background = '#38bdf8';
        statusEl.style.color = '#040714';
      } else if (owned) {
        statusEl.textContent = 'OWNED';
        statusEl.style.background = '#34d399';
        statusEl.style.color = '#040714';
      } else {
        statusEl.textContent = `◆ ${ship.price} GEMS`;
        statusEl.style.background = '#facc15';
        statusEl.style.color = '#140b00';
      }
    }
  }

  function renderShop() {
    const grid = $('shop-grid');
    if (!grid || !global.DashWaveCatalog || !global.DashWaveStorage) return;

    const ships = global.DashWaveCatalog.SHIPS || [];
    const equippedId = global.DashWaveStorage.getEquippedShip();

    if (!inspectedShipId) {
      inspectedShipId = equippedId;
    }
    const currentInspected = ships.find((s) => s.id === inspectedShipId) || ships[0];
    updateSpotlight(currentInspected);

    grid.innerHTML = '';

    ships.forEach((ship) => {
      const owned = global.DashWaveStorage.isShipUnlocked(ship.id);
      const equipped = ship.id === equippedId;
      const isInspected = ship.id === inspectedShipId;

      const item = global.document.createElement('div');
      item.className = 'shop-frame-item';
      if (equipped) item.classList.add('equipped');
      if (isInspected) item.classList.add('selected');

      const img = global.document.createElement('img');
      img.className = 'shop-frame-ship-img';
      img.src = ship.file;
      img.alt = ship.name;
      img.loading = 'lazy';
      item.appendChild(img);

      // Price / Status pill at bottom border (partially inside & outside)
      const priceTag = global.document.createElement('button');
      priceTag.type = 'button';
      priceTag.className = 'shop-frame-price-tag';

      if (equipped) {
        priceTag.classList.add('tag-equipped');
        priceTag.textContent = 'EQUIPPED';
      } else if (owned) {
        priceTag.classList.add('tag-owned');
        priceTag.textContent = 'EQUIP';
      } else {
        priceTag.classList.add('tag-buy');
        priceTag.innerHTML = `<span>💎</span><span>${ship.price}</span>`;
      }

      function handleAction(ev) {
        if (ev) ev.stopPropagation();
        playClick();
        updateSpotlight(ship);

        if (equipped) return;

        if (owned) {
          if (global.DashWaveStorage.equipShip(ship.id)) {
            if (global.DashWaveGame && typeof global.DashWaveGame.refreshShip === 'function') {
              global.DashWaveGame.refreshShip();
            }
            refresh();
            if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
              global.DashWaveHomeUI.refresh();
            }
            if (global.DashWaveScreens) {
              global.DashWaveScreens.showToast(`${ship.name} equipped!`);
            }
          }
        } else {
          const unlocked = global.DashWaveStorage.unlockShip(ship.id, ship.price);
          if (!unlocked) {
            if (global.DashWaveScreens) {
              global.DashWaveScreens.showToast(`Need ${ship.price} Gems! Tap + to visit Gem Store.`);
            }
            return;
          }

          playUnlock();
          fireConfetti({ particleCount: 65, spread: 60 });
          if (global.DashWaveGame && typeof global.DashWaveGame.refreshShip === 'function') {
            global.DashWaveGame.refreshShip();
          }
          refresh();
          if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
            global.DashWaveHomeUI.refresh();
          }
          if (global.DashWaveScreens) {
            global.DashWaveScreens.showToast(`Unlocked & equipped ${ship.name}!`);
          }
        }
      }

      priceTag.addEventListener('click', handleAction);
      item.addEventListener('click', () => {
        playClick();
        updateSpotlight(ship);
        renderShop();
      });

      item.appendChild(priceTag);
      grid.appendChild(item);
    });
  }

  function renderGemStore() {
    const grid = $('gem-packs-grid');
    if (!grid || !global.DashWaveCatalog || !global.DashWaveStorage) return;

    const packs = global.DashWaveCatalog.GEM_PACKS || [];
    grid.innerHTML = '';

    packs.forEach((pack) => {
      const card = global.document.createElement('article');
      card.className = 'gem-pack-card';
      if (pack.badge === 'POPULAR') card.classList.add('popular');
      if (pack.badge === 'BEST VALUE') card.classList.add('best-value');

      if (pack.badge) {
        const badge = global.document.createElement('span');
        badge.className = 'holo-pack-badge';
        badge.textContent = pack.badge;
        card.appendChild(badge);
      }

      const amount = global.document.createElement('div');
      amount.className = 'pack-amount';
      amount.innerHTML = `<img src="assets/icons/gem.svg" alt="" class="pack-gem-mini" /><span>${pack.gems}</span>`;

      const visual = global.document.createElement('div');
      visual.className = 'pack-holo-visual';
      visual.innerHTML = `<img src="assets/icons/gem.svg" alt="" class="pack-center-gem" />`;

      const title = global.document.createElement('div');
      title.className = 'pack-title';
      title.textContent = pack.name;

      const buyBtn = global.document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = pack.badge ? 'holo-gold-btn pack-buy-btn' : 'holo-cyan-btn pack-buy-btn';
      buyBtn.textContent = pack.priceLabel || 'PURCHASE';

      buyBtn.addEventListener('click', () => {
        global.DashWaveStorage.addGems(pack.gems);
        playUnlock();
        fireConfetti({ particleCount: 85, spread: 75 });
        refresh();
        if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
          global.DashWaveHomeUI.refresh();
        }
        if (global.DashWaveScreens) {
          global.DashWaveScreens.showToast(`+${pack.gems} Gems added to your vault!`);
        }
      });

      card.appendChild(amount);
      card.appendChild(visual);
      card.appendChild(title);
      card.appendChild(buyBtn);
      grid.appendChild(card);
    });
  }

  function openShop(returnTo) {
    refresh();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('shop', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function openGemStore(returnTo) {
    syncGems();
    renderGemStore();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('gem-store', returnTo || global.DashWaveScreens.getCurrent());
    }
  }

  function refresh() {
    syncGems();
    renderShop();
    renderGemStore();
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const shopBackBtn = $('btn-shop-back');
    if (shopBackBtn) {
      shopBackBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveScreens) {
          global.DashWaveScreens.closeModal();
        }
      });
    }

    const addGemMappings = [
      { id: 'btn-add-gems-home', returnTo: 'home' },
      { id: 'btn-add-gems-shop', returnTo: 'shop' },
      { id: 'btn-add-gems-levels', returnTo: 'level-select' }
    ];

    addGemMappings.forEach(({ id, returnTo }) => {
      const btn = $(id);
      if (btn) {
        btn.addEventListener('click', () => {
          playClick();
          openGemStore(returnTo);
        });
      }
    });

    const freeGemsBtn = $('btn-ad-free-gems');
    if (freeGemsBtn) {
      freeGemsBtn.addEventListener('click', () => {
        playClick();
        if (!global.DashWaveAds || typeof global.DashWaveAds.watchRewardedAd !== 'function') {
          return;
        }
        global.DashWaveAds.watchRewardedAd({
          title: 'Subspace Gem Drop',
          subtitle: 'Decoding sponsor beacon for bonus Gems',
          rewardLabel: '+15 Gems',
          onComplete: () => {
            if (global.DashWaveStorage) {
              global.DashWaveStorage.addGems(15);
            }
            playUnlock();
            fireConfetti({ particleCount: 65, spread: 65 });
            refresh();
            if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
              global.DashWaveHomeUI.refresh();
            }
            if (global.DashWaveScreens) {
              global.DashWaveScreens.showToast('+15 Gems claimed!');
            }
          }
        });
      });
    }

    const storeCloseBtn = $('btn-store-close');
    if (storeCloseBtn) {
      storeCloseBtn.addEventListener('click', () => {
        playClick();
        if (global.DashWaveScreens) {
          global.DashWaveScreens.closeModal();
        }
      });
    }

    refresh();
  }

  global.DashWaveShopUI = {
    init,
    openShop,
    openGemStore,
    syncGems,
    refresh
  };
})(window);
