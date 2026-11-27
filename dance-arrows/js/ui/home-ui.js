(function (global) {
  'use strict';

  /**
   * Home screen controller: mode cards (Classic / Mirror Steps), per-card difficulty pickers,
   * best score/grade displays, key-preset toggle, mute button, and keyboard navigation.
   */
  const C = global.DanceArrowsConfig;
  const Storage = global.DanceArrowsStorage;
  const Audio = global.DanceArrowsAudio;

  let initialized = false;
  let onStartCallback = null;
  let onKeyPresetChange = null;
  let onMuteChange = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function refreshModeCard(modeId) {
    const card = $(modeId === 'mirror' ? 'card-mirror' : 'card-classic');
    if (!card) return;

    const selectedMode = Storage.getSelectedMode();
    card.classList.toggle('is-selected', selectedMode === modeId);

    const diffKey = Storage.getDifficulty(modeId);
    const diffCfg = C.getDiff(diffKey);

    const diffBtns = card.querySelectorAll('.diff-btn');
    diffBtns.forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.diff === diffKey);
    });

    const descEl = $(modeId + '-diff-desc');
    if (descEl) {
      descEl.textContent = diffCfg.desc;
    }

    const rec = Storage.getRecord(modeId, diffKey);
    const scoreEl = $(modeId + '-best-score');
    const gradeEl = $(modeId + '-best-grade');

    if (scoreEl) {
      scoreEl.textContent = rec && rec.bestScore > 0
        ? String(rec.bestScore).padStart(6, '0')
        : '——';
    }
    if (gradeEl) {
      const g = rec && rec.bestGrade ? rec.bestGrade : '—';
      gradeEl.textContent = g;
      gradeEl.dataset.grade = g;
    }
  }

  function refresh() {
    refreshModeCard('classic');
    refreshModeCard('mirror');

    const keysLabel = $('home-keys-label');
    if (keysLabel) {
      const preset = C.getKeyPreset(Storage.getKeyPreset());
      keysLabel.textContent = preset.label;
    }

    const muteBtn = $('btn-home-mute');
    const muteLabel = $('home-mute-label');
    const muted = Storage.isMuted();
    if (muteBtn) {
      muteBtn.classList.toggle('is-muted', muted);
      const icon = muteBtn.querySelector('.mute-icon');
      if (icon) icon.textContent = muted ? '🔇' : '🔊';
    }
    if (muteLabel) {
      muteLabel.textContent = muted ? 'MUTED' : 'SOUND ON';
    }
  }

  function selectMode(modeId, playSound) {
    const valid = modeId === 'mirror' ? 'mirror' : 'classic';
    if (Storage.getSelectedMode() !== valid) {
      Storage.setSelectedMode(valid);
      if (playSound) Audio.uiSnd();
    }
    refresh();
  }

  function setCardDifficulty(modeId, diffKey, playSound) {
    Storage.setSelectedMode(modeId);
    Storage.setDifficulty(modeId, diffKey);
    if (playSound) Audio.uiSnd();
    refresh();
  }

  function cycleSelectedMode(dir) {
    const order = C.MODE_ORDER;
    const cur = Storage.getSelectedMode();
    const next = order[(order.indexOf(cur) + dir + order.length) % order.length];
    Storage.setSelectedMode(next);
    Audio.uiSnd();
    refresh();
  }

  function cycleSelectedDifficulty(dir) {
    const modeId = Storage.getSelectedMode();
    const order = C.DIFF_ORDER;
    const cur = Storage.getDifficulty(modeId);
    const next = order[(order.indexOf(cur) + dir + order.length) % order.length];
    Storage.setDifficulty(modeId, next);
    Audio.uiSnd();
    refresh();
  }

  function startSelected(modeOverride) {
    const modeId = modeOverride || Storage.getSelectedMode();
    Storage.setSelectedMode(modeId);
    const diffKey = Storage.getDifficulty(modeId);
    if (typeof onStartCallback === 'function') {
      onStartCallback({ modeId, diffKey });
    }
  }

  function handleKeyDown(e) {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      e.preventDefault();
      cycleSelectedMode(-1);
      return true;
    }
    if (code === 'ArrowRight' || code === 'KeyD') {
      e.preventDefault();
      cycleSelectedMode(1);
      return true;
    }
    if (code === 'Digit1' || code === 'Numpad1') {
      e.preventDefault();
      selectMode('classic', true);
      return true;
    }
    if (code === 'Digit2' || code === 'Numpad2') {
      e.preventDefault();
      selectMode('mirror', true);
      return true;
    }
    if (code === 'ArrowUp') {
      e.preventDefault();
      cycleSelectedDifficulty(1);
      return true;
    }
    if (code === 'ArrowDown') {
      e.preventDefault();
      cycleSelectedDifficulty(-1);
      return true;
    }
    if (code === 'KeyE') {
      e.preventDefault();
      setCardDifficulty(Storage.getSelectedMode(), 'easy', true);
      return true;
    }
    if (code === 'KeyN') {
      e.preventDefault();
      setCardDifficulty(Storage.getSelectedMode(), 'normal', true);
      return true;
    }
    if (code === 'KeyH') {
      e.preventDefault();
      setCardDifficulty(Storage.getSelectedMode(), 'hard', true);
      return true;
    }
    if (code === 'Enter' || code === 'Space') {
      e.preventDefault();
      startSelected();
      return true;
    }
    return false;
  }

  function init(opts) {
    if (initialized) return;
    initialized = true;

    onStartCallback = opts && opts.onStart ? opts.onStart : null;
    onKeyPresetChange = opts && opts.onToggleKeys ? opts.onToggleKeys : null;
    onMuteChange = opts && opts.onToggleMute ? opts.onToggleMute : null;

    ['classic', 'mirror'].forEach((modeId) => {
      const card = $(modeId === 'mirror' ? 'card-mirror' : 'card-classic');
      if (!card) return;
      card.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) return;
        selectMode(modeId, true);
      });
    });

    global.document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        btn.blur();
        setCardDifficulty(btn.dataset.mode, btn.dataset.diff, true);
      });
    });

    const startClassic = $('btn-start-classic');
    if (startClassic) {
      startClassic.addEventListener('click', (ev) => {
        ev.stopPropagation();
        startClassic.blur();
        startSelected('classic');
      });
    }

    const startMirror = $('btn-start-mirror');
    if (startMirror) {
      startMirror.addEventListener('click', (ev) => {
        ev.stopPropagation();
        startMirror.blur();
        startSelected('mirror');
      });
    }

    const homeKeysBtn = $('btn-home-keys');
    if (homeKeysBtn) {
      homeKeysBtn.addEventListener('click', () => {
        homeKeysBtn.blur();
        if (typeof onKeyPresetChange === 'function') onKeyPresetChange();
      });
    }

    const homeMuteBtn = $('btn-home-mute');
    if (homeMuteBtn) {
      homeMuteBtn.addEventListener('click', () => {
        homeMuteBtn.blur();
        if (typeof onMuteChange === 'function') onMuteChange();
      });
    }

    refresh();
  }

  global.DanceArrowsHomeUI = {
    init,
    refresh,
    handleKeyDown,
    startSelected
  };
})(window);
