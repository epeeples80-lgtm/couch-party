/* Couch Party sound. Everything is generated in the browser: background music
 * for each game on the TV, and small click sounds on every device. No audio
 * files, no streams, nothing to license or buffer.
 *
 * Each game has one tune, written below as short patterns. The engine does
 * not loop it. It arranges it: verses, a variation, a turnaround, a quiet
 * breakdown, a lift, with little fills in between, in an order that changes
 * every time a game starts. The key and tempo shift a touch per game too.
 * Games can also tell the music how tense things are (calm, normal, racing)
 * and it follows.
 *
 * To retune a game's music, edit its entry in TRACKS:
 *   bpm, swing (0 to .3), root (MIDI note), chords (semitones above root, one per bar),
 *   bass / lead: 16 steps per bar, each a chord-tone index or -1 for silence,
 *   stab / kick / snare / hat: lists of steps that hit.
 */
(function () {
  'use strict';
  var _ = -1;
  var TRACKS = {
    lobby: { bpm: 92, root: 48, chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], bassW: 'triangle', leadW: 'triangle',
      bass: [0, _, _, _, _, _, 0, _, 0, _, _, _, _, _, _, _], lead: [0, _, 1, _, 2, _, 3, _, 2, _, 1, _, 2, _, 3, _], hat: [2, 6, 10, 14] },
    'pecking-order': { bpm: 116, root: 48, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]], bassW: 'triangle', leadW: 'square', leadVol: .05,
      bass: [0, _, _, _, 2, _, _, _, 0, _, _, _, 2, _, 1, _], lead: [0, _, 2, 1, _, 2, _, 0, 1, _, 2, _, 1, _, 2, _], kick: [0, 8], hat: [2, 6, 10, 14] },
    'great-minds': { bpm: 80, root: 48, chords: [[0, 4, 7, 11], [2, 5, 9, 12], [4, 7, 11, 14], [5, 9, 12, 16]], bassW: 'sine', leadW: 'sine', leadVol: .16, leadOct: 24,
      bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _], lead: [0, _, _, 2, _, _, 1, _, 3, _, _, 2, _, _, 1, _] },
    'dial-it-in': { bpm: 100, root: 45, chords: [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 21]], bassW: 'sawtooth', bassVol: .1, leadW: 'square', leadVol: .045,
      bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _], lead: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1], kick: [0, 4, 8, 12], hat: [2, 6, 10, 14] },
    'sketchy-telephone': { bpm: 124, swing: .18, root: 50, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], bassW: 'triangle', leadW: 'triangle', leadVol: .13,
      bass: [0, _, _, _, _, _, 2, _, 0, _, _, _, _, _, 1, _], lead: [0, _, 2, 1, _, 2, 0, _, 1, _, 2, 1, _, 2, _, 1], hat: [4, 12] },
    'higher-lower': { bpm: 128, root: 48, chords: [[0, 4, 7, 10], [5, 9, 12, 15], [0, 4, 7, 10], [7, 11, 14, 17]], bassW: 'triangle', leadW: 'sawtooth',
      bass: [0, _, _, _, 1, _, _, _, 2, _, _, _, 1, _, _, _], stab: [0, 3, 6, 10], kick: [0, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    'the-impostor': { bpm: 86, root: 50, chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]], bassW: 'sine', bassVol: .22, leadW: 'sine', leadVol: .1, leadOct: 24,
      bass: [0, _, _, 0, _, _, 1, _, _, _, 0, _, 2, _, _, _], lead: [_, _, _, _, 2, _, _, _, _, _, _, _, _, _, 1, _], hat: [4, 12] },
    'the-heist': { bpm: 108, swing: .2, root: 48, chords: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [7, 10, 14, 17]], bassW: 'triangle', bassVol: .22, leadW: 'triangle', leadVol: .1,
      bass: [0, _, _, _, 2, _, _, _, 1, _, _, _, 3, _, _, _], lead: [_, _, _, 3, _, _, 2, _, _, _, _, _, 1, _, _, 3], kick: [0], hat: [0, 3, 4, 7, 8, 11, 12, 15] },
    'the-kingdom': { bpm: 88, root: 50, chords: [[0, 3, 7], [10, 14, 17], [5, 9, 12], [7, 10, 14]], bassW: 'triangle', leadW: 'triangle', leadVol: .13,
      bass: [0, _, _, _, _, _, _, _, 2, _, _, _, 0, _, _, _], lead: [0, _, _, 1, 2, _, _, 1, _, _, 2, _, 3, _, 2, _], kick: [0, 8] },
    'the-boardroom': { bpm: 104, swing: .14, root: 53, chords: [[0, 4, 7, 11], [2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11]], bassW: 'sine', bassVol: .22, leadW: 'triangle', leadVol: .09,
      bass: [0, _, _, 2, _, _, 1, _, 0, _, _, 2, _, _, 1, _], lead: [_, _, 2, _, _, 3, _, _, 1, _, _, 2, _, _, _, 3], hat: [2, 6, 10, 14] },
    'the-colony': { bpm: 82, root: 43, chords: [[0, 3, 7, 10], [0, 3, 7, 10], [8, 12, 15], [5, 8, 12]], bassW: 'sawtooth', bassVol: .08, leadW: 'sine', leadVol: .12, leadOct: 24,
      bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _], lead: [0, _, _, _, 2, _, _, _, 1, _, _, _, 3, _, _, _], hat: [4, 12] },
    'mission-control': { bpm: 146, root: 45, chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]], bassW: 'square', bassVol: .06, leadW: 'square', leadVol: .04,
      bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 0, _], lead: [0, 2, 1, 2, 0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
    'courtroom': { bpm: 96, root: 48, chords: [[0, 4, 7], [7, 11, 14], [5, 9, 12], [7, 11, 14]], bassW: 'triangle', bassVol: .24, leadW: 'sawtooth',
      bass: [0, _, _, _, 2, _, _, _, 0, _, _, _, 2, _, _, _], stab: [0, 6, 8], kick: [0, 8], snare: [4, 12, 14] },
    'sabotage-night': { bpm: 122, root: 52, chords: [[0, 3, 7], [0, 3, 7], [8, 12, 15], [7, 11, 14]], bassW: 'sawtooth', bassVol: .09, leadW: 'square', leadVol: .045,
      bass: [0, _, _, 0, _, _, 0, _, _, 0, _, _, 0, _, 2, _], lead: [_, _, 2, _, _, 1, _, _, 2, _, _, 1, _, 0, _, _], kick: [0, 6, 8, 14], hat: [2, 4, 10, 12] },
    'the-town': { bpm: 98, swing: .16, root: 53, chords: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], bassW: 'triangle', leadW: 'sine', leadVol: .16,
      bass: [0, _, _, _, 2, _, _, _, 0, _, _, _, 1, _, _, _], lead: [0, _, 2, _, 1, _, _, 2, _, _, 1, _, 0, _, _, _], hat: [4, 12] },
    'double-agent': { bpm: 100, swing: .2, root: 52, chords: [[0, 3, 7, 11], [0, 3, 7, 10], [5, 8, 12, 15], [7, 11, 14, 17]], bassW: 'sine', bassVol: .24, leadW: 'triangle', leadVol: .1,
      bass: [0, _, _, 0, 1, _, _, _, 2, _, _, 2, 3, _, _, _], lead: [_, _, _, _, 3, _, _, 2, _, _, _, _, _, 1, _, _], hat: [0, 3, 4, 7, 8, 11, 12, 15], kick: [0] },
    'survival-committee': { bpm: 104, root: 50, chords: [[0, 3, 7, 10], [5, 9, 12], [0, 3, 7, 10], [7, 10, 14]], bassW: 'triangle', leadW: 'triangle', leadVol: .12,
      bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, 2, _], lead: [0, _, 1, _, 2, _, _, 1, _, _, 3, _, 2, _, _, _], kick: [0, 3, 6, 8, 11, 14] },
    'alphabet-soup': { bpm: 112, swing: .2, root: 53, chords: [[0, 4, 7], [9, 12, 16], [2, 5, 9], [7, 11, 14]], bassW: 'triangle', bassVol: .22, leadW: 'triangle', leadVol: .13,
      bass: [0, _, _, _, 2, _, _, _, 1, _, _, _, 2, _, 1, _], lead: [0, _, 2, _, 1, _, 2, 3, _, 2, _, 1, 2, _, 0, _], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] }
  };

  var LEVELS = [0, 0.2, 0.45, 0.8], NAMES = ['off', 'low', 'medium', 'high'];
  var vol = 2, E = null, timer = null, song = null, wantId = null, wantSeed = 0, heat = 1;
  try {
    var sv = localStorage.getItem('cp-vol');
    if (sv !== null && LEVELS[Number(sv)] !== undefined) vol = Number(sv);
    else if (localStorage.getItem('cp-music') === '0') vol = 0;
  } catch (e) { }

  /* ---------- the mixing desk ---------- */
  // music -> volume -> tone (muffled when calm) -> limiter -> speakers. Clicks and stings skip the music volume.
  function bus(ac) {
    var out = ac.createGain(); out.gain.value = 0.9; out.connect(ac.destination);
    var comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.006; comp.release.value = 0.18; comp.connect(out);
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000; lp.Q.value = 0.4; lp.connect(comp);
    var mus = ac.createGain(); mus.gain.value = LEVELS[vol]; mus.connect(lp);
    var noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.3), ac.sampleRate), d = noise.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return { ac: ac, out: out, lp: lp, mus: mus, noise: noise };
  }
  function live() {
    if (!E) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      E = bus(new AC()); applyMood();
    }
    if (E.ac.state === 'suspended') E.ac.resume();
    return E;
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function tone(X, f, t, dur, type, v, dest, slideTo, attack) {
    var o = X.ac.createOscillator(), g = X.ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + (attack || 0.012)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.03);
  }
  function hiss(X, t, dur, v, freq, dest) {
    var s = X.ac.createBufferSource(), f = X.ac.createBiquadFilter(), g = X.ac.createGain();
    s.buffer = X.noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.02);
  }
  function has(a, s) { return !!a && a.indexOf(s) >= 0; }

  /* ---------- arranging ---------- */
  function rng32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rot(p, k) { return p.map(function (x, i) { return p[(i + k) % 16]; }); }
  // First half as written, second half the same phrase backwards: a question and its answer.
  function answer(p) { return p.map(function (x, i) { return i < 8 ? p[i] : p[15 - i]; }); }
  function thinned(p, r) {
    var out = p.map(function (x, i) { return x >= 0 && (i % 4 === 0 || r() < 0.4) ? x : -1; });
    if (out.filter(function (x) { return x >= 0; }).length < 2) return p;
    return out;
  }
  function pickup(p) { var out = p.slice(); if (out[10] < 0) out[10] = 0; if (out[14] < 0) out[14] = 2; return out; }
  function makeSong(id, seed) {
    var T = TRACKS[id], r = rng32(hash(id + ':' + (seed || 0)));
    var S = {
      id: id, seed: seed || 0, T: T, rng: r, secs: [], step: 0, next: 0, drums: !!(T.kick || T.snare || T.hat),
      // A new game nudges the key and the tempo, so the tune is familiar but not identical.
      tr: seed ? [-2, 0, 0, 2][Math.floor(r() * 4)] : 0, bpm: T.bpm * (seed ? 0.97 + r() * 0.07 : 1)
    };
    S.leadV = T.lead ? [T.lead, rot(T.lead, [2, 4, 8][Math.floor(r() * 3)]), answer(T.lead), thinned(T.lead, r)] : [null, null, null, null];
    S.stabV = T.stab ? [T.stab, T.stab.map(function (x) { return (x + 2) % 16; }), T.stab.filter(function (x, i) { return i % 2 === 0; })] : [null, null, null];
    S.bassV = T.bass ? [T.bass, pickup(T.bass)] : [null, null];
    return S;
  }
  // What comes after what. A breakdown is always followed by something bigger.
  var AFTER = { A: ['A2', 'B', 'B', 'C'], A2: ['B', 'C', 'D', 'A'], B: ['A', 'A2', 'C', 'D'], C: ['D', 'A', 'D'], D: ['A', 'B', 'A2'] };
  function section(S, i) {
    while (S.secs.length <= i) {
      var n = S.secs.length, T = S.T, r = S.rng, prev = n ? S.secs[n - 1].kind : null;
      var kind = n === 0 ? 'A' : AFTER[prev][Math.floor(r() * AFTER[prev].length)];
      var sec = { kind: kind, order: [0, 1, 2, 3], lead: T.lead, bass: T.bass, stab: T.stab, kick: T.kick, snare: T.snare, hat: T.hat, pad: false, fill: r() < 0.65, leadVol: 1, shimmer: false };
      if (kind === 'A2') { sec.lead = S.leadV[1]; sec.stab = S.stabV[1]; }
      else if (kind === 'B') { sec.order = r() < 0.5 ? [2, 3, 0, 1] : [0, 2, 1, 3]; sec.lead = S.leadV[2]; sec.bass = S.bassV[1]; sec.stab = S.stabV[1]; }
      else if (kind === 'C') { sec.kick = null; sec.snare = null; sec.hat = T.hat ? T.hat.filter(function (x, j) { return j % 2 === 0; }) : null; sec.lead = S.leadV[3]; sec.stab = S.stabV[2]; sec.leadVol = 0.8; sec.pad = true; sec.fill = true; }
      else if (kind === 'D') { sec.hat = (T.hat || []).concat([2, 6, 10, 14]); sec.shimmer = true; sec.bass = S.bassV[1]; sec.lead = S.leadV[r() < 0.5 ? 0 : 1]; }
      S.secs.push(sec);
    }
    return S.secs[i];
  }
  function stepLen(S, h) { return 60 / (S.bpm * (h === 0 ? 0.94 : h === 2 ? 1.08 : 1)) / 4; }

  /* ---------- playing one sixteenth note ---------- */
  function playStep(X, S, n, t, h) {
    var T = S.T, s = n % 16, bar = Math.floor(n / 16), sec = section(S, Math.floor(bar / 4)), inSec = bar % 4;
    var chord = T.chords[sec.order[inSec] % T.chords.length], sd = stepLen(S, h), m = X.mus, i;
    var calm = h === 0, hot = h === 2, feel = 0.88 + Math.random() * 0.24;
    function pitch(idx, oct) { return hz(T.root + S.tr + chord[idx % chord.length] + 12 * Math.floor(idx / chord.length) + oct); }
    var bv = (T.bassVol || 0.2) * feel, lv = (T.leadVol || 0.11) * sec.leadVol * (calm ? 0.7 : 1) * feel, lo = T.leadOct || 12;
    if (sec.bass && (i = sec.bass[s]) >= 0) tone(X, pitch(i, -12), t, sd * 3, T.bassW, bv, m);
    else if (hot && sec.bass && (s === 4 || s === 12)) tone(X, pitch(0, -12), t, sd * 2, T.bassW, bv * 0.7, m);
    if (sec.lead && (i = sec.lead[s]) >= 0) {
      tone(X, pitch(i, lo), t, sd * 1.8, T.leadW, lv, m);
      if (sec.shimmer || hot) tone(X, pitch(i, lo + 12), t, sd * 1.2, 'sine', lv * 0.35, m);
    }
    if (has(sec.stab, s)) chord.forEach(function (c) { tone(X, hz(T.root + S.tr + c + 12), t, sd * 1.6, T.leadW, 0.035 * (calm ? 0.7 : 1), m); });
    // A soft held chord under the quiet parts.
    if (s === 0 && (sec.pad || calm)) chord.slice(0, 3).forEach(function (c) { tone(X, hz(T.root + S.tr + c), t, sd * 15.5, 'sine', 0.04, m, 0, sd * 4); });
    if (!calm && has(sec.kick, s)) tone(X, 120, t, 0.16, 'sine', 0.5, m, 42);
    if (!calm && has(sec.snare, s)) hiss(X, t, 0.12, 0.16, 1800, m);
    if (has(sec.hat, s)) hiss(X, t, 0.04, calm ? 0.03 : 0.06, 7000, m);
    else if (hot && s % 2 === 0) hiss(X, t, 0.03, 0.035, 8000, m);
    // The last beat of a section leans into the next one.
    if (inSec === 3 && sec.fill && s >= 12 && !calm) {
      if (S.drums) { hiss(X, t, 0.035, 0.03 + (s - 12) * 0.018, 7500, m); if (T.snare && s >= 14) hiss(X, t, 0.1, 0.12, 1800, m); }
      else if (T.lead || T.stab) tone(X, pitch(s - 12, lo), t, sd * 1.2, T.leadW, lv * 0.6, m);
    }
  }
  function pump() {
    if (!song || !E) return;
    var ac = E.ac, ahead = document.hidden ? 1.6 : 0.25;   // a hidden tab's timers slow down, so queue further ahead
    if (song.next < ac.currentTime) song.next = ac.currentTime + 0.05;
    while (song.next < ac.currentTime + ahead) {
      var sd = stepLen(song, heat);
      playStep(E, song, song.step, song.next + (song.step % 2 ? (song.T.swing || 0) * sd : 0), heat);
      song.next += sd; song.step++;
    }
  }
  function start() {
    if (!E || !wantId || !TRACKS[wantId]) return;
    if (song && song.id === wantId && song.seed === wantSeed) return;
    song = makeSong(wantId, wantSeed); song.next = E.ac.currentTime + 0.1;
    if (!timer) timer = setInterval(pump, 60);
  }
  function applyMood() {
    if (!E) return;
    var t = E.ac.currentTime;
    E.lp.frequency.setTargetAtTime(heat === 0 ? 1500 : 16000, t, 0.4);
    E.mus.gain.setTargetAtTime(LEVELS[vol] * (heat === 2 ? 1.1 : 1), t, 0.12);
  }
  function setVolume(v) {
    vol = Math.max(0, Math.min(3, v | 0));
    try { localStorage.setItem('cp-vol', String(vol)); } catch (e) { }
    if (live()) { applyMood(); start(); }
    return vol;
  }

  window.PartyAudio = {
    // Call from a click or tap. Browsers only allow sound after one.
    unlock: function () { if (live()) start(); },
    // Choose the background track (TV only). seed changes the arrangement: pass something that changes per game.
    music: function (id, seed) {
      if (id === null) { wantId = null; song = null; return; }
      wantId = TRACKS[id] ? id : 'lobby'; wantSeed = seed || 0;
      if (E && E.ac.state === 'running') start();
    },
    // How tense the music should feel: 0 calm, 1 normal, 2 racing.
    heat: function (n) { n = n === 0 ? 0 : n === 2 ? 2 : 1; if (n !== heat) { heat = n; applyMood(); } },
    volume: function () { return vol; },
    volumeName: function () { return NAMES[vol]; },
    cycleVolume: function () { return setVolume((vol + 1) % 4); },
    musicOn: function () { return vol > 0; },
    toggleMusic: function () { return setVolume(vol ? 0 : 2) > 0; },
    // Small interface sounds, on every device.
    ui: function (k) {
      if (!live()) return;
      var t = E.ac.currentTime, o = E.out;
      if (k === 'tap') tone(E, 660, t, 0.06, 'triangle', 0.12, o);
      else if (k === 'tile') tone(E, 880, t, 0.035, 'triangle', 0.07, o);
      else if (k === 'ok') { tone(E, 523, t, 0.09, 'triangle', 0.16, o); tone(E, 784, t + 0.08, 0.14, 'triangle', 0.16, o); }
      else if (k === 'word') { tone(E, 659, t, 0.07, 'triangle', 0.14, o); tone(E, 880, t + 0.06, 0.07, 'triangle', 0.14, o); tone(E, 1175, t + 0.12, 0.14, 'triangle', 0.14, o); }
      else if (k === 'pop') tone(E, 300, t, 0.09, 'sine', 0.22, o, 620);
      else if (k === 'back') tone(E, 440, t, 0.1, 'triangle', 0.12, o, 300);
      else if (k === 'no') tone(E, 180, t, 0.16, 'sawtooth', 0.08, o);
    },
    // Bigger moments on the TV: 'good', 'bad', 'reveal', 'win', 'tick'.
    sting: function (k) {
      if (!live()) return;
      var seq = { good: [523, 659, 784], bad: [233, 175], tick: [880], reveal: [392, 523], win: [523, 659, 784, 1047, 1319] }[k] || [660], t = E.ac.currentTime;
      seq.forEach(function (f, i) { tone(E, f, t + i * 0.12, 0.24, k === 'bad' ? 'sawtooth' : 'triangle', k === 'bad' ? 0.12 : 0.22, E.out); });
    },
    tracks: function () { return Object.keys(TRACKS); },
    // For the test suite: render some bars to memory and measure them. Makes no sound.
    _test: function (id, seed, h, bars) {
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, T = TRACKS[id];
      var S = makeSong(id, seed), sd = stepLen(S, h), rate = 22050;
      var X = bus(new OAC(1, Math.ceil(rate * (bars * 16 * sd + 1)), rate));
      X.mus.gain.value = LEVELS[2] * (h === 2 ? 1.1 : 1); if (h === 0) X.lp.frequency.value = 1500;
      for (var n = 0, t = 0.05; n < bars * 16; n++, t += sd) playStep(X, S, n, t + (n % 2 ? (T.swing || 0) * sd : 0), h);
      return X.ac.startRendering().then(function (buf) {
        var d = buf.getChannelData(0), peak = 0, sq = 0, i, a;
        for (i = 0; i < d.length; i++) { a = Math.abs(d[i]); if (a > peak) peak = a; sq += d[i] * d[i]; }
        return { peak: peak, rms: Math.sqrt(sq / d.length), form: S.secs.map(function (x) { return x.kind; }).join(' '), key: S.tr, bpm: Math.round(S.bpm) };
      });
    }
  };
})();
