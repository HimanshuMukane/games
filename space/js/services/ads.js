(function (global) {
  'use strict';

  /**
   * Simulated rewarded ad overlay controller driving #screen-ad.
   */
  const DEFAULT_DURATION_MS = 2800;
  let activeCleanup = null;

  function watchRewardedAd(options = {}) {
    const {
      title = 'Sponsor Transmission',
      subtitle = 'Watch signal boost to claim reward',
      rewardLabel = '+25 Gems',
      durationMs = DEFAULT_DURATION_MS,
      onComplete,
      onCancel
    } = options;

    if (typeof activeCleanup === 'function') {
      activeCleanup(false);
    }

    const modal = global.document.getElementById('screen-ad');
    const titleEl = global.document.getElementById('ad-title');
    const subtitleEl = global.document.getElementById('ad-subtitle');
    const rewardEl = global.document.getElementById('ad-reward');
    const progressEl = global.document.getElementById('ad-progress-fill');
    const countdownEl = global.document.getElementById('ad-countdown');
    const cancelBtn = global.document.getElementById('btn-ad-cancel');

    const totalMs = Math.max(500, Number(durationMs) || DEFAULT_DURATION_MS);

    if (!modal) {
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    if (titleEl) titleEl.textContent = title;
    if (subtitleEl) subtitleEl.textContent = subtitle;
    if (rewardEl) rewardEl.textContent = rewardLabel;
    if (progressEl) progressEl.style.width = '0%';
    if (countdownEl) countdownEl.textContent = `${(totalMs / 1000).toFixed(1)}s`;

    modal.classList.remove('hidden');
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');

    let rafId = null;
    let finished = false;
    const startTime = global.performance.now();

    function closeModal() {
      modal.classList.add('hidden');
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    }

    function cleanup(triggerCancel) {
      if (finished) return;
      finished = true;

      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (cancelBtn) {
        cancelBtn.removeEventListener('click', handleCancel);
      }
      activeCleanup = null;
      closeModal();

      if (triggerCancel && typeof onCancel === 'function') {
        onCancel();
      }
    }

    function handleCancel() {
      if (global.DashWaveAudio && typeof global.DashWaveAudio.playClick === 'function') {
        global.DashWaveAudio.playClick();
      }
      cleanup(true);
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', handleCancel);
    }

    activeCleanup = cleanup;

    function tick(now) {
      if (finished) return;

      const elapsed = now - startTime;
      const ratio = Math.min(1, Math.max(0, elapsed / totalMs));
      const remainingSec = Math.max(0, (totalMs - elapsed) / 1000);

      if (progressEl) {
        progressEl.style.width = `${(ratio * 100).toFixed(2)}%`;
      }
      if (countdownEl) {
        countdownEl.textContent = `${remainingSec.toFixed(1)}s`;
      }

      if (ratio >= 1) {
        cleanup(false);
        if (typeof onComplete === 'function') {
          onComplete();
        }
        return;
      }

      rafId = global.requestAnimationFrame(tick);
    }

    rafId = global.requestAnimationFrame(tick);
  }

  global.DashWaveAds = {
    watchRewardedAd
  };
})(window);
