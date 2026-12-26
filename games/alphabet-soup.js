/* Alphabet Soup
 *
 * Seven letters go in the bowl and everybody fishes for words at once. Tap
 * tiles to build a word, tap Enter, repeat until the timer runs out. Longer
 * words score more, a word nobody else found scores double, and one letter
 * is golden: any word that uses it is worth a bonus point.
 *
 * The word list (data/soup-words.txt) is loaded by the TV only. Phones never
 * download it: the TV checks every word. Each player's found words travel in
 * their private info, so nobody can read another player's list off the wire.
 */
(function () {
  'use strict';

  var BASE = [0, 0, 0, 1, 2, 4, 6, 9, 12], CLEAN = 10, LEAD_IN = 3500;
  var D = null, loading = false, failedAt = 0, tries = 0;

  /* ---------- the word list (TV only) ---------- */
  function key(w) { return w.split('').sort().join(''); }
  function parse(text) {
    var lines = text.split('\n'), out = { seeds: (lines[0] || '').split(' ').filter(Boolean), sig: Object.create(null) };
    [lines[1] || '', lines[2] || ''].forEach(function (line, tier) {
      line.split(' ').forEach(function (w) {
        if (!w) return;
        var k = key(w); (out.sig[k] || (out.sig[k] = [])).push(tier ? '+' + w : w);   // '+' marks the bigger, rarer list
      });
    });
    return out.seeds.length ? out : null;
  }
  function loadWords(version) {
    if (D || loading) return;
    loading = true; tries++;
    fetch('data/soup-words.txt?v=' + encodeURIComponent(version || '0')).then(function (r) {
      if (!r.ok) throw new Error('word list ' + r.status);
      return r.text();
    }).then(function (text) { D = parse(text); loading = false; if (!D) failedAt = Date.now(); }, function () { loading = false; failedAt = Date.now(); });
  }
  // Every word that can be made from these letters, using each tile once. 1 = everyday word, 2 = rarer word.
  function bowlWords(letters) {
    var s = letters.slice().sort(), n = s.length, out = {}, seen = Object.create(null);
    for (var mask = 1; mask < (1 << n); mask++) {
      var k = '';
      for (var i = 0; i < n; i++) if (mask & (1 << i)) k += s[i];
      if (k.length < 3 || seen[k]) continue;
      seen[k] = 1;
      (D.sig[k] || []).forEach(function (w) { if (w.charAt(0) === '+') out[w.slice(1)] = 2; else out[w] = 1; });
    }
    return out;
  }
  function fits(w, letters) {
    var pool = letters.slice();
    for (var i = 0; i < w.length; i++) { var j = pool.indexOf(w.charAt(i)); if (j < 0) return false; pool.splice(j, 1); }
    return true;
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function worth(w, gold, size) { return (BASE[w.length] || 0) + (w.indexOf(gold) >= 0 ? 1 : 0); }

  /* ---------- rounds ---------- */
  function startRound(ctx) {
    var p = ctx.pub, sec = ctx.secret;
    var fresh = D.seeds.filter(function (w) { return sec.used.indexOf(w) < 0; });
    var seed = ctx.pick(fresh.length ? fresh : D.seeds), letters = seed.split(''), mixed = ctx.shuffle(letters);
    for (var t = 0; t < 5 && mixed.join('') === seed; t++) mixed = ctx.shuffle(letters);   // never show the answer as dealt
    sec.used.push(seed); sec.seed = seed; sec.valid = bowlWords(letters); sec.found = {}; sec.botQ = {}; sec.botAt = {}; sec.last = {};
    // The golden letter: one that shows up in a fair share of the everyday words, so it is a real choice.
    var common = Object.keys(sec.valid).filter(function (w) { return sec.valid[w] === 1; }), best = null, bestGap = 9;
    letters.filter(function (c, i) { return letters.indexOf(c) === i; }).forEach(function (c) {
      var share = common.filter(function (w) { return w.indexOf(c) >= 0; }).length / Math.max(1, common.length), gap = Math.abs(share - 0.4);
      if (gap < bestGap) { bestGap = gap; best = c; }
    });
    p.round++; p.order = ctx.players.map(function (x) { return x.id; });
    p.letters = mixed.map(function (c) { return c.toUpperCase(); }); p.gold = (best || letters[0]).toUpperCase();
    p.double = p.rounds >= 3 && p.round === p.rounds;
    p.phase = 'ready'; p.starts = ctx.now + LEAD_IN; p.ends = 0; p.reveal = null; p.rush = false; p.slow = false;
    p.order.forEach(function (id) {
      if (p.scores[id] == null) p.scores[id] = 0;
      sec.found[id] = [];
      ctx.priv[id] = { round: p.round, found: [], last: null };
      if (ctx.isBot(id)) {
        // A bot knows a modest handful of everyday words, mostly short ones.
        var pool = ctx.shuffle(common.filter(function (w) { return w.length <= 5 || Math.random() < 0.25; }));
        sec.botQ[id] = pool.slice(0, 5 + Math.floor(Math.random() * 7));
      }
    });
    ctx.heat(1);
  }
  function endRound(ctx) {
    var p = ctx.pub, sec = ctx.secret, gold = p.gold.toLowerCase(), size = p.letters.length, who = {}, mult = p.double ? 2 : 1;
    p.order.forEach(function (id) { (sec.found[id] || []).forEach(function (w) { (who[w] || (who[w] = [])).push(id); }); });
    var rows = p.order.map(function (id) {
      var list = sec.found[id] || [], pts = 0, uniq = [], best = '', bestPts = -1;
      list.forEach(function (w) {
        var solo = who[w].length === 1 && p.order.length > 1, v = worth(w, gold) * (solo ? 2 : 1) + (w.length === size ? CLEAN : 0);
        pts += v * mult; if (solo) uniq.push(w);
        if (v > bestPts || (v === bestPts && w.length > best.length)) { bestPts = v; best = w; }
      });
      p.scores[id] = (p.scores[id] || 0) + pts;
      ctx.priv[id] = { round: p.round, found: list, last: null, done: true, pts: pts, uniq: uniq };
      return { id: id, n: list.length, pts: pts, best: best, uniq: uniq.length };
    }).sort(function (a, b) { return b.pts - a.pts; });
    var byLen = function (a, b) { return b.length - a.length || (a < b ? -1 : 1); };
    var gems = Object.keys(who).filter(function (w) { return who[w].length === 1 && w.length >= 4; }).sort(byLen).slice(0, 6).map(function (w) { return { w: w, id: who[w][0] }; });
    var everyday = Object.keys(sec.valid).filter(function (w) { return sec.valid[w] === 1; });
    var missed = everyday.filter(function (w) { return !who[w] && w.length >= 4 && w.length < size; }).sort(byLen).slice(0, 8);
    var whole = Object.keys(sec.valid).filter(function (w) { return w.length === size; }).sort(function (a, b) { return sec.valid[a] - sec.valid[b]; }).slice(0, 3)
      .map(function (w) { return { w: w, ids: who[w] || [] }; });
    p.reveal = { rows: rows, gems: gems, missed: missed, whole: whole, total: everyday.length, any: Object.keys(who).length };
    p.phase = 'reveal'; ctx.heat(0); ctx.sfx(rows.length && rows[0].pts ? 'good' : 'reveal');
  }
  function finish(ctx) {
    var p = ctx.pub;
    p.phase = 'over'; ctx.awardRank(p.scores); ctx.heat(1); ctx.sfx('win');
    Object.keys(ctx.priv).forEach(function (id) { delete ctx.priv[id]; });
  }
  function stamp(sec, pid, w, r, pts) {
    var n = ((sec.last[pid] && sec.last[pid].n) || 0) + 1;
    return (sec.last[pid] = { w: w, r: r, pts: pts || 0, n: n });
  }

  Party.registerGame({
    id: 'alphabet-soup', name: 'Alphabet Soup', color: '#ff8a4c', time: '8 min', kind: 'Word race', minPlayers: 2,
    tagline: "Seven letters in the bowl. Fish out every word you can before the timer runs out.",
    options: [
      { id: 'rounds', label: 'Rounds', def: '3', choices: [{ v: '2', label: '2' }, { v: '3', label: '3' }, { v: '5', label: '5' }] },
      { id: 'secs', label: 'Round length', def: '75', choices: [{ v: '45', label: '45 sec' }, { v: '75', label: '75 sec' }, { v: '120', label: '2 min' }] }
    ],
    howTo: [
      "Everyone gets the same seven letters. Tap the tiles on your phone to build a word, then tap Enter.",
      "Words need three letters or more, and each tile can be used once per word. Longer words score more.",
      "A word nobody else found scores double. Any word that uses the golden letter earns a bonus point.",
      "Use all seven letters in one word for 10 extra points. In a game of three rounds or more, the last round counts double. Most points wins."
    ],

    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, bots = ctx.players.every(function (x) { return x.bot; });
      p.rounds = [2, 3, 5].indexOf(Number(ctx.opts.rounds)) >= 0 ? Number(ctx.opts.rounds) : 3;
      p.secs = bots ? 20 : ([45, 75, 120].indexOf(Number(ctx.opts.secs)) >= 0 ? Number(ctx.opts.secs) : 75);   // bots-only test games run short rounds
      p.round = 0; p.scores = {}; p.order = ctx.players.map(function (x) { return x.id; }); p.phase = 'loading'; p.since = ctx.now;
      p.order.forEach(function (id) { p.scores[id] = 0; });
      sec.used = []; sec.found = {}; sec.valid = {}; sec.botQ = {}; sec.botAt = {}; sec.last = {};
      loadWords(ctx.version);
      if (D) startRound(ctx);
    },

    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'word' && p.phase === 'play' && has(sec.found, pid) && typeof a.w === 'string') {
        var w = a.w.toLowerCase(), list = sec.found[pid], letters = p.letters.map(function (c) { return c.toLowerCase(); }), res;
        if (!/^[a-z]{1,12}$/.test(w)) return;
        if (ctx.isBot(pid) && sec.botQ[pid]) { sec.botQ[pid] = sec.botQ[pid].filter(function (x) { return x !== w; }); sec.botAt[pid] = ctx.now + 1500 + Math.random() * 4500; }
        if (w.length < 3) res = stamp(sec, pid, w, 'short');
        else if (!fits(w, letters)) res = stamp(sec, pid, w, 'no');
        else if (list.indexOf(w) >= 0) res = stamp(sec, pid, w, 'dup');
        else if (has(sec.valid, w) && list.length < 400) { list.push(w); res = stamp(sec, pid, w, 'ok', worth(w, p.gold.toLowerCase())); }
        else res = stamp(sec, pid, w, 'no');
        ctx.priv[pid] = { round: p.round, found: list, last: res };
        ctx.commit();     // nothing public changed, so only this player's private info is sent
      } else if (a.type === 'skip' && p.phase === 'play' && ctx.isBoss(pid)) {
        endRound(ctx); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'reveal' && ctx.isBoss(pid)) {
        if (p.round >= p.rounds) finish(ctx);
        else if (D) startRound(ctx);
        else { p.phase = 'loading'; p.since = ctx.now; loadWords(ctx.version); }
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) {
        this.setup(ctx); ctx.commit();
      }
    },

    tick: function (ctx) {
      var p = ctx.pub;
      if (p.phase === 'loading') {
        if (D) { startRound(ctx); ctx.commit(); }
        else if (!loading && ctx.now - failedAt > 3000) loadWords(ctx.version);
        else if (!p.slow && ctx.now - p.since > 9000) { p.slow = true; ctx.commit(); }
      } else if (p.phase === 'ready' && ctx.now >= p.starts) {
        p.phase = 'play'; p.ends = ctx.now + p.secs * 1000; ctx.commit();
      } else if (p.phase === 'play') {
        if (ctx.now >= p.ends + 500) { endRound(ctx); ctx.commit(); }
        else if (!p.rush && p.ends - ctx.now < 10000) { p.rush = true; ctx.heat(2); ctx.sfx('tick'); ctx.commit(); }
      }
    },

    botAct: function (ctx, pid) {
      var p = ctx.pub, sec = ctx.secret, q = sec.botQ && sec.botQ[pid];
      if (p.phase !== 'play' || !q || !q.length || ctx.now < (sec.botAt[pid] || 0) || p.ends - ctx.now < 1500) return null;
      return { type: 'word', w: q[0] };
    },

    /* ---------- TV ---------- */
    renderHost: function (v) {
      var p = v.pub, e = v.esc, sec = v.secret || {};
      var head = '<p class="eyebrow">Round ' + p.round + ' of ' + p.rounds + (p.double ? ' \u00b7 second helping: points count double' : '') + '</p>';
      if (p.phase === 'loading') {
        return '<div class="as-wait"><h1>Stirring the pot\u2026</h1>' + (p.slow ? '<p class="gm-rule">The word list is taking a while. Check this screen\u2019s connection.</p>' +
          '<div class="po-actions" data-extra><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Back to the lobby</button></div>' : '') + '</div>';
      }
      if (p.phase === 'over') {
        var top = p.order.slice().sort(function (a, b) { return p.scores[b] - p.scores[a]; })[0];
        return v.confetti() + '<div class="po-over won"><p class="eyebrow">Bowl\u2019s empty</p><h1>' + e(v.player(top).name) + ' licked the spoon.</h1>' +
          v.rank(p.scores, function (n) { return n + ' pts'; }) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Another bowl</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'ready') {
        return head + '<div class="as-ready"><h1>Thumbs ready.</h1><p class="as-count" data-clock="' + p.starts + '"></p>' +
          '<p class="gm-rule">Seven letters are coming. Build words on your phone.</p></div>' +
          (p.round > 1 ? '<div class="as-standings">' + v.rank(p.scores, function (n) { return n + ' pts'; }) + '</div>' : '');
      }
      if (p.phase === 'reveal') {
        var r = p.reveal, last = p.round >= p.rounds;
        return head + '<div class="as-reveal"><div class="as-col"><h1 class="as-h">Round ' + p.round + '</h1><ol class="as-rows">' + r.rows.map(function (row) {
          return '<li>' + v.chip(v.player(row.id)) + '<span class="as-best">' + (row.best ? e(row.best.toUpperCase()) : '<i>no words</i>') + '</span>' +
            '<small>' + row.n + (row.n === 1 ? ' word' : ' words') + (row.uniq ? ' \u00b7 ' + row.uniq + ' solo' : '') + '</small>' +
            '<b>+' + row.pts + '</b><i>' + (p.scores[row.id] || 0) + '</i></li>';
        }).join('') + '</ol></div><div class="as-col">' +
          (r.whole.length ? '<p class="eyebrow">The whole bowl</p><div class="as-words big">' + r.whole.map(function (x) {
            return '<span class="' + (x.ids.length ? 'got' : '') + '">' + e(x.w.toUpperCase()) + (x.ids.length ? '<small>' + x.ids.map(function (id) { return e(v.player(id).name); }).join(', ') + '</small>' : '') + '</span>';
          }).join('') + '</div>' : '') +
          (r.gems.length ? '<p class="eyebrow">Only one of you found</p><div class="as-words">' + r.gems.map(function (x) {
            return '<span class="got">' + e(x.w.toUpperCase()) + '<small>' + e(v.player(x.id).name) + '</small></span>';
          }).join('') + '</div>' : '') +
          (r.missed.length ? '<p class="eyebrow">Still in the bowl</p><div class="as-words">' + r.missed.map(function (w) { return '<span>' + e(w.toUpperCase()) + '</span>'; }).join('') + '</div>' : '') +
          '<p class="gm-rule">Together you found ' + r.any + ' of about ' + r.total + ' everyday words.</p>' +
          '</div></div><div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (last ? 'Final scores' : 'Next round') + '</button></div>';
      }
      // Playing. This screen is drawn once per round: the counts and the clock are updated in place, so the bowl never flickers.
      var n = p.letters.length;
      return head + '<div class="as-stage"><div class="as-bowl"><div class="as-soup">' + p.letters.map(function (c, i) {
        return '<b class="as-l' + (c === p.gold ? ' gold' : '') + '" style="--a:' + (i * 360 / n).toFixed(1) + 'deg;--d:' + (i * 0.37).toFixed(2) + 's">' + e(c) + '</b>';
      }).join('') + '<span class="as-time" data-clock="' + p.ends + '"></span></div></div>' +
        '<div class="as-side"><div class="as-barwrap"><i data-bar="' + p.ends + '" data-span="' + p.secs * 1000 + '"></i></div>' +
        '<ul class="as-tally">' + p.order.map(function (id) {
          return '<li data-tally="' + e(id) + '">' + v.chip(v.player(id)) + '<b class="as-n">0</b></li>';
        }).join('') + '</ul>' +
        '<p class="gm-rule">Three letters or more. <span class="as-goldnote">' + e(p.gold) + '</span> is golden: +1. Found one nobody else did? Double.</p>' +
        '<p class="as-long" data-long></p>' +
        '<div class="po-actions" data-extra><button class="ghost" data-act=\'{"type":"skip"}\'>End the round now</button></div></div></div>';
    },

    /* ---------- phones ---------- */
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, L = v.local, pr = v.priv;
      if (p.phase === 'over') {
        var place = p.order.slice().sort(function (a, b) { return p.scores[b] - p.scores[a]; }).indexOf(me);
        return '<h1>' + (place === 0 ? 'You licked the spoon.' : place > 0 ? 'You finished with ' + (p.scores[me] || 0) + ' points.' : 'That\u2019s the game.') + '</h1>' + v.rank(p.scores, function (n) { return n + ' pts'; }) +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Another bowl</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'loading') return '<h1>Stirring the pot\u2026</h1>' + v.fact();
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in for the next round.</h1><p class="muted">This one started before you joined.</p>' + v.fact();
      if (p.phase === 'ready') {
        return '<p class="eyebrow">Round ' + p.round + ' of ' + p.rounds + '</p><h1>Thumbs ready.</h1>' + (p.double ? '<p class="as-note">Second helping: this round counts double.</p>' : '') +
          '<p class="as-count" data-clock="' + p.starts + '"></p>';
      }
      if (!pr || pr.round !== p.round) return '<h1>Fetching your spoon\u2026</h1>';
      if (p.phase === 'reveal') {
        var mine = (p.reveal.rows.filter(function (r) { return r.id === me; })[0]) || { n: 0, pts: 0 }, solo = pr.uniq || [];
        return '<p class="eyebrow">Round ' + p.round + ' of ' + p.rounds + '</p><h1>' + mine.n + (mine.n === 1 ? ' word, ' : ' words, ') + mine.pts + ' points.</h1>' +
          '<p class="muted">Your total: <b>' + (p.scores[me] || 0) + '</b>. A star means only you found it.</p>' +
          '<div class="as-found wrap">' + (pr.found || []).slice().sort(function (a, b) { return b.length - a.length; }).map(function (w) {
            return '<span class="' + (solo.indexOf(w) >= 0 ? 'solo' : '') + '">' + e(w.toUpperCase()) + '</span>';
          }).join('') + '</div>' +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final scores' : 'Next round') + '</button>' : '<p class="muted">Look up: the TV has everyone\u2019s best finds.</p>');
      }
      // Playing.
      var n = p.letters.length, i;
      if (L.round !== p.round || !L.order || L.order.length !== n) { L.round = p.round; L.order = p.letters.map(function (c, j) { return j; }); L.pick = []; L.note = null; L.wait = null; }
      var last = pr.last, lastN = last ? last.n : 0, found = pr.found || [];
      if (L.wait && lastN > (L.waitN || 0)) L.wait = null;                       // the TV answered
      if (L.wait && v.now - (L.waitAt || 0) > 5000) { L.note = 'lost'; L.noteW = L.wait; L.noteN = lastN; L.wait = null; }   // it never did
      var word = L.pick.map(function (j) { return p.letters[j]; }).join('');
      var msg = '', cls = '';
      if (L.note && L.noteN === lastN) {
        msg = L.note === 'short' ? 'Three letters or more.' : L.note === 'lost' ? 'No answer for ' + L.noteW + '. Try it again.' : 'You already have ' + L.noteW + '.';
        cls = L.note === 'lost' ? 'no' : 'dup';
      }
      else if (L.wait) { msg = 'Checking ' + L.wait + '\u2026'; cls = 'wait'; }
      else if (last) {
        var W = String(last.w).toUpperCase();
        if (last.r === 'ok') { msg = '+' + Number(last.pts) + '  ' + W; cls = 'ok'; }
        else if (last.r === 'dup') { msg = 'You already have ' + W + '.'; cls = 'dup'; }
        else if (last.r === 'short') { msg = 'Three letters or more.'; cls = 'dup'; }
        else { msg = W + ' isn\u2019t in our word list.'; cls = 'no'; }
      } else msg = 'Tap letters to build a word.';
      var tiles = '';
      for (i = 0; i < n; i++) {
        var j = L.order[i], used = L.pick.indexOf(j) >= 0;
        tiles += '<button class="as-tile' + (p.letters[j] === p.gold ? ' gold' : '') + (used ? ' used' : '') + '" data-fast data-snd="tile" data-local="t" data-arg="' + j + '"' + (used ? ' disabled' : '') + '>' + e(p.letters[j]) + '</button>';
      }
      return '<div class="as-play" data-extra><div class="as-top"><b class="as-clock" data-clock="' + p.ends + '"></b>' +
        '<div class="as-barwrap"><i data-bar="' + p.ends + '" data-span="' + p.secs * 1000 + '"></i></div><span class="as-mine">' + found.length + (found.length === 1 ? ' word' : ' words') + '</span></div>' +
        '<div class="as-entry' + (word ? '' : ' empty') + '">' + (word ? e(word) : '\u00a0') + '</div>' +
        '<p class="as-msg ' + cls + '">' + e(msg) + '</p>' +
        '<div class="as-pad">' + tiles + '</div>' +
        '<div class="as-keys"><button class="as-key" data-fast data-local="shuf">Mix</button><button class="as-key" data-fast data-local="del"' + (word ? '' : ' disabled') + '>Delete</button>' +
        '<button class="as-key go" data-fast data-snd="ok" data-local="go"' + (word.length >= 1 ? '' : ' disabled') + '>Enter</button></div>' +
        '<div class="as-found">' + found.slice().reverse().map(function (w) { return '<span>' + e(w.toUpperCase()) + '</span>'; }).join('') + '</div></div>';
    },

    onLocal: function (v, name, arg) {
      var p = v.pub, L = v.local, pr = v.priv;
      if (p.phase !== 'play' || !L.order || !pr) return;
      var lastN = pr.last ? pr.last.n : 0;
      if (name === 't') {
        var j = Number(arg);
        if (j >= 0 && j < p.letters.length && L.pick.indexOf(j) < 0) L.pick.push(j);
      } else if (name === 'del') L.pick.pop();
      else if (name === 'shuf') L.order = Party.shuffle(L.order);
      else if (name === 'go') {
        var word = L.pick.map(function (k) { return p.letters[k]; }).join('');
        if (!word) return;
        L.pick = [];
        if (word.length < 3) { L.note = 'short'; L.noteN = lastN; return; }
        if ((pr.found || []).indexOf(word.toLowerCase()) >= 0) { L.note = 'dup'; L.noteW = word; L.noteN = lastN; return; }
        L.note = null; L.wait = word; L.waitN = lastN; L.waitAt = v.now;
        return { type: 'word', w: word.toLowerCase() };
      }
    },

    mount: function (root, v, api) {
      var g = this;
      g._v = v;
      // On a phone: a sound when the TV accepts or rejects a word, and a real keyboard works too.
      if (!v.isHost) {
        var n = v.priv && v.priv.last ? v.priv.last.n : 0, r = n ? v.priv.last.r : null, rd = v.pub.round;
        if (g._heard && g._heard.rd === rd && n > g._heard.n && window.PartyAudio) PartyAudio.ui(r === 'ok' ? 'word' : 'no');
        g._heard = { rd: rd, n: n };
        if (!g._keys) {
          g._keys = true;
          document.addEventListener('keydown', function (ev) {
            var cur = g._v, p = cur && cur.pub, L = cur && cur.local, t = ev.target;
            if (!p || p.phase !== 'play' || cur.isHost || !L || !L.order || !document.querySelector('.as-pad')) return;
            if ((t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
            var k = ev.key, out = null;
            if (k === 'Enter') out = g.onLocal(cur, 'go');
            else if (k === 'Backspace') g.onLocal(cur, 'del');
            else if (k === ' ') g.onLocal(cur, 'shuf');
            else if (/^[a-zA-Z]$/.test(k)) {
              var c = k.toUpperCase(), idx = -1;
              p.letters.forEach(function (x, j) { if (idx < 0 && x === c && L.pick.indexOf(j) < 0) idx = j; });
              if (idx < 0) return;
              g.onLocal(cur, 't', idx);
            } else return;
            ev.preventDefault();
            if (out) api.send(out);
            api.hold(false);                       // saves the local state and redraws
          });
        }
        return;
      }
      // On the TV: keep the word counts moving without redrawing the screen.
      function tally(quiet) {
        var cur = g._v, sec = cur && cur.secret, p = cur && cur.pub;
        if (!sec || !p || p.phase !== 'play' || !sec.found) return;
        var longest = 0;
        [].forEach.call(document.querySelectorAll('[data-tally]'), function (li) {
          var list = sec.found[li.dataset.tally] || [], b = li.querySelector('.as-n'), txt = String(list.length);
          list.forEach(function (w) { if (w.length > longest) longest = w.length; });
          if (b && b.textContent !== txt) { b.textContent = txt; if (!quiet) { li.classList.remove('bump'); void li.offsetWidth; li.classList.add('bump'); } }
        });
        var el = document.querySelector('[data-long]'), line = longest >= 5 ? 'Longest so far: ' + longest + ' letters.' : '';
        if (el && el.textContent !== line) el.textContent = line;
      }
      tally(true);                                  // right after a redraw, put the numbers straight back
      if (!g._paint) g._paint = setInterval(tally, 300);
    }
  });
})();
