/* Dial It In
 *
 * A dial runs between two opposites, like Underrated and Overrated. One
 * player, the Reader, is shown a secret target on the dial and gives a clue
 * that sits at that spot. Everyone else slides their own dial to where they
 * think the target is. The room's average is the answer.
 * Dead on: the Team wins 2 letters. Close: 1 letter. Way off: The Game takes
 * one. First side to spell COUCH PARTY wins.
 */
(function () {
  'use strict';

  var CARDS = [
    ['Underrated', 'Overrated'], ['Cold', 'Hot'], ['Bad pizza topping', 'Great pizza topping'], ['Boring', 'Exciting'],
    ['Useless skill', 'Useful skill'], ['Cheap', 'Expensive'], ['Easy to spell', 'Hard to spell'], ['Quiet', 'Loud'],
    ['Smells bad', 'Smells great'], ['Worst chore', 'Best chore'], ['Bad road trip snack', 'Perfect road trip snack'],
    ['Not a sandwich', 'Definitely a sandwich'], ['Kid thing', 'Grown-up thing'], ['Morning thing', 'Night thing'],
    ['Casual', 'Fancy'], ['Scary', 'Cute'], ['Forgettable movie', 'Classic movie'], ['Bad gift', 'Great gift'],
    ['Waste of money', 'Worth every penny'], ['Soft', 'Hard'], ['Round', 'Pointy'], ['Unhealthy', 'Healthy'],
    ['Slow', 'Fast'], ['Rare', 'Common'], ['Winter thing', 'Summer thing'], ['Bad pet', 'Great pet'],
    ['Easy to do', 'Hard to do'], ['Needs salt', 'Too salty'], ['Bad superpower', 'Great superpower'],
    ['Weak handshake', 'Crushing handshake'], ['Guilty pleasure', 'Proud pleasure'], ['Indoor thing', 'Outdoor thing'],
    ['Small town', 'Big city'], ['Last century', 'Futuristic'], ['Tastes bad', 'Tastes amazing'],
    ['Nobody knows it', 'Everybody knows it'], ['Relaxing', 'Stressful'], ['Bad first date', 'Great first date'],
    ['Dry', 'Wet'], ['Light', 'Heavy'], ['Breakfast food', 'Dinner food'], ['Bad name for a dog', 'Great name for a dog'],
    ['Ugly', 'Beautiful'], ['Villain', 'Hero'], ['Short', 'Long'], ['Rude', 'Polite'], ['Messy', 'Tidy'],
    ['Southern', 'Not Southern at all'], ['Needs a nap', 'Needs coffee'], ['Hard to share', 'Easy to share'],
    ["Reasonable excuse","Outrageous excuse"],
    ["Would share with Grandma","Would hide from Grandma"],
    ["Harmless habit","Absolute dealbreaker"],
    ["Terrible party guest","Perfect party guest"],
    ["Easy to forgive","Impossible to forgive"],
    ["Worth a five-minute drive","Worth a five-hour drive"],
    ["Would borrow","Would never lend"],
    ["Unconvincing alibi","Airtight alibi"],
    ["Very normal to own","Hard to explain owning"],
    ["Could live without it","Could not survive without it"],
    ["Bad family tradition","Family tradition worth keeping"],
    ["A tiny inconvenience","Day officially ruined"],
    ["Terrible at a wedding","Perfect at a wedding"],
    ["Low-effort gift","Incredible gift"],
    ["Would not tell the neighbors","Would tell the whole town"],
    ["Ordinary Tuesday","Once-in-a-lifetime day"],
    ["Quietly impressive","Ridiculously impressive"],
    ["Unnecessary rule","Rule we absolutely need"]
  ];

  function pt(v, r) { var a = Math.PI * (1 - v / 100); return (200 + r * Math.cos(a)).toFixed(1) + ' ' + (200 - r * Math.sin(a)).toFixed(1); }
  function wedge(a, b, cls) {
    a = Math.max(0, a); b = Math.min(100, b);
    return b <= a ? '' : '<path class="' + cls + '" d="M200 200 L' + pt(a, 180) + ' A180 180 0 0 1 ' + pt(b, 180) + ' Z"/>';
  }
  function dial(card, o) {
    o = o || {};
    var s = '<svg class="di-dial" viewBox="0 0 400 232" role="img" aria-label="Dial"><path class="di-face" d="M20 200 A180 180 0 0 1 380 200 Z"/>';
    if (o.target != null) {
      s += wedge(o.target - 24, o.target + 24, 'z1') + wedge(o.target - 14, o.target + 14, 'z2') + wedge(o.target - 6, o.target + 6, 'z3');
    }
    (o.dots || []).forEach(function (d) { s += '<circle class="di-dot" cx="' + pt(d.v, 168).split(' ')[0] + '" cy="' + pt(d.v, 168).split(' ')[1] + '" r="5" fill="' + d.c + '"/>'; });
    if (o.needle != null) s += '<line class="di-needle" x1="200" y1="200" x2="' + pt(o.needle, 165).split(' ')[0] + '" y2="' + pt(o.needle, 165).split(' ')[1] + '"/>';
    s += '<circle class="di-hub" cx="200" cy="200" r="14"/></svg>';
    return '<div class="di-wrap">' + s + '<div class="di-ends"><span>' + Party.esc(card[0]) + '</span><span>' + Party.esc(card[1]) + '</span></div></div>';
  }
  function startRound(ctx) {
    var p = ctx.pub, sec = ctx.secret, hs = ctx.humans;
    p.round++;
    var r = hs[p.turn % hs.length]; p.turn++;
    p.reader = r.id;
    p.guessers = ctx.players.filter(function (x) { return x.id !== r.id; }).map(function (x) { return x.id; });
    if (!sec.deck.length) sec.deck = ctx.shuffle(CARDS);
    p.card = sec.deck.pop();
    sec.target = 6 + Math.floor(Math.random() * 89); p.target = null;
    ctx.priv[r.id] = { target: sec.target };
    p.clue = null; p.done = {}; p.result = null; p.phase = 'clue';
    sec.guesses = {};
  }
  function reveal(ctx) {
    var p = ctx.pub, sec = ctx.secret, ids = Object.keys(sec.guesses);
    var avg = Math.round(ids.reduce(function (s, id) { return s + sec.guesses[id]; }, 0) / ids.length);
    p.target = sec.target;
    var diff = Math.abs(avg - p.target), gain = { side: null, letters: [] }, l;
    if (diff <= 6) { gain.side = 'team'; for (var i = 0; i < 2; i++) { l = ctx.spell.giveAny(p.board, 'team'); if (l) gain.letters.push(l); } }
    else if (diff <= 14) { gain.side = 'team'; l = ctx.spell.giveAny(p.board, 'team'); if (l) gain.letters.push(l); }
    else if (diff > 24) { gain.side = 'game'; l = ctx.spell.giveAny(p.board, 'game'); if (l) gain.letters.push(l); }
    var best = ids.filter(function (id) { return !ctx.isBot(id); }).sort(function (a, b) { return Math.abs(sec.guesses[a] - p.target) - Math.abs(sec.guesses[b] - p.target); })[0] || null;
    p.result = { avg: avg, diff: diff, each: sec.guesses, gain: gain, best: best };
    p.winner = ctx.spell.done(p.board, 'team') ? 'team' : ctx.spell.done(p.board, 'game') ? 'game' : null;
    p.phase = 'reveal';
  }
  function verdict(d) { return d <= 6 ? 'Dead on.' : d <= 14 ? 'Close.' : d <= 24 ? 'Not quite.' : 'Way off.'; }

  Party.registerGame({
    id: 'dial-it-in', time: '15 min', kind: 'Everyone vs The Game',
    howTo: [
      "The Clue Giver sees a hidden target between two ends of a dial, such as Underrated and Overrated.",
      "Give a clue that fits the target. Never reveal the target itself.",
      "Everyone else moves their needle to where the clue belongs. Your average position is the team's answer.",
      "Off by 0 to 6 points: two letters. 7 to 14: one. 15 to 24: neither side scores. 25 or more: The Game gets a letter. Spell COUCH PARTY first."
    ],
    name: 'Dial It In',
    color: '#6cb8ff',
    versus: true,
    tagline: "Give a clue that lands between two extremes, and hope the whole room lands with you.",
    minPlayers: 2,

    setup: function (ctx) {
      var p = ctx.pub;
      p.round = 0; p.turn = Math.floor(Math.random() * ctx.humans.length);
      p.board = ctx.spell.fresh(); p.winner = null;
      ctx.secret.deck = ctx.shuffle(CARDS);
      startRound(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'clue' && p.phase === 'clue' && pid === p.reader) {
        var t = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!t) return;
        p.clue = t; p.phase = 'guess'; ctx.commit();
      } else if (a.type === 'dial' && p.phase === 'guess' && p.guessers.indexOf(pid) >= 0 && !p.done[pid]) {
        var n = Math.round(Number(a.pos)); if (!(n >= 0 && n <= 100)) return;
        sec.guesses[pid] = n; p.done[pid] = true;
        if (p.guessers.every(function (id) { return p.done[id]; })) reveal(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'guess' && ctx.isBoss(pid) && Object.keys(sec.guesses).length) {
        reveal(ctx); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'reveal' && ctx.isBoss(pid)) {
        if (p.winner) p.phase = 'over'; else startRound(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) {
        this.setup(ctx); ctx.commit();
      }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub;
      if (p.phase === 'guess' && p.guessers.indexOf(pid) >= 0 && !p.done[pid]) {
        return { type: 'dial', pos: Math.max(0, Math.min(100, Math.round(ctx.secret.target + (Math.random() - 0.5) * 50))) };
      }
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, r = v.player(p.reader), board = v.spell.html(p.board);
      if (p.phase === 'over') {
        var won = p.winner === 'team';
        return (won ? v.confetti() : '') + board + '<div class="po-over ' + (won ? 'won' : 'lost') + '"><p class="eyebrow">Final</p><h1>' +
          (won ? 'The Team spelled it first.' : 'The Game spelled it first.') + '</h1>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button>' +
          '<button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'clue') {
        return board + '<div class="di-stage">' + dial(p.card) + '<div class="di-side"><p class="eyebrow">Round ' + p.round + '</p>' +
          '<h1><span style="color:' + e(r.color) + '">' + e(r.name) + '</span> is reading the dial and writing a clue.</h1>' +
          '<p class="gm-rule">Only ' + e(r.name) + ' knows where the target is hiding.</p></div></div>';
      }
      if (p.phase === 'guess') {
        var left = p.guessers.filter(function (id) { return !p.done[id]; }).length;
        return board + '<div class="di-stage">' + dial(p.card) + '<div class="di-side"><p class="eyebrow">' + e(r.name) + '\u2019s clue</p>' +
          '<h1 class="di-clue">\u201c' + e(p.clue) + '\u201d</h1><div class="po-status">' + p.guessers.map(function (id) {
            return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Locked in' : 'Sliding') + '</small></span>';
          }).join('') + '</div>' +
          (left && left < p.guessers.length ? '<button class="ghost" data-act=\'{"type":"force"}\'>Reveal without waiting for ' + left + ' more</button>' : '') + '</div></div>';
      }
      var res = p.result, g = res.gain;
      var dots = Object.keys(res.each).map(function (id) { return { v: res.each[id], c: e(v.player(id).color) }; });
      return board + '<div class="di-stage">' + dial(p.card, { target: p.target, needle: res.avg, dots: dots }) +
        '<div class="di-side"><p class="eyebrow">\u201c' + e(p.clue) + '\u201d</p><h1>' + verdict(res.diff) + '</h1>' +
        '<p class="gm-rule">' + (g.letters.length ? (g.side === 'team' ? '<b class="t">Team</b> wins ' : '<b class="h">The Game</b> takes ') + g.letters.join(' and ') + '.' : 'No letters change hands.') +
        (res.best ? ' Closest read: ' + e(v.player(res.best).name) + '.' : '') + '</p>' +
        '<button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button></div></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, L = v.local, r = v.player(p.reader), board = v.spell.html(p.board);
      if (p.phase === 'over') {
        return board + '<h1>' + (p.winner === 'team' ? 'The Team wins.' : 'The Game wins.') + '</h1>' +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'clue') {
        if (me !== p.reader) return '<h1>' + e(r.name) + ' is writing a clue.</h1><p class="muted">' + e(p.card[0]) + ' on one end, ' + e(p.card[1]) + ' on the other.</p>' + board + v.fact();
        if (!v.priv || v.priv.target == null) return '<h1>Finding your target…</h1>';
        return '<h1>Only you can see the target.</h1>' + dial(p.card, { target: v.priv.target }) +
          '<form class="stack" data-local="clue"><label for="di-clue">Give a clue that fits the center of the highlighted target.</label>' +
          '<input id="di-clue" name="text" maxlength="40" autocomplete="off" placeholder="Your clue" required>' +
          '<button class="primary">Send clue</button></form>';
      }
      if (p.phase === 'guess') {
        if (me === p.reader) return '<h1>Clue sent.</h1><p class="muted">Say nothing. Enjoy the arguing.</p>' + board + v.fact();
        if (p.guessers.indexOf(me) < 0) return '<h1>You\u2019re in next round.</h1>' + v.fact();
        if (p.done[me]) return '<h1>Locked in.</h1><p class="muted">Your needle is locked. Compare opinions while everyone finishes.</p>' + board + v.fact();
        if (L.round !== p.round) { L.round = p.round; L.pos = 50; }
        return '<p class="eyebrow">' + e(r.name) + '\u2019s clue</p><h1 class="di-clue">\u201c' + e(p.clue) + '\u201d</h1>' +
          '<div class="di-touch" id="di-touch">' + dial(p.card, { needle: L.pos }) + '</div><p class="po-hint">Drag the needle to where the clue lands.</p>' +
          '<button class="primary" data-local="lock">Lock it in</button>';
      }
      var res = p.result, mine = res.each[me];
      return '<h1>' + verdict(res.diff) + '</h1>' + dial(p.card, { target: p.target, needle: res.avg }) +
        (mine != null ? '<p class="muted">Your own slide was ' + Math.abs(mine - p.target) + ' away from the center.</p>' : '') + board +
        (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button>' : '<p class="muted">Waiting for the next round.</p>') + v.fact();
    },
    mount: function (root, v, api) {
      var box = root.querySelector('#di-touch'); if (!box || box._on) return; box._on = true;
      var svg = box.querySelector('svg'), needle = box.querySelector('.di-needle'), L = v.local, down = false;
      function move(ev) {
        var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 400, y = (ev.clientY - r.top) / r.height * 232;
        var a = Math.atan2(Math.max(0, 200 - y), x - 200), val = Math.round((1 - a / Math.PI) * 100);
        L.pos = Math.max(0, Math.min(100, val));
        var q = pt(L.pos, 165).split(' ');
        needle.setAttribute('x2', q[0]); needle.setAttribute('y2', q[1]);
      }
      box.addEventListener('pointerdown', function (ev) { ev.preventDefault(); down = true; try { box.setPointerCapture(ev.pointerId); } catch (x) { } api.hold(true); move(ev); });
      box.addEventListener('pointermove', function (ev) { if (down) move(ev); });
      function up() { if (down) { down = false; api.hold(false); } }
      box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    },
    onLocal: function (v, name, arg, form) {
      if (name === 'clue' && form) return { type: 'clue', text: form.text };
      else if (name === 'lock') return { type: 'dial', pos: v.local.pos == null ? 50 : v.local.pos };
    }
  });
})();
