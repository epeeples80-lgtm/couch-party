/* Sketchy Telephone
 *
 * Everyone gets a secret prompt and draws it. Drawings pass to the next
 * player, who writes what they think it is. That guess passes on to be drawn
 * again, and so on. At the end the TV walks through each chain so you can
 * watch the original idea fall apart. No score. Bad drawing makes it better.
 */
(function () {
  'use strict';

  var PROMPTS = [
    'A cat stuck in a tree', 'Grandma on a skateboard', 'A cow at the beach', 'Spilled coffee', 'A haunted mailbox',
    'A dog driving a truck', 'Burnt toast', 'A snowman in July', 'Fishing for a boot', 'Someone sitting behind a very tall hat at the movies',
    'A bear at a picnic', 'Dancing bacon', 'A flat tire', 'An alligator in a pool', 'A raccoon stealing pizza',
    'A wedding cake disaster', 'A scarecrow on vacation', 'A turkey running away', 'A sunburned tourist', 'A leaky roof',
    'A possum in a mailbox', 'A chicken crossing the road', 'A lawnmower race', 'A UFO over a barn', 'Stuck in traffic',
    'A fish riding a bicycle', 'A squirrel water skiing', 'A grumpy cactus', 'A pirate at the dentist', 'A ghost eating spaghetti',
    'A giraffe in a small car', 'A baby with a mustache', 'A shark at a birthday party', 'A cowboy on a tiny horse', 'A robot mowing the lawn',
    'An octopus playing drums', 'A melting ice cream cone', 'A dinosaur in a bathtub', 'A penguin in the desert', 'A pig in a blanket',
    'A tornado of socks', 'A bee wearing boots', 'A lifeguard rescuing a rubber duck', 'A frog on a porch swing', 'A snowball fight with cats',
    'A hot dog eating contest', 'A moose on a trampoline', 'A campfire gone wrong', 'A wizard doing laundry', 'A goat on a roof',
    'A kite stuck on a power line', 'A raccoon caught taking out the trash', 'A mailman chased by a goose', 'A pumpkin with legs', 'A rooster alarm clock',
    'A knight afraid of a mouse', 'A dog walking a person', 'A turtle winning a race', 'A pie cooling on a windowsill', 'A parade of ducks',
    "A librarian wrestling an octopus",
    "A marching band trapped in an elevator",
    "A penguin running a lemonade stand",
    "A family portrait interrupted by a goat",
    "A detective examining a missing slice of cake",
    "A squirrel receiving a speeding ticket",
    "A ballerina on a pogo stick",
    "A vampire at a tanning salon",
    "A rooster giving a weather forecast",
    "A wedding officiated by a chicken",
    "A hamster driving a tractor",
    "A pirate returning overdue library books",
    "A giraffe at the airport security scanner",
    "A raccoon hosting a cooking show",
    "An astronaut trying to eat soup",
    "A frog winning a dance competition",
    "A dog judging a talent show",
    "A grandmother racing a shopping cart",
    "A medieval knight at a drive-thru",
    "A toddler commanding a pirate ship",
    "A moose getting a passport photo",
    "A shark wearing floaties",
    "A robot trying on shoes",
    "A goose stealing a birthday cake",
    "A snowman competing in a spelling bee",
    "A cat running for mayor",
    "A dinosaur taking a bubble bath",
    "A bear throwing a surprise party",
    "A chef measuring a single pea with a ruler",
    "A cow delivering the evening news"
  ];
  var BOT_GUESSES = ['A sad potato', 'Spaghetti in a windstorm', 'My last haircut', 'A map of nowhere', 'An angry cloud',
    'A worm at a disco', 'Modern art, probably', 'A tangled garden hose', 'A ghost with a hat', 'Two snakes arguing'];

  function botArt() {
    var art = [], n = 3 + Math.floor(Math.random() * 3);
    for (var s = 0; s < n; s++) {
      var x = 40 + Math.random() * 120, y = 40 + Math.random() * 120, line = [], pts = 14 + Math.floor(Math.random() * 14), a = Math.random() * 6.3, r = 8 + Math.random() * 22;
      for (var i = 0; i < pts; i++) {
        a += 0.5 + Math.random() * 0.5; x += Math.cos(a) * r * 0.6 + (Math.random() - 0.5) * 6; y += Math.sin(a) * r * 0.6 + (Math.random() - 0.5) * 6;
        line.push(Math.max(4, Math.min(196, Math.round(x))), Math.max(4, Math.min(196, Math.round(y))));
      }
      art.push(line);
    }
    return art;
  }
  function cleanArt(a) {
    if (!Array.isArray(a)) return [];
    var total = 0, out = [];
    a.slice(0, 80).forEach(function (line) {
      if (!Array.isArray(line) || line.length < 2) return;
      var l = line.slice(0, 400).map(function (n) { return Math.max(0, Math.min(200, Math.round(Number(n) || 0))); });
      if (l.length % 2) l.pop();
      total += l.length; if (total <= 2800) out.push(l);
    });
    return out;
  }
  function svg(art) {
    return '<svg class="sk-art" viewBox="0 0 200 200" role="img" aria-label="Drawing">' + (art || []).map(function (l) {
      if (l.length === 2) l = l.concat(l);
      var pts = []; for (var i = 0; i < l.length; i += 2) pts.push(l[i] + ',' + l[i + 1]);
      return '<polyline points="' + pts.join(' ') + '"/>';
    }).join('') + '</svg>';
  }
  // Each player's prompt or drawing goes to that player's phone only. Nobody else's device receives it.
  function deal(ctx) {
    var p = ctx.pub, sec = ctx.secret, n = p.order.length;
    sec.tasks = {}; p.done = {}; sec.pending = {};
    sec.books.forEach(function (book, b) {
      var holder = p.order[(b + p.step) % n], prev = book.entries[book.entries.length - 1];
      sec.tasks[holder] = p.step % 2 === 0 ? { step: p.step, kind: 'draw', text: prev.text } : { step: p.step, kind: 'guess', art: prev.art };
      ctx.priv[holder] = sec.tasks[holder];
      sec.hold[holder] = b;
    });
  }
  function advance(ctx) {
    var p = ctx.pub, sec = ctx.secret;
    p.order.forEach(function (pid) {
      var book = sec.books[sec.hold[pid]], t = sec.tasks[pid], e = sec.pending[pid];
      if (!e) e = t.kind === 'draw' ? { art: [] } : { text: '(no answer)' };
      book.entries.push({ by: pid, kind: t.kind, text: e.text || null, art: e.art || null });
    });
    p.step++;
    if (p.step >= p.steps) {
      // The reveal happens on the TV only. Phones are told which page it is on, not sent the drawings.
      p.phase = 'show'; sec.tasks = {}; p.done = {}; p.show = { b: 0, n: 0 };
      Object.keys(ctx.priv).forEach(function (id) { delete ctx.priv[id]; });
    }
    else deal(ctx);
  }

  Party.registerGame({
    id: 'sketchy-telephone', time: '15 min', kind: 'No score, just chaos',
    howTo: [
      "Everyone gets a different secret prompt. Draw yours on your phone without using words.",
      "The game sends your drawing to another player. They write what they think it shows.",
      "The game sends their description to someone else to draw. Keep going without explaining your work.",
      "Watch every chain unfold on the TV. There are no points; the funniest misunderstanding is the real reward."
    ],
    name: 'Sketchy Telephone',
    color: '#f58cd0',
    tagline: "Your masterpiece becomes someone else's misunderstanding. See where it ends up.",
    minPlayers: 3,

    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, n = ctx.players.length;
      p.order = ctx.shuffle(ctx.players.map(function (x) { return x.id; }));
      p.steps = Math.min(6, n - (n % 2)); p.step = 0; p.phase = 'play'; p.show = null;
      var prompts = ctx.shuffle(PROMPTS);
      sec.hold = {};
      sec.books = p.order.map(function (pid, i) { return { owner: pid, entries: [{ by: pid, kind: 'word', text: prompts[i] }] }; });
      deal(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, t = sec.tasks && Object.prototype.hasOwnProperty.call(sec.tasks, pid) ? sec.tasks[pid] : null;
      if (p.phase === 'play' && t && !p.done[pid] && (a.type === 'draw' || a.type === 'guess') && a.type === t.kind) {
        if (a.type === 'draw') sec.pending[pid] = { art: cleanArt(a.art) };
        else { var g = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!g) return; sec.pending[pid] = { text: g }; }
        p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) advance(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'play' && ctx.isBoss(pid)) {
        advance(ctx); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'show' && ctx.isBoss(pid)) {
        var book = sec.books[p.show.b];
        if (p.show.n < book.entries.length - 1) p.show.n++;
        else if (p.show.b < sec.books.length - 1) { p.show.b++; p.show.n = 0; }
        else p.phase = 'over';
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) {
        this.setup(ctx); ctx.commit();
      }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub, t = p.phase === 'play' && ctx.secret.tasks && ctx.secret.tasks[pid];
      if (t && !p.done[pid]) return t.kind === 'draw' ? { type: 'draw', art: botArt() } : { type: 'guess', text: ctx.pick(BOT_GUESSES) };
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      if (p.phase === 'over') {
        return '<div class="po-over won"><p class="eyebrow">That\u2019s all of them</p><h1>The original prompts did not stand a chance.</h1>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button>' +
          '<button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'play') {
        var left = p.order.filter(function (id) { return !p.done[id]; }).length, drawing = p.step % 2 === 0;
        return '<h1 class="po-q"><small>Pass ' + (p.step + 1) + ' of ' + p.steps + '</small>' + (drawing ? 'Everybody draw what your phone says.' : 'Everybody guess what on earth that drawing is.') + '</h1>' +
          '<div class="po-status">' + p.order.map(function (id) {
            return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Done' : drawing ? 'Drawing' : 'Guessing') + '</small></span>';
          }).join('') + '</div>' + v.fact() +
          (left && left < p.order.length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Move on without ' + left + ' more</button></div>' : '');
      }
      var all = (v.secret && v.secret.books) || [], book = all[p.show.b] || { owner: null, entries: [] };
      var d = { owner: book.owner, entries: book.entries.slice(0, p.show.n + 1), total: book.entries.length, books: all.length };
      var last = d.entries.length === d.total, lastBook = p.show.b === d.books - 1;
      return '<h1 class="po-q"><small>Chain ' + (p.show.b + 1) + ' of ' + d.books + '</small>' + e(v.player(d.owner).name) + '\u2019s chain</h1>' +
        '<div class="sk-strip">' + d.entries.map(function (en, i) {
          var who = e(v.player(en.by).name);
          return '<div class="sk-entry' + (i === d.entries.length - 1 ? ' fresh' : '') + '">' +
            (en.kind === 'draw' ? svg(en.art) : '<div class="sk-text">' + e(en.text) + '</div>') +
            '<small>' + (en.kind === 'word' ? 'Started as' : en.kind === 'draw' ? who + ' drew' : who + ' guessed') + '</small></div>';
        }).join('') + '</div>' +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (!last ? 'Next' : lastBook ? 'Finish' : 'Next chain') + '</button></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, L = v.local, t = v.priv;
      if (p.phase === 'over') {
        return '<h1>That\u2019s the show.</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'show') {
        return '<h1>Watch the TV.</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>Next</button>' : '<p class="muted">The chains are being revealed.</p>') + v.fact();
      }
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next game.</h1><p class="muted">This one started before you joined.</p>' + v.fact();
      if (p.done[me]) return '<h1>Passed along.</h1><p class="muted">The other masterpieces are still in progress.</p>' + v.fact();
      if (!t || t.step !== p.step) return '<h1>Turning the page\u2026</h1>';
      if (L.step !== p.step) { L.step = p.step; L.strokes = []; }
      if (t.kind === 'draw') {
        return '<p class="eyebrow">Draw this</p><h1 class="sk-prompt">' + e(t.text) + '</h1>' +
          '<canvas id="sk-canvas" class="sk-canvas" width="600" height="600"></canvas>' +
          '<div class="row"><button class="ghost grow" data-local="undo">Undo</button><button class="ghost grow" data-local="clear">Clear</button></div>' +
          '<button class="primary" data-local="send">Done drawing</button>';
      }
      return '<p class="eyebrow">What is this?</p>' + svg(t.art) +
        '<form class="stack" data-local="guess"><label for="sk-guess" class="sr">Your guess</label>' +
        '<input id="sk-guess" name="text" maxlength="40" autocomplete="off" placeholder="It\u2019s obviously a…" required>' +
        '<button class="primary">Send guess</button></form>';
    },
    mount: function (root, v, api) {
      var c = root.querySelector('#sk-canvas'); if (!c) return;
      var L = v.local, g = c.getContext('2d');
      function paint() {
        g.clearRect(0, 0, 600, 600); g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#2a1740';
        (L.strokes || []).forEach(function (l) {
          g.beginPath(); g.moveTo(l[0] * 3, l[1] * 3);
          for (var i = 2; i < l.length; i += 2) g.lineTo(l[i] * 3, l[i + 1] * 3);
          if (l.length === 2) g.lineTo(l[0] * 3 + 0.1, l[1] * 3);
          g.stroke();
        });
      }
      paint();
      if (c._on) return; c._on = true;
      var cur = null;
      function at(ev) { var r = c.getBoundingClientRect(); return [Math.round((ev.clientX - r.left) / r.width * 200), Math.round((ev.clientY - r.top) / r.height * 200)]; }
      c.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); try { c.setPointerCapture(ev.pointerId); } catch (x) { }
        cur = at(ev); L.strokes.push(cur); api.hold(true); paint();
      });
      c.addEventListener('pointermove', function (ev) {
        if (!cur) return;
        var q = at(ev), n = cur.length;
        if (Math.abs(q[0] - cur[n - 2]) + Math.abs(q[1] - cur[n - 1]) < 3 || n >= 400) return;
        cur.push(q[0], q[1]); paint();
      });
      function end() { if (cur) { cur = null; api.hold(false); } }
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    },
    onLocal: function (v, name, arg, form) {
      var L = v.local;
      if (name === 'undo') L.strokes.pop();
      else if (name === 'clear') L.strokes = [];
      else if (name === 'send') {
        // Keep a detailed drawing within the size the TV accepts by thinning points, not by dropping strokes.
        var strokes = L.strokes || [], total = strokes.reduce(function (s, l) { return s + l.length; }, 0), k = Math.ceil(total / 2400);
        if (k > 1) strokes = strokes.map(function (l) {
          var out = [];
          for (var i = 0; i < l.length; i += 2) if ((i / 2) % k === 0 || i >= l.length - 2) out.push(l[i], l[i + 1]);
          return out;
        });
        return { type: 'draw', art: strokes };
      }
      else if (name === 'guess' && form) return { type: 'guess', text: form.text };
    }
  });
})();
