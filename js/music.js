/* Couch Party sound. Everything is generated in the browser: one background
 * loop per game on the TV, and small click sounds on every device. No audio
 * files, no streams, nothing to license or buffer.
 *
 * To retune a game's music, edit its entry in TRACKS:
 *   bpm, swing (0 to .3), root (MIDI note), chords (semitones above root, one per bar),
 *   bass / lead / stab: 16 steps per bar, each a chord-tone index or -1 for silence,
 *   kick / snare / hat: lists of steps that hit.
 */
(function () {
  'use strict';
  var ac = null, out = null, mus = null, timer = null, cur = null, want = null, step = 0, nextT = 0, noiseBuf = null;
  var musicOn = true;
  try { musicOn = localStorage.getItem('cp-music') !== '0'; } catch (e) { }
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
      bass: [0, _, _, _, _, _, _, _, 0, _, _, _, _, _, 2, _], lead: [0, _, 1, _, 2, _, _, 1, _, _, 3, _, 2, _, _, _], kick: [0, 3, 6, 8, 11, 14] }
  };

  function ctx() {
    if (!ac) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC(); out = ac.createGain(); out.gain.value = 0.9; out.connect(ac.destination);
      mus = ac.createGain(); mus.gain.value = musicOn ? 0.5 : 0; mus.connect(out);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function tone(f, t, dur, type, vol, dest, slideTo) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.03);
  }
  function hiss(t, dur, vol, freq, dest) {
    var s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.02);
  }
  function has(a, s) { return a && a.indexOf(s) >= 0; }
  function playStep(T, n, t) {
    var s = n % 16, chord = T.chords[Math.floor(n / 16) % T.chords.length], sd = 60 / T.bpm / 4, i;
    function pitch(idx, oct) { return hz(T.root + chord[idx % chord.length] + 12 * Math.floor(idx / chord.length) + oct); }
    if (T.bass && (i = T.bass[s]) >= 0) tone(pitch(i, -12), t, sd * 3, T.bassW, T.bassVol || 0.2, mus);
    if (T.lead && (i = T.lead[s]) >= 0) tone(pitch(i, T.leadOct || 12), t, sd * 1.8, T.leadW, T.leadVol || 0.11, mus);
    if (has(T.stab, s)) chord.forEach(function (c) { tone(hz(T.root + c + 12), t, sd * 1.6, T.leadW, 0.035, mus); });
    if (has(T.kick, s)) tone(120, t, 0.16, 'sine', 0.5, mus, 42);
    if (has(T.snare, s)) hiss(t, 0.12, 0.16, 1800, mus);
    if (has(T.hat, s)) hiss(t, 0.04, 0.06, 7000, mus);
  }
  function pump() {
    if (!cur || !ac) return;
    var T = TRACKS[cur], sd = 60 / T.bpm / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.2) {
      playStep(T, step, nextT + (step % 2 ? (T.swing || 0) * sd : 0));
      nextT += sd; step++;
    }
  }
  function start() {
    if (!ac || !want || cur === want || !TRACKS[want]) return;
    cur = want; step = 0; nextT = ac.currentTime + 0.1;
    if (!timer) timer = setInterval(pump, 60);
  }

  window.PartyAudio = {
    // Call from a click or tap. Browsers only allow sound after one.
    unlock: function () { if (ctx()) start(); },
    // Choose the background track (TV only). Starts once sound is unlocked.
    music: function (id) { if (id === null) { want = null; cur = null; return; } want = TRACKS[id] ? id : 'lobby'; if (ac && ac.state === 'running') start(); },
    musicOn: function () { return musicOn; },
    toggleMusic: function () {
      musicOn = !musicOn; try { localStorage.setItem('cp-music', musicOn ? '1' : '0'); } catch (e) { }
      if (ctx()) { mus.gain.setTargetAtTime(musicOn ? 0.5 : 0, ac.currentTime, 0.05); start(); }
      return musicOn;
    },
    // Small interface sounds, on every device.
    ui: function (k) {
      if (!ctx()) return;
      var t = ac.currentTime;
      if (k === 'tap') tone(660, t, 0.06, 'triangle', 0.12, out);
      else if (k === 'ok') { tone(523, t, 0.09, 'triangle', 0.16, out); tone(784, t + 0.08, 0.14, 'triangle', 0.16, out); }
      else if (k === 'pop') tone(300, t, 0.09, 'sine', 0.22, out, 620);
      else if (k === 'back') tone(440, t, 0.1, 'triangle', 0.12, out, 300);
      else if (k === 'no') tone(180, t, 0.16, 'sawtooth', 0.08, out);
    },
    // Bigger moments on the TV: 'good', 'bad', 'reveal', 'win', 'tick'.
    sting: function (k) {
      if (!ctx()) return;
      var seq = { good: [523, 659, 784], bad: [233, 175], tick: [880], reveal: [392, 523], win: [523, 659, 784, 1047, 1319] }[k] || [660], t = ac.currentTime;
      seq.forEach(function (f, i) { tone(f, t + i * 0.12, 0.24, k === 'bad' ? 'sawtooth' : 'triangle', k === 'bad' ? 0.12 : 0.22, out); });
    }
  };
})();
