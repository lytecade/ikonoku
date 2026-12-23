// ============================================================
// Ikonoku — Cyberpunk Color Sudoku
// Pure HTML5 Canvas + JavaScript, no external libraries
// ============================================================

(function () {
  "use strict";

  // ---- Polyfill: roundRect ----
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (w <= 0 || h <= 0) return this;
      if (typeof r === "number") r = [r, r, r, r];
      else if (!r) r = [0, 0, 0, 0];
      var maxR = Math.min(w, h) / 2;
      var rtl = clamp(r[0] || 0, 0, maxR);
      var rtr = clamp(r[1] || 0, 0, maxR);
      var rbr = clamp(r[2] || 0, 0, maxR);
      var rbl = clamp(r[3] || 0, 0, maxR);
      this.moveTo(x + rtl, y);
      this.lineTo(x + w - rtr, y);
      this.quadraticCurveTo(x + w, y, x + w, y + rtr);
      this.lineTo(x + w, y + h - rbr);
      this.quadraticCurveTo(x + w, y + h, x + w - rbr, y + h);
      this.lineTo(x + rbl, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - rbl);
      this.lineTo(x, y + rtl);
      this.quadraticCurveTo(x, y, x + rtl, y);
      this.closePath();
      return this;
    };
  }

  // ---- Resurrect 64 Palette (strict) ----
  var COLORS = {
    black:     "#2e222f",
    navy:      "#2e222f",
    panel:     "#3e3546",
    slate:     "#3e3546",
    border:    "#625565",
    gray:      "#9babb2",
    muted:     "#7f708a",
    white:     "#ffffff",
    crimson:   "#e83b3b",
    crimsonDk: "#ae2334",
    crimsonLt: "#f68181",
    orange:    "#f79617",
    orangeDk:  "#cd683d",
    orangeLt:  "#fbb954",
    lemon:     "#fbff86",
    lemonDk:   "#d5e04b",
    yellow:    "#f9c22b",
    emerald:   "#1ebc73",
    emeraldDk: "#165a4c",
    lime:      "#91db69",
    teal:      "#0b8a8f",
    tealDk:    "#0b5e65",
    tealLt:    "#30e1b9",
    steelBlue: "#4d65b4",
    skyBlue:   "#4d9be6",
    iceBlue:   "#8fd3ff",
    violet:    "#905ea9",
    violetDk:  "#6b3e75",
    violetLt:  "#a884f3",
    orchid:    "#eaaded",
    orchidDk:  "#cf657f",
    pearl:     "#c7dcd0",
  };

  function rgba(hex, alpha) {
    var h = hex.replace("#", "");
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  // 9 maximally separated Resurrect 64 playable color blocks (min ΔE ≥ 31.5)
  var GAME_COLORS = [
    COLORS.crimson, // 1 Crimson
    COLORS.orange,  // 2 Tangerine
    COLORS.lemon,   // 3 Lemon Yellow
    COLORS.emerald, // 4 Emerald
    COLORS.teal,    // 5 Deep Teal
    COLORS.skyBlue, // 6 Sky Blue
    COLORS.violet,  // 7 Royal Violet
    COLORS.orchid,  // 8 Blossom Orchid
    COLORS.pearl,   // 9 Ice Pearl
  ];

  // Hue-shifted 3-tone bevel ramps strictly from Resurrect 64
  var GAME_COLOR_RAMPS = [
    { base: COLORS.crimson, dark: COLORS.crimsonDk, light: COLORS.crimsonLt },
    { base: COLORS.orange,  dark: COLORS.orangeDk,  light: COLORS.orangeLt  },
    { base: COLORS.lemon,   dark: COLORS.lemonDk,   light: COLORS.white     },
    { base: COLORS.emerald, dark: COLORS.emeraldDk, light: COLORS.lime      },
    { base: COLORS.teal,    dark: COLORS.tealDk,    light: COLORS.tealLt    },
    { base: COLORS.skyBlue, dark: COLORS.steelBlue, light: COLORS.iceBlue   },
    { base: COLORS.violet,  dark: COLORS.violetDk,  light: COLORS.violetLt  },
    { base: COLORS.orchid,  dark: COLORS.orchidDk,  light: COLORS.white     },
    { base: COLORS.pearl,   dark: COLORS.gray,      light: COLORS.white     },
  ];

  // ---- Game States ----
  var STATE_TITLE = 0;
  var STATE_DIFFICULTY = 1;
  var STATE_PLAYING = 2;
  var STATE_WIN = 3;

  // ---- Timing Constants (ms) ----
  var HOLD_CLEAR_DURATION = 2000;
  var HOLD_VISUAL_DELAY = 120;
  var FLASH_DURATION = 520;
  var CLEAR_EFFECT_DURATION = 380;
  var WIN_INPUT_GRACE_MS = 400;

  // ---- Difficulty Config ----
  var DIFF_CONFIG = {
    Easy:   { removed: 30, label: "EASY" },
    Medium: { removed: 45, label: "MEDIUM" },
    Hard:   { removed: 55, label: "HARD" },
  };
  var DIFF_KEYS = ["Easy", "Medium", "Hard"];
  var DIFF_LABELS = ["EASY", "MEDIUM", "HARD"];
  var DIFF_DESCS  = ["~51 clues shown", "~36 clues shown", "~26 clues shown"];
  var DIFF_COLORS = [COLORS.lime, COLORS.orange, COLORS.crimson];

  // ---- Web Audio SFX Engine (Pure Procedural, C-Major Pentatonic) ----
  var sfx = (function () {
    var MUTE_KEY = "ikonoku_muted";
    var COLOR_NOTES = [
      523.25, // 1 C5
      587.33, // 2 D5
      659.25, // 3 E5
      783.99, // 4 G5
      880.00, // 5 A5
      1046.50, // 6 C6
      1174.66, // 7 D6
      1318.51, // 8 E6
      1567.98, // 9 G6
    ];

    var audioCtx = null;
    var masterGain = null;
    var compressor = null;
    var noiseBuffer = null;
    var unlocked = false;
    var muted = false;
    var lastEvent = null;
    var eventCounts = {};

    try {
      muted = window.localStorage && window.localStorage.getItem(MUTE_KEY) === "1";
    } catch (_) {
      muted = false;
    }

    function saveMute() {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
        }
      } catch (_) {}
    }

    function record(name) {
      lastEvent = name;
      eventCounts[name] = (eventCounts[name] || 0) + 1;
    }

    function ensureContext() {
      if (audioCtx) return audioCtx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        audioCtx = new AC();
        compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, audioCtx.currentTime);
        compressor.knee.setValueAtTime(18, audioCtx.currentTime);
        compressor.ratio.setValueAtTime(6, audioCtx.currentTime);
        compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
        compressor.release.setValueAtTime(0.12, audioCtx.currentTime);

        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : 0.45, audioCtx.currentTime);

        masterGain.connect(compressor);
        compressor.connect(audioCtx.destination);

        // Reusable short white-noise buffer
        var sampleCount = Math.floor(audioCtx.sampleRate * 0.25);
        noiseBuffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < sampleCount; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch (_) {
        audioCtx = null;
        return null;
      }
      return audioCtx;
    }

    function canPlay() {
      if (muted) return false;
      var ac = ensureContext();
      if (!ac) return false;
      if (ac.state === "suspended") {
        try { ac.resume(); } catch (_) {}
      }
      return ac.state === "running";
    }

    function playTone(opts) {
      if (!canPlay()) return;
      var ac = audioCtx;
      var t0 = ac.currentTime + (opts.delay || 0);
      var dur = opts.dur || 0.1;
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = opts.type || "triangle";
      osc.frequency.setValueAtTime(opts.freq, t0);
      if (opts.freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
      }
      var peak = opts.gain || 0.2;
      var attack = Math.min(opts.attack || 0.006, dur * 0.4);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function playNoise(opts) {
      if (!canPlay() || !noiseBuffer) return;
      var ac = audioCtx;
      var t0 = ac.currentTime + (opts.delay || 0);
      var dur = Math.min(opts.dur || 0.08, 0.24);
      var src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = ac.createBiquadFilter();
      filter.type = opts.filterType || "bandpass";
      filter.frequency.setValueAtTime(opts.freq || 1200, t0);
      filter.Q.setValueAtTime(opts.q || 1.5, t0);
      var gain = ac.createGain();
      gain.gain.setValueAtTime(opts.gain || 0.08, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start(t0);
      src.stop(t0 + dur + 0.01);
    }

    function unlock() {
      var ac = ensureContext();
      if (!ac) return false;
      if (ac.state === "suspended") {
        try { ac.resume(); } catch (_) {}
      }
      if (!unlocked) {
        unlocked = true;
        // Silent tick to unlock iOS/Safari audio pipeline
        try {
          var buf = ac.createBuffer(1, 1, 22050);
          var src = ac.createBufferSource();
          src.buffer = buf;
          src.connect(ac.destination);
          src.start(0);
        } catch (_) {}
      }
      return true;
    }

    function toggleMute() {
      muted = !muted;
      saveMute();
      if (masterGain && audioCtx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, audioCtx.currentTime, 0.015);
      }
      playMuteToggle();
      return muted;
    }

    function playUiStart() {
      record("uiStart");
      playTone({ type: "triangle", freq: 392.00, dur: 0.08, gain: 0.18 });
      playTone({ type: "triangle", freq: 523.25, delay: 0.055, dur: 0.11, gain: 0.2 });
      playTone({ type: "sine", freq: 783.99, delay: 0.11, dur: 0.16, gain: 0.18 });
    }

    function playUiNav() {
      record("uiNav");
      playTone({ type: "triangle", freq: 620, freqEnd: 740, dur: 0.055, gain: 0.11 });
    }

    function playGameStart() {
      record("gameStart");
      playTone({ type: "triangle", freq: 261.63, dur: 0.09, gain: 0.18 });
      playTone({ type: "triangle", freq: 329.63, delay: 0.05, dur: 0.09, gain: 0.18 });
      playTone({ type: "triangle", freq: 392.00, delay: 0.10, dur: 0.1, gain: 0.18 });
      playTone({ type: "sine", freq: 523.25, delay: 0.15, dur: 0.24, gain: 0.22 });
    }

    function playCursorMove(r, c) {
      record("cursorMove");
      var base = 220 + (r * 14) + (c * 10);
      playTone({ type: "sine", freq: base, freqEnd: base * 1.06, dur: 0.032, gain: 0.045 });
    }

    function playFocusToggle(toPalette) {
      record("focusToggle");
      playTone({
        type: "triangle",
        freq: toPalette ? 440 : 587.33,
        freqEnd: toPalette ? 659.25 : 392.00,
        dur: 0.075,
        gain: 0.12,
      });
    }

    function playColorSelect(idx) {
      record("colorSelect");
      var note = COLOR_NOTES[clamp(idx, 0, 8)];
      playTone({ type: "triangle", freq: note, dur: 0.09, gain: 0.15 });
      playTone({ type: "sine", freq: note * 0.5, dur: 0.07, gain: 0.06 });
    }

    function playTilePlace(idx) {
      record("tilePlace");
      var note = COLOR_NOTES[clamp(idx, 0, 8)];
      playTone({ type: "triangle", freq: note, dur: 0.16, gain: 0.22 });
      playTone({ type: "sine", freq: note * 1.5, delay: 0.015, dur: 0.12, gain: 0.08 });
      playNoise({ filterType: "highpass", freq: 2400, dur: 0.025, gain: 0.03 });
    }

    function playUnitComplete(count) {
      record("unitComplete");
      var n = Math.max(1, count || 1);
      var chord = [523.25, 659.25, 783.99, 1046.50];
      var steps = Math.min(chord.length, 2 + n);
      for (var i = 0; i < steps; i++) {
        playTone({
          type: "sine",
          freq: chord[i],
          delay: 0.06 + i * 0.055,
          dur: 0.26,
          gain: 0.16,
        });
      }
    }

    function playConflict() {
      record("conflict");
      playTone({ type: "sawtooth", freq: 155, freqEnd: 110, dur: 0.14, gain: 0.13 });
      playTone({ type: "square", freq: 116.54, freqEnd: 92.5, delay: 0.04, dur: 0.13, gain: 0.09 });
      playNoise({ filterType: "lowpass", freq: 650, dur: 0.07, gain: 0.06 });
    }

    function playLocked() {
      record("locked");
      playTone({ type: "square", freq: 196, freqEnd: 164.81, dur: 0.065, gain: 0.08 });
      playTone({ type: "square", freq: 164.81, delay: 0.05, dur: 0.06, gain: 0.06 });
    }

    function playHoldTick(step) {
      record("holdTick");
      var freqs = [329.63, 440.00, 587.33];
      var freq = freqs[clamp((step || 1) - 1, 0, 2)];
      playTone({ type: "sine", freq: freq, dur: 0.055, gain: 0.09 });
    }

    function playTileClear() {
      record("tileClear");
      playTone({ type: "triangle", freq: 523.25, freqEnd: 196, dur: 0.15, gain: 0.17 });
      playNoise({ filterType: "bandpass", freq: 1100, q: 1.2, dur: 0.09, gain: 0.06 });
    }

    function playPuzzleWin() {
      record("puzzleWin");
      var notes = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];
      for (var i = 0; i < notes.length; i++) {
        playTone({
          type: i % 2 === 0 ? "triangle" : "sine",
          freq: notes[i],
          delay: i * 0.075,
          dur: i === notes.length - 1 ? 0.52 : 0.24,
          gain: 0.19,
        });
      }
      playTone({ type: "sine", freq: 523.25, delay: 0.42, dur: 0.6, gain: 0.13 });
      playTone({ type: "sine", freq: 783.99, delay: 0.42, dur: 0.6, gain: 0.11 });
    }

    function playUiBack() {
      record("uiBack");
      playTone({ type: "triangle", freq: 440, freqEnd: 293.66, dur: 0.095, gain: 0.13 });
    }

    function playMuteToggle() {
      record("muteToggle");
      if (!muted) {
        playTone({ type: "sine", freq: 659.25, dur: 0.07, gain: 0.14 });
        playTone({ type: "sine", freq: 880.00, delay: 0.05, dur: 0.08, gain: 0.12 });
      }
    }

    function getState() {
      return {
        unlocked: unlocked,
        muted: muted,
        supported: !!(window.AudioContext || window.webkitAudioContext),
        lastEvent: lastEvent,
        eventCounts: Object.assign({}, eventCounts),
      };
    }

    return {
      unlock: unlock,
      isMuted: function () { return muted; },
      toggleMute: toggleMute,
      playUiStart: playUiStart,
      playUiNav: playUiNav,
      playGameStart: playGameStart,
      playCursorMove: playCursorMove,
      playFocusToggle: playFocusToggle,
      playColorSelect: playColorSelect,
      playTilePlace: playTilePlace,
      playUnitComplete: playUnitComplete,
      playConflict: playConflict,
      playLocked: playLocked,
      playHoldTick: playHoldTick,
      playTileClear: playTileClear,
      playPuzzleWin: playPuzzleWin,
      playUiBack: playUiBack,
      playMuteToggle: playMuteToggle,
      getState: getState,
    };
  })();

  // ---- Canvas & Context ----
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");

  // ---- Game State Variables ----
  var gameState = STATE_TITLE;
  var difficulty = "Medium";
  var solvedBoard = [];
  var puzzleBoard = [];
  var initialBoard = [];
  var cellGrid = [];

  var selectedColor = 1;
  var cursorRow = 0;
  var cursorCol = 0;
  var paletteCursor = 0;

  // Input focus: "grid" or "palette"
  var inputFocus = "grid";

  var totalCells = 81;
  var filledCells = 0;
  var difficultyCursor = 1; // start at Medium

  // Feedback & hold-to-clear state
  var flashCell = null;
  var conflictCells = [];
  var flashRemainingMs = 0;
  var clearEffect = null;
  var statusHint = null;
  var pointerState = null;
  var holdState = null;
  var winInputUnlockAt = 0;

  var layout = null;
  var lastFrameTime = 0;

  // ---- Utilities ----

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function showStatusHint(text, color, durationMs) {
    statusHint = {
      text: text,
      color: color || COLORS.iceBlue,
      remainingMs: durationMs || 1400,
    };
  }

  // ---- Sudoku Generation & Validation ----

  function isValid(board, row, col, num) {
    for (var c = 0; c < 9; c++) { if (board[row][c] === num) return false; }
    for (var r = 0; r < 9; r++) { if (board[r][col] === num) return false; }
    var br = Math.floor(row / 3) * 3;
    var bc = Math.floor(col / 3) * 3;
    for (var i = br; i < br + 3; i++) {
      for (var j = bc; j < bc + 3; j++) {
        if (board[i][j] === num) return false;
      }
    }
    return true;
  }

  function getConflicts(board, row, col, num) {
    var seen = {};
    var conflicts = [];
    function addConflict(r, c) {
      if (r === row && c === col) return;
      var key = r + "," + c;
      if (!seen[key] && board[r][c] === num) {
        seen[key] = true;
        conflicts.push({ row: r, col: c });
      }
    }
    for (var c = 0; c < 9; c++) addConflict(row, c);
    for (var r = 0; r < 9; r++) addConflict(r, col);
    var br = Math.floor(row / 3) * 3;
    var bc = Math.floor(col / 3) * 3;
    for (var i = br; i < br + 3; i++) {
      for (var j = bc; j < bc + 3; j++) {
        addConflict(i, j);
      }
    }
    return conflicts;
  }

  function solveSudoku(board) {
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        if (board[r][c] === 0) {
          var nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
          shuffle(nums);
          for (var n = 0; n < nums.length; n++) {
            if (isValid(board, r, c, nums[n])) {
              board[r][c] = nums[n];
              if (solveSudoku(board)) return true;
              board[r][c] = 0;
            }
          }
          return false;
        }
      }
    }
    return true;
  }

  function generateSolvedBoard() {
    var board = [];
    for (var i = 0; i < 9; i++) {
      board[i] = [];
      for (var j = 0; j < 9; j++) { board[i][j] = 0; }
    }
    solveSudoku(board);
    return board;
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
  }

  function countSolutions(board, limit) {
    var maxLimit = (typeof limit === "number" && limit > 0) ? limit : 2;
    var rowMask = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var colMask = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var boxMask = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var empties = [];

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var v = board[r][c];
        if (v !== 0) {
          var bit = 1 << v;
          var b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
          if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
            return 0;
          }
          rowMask[r] |= bit;
          colMask[c] |= bit;
          boxMask[b] |= bit;
        } else {
          empties.push(r * 9 + c);
        }
      }
    }

    var FULL = 0x3FE; // bits 1..9
    var solutions = 0;

    function popcount(m) {
      var n = 0;
      while (m) {
        m &= m - 1;
        n++;
      }
      return n;
    }

    function dfs(remaining) {
      if (solutions >= maxLimit) return;
      if (remaining === 0) {
        solutions++;
        return;
      }

      var bestIdx = -1;
      var bestMask = 0;
      var bestCount = 10;

      for (var i = 0; i < empties.length; i++) {
        var idx = empties[i];
        if (idx < 0) continue;
        var er = Math.floor(idx / 9);
        var ec = idx % 9;
        var eb = Math.floor(er / 3) * 3 + Math.floor(ec / 3);
        var cand = FULL & ~(rowMask[er] | colMask[ec] | boxMask[eb]);
        if (cand === 0) return;
        var cnt = popcount(cand);
        if (cnt < bestCount) {
          bestCount = cnt;
          bestMask = cand;
          bestIdx = i;
          if (cnt === 1) break;
        }
      }

      var cell = empties[bestIdx];
      var r = Math.floor(cell / 9);
      var c = cell % 9;
      var b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      empties[bestIdx] = -1;

      var mask = bestMask;
      while (mask && solutions < maxLimit) {
        var bit = mask & -mask;
        mask ^= bit;
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;
        dfs(remaining - 1);
        rowMask[r] ^= bit;
        colMask[c] ^= bit;
        boxMask[b] ^= bit;
      }

      empties[bestIdx] = cell;
    }

    dfs(empties.length);
    return solutions;
  }

  function countCompletedUnits(board, row, col) {
    var count = 0;
    var rowFull = true;
    for (var c = 0; c < 9; c++) { if (board[row][c] === 0) { rowFull = false; break; } }
    if (rowFull) count++;

    var colFull = true;
    for (var r = 0; r < 9; r++) { if (board[r][col] === 0) { colFull = false; break; } }
    if (colFull) count++;

    var boxFull = true;
    var br = Math.floor(row / 3) * 3;
    var bc = Math.floor(col / 3) * 3;
    for (var i = br; i < br + 3 && boxFull; i++) {
      for (var j = bc; j < bc + 3; j++) {
        if (board[i][j] === 0) { boxFull = false; break; }
      }
    }
    if (boxFull) count++;
    return count;
  }

  function createPuzzle(solved, removedCount) {
    var puzzle = [];
    for (var r = 0; r < 9; r++) {
      puzzle[r] = solved[r].slice();
    }
    var positions = [];
    for (var i = 0; i < 81; i++) {
      positions.push([Math.floor(i / 9), i % 9]);
    }
    shuffle(positions);
    var removed = 0;
    for (var k = 0; k < positions.length && removed < removedCount; k++) {
      var pr = positions[k][0];
      var pc = positions[k][1];
      var saved = puzzle[pr][pc];
      puzzle[pr][pc] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        removed++;
      } else {
        puzzle[pr][pc] = saved;
      }
    }
    return puzzle;
  }

  function initGame() {
    var targetRemoved = DIFF_CONFIG[difficulty].removed;
    var bestSolved = null;
    var bestPuzzle = null;
    var bestRemoved = -1;
    var maxAttempts = (difficulty === "Hard") ? 3 : 1;
    var minHardTarget = 48;

    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var candidateSolved = generateSolvedBoard();
      var candidatePuzzle = createPuzzle(candidateSolved, targetRemoved);
      var removedCount = 0;
      for (var cr = 0; cr < 9; cr++) {
        for (var cc = 0; cc < 9; cc++) {
          if (candidatePuzzle[cr][cc] === 0) removedCount++;
        }
      }
      if (removedCount > bestRemoved) {
        bestRemoved = removedCount;
        bestSolved = candidateSolved;
        bestPuzzle = candidatePuzzle;
      }
      if (difficulty !== "Hard" || bestRemoved >= minHardTarget) break;
    }

    solvedBoard = bestSolved;
    puzzleBoard = bestPuzzle;
    initialBoard = [];
    cellGrid = [];
    filledCells = 0;
    for (var r = 0; r < 9; r++) {
      initialBoard[r] = [];
      cellGrid[r] = [];
      for (var c = 0; c < 9; c++) {
        initialBoard[r][c] = puzzleBoard[r][c];
        cellGrid[r][c] = puzzleBoard[r][c];
        if (puzzleBoard[r][c] !== 0) filledCells++;
      }
    }
    cursorRow = 0;
    cursorCol = 0;
    var foundInitial = false;
    for (var rr = 0; rr < 9 && !foundInitial; rr++) {
      for (var cc = 0; cc < 9 && !foundInitial; cc++) {
        if (puzzleBoard[rr][cc] === 0) {
          cursorRow = rr;
          cursorCol = cc;
          foundInitial = true;
        }
      }
    }
    selectedColor = 1;
    paletteCursor = 0;
    inputFocus = "grid";
    flashCell = null;
    conflictCells = [];
    flashRemainingMs = 0;
    clearEffect = null;
    statusHint = null;
    pointerState = null;
    holdState = null;
  }

  // ---- Dynamic Full-Viewport Layout Engine ----

  function expandHitRect(rect, padX, padY, bounds) {
    var x0 = Math.max(bounds.x, rect.x - padX);
    var y0 = Math.max(bounds.y, rect.y - padY);
    var x1 = Math.min(bounds.x + bounds.w, rect.x + rect.w + padX);
    var y1 = Math.min(bounds.y + bounds.h, rect.y + rect.h + padY);
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }

  function recalcLayout(force) {
    var vv = window.visualViewport;
    var useVv = vv && (!vv.scale || Math.abs(vv.scale - 1) < 0.01);
    var vw = Math.max(1, Math.floor(useVv ? vv.width : window.innerWidth));
    var vh = Math.max(1, Math.floor(useVv ? vv.height : window.innerHeight));
    var dpr = Math.min(window.devicePixelRatio || 1, 3);

    if (!force && layout && layout.w === vw && layout.h === vh && layout.dpr === dpr) {
      return;
    }

    if (layout && (layout.w !== vw || layout.h !== vh)) {
      cancelActivePointer();
    }

    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + "px";
    canvas.style.height = vh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var minDim = Math.min(vw, vh);
    var maxDim = Math.max(vw, vh);
    var isLandscape = vw > vh * 1.15;
    var topBarH = Math.round(clamp(vh * 0.068, 34, 56));

    // Compact top-bar buttons (MENU in playing, SFX across all screens)
    var btnH = Math.round(clamp(topBarH - 10, 22, 34));
    var btnY = Math.round((topBarH - btnH) / 2);
    var btnPadR = Math.round(clamp(vw * 0.02, 8, 18));
    var btnGap = Math.round(clamp(vw * 0.012, 5, 10));
    var muteBtnW = Math.round(clamp(vw * 0.14, 40, 56));
    var menuBtnW = Math.round(clamp(vw * 0.16, 44, 64));
    var muteBtnRect = {
      x: vw - btnPadR - muteBtnW,
      y: btnY,
      w: muteBtnW,
      h: btnH,
    };
    var menuBtnRect = {
      x: muteBtnRect.x - btnGap - menuBtnW,
      y: btnY,
      w: menuBtnW,
      h: btnH,
    };

    var layoutMode = isLandscape ? "landscape" : "portrait";
    var paletteLayout = "row9";
    var boardX, boardY, boardSize, cellSize, gap, panelRect;
    var panelHeaderH, panelFooterH;
    var paletteRects = [];
    var paletteHitRects = [];

    if (isLandscape) {
      paletteLayout = "grid3x3";
      var padX = Math.round(clamp(vw * 0.025, 10, 32));
      var padY = Math.round(clamp((vh - topBarH) * 0.04, 8, 24));
      gap = Math.round(clamp(vw * 0.025, 10, 32));

      var availW = Math.max(200, vw - padX * 2);
      var availH = Math.max(120, vh - topBarH - padY * 2);
      var panelMinW = Math.round(clamp(availH * 0.56, Math.min(150, Math.floor(availW * 0.36)), 300));
      var maxBoardW = Math.max(108, availW - panelMinW - gap);
      var rawBoardSize = Math.min(availH, maxBoardW);

      cellSize = Math.max(12, Math.floor(rawBoardSize / 9));
      boardSize = cellSize * 9;

      var panelW = Math.round(clamp(
        Math.min(boardSize * 0.72, availW - boardSize - gap),
        Math.min(150, Math.max(96, availW - boardSize - gap)),
        400
      ));
      var panelH = boardSize;
      var groupW = boardSize + gap + panelW;

      boardX = Math.round((vw - groupW) / 2);
      boardY = Math.round(topBarH + (vh - topBarH - boardSize) / 2);
      panelRect = {
        x: boardX + boardSize + gap,
        y: boardY,
        w: panelW,
        h: panelH,
      };

      var panelPad = Math.round(clamp(panelW * 0.06, 8, 18));
      panelHeaderH = Math.round(clamp(panelH * 0.11, 22, 42));
      panelFooterH = Math.round(clamp(panelH * 0.16, 30, 58));

      var gridAvailW = Math.max(48, panelW - panelPad * 2);
      var gridAvailH = Math.max(48, panelH - panelHeaderH - panelFooterH - panelPad);
      var gridSide = Math.min(gridAvailW, gridAvailH);
      var pitch = gridSide / 3;
      var swatchGap = Math.round(clamp(pitch * 0.14, 3, 12));
      var swatchSize = Math.max(12, Math.floor(pitch - swatchGap));
      var actualGrid = swatchSize * 3 + swatchGap * 2;

      var gridStartX = Math.round(panelRect.x + (panelW - actualGrid) / 2);
      var gridMidTop = panelRect.y + panelHeaderH;
      var gridMidH = panelH - panelHeaderH - panelFooterH;
      var gridStartY = Math.round(gridMidTop + Math.max(0, (gridMidH - actualGrid) / 2));

      var hitPad = Math.floor(swatchGap / 2);
      for (var gi = 0; gi < 9; gi++) {
        var gr = Math.floor(gi / 3);
        var gc = gi % 3;
        var sRect = {
          x: gridStartX + gc * (swatchSize + swatchGap),
          y: gridStartY + gr * (swatchSize + swatchGap),
          w: swatchSize,
          h: swatchSize,
        };
        paletteRects.push(sRect);
        paletteHitRects.push(expandHitRect(sRect, hitPad, hitPad, panelRect));
      }
    } else {
      var pPadX = Math.round(clamp(vw * 0.03, 8, 28));
      var pPadY = Math.round(clamp((vh - topBarH) * 0.02, 6, 20));
      gap = Math.round(clamp((vh - topBarH) * 0.02, 6, 20));

      var pAvailW = Math.max(180, vw - pPadX * 2);
      var pAvailH = Math.max(180, vh - topBarH - pPadY * 2);

      if (pAvailW < 480 && (pAvailH - pAvailW) >= 120) {
        paletteLayout = "rows54";
      } else {
        paletteLayout = "row9";
      }

      var minPaletteH = (paletteLayout === "rows54")
        ? Math.round(clamp(pAvailH * 0.28, 108, 150))
        : Math.round(clamp(pAvailH * 0.17, 88, 145));
      var maxPaletteH = (paletteLayout === "rows54") ? 232 : 160;

      var pRawBoardSize = Math.min(pAvailW, Math.max(108, pAvailH - gap - minPaletteH));
      cellSize = Math.max(12, Math.floor(pRawBoardSize / 9));
      boardSize = cellSize * 9;

      var remH = Math.max(minPaletteH, pAvailH - boardSize - gap);
      var palettePanelH = Math.round(clamp(remH, minPaletteH, maxPaletteH));
      if (boardSize + gap + palettePanelH > pAvailH) {
        palettePanelH = Math.max(82, pAvailH - boardSize - gap);
      }

      var totalH = boardSize + gap + palettePanelH;
      boardX = Math.round((vw - boardSize) / 2);
      boardY = Math.round(topBarH + pPadY + Math.max(0, (pAvailH - totalH) / 2));

      var pPanelW = (paletteLayout === "rows54")
        ? pAvailW
        : Math.min(pAvailW, Math.max(boardSize, Math.min(pAvailW, 640)));

      panelRect = {
        x: Math.round((vw - pPanelW) / 2),
        y: boardY + boardSize + gap,
        w: pPanelW,
        h: palettePanelH,
      };

      var pInnerPadX = Math.round(clamp(pPanelW * 0.03, 6, 16));
      panelHeaderH = Math.round(clamp(palettePanelH * 0.16, 18, 30));
      panelFooterH = Math.round(clamp(palettePanelH * 0.15, 18, 28));
      var innerW = Math.max(100, pPanelW - pInnerPadX * 2);
      var innerH = Math.max(32, palettePanelH - panelHeaderH - panelFooterH - 8);
      var midTop = panelRect.y + panelHeaderH;
      var midH = palettePanelH - panelHeaderH - panelFooterH;

      if (paletteLayout === "rows54") {
        var colGap54 = Math.round(clamp(innerW * 0.025, 4, 12));
        var rowGap54 = Math.round(clamp(innerH * 0.08, 4, 12));
        var swW54 = Math.floor((innerW - colGap54 * 4) / 5);
        var swH54 = Math.floor((innerH - rowGap54) / 2);
        var sw54 = Math.max(16, Math.min(swW54, swH54, 68));

        var rowsTotalH = 2 * sw54 + rowGap54;
        var row0Y = Math.round(midTop + Math.max(0, (midH - rowsTotalH) / 2));
        var row1Y = row0Y + sw54 + rowGap54;

        var row0W = 5 * sw54 + 4 * colGap54;
        var row0StartX = Math.round(panelRect.x + (pPanelW - row0W) / 2);
        var row1W = 4 * sw54 + 3 * colGap54;
        var row1StartX = Math.round(panelRect.x + (pPanelW - row1W) / 2);

        var padX54 = Math.floor(colGap54 / 2);
        var padY54 = Math.floor(rowGap54 / 2);

        for (var i0 = 0; i0 < 5; i0++) {
          var r0 = {
            x: row0StartX + i0 * (sw54 + colGap54),
            y: row0Y,
            w: sw54,
            h: sw54,
          };
          paletteRects.push(r0);
          paletteHitRects.push(expandHitRect(r0, padX54, padY54, panelRect));
        }
        for (var i1 = 0; i1 < 4; i1++) {
          var r1 = {
            x: row1StartX + i1 * (sw54 + colGap54),
            y: row1Y,
            w: sw54,
            h: sw54,
          };
          paletteRects.push(r1);
          paletteHitRects.push(expandHitRect(r1, padX54, padY54, panelRect));
        }
      } else {
        var colGap9 = Math.round(clamp(innerW * 0.015, 3, 10));
        var swW9 = Math.floor((innerW - colGap9 * 8) / 9);
        var sw9 = Math.max(16, Math.min(swW9, innerH - 4, 72));
        var rowW9 = 9 * sw9 + 8 * colGap9;
        var rowStartX9 = Math.round(panelRect.x + (pPanelW - rowW9) / 2);
        var rowStartY9 = Math.round(midTop + Math.max(0, (midH - sw9) / 2));
        var padX9 = Math.floor(colGap9 / 2);
        var padY9 = Math.max(4, Math.floor((midH - sw9) / 2));

        for (var j = 0; j < 9; j++) {
          var r9 = {
            x: rowStartX9 + j * (sw9 + colGap9),
            y: rowStartY9,
            w: sw9,
            h: sw9,
          };
          paletteRects.push(r9);
          paletteHitRects.push(expandHitRect(r9, padX9, padY9, panelRect));
        }
      }
    }

    // Difficulty screen cards
    var difficultyLayout = (vw > vh * 1.35) ? "horizontal" : "vertical";
    var difficultyRects = [];
    if (difficultyLayout === "horizontal") {
      var dAreaW = Math.round(clamp(vw * 0.86, Math.min(320, vw - 24), 860));
      var dGapH = Math.round(clamp(vw * 0.025, 10, 28));
      var dCardW = Math.min(260, Math.floor((dAreaW - dGapH * 2) / 3));
      var dCardH = Math.round(clamp(vh * 0.34, 82, 170));
      var dTotalW = dCardW * 3 + dGapH * 2;
      var dStartX = Math.round((vw - dTotalW) / 2);
      var dMinY = Math.round(Math.max(topBarH + 16, vh * 0.24));
      var dMaxBottom = vh - Math.max(40, Math.round(vh * 0.13));
      var dY = Math.round(clamp(vh * 0.52 - dCardH / 2, dMinY, Math.max(dMinY, dMaxBottom - dCardH)));
      for (var dh = 0; dh < 3; dh++) {
        difficultyRects.push({
          x: dStartX + dh * (dCardW + dGapH),
          y: dY,
          w: dCardW,
          h: dCardH,
        });
      }
    } else {
      var dvCardW = Math.round(clamp(vw * 0.72, Math.min(220, vw - 24), 440));
      var dvTop = Math.round(Math.max(topBarH + 40, vh * 0.23));
      var dvBottom = Math.round(vh * 0.85);
      var dvAvail = Math.max(150, dvBottom - dvTop);
      var dvGap = Math.round(clamp(dvAvail * 0.07, 8, 24));
      var dvCardH = Math.round(clamp((dvAvail - dvGap * 2) / 3, 46, 118));
      var dvStackH = dvCardH * 3 + dvGap * 2;
      var dvStartY = Math.round(dvTop + Math.max(0, (dvAvail - dvStackH) / 2));
      var dvX = Math.round((vw - dvCardW) / 2);
      for (var dv = 0; dv < 3; dv++) {
        difficultyRects.push({
          x: dvX,
          y: dvStartY + dv * (dvCardH + dvGap),
          w: dvCardW,
          h: dvCardH,
        });
      }
    }

    layout = {
      w: vw,
      h: vh,
      dpr: dpr,
      minDim: minDim,
      maxDim: maxDim,
      s: minDim,
      isLandscape: isLandscape,
      layoutMode: layoutMode,
      paletteLayout: paletteLayout,
      topBarH: topBarH,
      menuBtnRect: menuBtnRect,
      muteBtnRect: muteBtnRect,
      boardX: boardX,
      boardY: boardY,
      boardSize: boardSize,
      cellSize: cellSize,
      gap: gap,
      panelRect: panelRect,
      panelHeaderH: panelHeaderH,
      panelFooterH: panelFooterH,
      paletteRects: paletteRects,
      paletteHitRects: paletteHitRects,
      difficultyLayout: difficultyLayout,
      difficultyRects: difficultyRects,
    };
    window._layout = layout;
  }

  // ---- Drawing Helpers ----

  function drawRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }

  function drawRoundRect(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, typeof r === "number" ? r : r[0]);
    ctx.fill();
  }

  function drawText(text, x, y, fontSize, color, align) {
    var fs = Math.max(8, Math.round(fontSize));
    ctx.fillStyle = color;
    ctx.font = "bold " + fs + 'px "Courier New", monospace';
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawTextOutline(text, x, y, fontSize, outlineColor, fillColor, align) {
    var fs = Math.max(10, Math.round(fontSize));
    ctx.save();
    ctx.font = "bold " + fs + 'px "Courier New", monospace';
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(2, fs / 8);
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fillColor;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawBeveledTile(x, y, cs, ramp, isClue) {
    var b = Math.max(2, Math.round(cs * 0.08));
    drawRect(x, y, cs, cs, ramp.base);
    if (isClue) {
      // Recessed inlaid motif for fixed initial clues
      ctx.fillStyle = ramp.dark;
      ctx.fillRect(x, y, cs, b);
      ctx.fillRect(x, y, b, cs);
      ctx.fillRect(x, y + cs - b, cs, b);
      ctx.fillRect(x + cs - b, y, b, cs);
      var pip = Math.max(4, Math.round(cs * 0.22));
      var px = Math.round(x + (cs - pip) / 2);
      var py = Math.round(y + (cs - pip) / 2);
      ctx.fillStyle = ramp.dark;
      ctx.fillRect(px, py, pip, pip);
      var innerPip = Math.max(2, pip - Math.max(2, Math.round(pip * 0.45)));
      ctx.fillStyle = COLORS.black;
      ctx.fillRect(
        Math.round(x + (cs - innerPip) / 2),
        Math.round(y + (cs - innerPip) / 2),
        innerPip,
        innerPip
      );
    } else {
      // Raised hue-shifted bevel for player-placed (clearable) tiles
      ctx.fillStyle = ramp.light;
      ctx.fillRect(x, y, cs, b);
      ctx.fillRect(x, y, b, cs);
      ctx.fillStyle = ramp.dark;
      ctx.fillRect(x, y + cs - b, cs, b);
      ctx.fillRect(x + cs - b, y, b, cs);
      var cornerSz = Math.max(5, cs * 0.19);
      ctx.fillStyle = COLORS.white;
      ctx.beginPath();
      ctx.moveTo(x + cs - cornerSz - 1, y + 1);
      ctx.lineTo(x + cs - 1, y + 1);
      ctx.lineTo(x + cs - 1, y + cornerSz + 1);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawScanlines() {
    var L = layout;
    var step = L.minDim > 600 ? 4 : 3;
    ctx.fillStyle = rgba(COLORS.black, 0.08);
    for (var i = 0; i < L.h; i += step) {
      ctx.fillRect(0, i, L.w, 1);
    }
  }

  function drawCorners(color) {
    var L = layout;
    var m = Math.round(clamp(L.minDim * 0.035, 10, 26));
    var cs = Math.round(clamp(L.minDim * 0.055, 16, 40));
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.round(L.minDim * 0.004));
    // TL
    ctx.beginPath();
    ctx.moveTo(m, m + cs); ctx.lineTo(m, m); ctx.lineTo(m + cs, m);
    ctx.stroke();
    // TR
    ctx.beginPath();
    ctx.moveTo(L.w - m - cs, m); ctx.lineTo(L.w - m, m); ctx.lineTo(L.w - m, m + cs);
    ctx.stroke();
    // BL
    ctx.beginPath();
    ctx.moveTo(m, L.h - m - cs); ctx.lineTo(m, L.h - m); ctx.lineTo(m + cs, L.h - m);
    ctx.stroke();
    // BR
    ctx.beginPath();
    ctx.moveTo(L.w - m - cs, L.h - m); ctx.lineTo(L.w - m, L.h - m); ctx.lineTo(L.w - m, L.h - m - cs);
    ctx.stroke();
  }

  function drawGridPattern() {
    var L = layout;
    ctx.strokeStyle = rgba(COLORS.skyBlue, 0.08);
    ctx.lineWidth = 1;
    var step = Math.max(22, Math.round(L.minDim * 0.045));
    for (var x = 0; x < L.w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, L.h); ctx.stroke();
    }
    for (var y = 0; y < L.h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L.w, y); ctx.stroke();
    }
  }

  function drawTopBarButton(rect, label, accentColor) {
    var r = Math.min(6, rect.h * 0.25);
    drawRoundRect(rect.x, rect.y, rect.w, rect.h, r, COLORS.navy);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, r);
    ctx.stroke();
    var fs = Math.round(clamp(rect.h * 0.42, 9, 13));
    drawText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5, fs, accentColor);
  }

  function drawMuteButton() {
    if (!layout || !layout.muteBtnRect) return;
    var isMuted = sfx.isMuted();
    drawTopBarButton(
      layout.muteBtnRect,
      isMuted ? "OFF" : "SFX",
      isMuted ? COLORS.gray : COLORS.lime
    );
  }

  // ---- Draw Title Screen ----

  function drawTitleScreen(now) {
    var L = layout;
    var cx = L.w / 2;
    var t = now * 0.001;

    drawRect(0, 0, L.w, L.h, COLORS.navy);
    drawGridPattern();

    // Animated circuit lines
    ctx.strokeStyle = rgba(COLORS.lime, 0.12);
    ctx.lineWidth = 2;
    for (var i = 0; i < 5; i++) {
      var sx = (Math.sin(t * 0.7 + i * 1.3) * 0.5 + 0.5) * L.w;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, L.h); ctx.stroke();
    }

    // Title glow
    var titleSize = Math.round(clamp(Math.min(L.w * 0.16, L.h * 0.24), 32, 130));
    var titleY = Math.round(L.h * 0.38);
    var pulse = Math.sin(t * 2) * 0.3 + 0.7;
    ctx.save();
    ctx.shadowColor = COLORS.skyBlue;
    ctx.shadowBlur = 22 * pulse;
    drawTextOutline("IKONOKU", cx, titleY, titleSize, COLORS.skyBlue, COLORS.white);
    ctx.restore();

    // Blinking prompt
    var promptY = Math.round(L.h * 0.60);
    if (Math.sin(t * 3) > 0) {
      var promptSize = Math.round(clamp(Math.min(L.w * 0.036, L.h * 0.055), 11, 24));
      drawText("[ PRESS ANY KEY / TAP TO START ]", cx, promptY, promptSize, COLORS.skyBlue);
    }

    // Color preview row
    var blockGap = Math.round(clamp(L.w * 0.012, 3, 12));
    var bs = Math.round(clamp(Math.min((L.w * 0.72 - blockGap * 8) / 9, L.h * 0.075), 14, 34));
    var rowW = 9 * bs + 8 * blockGap;
    var rowStartX = cx - rowW / 2;
    var baseY = Math.round(Math.min(L.h * 0.76, L.h - bs - Math.max(24, L.h * 0.08)));

    for (var b = 0; b < 9; b++) {
      var bx = rowStartX + b * (bs + blockGap);
      var by = baseY + Math.sin(t * 2 + b * 0.5) * bs * 0.14;
      var br = bs * 0.18;
      var ramp = GAME_COLOR_RAMPS[b];
      drawRoundRect(bx, by, bs, bs, br, ramp.dark);
      drawRoundRect(bx + 1.5, by + 1.5, bs - 3, bs - 3, Math.max(2, br - 1), ramp.base);
      ctx.fillStyle = ramp.light;
      ctx.fillRect(bx + br * 0.7, by + 2, Math.max(2, bs - br * 1.4), Math.max(2, Math.round(bs * 0.12)));
    }

    drawCorners(COLORS.skyBlue);
    drawMuteButton();
    drawScanlines();
  }

  // ---- Draw Difficulty Screen ----

  function drawDifficultyScreen(now) {
    var L = layout;
    var cx = L.w / 2;
    var t = now * 0.001;

    drawRect(0, 0, L.w, L.h, COLORS.navy);
    drawGridPattern();

    // Title
    var titleSize = Math.round(clamp(Math.min(L.w * 0.068, L.h * 0.09), 20, 50));
    drawTextOutline("SELECT DIFFICULTY", cx, Math.round(L.h * 0.14), titleSize, COLORS.iceBlue, COLORS.white);

    // Cards
    for (var i = 0; i < 3; i++) {
      var r = L.difficultyRects[i];
      var isActive = (difficultyCursor === i);
      var radius = Math.round(clamp(Math.min(r.w, r.h) * 0.16, 8, 18));
      var labelSize = Math.round(clamp(Math.min(r.w * 0.16, r.h * 0.34), 16, 30));
      var descSize = Math.round(clamp(Math.min(r.w * 0.095, r.h * 0.17), 11, 16));
      var cardCx = r.x + r.w / 2;

      if (isActive) {
        ctx.save();
        ctx.shadowColor = DIFF_COLORS[i];
        ctx.shadowBlur = 16;
        drawRoundRect(r.x, r.y, r.w, r.h, radius, DIFF_COLORS[i]);
        ctx.restore();
        drawText(DIFF_LABELS[i], cardCx, r.y + r.h * 0.38, labelSize, COLORS.black);
        drawText(DIFF_DESCS[i], cardCx, r.y + r.h * 0.70, descSize, COLORS.navy);
      } else {
        drawRoundRect(r.x, r.y, r.w, r.h, radius, COLORS.slate);
        ctx.strokeStyle = DIFF_COLORS[i];
        ctx.lineWidth = Math.max(2, Math.round(L.minDim * 0.003));
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, radius);
        ctx.stroke();
        drawText(DIFF_LABELS[i], cardCx, r.y + r.h * 0.38, labelSize, DIFF_COLORS[i]);
        drawText(DIFF_DESCS[i], cardCx, r.y + r.h * 0.70, descSize, COLORS.iceBlue);
      }
    }

    // Hint
    if (Math.sin(t * 3) > 0) {
      var hintSize = Math.round(clamp(Math.min(L.w * 0.032, L.h * 0.042), 11, 18));
      var hintY = L.h - Math.max(24, Math.round(L.h * 0.075));
      drawText("[ TAP / CLICK OR ARROWS + ENTER ]", cx, hintY, hintSize, COLORS.gray);
    }

    drawCorners(COLORS.skyBlue);
    drawMuteButton();
    drawScanlines();
  }

  // ---- Draw Game Board ----

  function drawGameScreen(now) {
    var L = layout;
    var t = now * 0.001;

    drawRect(0, 0, L.w, L.h, COLORS.navy);

    // ---- Top Info Bar ----
    drawRect(0, 0, L.w, L.topBarH, COLORS.panel);
    ctx.fillStyle = rgba(COLORS.skyBlue, 0.35);
    ctx.fillRect(0, L.topBarH - 1, L.w, 1);

    var compactBar = L.w < 460;
    var infoSize = Math.round(clamp(Math.min(L.w * (compactBar ? 0.036 : 0.028), L.topBarH * 0.40), 10, 18));
    var barPadX = Math.max(10, Math.round(L.w * 0.022));
    var leftLabel = compactBar ? DIFF_CONFIG[difficulty].label : ("IKONOKU \u2014 " + DIFF_CONFIG[difficulty].label);
    var filledLabel = compactBar ? (filledCells + "/" + totalCells) : ("FILLED: " + filledCells + "/" + totalCells);
    var countRightX = L.menuBtnRect.x - Math.round(clamp(L.w * 0.02, 8, 16));

    drawText(leftLabel, barPadX, L.topBarH / 2, infoSize, COLORS.iceBlue, "left");
    drawText(filledLabel, countRightX, L.topBarH / 2, infoSize, COLORS.yellow, "right");
    drawTopBarButton(L.menuBtnRect, "MENU", COLORS.skyBlue);
    drawMuteButton();

    // ---- Board Border ----
    drawRect(L.boardX - 2, L.boardY - 2, L.boardSize + 4, L.boardSize + 4, COLORS.gray);

    // ---- Grid Cells ----
    var cs = L.cellSize;
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var x = L.boardX + c * cs;
        var y = L.boardY + r * cs;
        var val = cellGrid[r][c];
        var isClue = initialBoard[r][c] !== 0;

        if (val !== 0) {
          drawBeveledTile(x, y, cs, GAME_COLOR_RAMPS[val - 1], isClue);
        } else {
          drawRect(x, y, cs, cs, ((r + c) % 2 === 0) ? COLORS.navy : COLORS.panel);
        }

        // Thin cell border
        ctx.strokeStyle = rgba(COLORS.muted, 0.45);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
      }
    }

    // ---- Clear Confirmation Effect ----
    if (clearEffect && clearEffect.remainingMs > 0) {
      var cRatio = clearEffect.remainingMs / clearEffect.durationMs;
      var cex = L.boardX + clearEffect.col * cs;
      var cey = L.boardY + clearEffect.row * cs;
      ctx.save();
      ctx.fillStyle = rgba(COLORS.iceBlue, (cRatio * 0.45).toFixed(3));
      ctx.fillRect(cex + 2, cey + 2, cs - 4, cs - 4);
      ctx.strokeStyle = COLORS.iceBlue;
      ctx.globalAlpha = cRatio;
      ctx.lineWidth = Math.max(2, cs * 0.08);
      ctx.strokeRect(cex + 2, cey + 2, cs - 4, cs - 4);
      ctx.restore();
    }

    // ---- Thick 3x3 box borders ----
    var thick = Math.max(2, Math.round(cs * 0.055));
    ctx.strokeStyle = COLORS.white;
    ctx.lineWidth = thick;
    for (var vc = 3; vc <= 6; vc += 3) {
      var vx = L.boardX + vc * cs;
      ctx.beginPath(); ctx.moveTo(vx, L.boardY); ctx.lineTo(vx, L.boardY + L.boardSize); ctx.stroke();
    }
    for (var vh = 3; vh <= 6; vh += 3) {
      var vy = L.boardY + vh * cs;
      ctx.beginPath(); ctx.moveTo(L.boardX, vy); ctx.lineTo(L.boardX + L.boardSize, vy); ctx.stroke();
    }
    ctx.strokeRect(L.boardX, L.boardY, L.boardSize, L.boardSize);

    // ---- Invalid Placement Flash & Conflict Highlight ----
    if (flashCell && flashRemainingMs > 0) {
      var fRatio = flashRemainingMs / FLASH_DURATION;
      var fx = L.boardX + flashCell.col * cs;
      var fy = L.boardY + flashCell.row * cs;
      ctx.fillStyle = rgba(COLORS.crimson, (fRatio * 0.55).toFixed(3));
      ctx.fillRect(fx, fy, cs, cs);

      // Draw crisp crimson X inside rejected cell
      ctx.save();
      ctx.strokeStyle = COLORS.white;
      ctx.globalAlpha = Math.min(1, fRatio * 1.2);
      ctx.lineWidth = Math.max(2, cs * 0.09);
      ctx.lineCap = "round";
      var padXMark = cs * 0.28;
      ctx.beginPath();
      ctx.moveTo(fx + padXMark, fy + padXMark);
      ctx.lineTo(fx + cs - padXMark, fy + cs - padXMark);
      ctx.moveTo(fx + cs - padXMark, fy + padXMark);
      ctx.lineTo(fx + padXMark, fy + cs - padXMark);
      ctx.stroke();
      ctx.restore();

      // Highlight conflicting tiles causing the rule violation
      for (var cf = 0; cf < conflictCells.length; cf++) {
        var cCell = conflictCells[cf];
        var cfx = L.boardX + cCell.col * cs;
        var cfy = L.boardY + cCell.row * cs;
        ctx.save();
        ctx.strokeStyle = COLORS.crimson;
        ctx.globalAlpha = Math.min(1, fRatio * 1.2);
        ctx.lineWidth = Math.max(3, cs * 0.1);
        ctx.strokeRect(cfx + 2, cfy + 2, cs - 4, cs - 4);
        ctx.restore();
      }
    }

    // ---- Cursor Highlight ----
    var curX = L.boardX + cursorCol * cs;
    var curY = L.boardY + cursorRow * cs;
    var pulseAlpha = 0.22 + Math.sin(t * 4) * 0.10;
    ctx.fillStyle = rgba(COLORS.iceBlue, pulseAlpha.toFixed(3));
    ctx.fillRect(curX + 1, curY + 1, cs - 2, cs - 2);
    ctx.strokeStyle = COLORS.white;
    ctx.lineWidth = Math.max(2, cs * 0.05);
    ctx.strokeRect(curX + 1, curY + 1, cs - 2, cs - 2);

    // ---- Hold-to-Clear Radial Progress Overlay ----
    if (holdState) {
      var holdElapsed = now - holdState.startTime;
      if (holdElapsed >= HOLD_VISUAL_DELAY) {
        var visProgress = clamp(
          (holdElapsed - HOLD_VISUAL_DELAY) / (HOLD_CLEAR_DURATION - HOLD_VISUAL_DELAY),
          0,
          1
        );
        var hx = L.boardX + holdState.col * cs;
        var hy = L.boardY + holdState.row * cs;
        var hcx = hx + cs / 2;
        var hcy = hy + cs / 2;

        // Progressive darkening veil
        ctx.fillStyle = rgba(COLORS.navy, (0.24 + visProgress * 0.45).toFixed(3));
        ctx.fillRect(hx + 1, hy + 1, cs - 2, cs - 2);

        // Ring backing
        var radius = Math.max(8, cs * 0.34);
        var ringWidth = Math.max(3, cs * 0.095);
        ctx.save();
        ctx.beginPath();
        ctx.arc(hcx, hcy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(COLORS.black, 0.65);
        ctx.lineWidth = ringWidth;
        ctx.stroke();

        // Active sweep arc
        ctx.shadowColor = COLORS.skyBlue;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(hcx, hcy, radius, -Math.PI / 2, -Math.PI / 2 + visProgress * Math.PI * 2);
        ctx.strokeStyle = COLORS.white;
        ctx.lineCap = "round";
        ctx.lineWidth = ringWidth;
        ctx.stroke();
        ctx.restore();

        // Centered X glyph inside the ring
        var xArm = Math.max(3, radius * 0.38);
        ctx.save();
        ctx.strokeStyle = COLORS.white;
        ctx.lineWidth = Math.max(2, cs * 0.065);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(hcx - xArm, hcy - xArm);
        ctx.lineTo(hcx + xArm, hcy + xArm);
        ctx.moveTo(hcx + xArm, hcy - xArm);
        ctx.lineTo(hcx - xArm, hcy + xArm);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ---- Color Palette Panel ----
    var pRect = L.panelRect;
    var pRadius = Math.round(clamp(Math.min(pRect.w, pRect.h) * 0.05, 8, 16));
    drawRoundRect(pRect.x, pRect.y, pRect.w, pRect.h, pRadius, COLORS.panel);
    ctx.strokeStyle = (inputFocus === "palette") ? COLORS.skyBlue : rgba(COLORS.muted, 0.45);
    ctx.lineWidth = (inputFocus === "palette") ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(pRect.x + 0.5, pRect.y + 0.5, pRect.w - 1, pRect.h - 1, pRadius);
    ctx.stroke();

    // Panel Header
    var headerSize = Math.round(clamp(Math.min(pRect.w * 0.075, L.panelHeaderH * 0.55), 11, 16));
    var palLabel = "SELECT COLOR" + (inputFocus === "palette" ? " \u25B6" : "");
    drawText(
      palLabel,
      pRect.x + pRect.w / 2,
      pRect.y + L.panelHeaderH * 0.54,
      headerSize,
      inputFocus === "palette" ? COLORS.skyBlue : COLORS.iceBlue
    );

    // Palette Swatches
    for (var i = 0; i < 9; i++) {
      var sr = L.paletteRects[i];
      var sRad = Math.round(clamp(sr.w * 0.16, 4, 12));
      var isSelected = (i === paletteCursor);
      var sRamp = GAME_COLOR_RAMPS[i];

      if (isSelected) {
        ctx.save();
        ctx.shadowColor = sRamp.base;
        ctx.shadowBlur = 14;
        drawRoundRect(sr.x, sr.y, sr.w, sr.h, sRad, sRamp.dark);
        ctx.restore();
      } else {
        drawRoundRect(sr.x, sr.y, sr.w, sr.h, sRad, sRamp.dark);
      }
      var sInset = Math.max(2, Math.round(sr.w * 0.07));
      drawRoundRect(
        sr.x + sInset,
        sr.y + sInset,
        sr.w - sInset * 2,
        sr.h - sInset * 2,
        Math.max(2, sRad - sInset * 0.6),
        sRamp.base
      );
      // Top bevel highlight strip
      ctx.fillStyle = sRamp.light;
      ctx.fillRect(sr.x + sRad, sr.y + sInset, Math.max(2, sr.w - sRad * 2), Math.max(2, Math.round(sr.h * 0.09)));

      if (isSelected) {
        ctx.strokeStyle = COLORS.white;
        ctx.lineWidth = Math.max(2, Math.round(sr.w * 0.065));
        ctx.beginPath();
        ctx.roundRect(sr.x + 1, sr.y + 1, sr.w - 2, sr.h - 2, sRad);
        ctx.stroke();

        // Inner highlight ring for unmistakable active color cue
        ctx.strokeStyle = rgba(COLORS.navy, 0.78);
        ctx.lineWidth = Math.max(1, Math.round(sr.w * 0.03));
        ctx.beginPath();
        ctx.roundRect(sr.x + 3.5, sr.y + 3.5, sr.w - 7, sr.h - 7, Math.max(2, sRad - 2));
        ctx.stroke();
      }

      // Corner number badge (1-9) with high-contrast dark pill
      var badgeFont = Math.round(clamp(sr.w * 0.28, 9, 15));
      var badgeW = Math.round(badgeFont * 1.15);
      var badgeH = Math.round(badgeFont * 1.15);
      var badgeX = sr.x + sr.w - badgeW - Math.max(2, Math.round(sr.w * 0.06));
      var badgeY = sr.y + sr.h - badgeH - Math.max(2, Math.round(sr.h * 0.06));
      drawRoundRect(badgeX, badgeY, badgeW, badgeH, Math.max(2, badgeW * 0.25), rgba(COLORS.navy, 0.80));
      drawText("" + (i + 1), badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5, badgeFont, COLORS.white);
    }

    // Panel Footer / Dynamic Status Hint
    var footerTop = pRect.y + pRect.h - L.panelFooterH;
    var footerCy = footerTop + L.panelFooterH * 0.48;
    var footerCx = pRect.x + pRect.w / 2;

    if (holdState && (now - holdState.startTime) >= HOLD_VISUAL_DELAY) {
      var holdHintSize = Math.round(clamp(pRect.w * 0.055, 10, 14));
      drawText("HOLDING TO CLEAR...", footerCx, footerCy, holdHintSize, COLORS.iceBlue);
    } else if (statusHint && statusHint.remainingMs > 0) {
      var stSize = Math.round(clamp(pRect.w * 0.058, 10, 15));
      drawText(statusHint.text, footerCx, footerCy, stSize, statusHint.color);
    } else if (L.layoutMode === "landscape") {
      var lineSize = Math.round(clamp(Math.min(pRect.w * 0.056, L.panelFooterH * 0.29), 9, 13));
      if (inputFocus === "palette") {
        drawText("ARROWS MOVE · ENTER PICK", footerCx, footerTop + L.panelFooterH * 0.30, lineSize, COLORS.skyBlue);
        drawText("TAB RETURNS TO GRID", footerCx, footerTop + L.panelFooterH * 0.68, lineSize, COLORS.skyBlue);
      } else {
        drawText("TAP COLOR \u2192 TAP CELL", footerCx, footerTop + L.panelFooterH * 0.30, lineSize, COLORS.gray);
        drawText("HOLD TILE 2s TO CLEAR", footerCx, footerTop + L.panelFooterH * 0.68, lineSize, COLORS.gray);
      }
    } else {
      var pHintSize = Math.round(clamp(Math.min(pRect.w * 0.036, L.panelFooterH * 0.46), 9, 14));
      if (inputFocus === "palette") {
        var palArrowHint = (L.paletteLayout === "rows54") ? "\u2190\u2191\u2192\u2193" : "\u2190 \u2192";
        drawText("PALETTE: " + palArrowHint + " · ENTER/SPACE · TAB", footerCx, footerCy, pHintSize, COLORS.skyBlue);
      } else {
        drawText("TAP COLOR · TAP CELL · HOLD TILE TO CLEAR", footerCx, footerCy, pHintSize, COLORS.gray);
      }
    }

    drawScanlines();
  }

  // ---- Draw Win Screen ----

  function drawWinScreen(now) {
    var L = layout;
    var cx = L.w / 2;
    var t = now * 0.001;

    drawRect(0, 0, L.w, L.h, COLORS.navy);

    // Floating color blocks (confetti) with smooth top/bottom wrap-around
    for (var i = 0; i < 40; i++) {
      var px = (Math.sin(t * 0.8 + i * 2.1) * 0.5 + 0.5) * L.w;
      var py = (((t * 0.12 + i * 0.07) % 1.2) - 0.1) * L.h;
      var sz = L.minDim * 0.018 + Math.sin(i * 1.5) * L.minDim * 0.004;
      ctx.fillStyle = GAME_COLORS[i % 9];
      ctx.globalAlpha = 0.35;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;

    drawGridPattern();

    // Win title
    var pulse = Math.sin(t * 3) * 0.3 + 0.7;
    var titleSize = Math.round(clamp(Math.min(L.w * 0.085, L.h * 0.12), 22, 84));
    ctx.save();
    ctx.shadowColor = COLORS.lime;
    ctx.shadowBlur = 24 * pulse;
    drawTextOutline("PUZZLE COMPLETE", cx, Math.round(L.h * 0.24), titleSize, COLORS.lime, COLORS.white);
    ctx.restore();

    // Stats
    var statSize = Math.round(clamp(Math.min(L.w * 0.036, L.h * 0.05), 12, 26));
    drawText("DIFFICULTY: " + DIFF_CONFIG[difficulty].label, cx, Math.round(L.h * 0.41), statSize, COLORS.iceBlue);
    drawText("CELLS FILLED: " + filledCells + "/" + totalCells, cx, Math.round(L.h * 0.49), statSize, COLORS.yellow);

    // Difficulty stars
    var starCount = (difficulty === "Hard" ? 3 : difficulty === "Medium" ? 2 : 1);
    var starSize = Math.round(clamp(Math.min(L.w * 0.06, L.h * 0.07), 18, 42));
    var starSpacing = starSize * 1.4;
    var starY = Math.round(L.h * 0.59);
    for (var st = 0; st < 3; st++) {
      var sx = cx + (st - 1) * starSpacing;
      ctx.fillStyle = st < starCount ? COLORS.yellow : COLORS.gray;
      ctx.globalAlpha = st < starCount ? 1 : 0.3;
      ctx.font = starSize + 'px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("\u2605", sx, starY);
    }
    ctx.globalAlpha = 1;

    // Color bar display
    var dBlockW = Math.round(clamp(Math.min(L.w * 0.055, 36), 14, 36));
    var dGap = Math.round(clamp(dBlockW * 0.3, 4, 12));
    var dBlockH = Math.round(clamp(L.h * 0.045, 10, 24));
    var dTotalW = 9 * dBlockW + 8 * dGap;
    var dStartX = cx - dTotalW / 2;
    var dY = Math.round(L.h * 0.69 - dBlockH / 2);
    for (var d = 0; d < 9; d++) {
      drawRoundRect(dStartX + d * (dBlockW + dGap), dY, dBlockW, dBlockH, dBlockH * 0.22, GAME_COLORS[d]);
    }

    // Play again
    if (Math.sin(t * 3) > 0) {
      var promptSize = Math.round(clamp(Math.min(L.w * 0.036, L.h * 0.05), 11, 24));
      drawText("[ TAP / PRESS ANY KEY TO PLAY AGAIN ]", cx, Math.round(L.h * 0.84), promptSize, COLORS.skyBlue);
    }

    drawCorners(COLORS.lime);
    drawMuteButton();
    drawScanlines();
  }

  // ---- Hit Testing ----

  function pointInRect(px, py, rect) {
    return px >= rect.x && px < rect.x + rect.w && py >= rect.y && py < rect.y + rect.h;
  }

  function getGridCell(px, py) {
    var L = layout;
    if (!L) return null;
    if (px >= L.boardX && px < L.boardX + L.boardSize &&
        py >= L.boardY && py < L.boardY + L.boardSize) {
      var col = Math.floor((px - L.boardX) / L.cellSize);
      var row = Math.floor((py - L.boardY) / L.cellSize);
      if (row >= 0 && row < 9 && col >= 0 && col < 9) return { row: row, col: col };
    }
    return null;
  }

  function getPaletteIndex(px, py) {
    var L = layout;
    if (!L || !L.paletteHitRects) return -1;
    for (var i = 0; i < L.paletteHitRects.length; i++) {
      if (pointInRect(px, py, L.paletteHitRects[i])) return i;
    }
    return -1;
  }

  function getDifficultyButton(px, py) {
    var L = layout;
    if (!L || !L.difficultyRects) return -1;
    for (var i = 0; i < L.difficultyRects.length; i++) {
      if (pointInRect(px, py, L.difficultyRects[i])) return i;
    }
    return -1;
  }

  // ---- Game Actions ----

  function placeColor(autoAdvance) {
    if (initialBoard[cursorRow][cursorCol] !== 0) {
      showStatusHint("LOCKED CLUE", COLORS.gray, 1200);
      sfx.playLocked();
      return false;
    }
    if (cellGrid[cursorRow][cursorCol] !== 0) return false;
    if (selectedColor < 1 || selectedColor > 9) return false;

    if (!isValid(cellGrid, cursorRow, cursorCol, selectedColor)) {
      flashCell = { row: cursorRow, col: cursorCol };
      conflictCells = getConflicts(cellGrid, cursorRow, cursorCol, selectedColor);
      flashRemainingMs = FLASH_DURATION;
      showStatusHint("RULE CONFLICT!", COLORS.crimson, 1200);
      sfx.playConflict();
      return false;
    }

    var placedRow = cursorRow;
    var placedCol = cursorCol;
    var placedVal = selectedColor;
    cellGrid[placedRow][placedCol] = placedVal;
    filledCells++;

    sfx.playTilePlace(placedVal - 1);
    var completedUnits = countCompletedUnits(cellGrid, placedRow, placedCol);
    if (completedUnits > 0 && filledCells < totalCells) {
      sfx.playUnitComplete(completedUnits);
    }

    if (autoAdvance) {
      var found = false;
      for (var sr = cursorRow; sr < 9 && !found; sr++) {
        for (var sc = (sr === cursorRow ? cursorCol : 0); sc < 9 && !found; sc++) {
          if (initialBoard[sr][sc] === 0 && cellGrid[sr][sc] === 0) {
            cursorRow = sr;
            cursorCol = sc;
            found = true;
          }
        }
      }
      if (!found) {
        for (var sr2 = 0; sr2 < 9 && !found; sr2++) {
          for (var sc2 = 0; sc2 < 9 && !found; sc2++) {
            if (initialBoard[sr2][sc2] === 0 && cellGrid[sr2][sc2] === 0) {
              cursorRow = sr2;
              cursorCol = sc2;
              found = true;
            }
          }
        }
      }
    }

    if (filledCells === totalCells) {
      gameState = STATE_WIN;
      winInputUnlockAt = performance.now() + WIN_INPUT_GRACE_MS;
      pointerState = null;
      holdState = null;
      sfx.playPuzzleWin();
    }
    return true;
  }

  function clearPlayerCell(row, col) {
    if (initialBoard[row][col] !== 0) {
      showStatusHint("LOCKED CLUE", COLORS.gray, 1200);
      sfx.playLocked();
      return false;
    }
    if (cellGrid[row][col] === 0) return false;

    var oldColor = cellGrid[row][col];
    cellGrid[row][col] = 0;
    filledCells--;

    if (holdState && holdState.row === row && holdState.col === col) {
      if (pointerState && pointerState.pointerId === holdState.pointerId) {
        pointerState.holdCleared = true;
      }
      holdState = null;
    }
    if (pointerState && pointerState.row === row && pointerState.col === col) {
      pointerState.holdCleared = true;
    }

    clearEffect = {
      row: row,
      col: col,
      color: GAME_COLORS[oldColor - 1],
      remainingMs: CLEAR_EFFECT_DURATION,
      durationMs: CLEAR_EFFECT_DURATION,
    };
    showStatusHint("TILE CLEARED", COLORS.iceBlue, 1200);
    sfx.playTileClear();
    return true;
  }

  // ---- Input Handlers ----

  function isIgnoredActionKey(key) {
    return (
      key === "Shift" ||
      key === "Control" ||
      key === "Alt" ||
      key === "Meta" ||
      key === "CapsLock" ||
      key === "Tab" ||
      key === "Escape" ||
      /^F([1-9]|1[0-2])$/.test(key)
    );
  }

  function getCanvasCoords(cx, cy) {
    var rect = canvas.getBoundingClientRect();
    var scaleX = (layout && rect.width > 0) ? (layout.w / rect.width) : 1;
    var scaleY = (layout && rect.height > 0) ? (layout.h / rect.height) : 1;
    return {
      x: (cx - rect.left) * scaleX,
      y: (cy - rect.top) * scaleY,
    };
  }

  function updateHoverCursor(pos) {
    if (!layout) return;
    var clickable = false;
    if (pointInRect(pos.x, pos.y, layout.muteBtnRect)) {
      clickable = true;
    } else if (gameState === STATE_TITLE || gameState === STATE_WIN) {
      clickable = true;
    } else if (gameState === STATE_DIFFICULTY) {
      clickable = getDifficultyButton(pos.x, pos.y) >= 0;
    } else if (gameState === STATE_PLAYING) {
      if (pointInRect(pos.x, pos.y, layout.menuBtnRect)) {
        clickable = true;
      } else if (getPaletteIndex(pos.x, pos.y) >= 0) {
        clickable = true;
      } else {
        clickable = !!getGridCell(pos.x, pos.y);
      }
    }
    canvas.style.cursor = clickable ? "pointer" : "default";
  }

  function handlePointerDown(e) {
    if (!layout) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (pointerState !== null) return;

    e.preventDefault();
    sfx.unlock();
    var pos = getCanvasCoords(e.clientX, e.clientY);

    // Global SFX mute button across all screens
    if (pointInRect(pos.x, pos.y, layout.muteBtnRect)) {
      sfx.toggleMute();
      return;
    }

    if (gameState === STATE_TITLE) {
      gameState = STATE_DIFFICULTY;
      sfx.playUiStart();
      return;
    }

    if (gameState === STATE_DIFFICULTY) {
      var btn = getDifficultyButton(pos.x, pos.y);
      if (btn >= 0) {
        difficultyCursor = btn;
        difficulty = DIFF_KEYS[btn];
        gameState = STATE_PLAYING;
        initGame();
        sfx.playGameStart();
      }
      return;
    }

    if (gameState === STATE_WIN) {
      if (performance.now() < winInputUnlockAt) return;
      gameState = STATE_DIFFICULTY;
      sfx.playUiStart();
      return;
    }

    if (gameState === STATE_PLAYING) {
      // Top-bar MENU button
      if (pointInRect(pos.x, pos.y, layout.menuBtnRect)) {
        cancelActivePointer();
        gameState = STATE_DIFFICULTY;
        sfx.playUiBack();
        return;
      }

      // Check color palette swatches first
      var palIdx = getPaletteIndex(pos.x, pos.y);
      if (palIdx >= 0) {
        paletteCursor = palIdx;
        selectedColor = palIdx + 1;
        inputFocus = "grid";
        sfx.playColorSelect(palIdx);
        return;
      }

      // Check grid cell
      var cell = getGridCell(pos.x, pos.y);
      if (cell) {
        try {
          if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
        } catch (_) {}

        cursorRow = cell.row;
        cursorCol = cell.col;
        inputFocus = "grid";

        var isLocked = initialBoard[cell.row][cell.col] !== 0;
        var currentVal = cellGrid[cell.row][cell.col];
        var wasEmpty = !isLocked && currentVal === 0;
        var wasPlayerFilled = !isLocked && currentVal !== 0;
        var now = performance.now();

        if (isLocked) {
          showStatusHint("LOCKED CLUE", COLORS.gray, 1200);
          sfx.playLocked();
        }

        pointerState = {
          pointerId: e.pointerId,
          startX: pos.x,
          startY: pos.y,
          row: cell.row,
          col: cell.col,
          wasEmpty: wasEmpty,
          wasPlayerFilled: wasPlayerFilled,
          startTime: now,
          holdCleared: false,
          cancelled: false,
        };

        if (wasPlayerFilled) {
          holdState = {
            row: cell.row,
            col: cell.col,
            startTime: now,
            progress: 0,
            pointerId: e.pointerId,
            lastTickStep: 0,
          };
        } else {
          holdState = null;
        }
      }
    }
  }

  function handlePointerMove(e) {
    if (!layout) return;
    var pos = getCanvasCoords(e.clientX, e.clientY);

    if (e.pointerType === "mouse" && !pointerState) {
      updateHoverCursor(pos);
    }

    if (!pointerState || e.pointerId !== pointerState.pointerId || pointerState.cancelled) return;

    var cellX = layout.boardX + pointerState.col * layout.cellSize;
    var cellY = layout.boardY + pointerState.row * layout.cellSize;
    var slop = Math.max(16, layout.cellSize * 0.45);
    var outsideExpandedCell = (
      pos.x < cellX - slop ||
      pos.x > cellX + layout.cellSize + slop ||
      pos.y < cellY - slop ||
      pos.y > cellY + layout.cellSize + slop
    );
    var dist = Math.hypot(pos.x - pointerState.startX, pos.y - pointerState.startY);

    if (outsideExpandedCell && dist > Math.max(18, layout.cellSize * 0.65)) {
      pointerState.cancelled = true;
      holdState = null;
    }
  }

  function handlePointerUp(e) {
    if (!pointerState || e.pointerId !== pointerState.pointerId) return;

    var ps = pointerState;
    var now = performance.now();
    if (holdState && !ps.holdCleared && !ps.cancelled &&
        (now - holdState.startTime) >= HOLD_CLEAR_DURATION) {
      clearPlayerCell(holdState.row, holdState.col);
      ps.holdCleared = true;
    }

    pointerState = null;
    holdState = null;

    try {
      if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (gameState === STATE_PLAYING && !ps.holdCleared && !ps.cancelled) {
      if (ps.wasEmpty) {
        if (initialBoard[ps.row][ps.col] === 0 && cellGrid[ps.row][ps.col] === 0) {
          cursorRow = ps.row;
          cursorCol = ps.col;
          placeColor(false);
        }
      } else if (ps.wasPlayerFilled) {
        showStatusHint("HOLD TILE TO CLEAR", COLORS.iceBlue, 1500);
      }
    }
  }

  function cancelActivePointer() {
    pointerState = null;
    holdState = null;
  }

  function handleKeyDown(e) {
    var key = e.key;

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    sfx.unlock();

    if (key === "m" || key === "M") {
      sfx.toggleMute();
      e.preventDefault();
      return;
    }

    if (gameState === STATE_TITLE) {
      if (e.repeat || isIgnoredActionKey(key)) return;
      gameState = STATE_DIFFICULTY;
      sfx.playUiStart();
      e.preventDefault();
      return;
    }

    if (gameState === STATE_DIFFICULTY) {
      if (key === "ArrowUp" || key === "ArrowLeft") {
        difficultyCursor = (difficultyCursor + 2) % 3;
        sfx.playUiNav();
        e.preventDefault();
      } else if (key === "ArrowDown" || key === "ArrowRight") {
        difficultyCursor = (difficultyCursor + 1) % 3;
        sfx.playUiNav();
        e.preventDefault();
      } else if (key === "Enter" || key === " ") {
        difficulty = DIFF_KEYS[difficultyCursor];
        gameState = STATE_PLAYING;
        initGame();
        sfx.playGameStart();
        e.preventDefault();
      } else if (key === "Escape") {
        gameState = STATE_TITLE;
        sfx.playUiBack();
        e.preventDefault();
      }
      return;
    }

    if (gameState === STATE_PLAYING) {
      if (key === "Tab") {
        inputFocus = (inputFocus === "grid" ? "palette" : "grid");
        sfx.playFocusToggle(inputFocus === "palette");
        e.preventDefault();
        return;
      }

      if (key === "Escape") {
        if (inputFocus === "palette") {
          inputFocus = "grid";
          sfx.playFocusToggle(false);
        } else {
          cancelActivePointer();
          gameState = STATE_DIFFICULTY;
          sfx.playUiBack();
        }
        e.preventDefault();
        return;
      }

      if (inputFocus === "palette") {
        var palLayout = layout ? layout.paletteLayout : "row9";
        if (key === "ArrowLeft") {
          paletteCursor = (paletteCursor + 8) % 9;
          selectedColor = paletteCursor + 1;
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        } else if (key === "ArrowRight") {
          paletteCursor = (paletteCursor + 1) % 9;
          selectedColor = paletteCursor + 1;
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        } else if (key === "ArrowUp") {
          if (palLayout === "grid3x3") {
            paletteCursor = (paletteCursor + 6) % 9;
          } else if (palLayout === "rows54") {
            if (paletteCursor >= 5) paletteCursor = paletteCursor - 5;
            else paletteCursor = 5 + Math.min(paletteCursor, 3);
          } else {
            paletteCursor = (paletteCursor + 8) % 9;
          }
          selectedColor = paletteCursor + 1;
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        } else if (key === "ArrowDown") {
          if (palLayout === "grid3x3") {
            paletteCursor = (paletteCursor + 3) % 9;
          } else if (palLayout === "rows54") {
            if (paletteCursor < 5) paletteCursor = 5 + Math.min(paletteCursor, 3);
            else paletteCursor = paletteCursor - 5;
          } else {
            paletteCursor = (paletteCursor + 1) % 9;
          }
          selectedColor = paletteCursor + 1;
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        } else if (key === "Enter" || key === " ") {
          selectedColor = paletteCursor + 1;
          inputFocus = "grid";
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        } else if (key >= "1" && key <= "9") {
          selectedColor = parseInt(key, 10);
          paletteCursor = selectedColor - 1;
          inputFocus = "grid";
          sfx.playColorSelect(paletteCursor);
          e.preventDefault();
        }
        return;
      }

      if (key === "ArrowUp") {
        var prevR = cursorRow;
        cursorRow = Math.max(0, cursorRow - 1);
        if (cursorRow !== prevR) sfx.playCursorMove(cursorRow, cursorCol);
        e.preventDefault();
      } else if (key === "ArrowDown") {
        var prevR2 = cursorRow;
        cursorRow = Math.min(8, cursorRow + 1);
        if (cursorRow !== prevR2) sfx.playCursorMove(cursorRow, cursorCol);
        e.preventDefault();
      } else if (key === "ArrowLeft") {
        var prevC = cursorCol;
        cursorCol = Math.max(0, cursorCol - 1);
        if (cursorCol !== prevC) sfx.playCursorMove(cursorRow, cursorCol);
        e.preventDefault();
      } else if (key === "ArrowRight") {
        var prevC2 = cursorCol;
        cursorCol = Math.min(8, cursorCol + 1);
        if (cursorCol !== prevC2) sfx.playCursorMove(cursorRow, cursorCol);
        e.preventDefault();
      } else if (key === "Enter" || key === " ") {
        if (initialBoard[cursorRow][cursorCol] !== 0) {
          showStatusHint("LOCKED CLUE", COLORS.gray, 1200);
          sfx.playLocked();
        } else if (cellGrid[cursorRow][cursorCol] !== 0) {
          showStatusHint("HOLD / DEL TO CLEAR", COLORS.iceBlue, 1400);
        } else {
          placeColor(true);
        }
        e.preventDefault();
      } else if (key >= "1" && key <= "9") {
        selectedColor = parseInt(key, 10);
        paletteCursor = selectedColor - 1;
        sfx.playColorSelect(paletteCursor);
        e.preventDefault();
      } else if (key === "Backspace" || key === "Delete") {
        clearPlayerCell(cursorRow, cursorCol);
        e.preventDefault();
      }
      return;
    }

    if (gameState === STATE_WIN) {
      if (e.repeat || isIgnoredActionKey(key)) return;
      if (performance.now() < winInputUnlockAt) return;
      gameState = STATE_DIFFICULTY;
      sfx.playUiStart();
      e.preventDefault();
    }
  }

  // ---- Event Listeners ----

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", cancelActivePointer);
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  window.addEventListener("blur", cancelActivePointer);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelActivePointer();
  });
  document.addEventListener("keydown", handleKeyDown);

  window.addEventListener("resize", function () { recalcLayout(false); });
  window.addEventListener("orientationchange", function () {
    setTimeout(function () { recalcLayout(true); }, 50);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", function () { recalcLayout(false); });
  }

  // ---- Test / Inspection Hook ----

  window._ikonoku = {
    getState: function () {
      return {
        gameState: gameState,
        difficulty: difficulty,
        difficultyCursor: difficultyCursor,
        filledCells: filledCells,
        totalCells: totalCells,
        selectedColor: selectedColor,
        paletteCursor: paletteCursor,
        cursorRow: cursorRow,
        cursorCol: cursorCol,
        inputFocus: inputFocus,
        statusHint: statusHint ? statusHint.text : null,
        menuBtnRect: layout ? layout.menuBtnRect : null,
        muteBtnRect: layout ? layout.muteBtnRect : null,
        audio: sfx.getState(),
        holdDuration: HOLD_CLEAR_DURATION,
        holdProgress: holdState ? holdState.progress : 0,
        holdingCell: holdState ? { row: holdState.row, col: holdState.col } : null,
        flashActive: flashRemainingMs > 0,
        flashCell: flashCell,
        conflictCells: conflictCells,
        initialBoard: initialBoard,
        cellGrid: cellGrid,
        solvedBoard: solvedBoard,
        layout: layout,
      };
    },
  };

  // ---- Game Loop ----

  function gameLoop() {
    var now = performance.now();
    var dt = lastFrameTime ? Math.min(100, now - lastFrameTime) : 16;
    lastFrameTime = now;

    recalcLayout(false);

    // Update hold-to-clear progress
    if (holdState && gameState === STATE_PLAYING) {
      var elapsed = now - holdState.startTime;
      holdState.progress = clamp(elapsed / HOLD_CLEAR_DURATION, 0, 1);
      var tickStep = Math.floor(holdState.progress * 4);
      if (tickStep >= 1 && tickStep <= 3 && tickStep > (holdState.lastTickStep || 0)) {
        holdState.lastTickStep = tickStep;
        sfx.playHoldTick(tickStep);
      }
      if (elapsed >= HOLD_CLEAR_DURATION) {
        var activeHoldPointerId = holdState.pointerId;
        clearPlayerCell(holdState.row, holdState.col);
        if (pointerState && pointerState.pointerId === activeHoldPointerId) {
          pointerState.holdCleared = true;
        }
        holdState = null;
      }
    }

    // Update timed feedback effects
    if (flashRemainingMs > 0) {
      flashRemainingMs = Math.max(0, flashRemainingMs - dt);
      if (flashRemainingMs === 0) {
        flashCell = null;
        conflictCells = [];
      }
    }
    if (clearEffect && clearEffect.remainingMs > 0) {
      clearEffect.remainingMs = Math.max(0, clearEffect.remainingMs - dt);
      if (clearEffect.remainingMs === 0) clearEffect = null;
    }
    if (statusHint && statusHint.remainingMs > 0) {
      statusHint.remainingMs = Math.max(0, statusHint.remainingMs - dt);
      if (statusHint.remainingMs === 0) statusHint = null;
    }

    switch (gameState) {
      case STATE_TITLE:      drawTitleScreen(now);      break;
      case STATE_DIFFICULTY: drawDifficultyScreen(now); break;
      case STATE_PLAYING:    drawGameScreen(now);       break;
      case STATE_WIN:        drawWinScreen(now);        break;
    }

    requestAnimationFrame(gameLoop);
  }

  // ---- Start ----
  recalcLayout(true);
  requestAnimationFrame(gameLoop);

})();
