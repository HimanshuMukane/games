(function (global) {
  'use strict';

  function rowOf(i) {
    return (i / 9) | 0;
  }

  function colOf(i) {
    return i % 9;
  }

  function boxOf(i) {
    return ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);
  }

  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Precompute the 20 unique peer indices for every cell (0..80)
  const PEERS = Array.from({ length: 81 }, (_, idx) => {
    const r = rowOf(idx);
    const c = colOf(idx);
    const br = r - (r % 3);
    const bc = c - (c % 3);
    const set = new Set();

    for (let k = 0; k < 9; k++) {
      set.add(r * 9 + k);
      set.add(k * 9 + c);
    }
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        set.add((br + dr) * 9 + bc + dc);
      }
    }
    set.delete(idx);
    return Array.from(set);
  });

  function candidates(b, i) {
    const used = new Set();
    const peers = PEERS[i];
    for (let k = 0; k < peers.length; k++) {
      const val = b[peers[k]];
      if (val !== 0) used.add(val);
    }
    const out = [];
    for (let v = 1; v <= 9; v++) {
      if (!used.has(v)) out.push(v);
    }
    return out;
  }

  function fillSolution(b) {
    const i = b.indexOf(0);
    if (i === -1) return true;
    const nums = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const valid = candidates(b, i);
    for (let k = 0; k < nums.length; k++) {
      const v = nums[k];
      if (valid.indexOf(v) !== -1) {
        b[i] = v;
        if (fillSolution(b)) return true;
        b[i] = 0;
      }
    }
    return false;
  }

  function countSolutions(b, limit) {
    let count = 0;
    (function rec() {
      if (count >= limit) return;
      let best = -1;
      let bestCands = null;
      for (let i = 0; i < 81; i++) {
        if (b[i] === 0) {
          const c = candidates(b, i);
          if (c.length === 0) return;
          if (bestCands === null || c.length < bestCands.length) {
            best = i;
            bestCands = c;
            if (c.length === 1) break;
          }
        }
      }
      if (best === -1) {
        count++;
        return;
      }
      for (let k = 0; k < bestCands.length; k++) {
        b[best] = bestCands[k];
        rec();
        b[best] = 0;
        if (count >= limit) return;
      }
    })();
    return count;
  }

  function generatePuzzle(targetGivens) {
    const b = new Array(81).fill(0);
    fillSolution(b);
    const solution = b.slice();

    const seen = new Set();
    const pairs = [];
    for (let i = 0; i < 81; i++) {
      if (seen.has(i)) continue;
      const j = 80 - i;
      seen.add(i);
      seen.add(j);
      pairs.push(i === j ? [i] : [i, j]);
    }

    let givensCount = 81;
    const order = shuffled(pairs);
    for (let pIdx = 0; pIdx < order.length; pIdx++) {
      const p = order[pIdx];
      if (givensCount - p.length < targetGivens) continue;
      const backup = p.map((idx) => b[idx]);
      p.forEach((idx) => {
        b[idx] = 0;
      });
      if (countSolutions(b, 2) !== 1) {
        p.forEach((idx, k) => {
          b[idx] = backup[k];
        });
      } else {
        givensCount -= p.length;
      }
      if (givensCount <= targetGivens) break;
    }

    return { puzzle: b, solution };
  }

  class SudokuGame {
    constructor() {
      this.modeId = 'classic';
      this.diffKey = 'medium';
      this.solution = new Array(81).fill(0);
      this.board = new Array(81).fill(0);
      this.givens = new Set();
      this.notes = Array.from({ length: 81 }, () => new Set());
      this.selected = -1;
      this.lockedDigit = 0;
      this.noteMode = false;
      this.mistakes = 0;
      this.auditTokens = Infinity;
      this.undoStack = [];
      this.seconds = 0;
      this.started = false;
      this.paused = false;
      this.status = 'idle'; // 'idle' | 'playing' | 'won' | 'lost'
    }

    getModeConfig() {
      return global.SudokuConfig.getMode(this.modeId);
    }

    getDifficultyConfig() {
      return global.SudokuConfig.getDifficulty(this.diffKey);
    }

    startRun(modeId, diffKey) {
      const cfg = global.SudokuConfig;
      const mode = cfg.getMode(modeId);
      const diff = cfg.getDifficulty(diffKey);

      this.modeId = mode.id;
      this.diffKey = diff.key;

      const generated = generatePuzzle(diff.givens);
      this.solution = generated.solution;
      this.board = generated.puzzle.slice();
      this.givens = new Set();
      for (let i = 0; i < 81; i++) {
        if (this.board[i] !== 0) this.givens.add(i);
      }
      this.notes = Array.from({ length: 81 }, () => new Set());
      this.selected = -1;
      this.lockedDigit = 0;
      this.noteMode = false;
      this.mistakes = 0;
      this.auditTokens = mode.auditTokens;
      this.undoStack = [];
      this.seconds = 0;
      this.started = false;
      this.paused = false;
      this.status = 'playing';
    }

    beginActivity() {
      if (this.status === 'playing' && !this.started) {
        this.started = true;
        return true;
      }
      return false;
    }

    setPaused(paused) {
      if (this.status !== 'playing') return;
      this.paused = Boolean(paused);
    }

    tickSecond() {
      if (this.status === 'playing' && this.started && !this.paused) {
        this.seconds += 1;
        return true;
      }
      return false;
    }

    isPeerConflict(index) {
      const v = this.board[index];
      if (v === 0) return false;
      const peers = PEERS[index];
      for (let k = 0; k < peers.length; k++) {
        if (this.board[peers[k]] === v) return true;
      }
      return false;
    }

    isSolved() {
      for (let i = 0; i < 81; i++) {
        if (this.board[i] !== this.solution[i]) return false;
      }
      return true;
    }

    isDigitComplete(digit) {
      let correct = 0;
      for (let i = 0; i < 81; i++) {
        if (this.solution[i] === digit && this.board[i] === digit) {
          correct += 1;
        }
      }
      return correct === 9;
    }

    getDigitStats() {
      const correctCounts = new Array(10).fill(0);
      for (let i = 0; i < 81; i++) {
        const v = this.board[i];
        if (v > 0 && v === this.solution[i]) {
          correctCounts[v] += 1;
        }
      }
      const complete = new Array(10).fill(false);
      const remaining = new Array(10).fill(9);
      for (let d = 1; d <= 9; d++) {
        remaining[d] = Math.max(0, 9 - correctCounts[d]);
        complete[d] = remaining[d] === 0;
      }
      return { correctCounts, remaining, complete };
    }

    getProgress() {
      const totalBlanks = 81 - this.givens.size;
      let solvedBlanks = 0;
      let emptyCount = 0;
      for (let i = 0; i < 81; i++) {
        if (this.board[i] === 0) emptyCount += 1;
        if (!this.givens.has(i) && this.board[i] === this.solution[i]) {
          solvedBlanks += 1;
        }
      }
      const percent = totalBlanks > 0 ? Math.floor((100 * solvedBlanks) / totalBlanks) : 100;
      return { solvedBlanks, totalBlanks, emptyCount, percent };
    }

    moveCursor(dr, dc) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      this.beginActivity();
      if (this.selected < 0) {
        this.selected = 0;
      } else {
        const r = Math.min(8, Math.max(0, rowOf(this.selected) + dr));
        const c = Math.min(8, Math.max(0, colOf(this.selected) + dc));
        this.selected = r * 9 + c;
      }
      return { type: 'select', index: this.selected };
    }

    clickCell(index) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (index < 0 || index >= 81) return { type: 'noop' };
      this.beginActivity();
      this.selected = index;

      if (this.lockedDigit > 0 && !this.givens.has(index) && this.board[index] === 0) {
        return this.applyInput(index, this.lockedDigit, this.noteMode);
      }

      return { type: 'select', index };
    }

    rightClickCell(index) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (index < 0 || index >= 81) return { type: 'noop' };
      this.beginActivity();
      this.selected = index;

      if (this.givens.has(index)) {
        return { type: 'select', index };
      }

      if (this.board[index] !== 0) {
        return this.eraseCell(index);
      }

      if (this.lockedDigit > 0) {
        if (this.noteMode) {
          if (this.notes[index].size > 0) {
            return this.eraseCell(index);
          }
          return this.applyInput(index, this.lockedDigit, false);
        }
        return this.applyInput(index, this.lockedDigit, true);
      }

      if (this.noteMode && this.notes[index].size > 0) {
        return this.eraseCell(index);
      }

      this.noteMode = !this.noteMode;
      return { type: 'noteModeToggle', noteMode: this.noteMode, index };
    }

    clickPadDigit(digit) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (digit < 1 || digit > 9) return { type: 'noop' };
      this.beginActivity();

      if (this.lockedDigit > 0) {
        this.lockedDigit = this.lockedDigit === digit ? 0 : digit;
        return { type: 'lock', lockedDigit: this.lockedDigit };
      }

      if (this.selected < 0 || this.givens.has(this.selected)) {
        this.lockedDigit = this.isDigitComplete(digit) ? 0 : digit;
        return { type: 'lock', lockedDigit: this.lockedDigit };
      }

      return this.applyInput(this.selected, digit, this.noteMode);
    }

    dblClickPadDigit(digit) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (digit < 1 || digit > 9) return { type: 'noop' };
      this.beginActivity();
      if (this.isDigitComplete(digit)) {
        this.lockedDigit = 0;
        return { type: 'lock', lockedDigit: 0, alreadyComplete: true };
      }
      this.lockedDigit = digit;
      return { type: 'lock', lockedDigit: digit };
    }

    toggleDigitLock() {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (this.lockedDigit > 0) {
        this.lockedDigit = 0;
        return { type: 'lock', lockedDigit: 0 };
      }
      if (this.selected >= 0 && this.board[this.selected] > 0) {
        const d = this.board[this.selected];
        if (!this.isDigitComplete(d)) {
          this.lockedDigit = d;
          return { type: 'lock', lockedDigit: d };
        }
      }
      return { type: 'lockHint' };
    }

    toggleNoteMode() {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      this.noteMode = !this.noteMode;
      return { type: 'noteModeToggle', noteMode: this.noteMode };
    }

    inputDigit(digit, forceNote) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (digit < 1 || digit > 9) return { type: 'noop' };
      this.beginActivity();
      if (this.selected < 0 || this.givens.has(this.selected)) {
        return { type: 'noCell' };
      }
      const useNote = Boolean(forceNote) || this.noteMode;
      return this.applyInput(this.selected, digit, useNote);
    }

    applyInput(index, digit, isNote) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (index < 0 || index >= 81 || this.givens.has(index)) return { type: 'noop' };

      if (isNote) {
        if (this.board[index] !== 0) return { type: 'noop' };
        const prevNotes = Array.from(this.notes[index]);
        this.undoStack.push({
          index,
          prevValue: 0,
          prevNotes,
          clearedPeerNotes: []
        });
        if (this.notes[index].has(digit)) {
          this.notes[index].delete(digit);
          return { type: 'note', index, digit, added: false };
        }
        this.notes[index].add(digit);
        return { type: 'note', index, digit, added: true };
      }

      if (this.board[index] === digit) return { type: 'noop' };

      const snapshot = {
        index,
        prevValue: this.board[index],
        prevNotes: Array.from(this.notes[index]),
        clearedPeerNotes: []
      };

      this.board[index] = digit;
      this.notes[index].clear();

      const wrongNow = digit !== this.solution[index];
      if (wrongNow) {
        this.undoStack.push(snapshot);
        this.mistakes += 1;
        const maxM = this.getModeConfig().maxMistakes;
        if (maxM !== Infinity && this.mistakes >= maxM) {
          this.status = 'lost';
          return { type: 'lose', index, digit, mistakes: this.mistakes };
        }
        return {
          type: 'wrong',
          index,
          digit,
          mistakes: this.mistakes,
          remainingStrikes: maxM === Infinity ? Infinity : maxM - this.mistakes
        };
      }

      // Valid placement: auto-clear matching pencil notes in peer row, column & 3x3 box
      const peers = PEERS[index];
      for (let k = 0; k < peers.length; k++) {
        const p = peers[k];
        if (this.notes[p].has(digit)) {
          this.notes[p].delete(digit);
          snapshot.clearedPeerNotes.push({ index: p, digit });
        }
      }

      this.undoStack.push(snapshot);

      const digitDone = this.isDigitComplete(digit);
      if (digitDone && this.lockedDigit === digit) {
        this.lockedDigit = 0;
      }

      if (this.isSolved()) {
        this.status = 'won';
        return {
          type: 'win',
          index,
          digit,
          digitDone,
          clearedPeersCount: snapshot.clearedPeerNotes.length
        };
      }

      return {
        type: 'good',
        index,
        digit,
        digitDone,
        clearedPeersCount: snapshot.clearedPeerNotes.length
      };
    }

    eraseSelected() {
      if (this.selected < 0) return { type: 'noop' };
      return this.eraseCell(this.selected);
    }

    eraseCell(index) {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (index < 0 || index >= 81 || this.givens.has(index)) return { type: 'noop' };
      if (this.board[index] === 0 && this.notes[index].size === 0) return { type: 'noop' };

      this.beginActivity();
      this.undoStack.push({
        index,
        prevValue: this.board[index],
        prevNotes: Array.from(this.notes[index]),
        clearedPeerNotes: []
      });

      this.board[index] = 0;
      this.notes[index].clear();
      return { type: 'erase', index };
    }

    undo() {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      if (this.undoStack.length === 0) return { type: 'emptyUndo' };

      this.beginActivity();
      const entry = this.undoStack.pop();
      this.board[entry.index] = entry.prevValue;
      this.notes[entry.index] = new Set(entry.prevNotes);

      for (let k = 0; k < entry.clearedPeerNotes.length; k++) {
        const peer = entry.clearedPeerNotes[k];
        if (this.board[peer.index] === 0) {
          this.notes[peer.index].add(peer.digit);
        }
      }

      this.selected = entry.index;
      return { type: 'undo', index: entry.index };
    }

    checkBoard() {
      if (this.status !== 'playing' || this.paused) return { type: 'noop' };
      const mode = this.getModeConfig();
      if (mode.auditTokens !== Infinity && this.auditTokens <= 0) {
        return { type: 'noTokens' };
      }

      this.beginActivity();
      if (mode.auditTokens !== Infinity) {
        this.auditTokens -= 1;
      }

      const wrongIndices = [];
      let emptyCount = 0;
      for (let i = 0; i < 81; i++) {
        if (this.board[i] === 0) {
          emptyCount += 1;
        } else if (this.board[i] !== this.solution[i]) {
          wrongIndices.push(i);
        }
      }

      if (wrongIndices.length === 0 && emptyCount === 0) {
        this.status = 'won';
        return { type: 'win', wrongIndices, emptyCount, auditTokens: this.auditTokens };
      }

      return {
        type: 'check',
        wrongIndices,
        emptyCount,
        auditTokens: this.auditTokens
      };
    }
  }

  global.SudokuEngine = {
    rowOf,
    colOf,
    boxOf,
    generatePuzzle,
    SudokuGame
  };
})(window);
