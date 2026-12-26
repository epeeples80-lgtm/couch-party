/* Pecking Order
 *
 * One player is the Ranker. Five cards appear, each carrying a letter. The
 * Ranker secretly places them from love to loathe while everyone else places
 * their guess. Guesses are blended into one room answer. Each card the room
 * puts in the right spot wins its letter for the Team. Misses hand the letter
 * to The Game. First side to spell COUCH PARTY wins.
 */
(function () {
  'use strict';

  var DECK = [
    'A nap on the couch', 'Cold pizza for breakfast', 'Parallel parking', 'Group texts', 'The smell of rain',
    'Karaoke night', 'Folding fitted sheets', 'A full tank of gas', 'A sock with a hole in it', 'Road trip snacks',
    'Assembling furniture', 'Free samples', 'The DMV', 'Fresh sheets', 'Reply-all emails',
    'Bubble wrap', 'A dog in a sweater', 'Stepping on a Lego', 'Brunch', 'Being early',
    'Camping in the rain', 'A perfectly ripe avocado', 'Robocalls', 'Thunderstorms at night', 'Waiting rooms',
    'Mowing the lawn', 'Surprise parties', 'Leftovers', 'Small talk in elevators', 'A hotel room with blackout curtains',
    'Pineapple on pizza', 'Airport security', 'A handwritten letter', 'Glitter', 'The middle seat',
    'Sweet tea', 'Monday mornings', 'A long hot shower', 'Jury duty', 'Finding money in an old coat',
    'Board game night', 'Speed bumps', 'Bacon', 'Decaf coffee', 'Flip flops',
    'Wet socks', 'Fireworks', 'Self checkout', 'A crackling fireplace', 'Unsolicited advice',
    'Porch swings', 'Passwords with special characters', 'Boiled peanuts', 'A cat that ignores you', 'Hammocks',
    'Black licorice', 'Sleeping in', 'Daylight saving time', 'Roller coasters', 'Voicemails',
    'A clean kitchen', 'Mosquitoes', 'Matching family pajamas', 'Trivia night', 'Gas station coffee',
    'Hot sauce on everything', 'Wind chimes', 'Canceled plans', 'Humidity', 'Biscuits and gravy',
    'Being the designated driver', 'A good pen', 'Tailgating', 'Paper straws', 'Thrift store finds',
    'Spoilers', 'Fresh cut grass', 'Standing ovations', 'Fruitcake', 'The first sip of coffee',
    'Slow walkers', 'Snow days', 'Team building exercises', 'A window seat', 'Candy corn',
    'Getting a package', 'Hold music', 'Pickles', 'Waking up before the alarm', 'Chewing with your mouth open',
    'Farmers markets', 'Loud motorcycles', 'A bonfire', 'Software updates', 'Grandma\u2019s cooking',
    'Wrapping presents', 'Raisins in cookies', 'Leaving a party without saying goodbye', 'Sand in the car', 'Sunday afternoon football',
    'Changing a duvet cover', 'People who clap when the plane lands', 'Mac and cheese', 'A squeaky shopping cart', 'Fishing at sunrise',
    'Open floor plans', 'Popcorn stuck in your teeth', 'Peach cobbler', 'Autocorrect', 'A handshake that is too firm',
    'Lightning bugs', 'Tangled headphones', 'Mystery casserole', 'A long line at the buffet', 'Yard sales',
    'Being tagged in photos', 'Cornbread', 'Low phone battery', 'A scenic detour', 'Cilantro',
    'Dad jokes', 'Itchy sweaters', 'The last slice', 'Getting the hiccups', 'Sweatpants',
    'Checking the mail', 'A dramatic sneeze', 'Waffle fries', 'Jazz', 'Home renovation shows',
    'Paper cuts', 'A firm mattress', 'Ketchup on eggs', 'Leaf blowers at 7 a.m.', 'Finishing a puzzle',
    'Public speaking', 'Ice cold watermelon', 'Reading the instructions', 'A tie game', 'Country music',
    'Splitting the check', 'A great parking spot', 'Mayonnaise', 'Loading the dishwasher', 'Christmas lights in November',
    'Humming along to the radio', 'Seafood boil', 'Lukewarm coffee', 'Group projects', 'A nap in the car',
    'Trampolines', 'Coupons', 'The sound of a zipper tent', 'A movie with no talking allowed', 'Photo booths',
    'Being right', 'Losing at Monopoly', 'An empty inbox', 'Screaming goats', 'Sweet potato casserole',
    'Garden gnomes', 'Whistling', 'A haircut you did not ask for', 'Potlucks', 'A rooster next door',
    'New car smell', 'Truck stop souvenirs', 'Dancing at weddings', 'Stale chips', 'The secret family recipe',
    "Being the first guest to leave",
    "A surprise upgrade to first class",
    "Sharing a hotel room with a snorer",
    "Eating the last cookie without asking",
    "An entire day with no notifications",
    "A stranger remembering your name",
    "A family vacation with a strict itinerary",
    "Being recognized at the grocery store",
    "A wedding with assigned seats",
    "The person who calls instead of texting",
    "A free meal at a terrible restaurant",
    "Winning an argument two days later",
    "A friend who remembers your birthday",
    "A family meeting about the thermostat",
    "A friend who arrives twenty minutes early",
    "Matching vacation shirts",
    "Breakfast for dinner",
    "A completely empty Saturday",
    "The last-minute invitation",
    "Being the designated photographer",
    "An unexpected visit from relatives",
    "A surprise karaoke duet",
    "Letting someone else pick the movie",
    "Rewatching your favorite childhood movie",
    "The restaurant server singing happy birthday",
    "Finding a great book nobody has heard of",
    "A neighbor who waves every morning",
    "A group vacation paid for by someone else",
    "A road trip with no planned stops",
    "A cookout where everyone brings the same dish"
  ];
  var LABELS = ['Love', 'Like', 'Meh', 'Dislike', 'Loathe'];
  var STEP_MS = 2300;

  function isPerm(o) { return Array.isArray(o) && o.length === 5 && o.slice().sort().join() === '0,1,2,3,4'; }
  function startRound(ctx) {
    var p = ctx.pub, sec = ctx.secret, hs = ctx.humans;
    p.round++;
    var ranker = hs[p.turn % hs.length]; p.turn++;
    p.ranker = ranker.id;
    p.guessers = ctx.players.filter(function (x) { return x.id !== ranker.id; }).map(function (x) { return x.id; });
    if (sec.deck.length < 5) sec.deck = ctx.shuffle(DECK.concat(sec.custom));
    p.items = sec.deck.splice(0, 5);
    if (sec.bag.length < 5) sec.bag = sec.bag.concat(ctx.spell.bag());
    p.letters = sec.bag.splice(0, 5);
    p.locked = {}; p.result = null; p.gain = null; p.step = 0; p.phase = 'rank';
    sec.actual = null; sec.guesses = {};
  }
  function reveal(ctx) {
    var p = ctx.pub, sec = ctx.secret, ids = Object.keys(sec.guesses), friendly = ctx.opts.mode !== 'classic';
    var sum = [0, 0, 0, 0, 0], firsts = [0, 0, 0, 0, 0];
    ids.forEach(function (id) { sec.guesses[id].forEach(function (item, pos) { sum[item] += pos; if (pos === 0) firsts[item]++; }); });
    var group = [0, 1, 2, 3, 4].sort(function (a, b) { return sum[a] - sum[b] || firsts[b] - firsts[a] || a - b; });
    // Outcome per card: right spot = Team, one spot off in friendly mode = nobody, otherwise The Game.
    var out = [0, 1, 2, 3, 4].map(function (item) {
      var d = Math.abs(group.indexOf(item) - sec.actual.indexOf(item));
      return d === 0 ? 'team' : (friendly && d === 1) ? 'none' : 'game';
    });
    var per = {};
    ids.forEach(function (id) {
      per[id] = sec.guesses[id].filter(function (item, pos) { return item === sec.actual[pos]; }).length;
      p.scores[id] = (p.scores[id] || 0) + per[id];
    });
    p.result = { actual: sec.actual, group: group, out: out, per: per, guesses: sec.guesses };
    p.phase = 'reveal'; p.step = 0; p.stepAt = ctx.now;
  }
  function tile(letter, cls) { return '<b class="po-tile ' + (cls || '') + '">' + letter + '</b>'; }
  function leaderboard(v) {
    var rows = v.players.map(function (pl) { return { pl: pl, n: v.pub.scores[pl.id] || 0 }; }).sort(function (a, b) { return b.n - a.n; });
    return '<ol class="po-board">' + rows.map(function (r) { return '<li>' + v.chip(r.pl) + '<b>' + r.n + '</b></li>'; }).join('') + '</ol>';
  }
  function gainText(g) {
    function list(a) { return a.length ? a.join(', ') : 'nothing new'; }
    return '<b class="t">Team</b> wins ' + list(g.team) + ' <span class="dot"></span> <b class="h">The Game</b> takes ' + list(g.game);
  }

  Party.registerGame({
    id: 'pecking-order', time: '15 min', kind: 'Everyone vs The Game',
    howTo: [
      "One player is the Ranker. Put five cards in your own order, from Love to Loathe. Keep it secret.",
      "Everyone else ranks the same cards the way they think the Ranker did. Lock in before comparing answers.",
      "The guesses become one team ranking. Match a card’s position to earn its letter if the team still needs it.",
      "Friendly: one spot off gives neither side a letter; two or more gives The Game the letter. Classic: every miss goes to The Game. Spell COUCH PARTY first."
    ],
    name: 'Pecking Order',
    color: '#ffb627',
    versus: true,
    tagline: "How well do you know the person beside you? Rank five things, then try to read their mind.",
    minPlayers: 2,
    options: [{
      id: 'mode', label: 'Scoring', def: 'friendly',
      choices: [{ v: 'friendly', label: 'Friendly' }, { v: 'classic', label: 'Classic' }]
    }],

    /* ----- host logic ----- */
    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret;
      p.round = 0; p.turn = Math.floor(Math.random() * ctx.humans.length);
      p.board = ctx.spell.fresh(); p.scores = {}; p.custom = 0; p.winner = null;
      p.friendly = ctx.opts.mode !== 'classic';
      sec.custom = sec.custom || [];
      sec.deck = ctx.shuffle(DECK.concat(sec.custom));
      sec.bag = ctx.spell.bag();
      startRound(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'rank' && p.phase === 'rank' && isPerm(a.order) && !p.locked[pid]) {
        if (pid === p.ranker) sec.actual = a.order;
        else if (p.guessers.indexOf(pid) >= 0) sec.guesses[pid] = a.order;
        else return;
        p.locked[pid] = true;
        if (sec.actual && p.guessers.every(function (id) { return sec.guesses[id]; })) reveal(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'rank' && ctx.isBoss(pid)) {
        if (sec.actual && Object.keys(sec.guesses).length) { reveal(ctx); ctx.commit(); }
      } else if (a.type === 'next' && p.phase === 'summary' && ctx.isBoss(pid)) {
        if (p.winner) p.phase = 'over'; else startRound(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) {
        this.setup(ctx); ctx.commit();
      } else if (a.type === 'addCard') {
        var text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!text || sec.custom.length >= 60) return;
        sec.custom.push(text);
        sec.deck.splice(Math.floor(Math.random() * Math.min(10, sec.deck.length + 1)), 0, text);
        p.custom = sec.custom.length; ctx.commit();
      }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub;
      if (p.phase === 'rank' && p.guessers.indexOf(pid) >= 0 && !p.locked[pid]) return { type: 'rank', order: ctx.shuffle([0, 1, 2, 3, 4]) };
    },
    tick: function (ctx) {
      var p = ctx.pub;
      if (p.phase !== 'reveal' || ctx.now - p.stepAt < STEP_MS) return;
      p.step++; p.stepAt = ctx.now;
      if (p.step > 5) {
        var gain = { team: [], game: [] };
        p.result.out.forEach(function (o, item) {
          if (o !== 'none' && ctx.spell.give(p.board, o, p.letters[item])) gain[o].push(p.letters[item]);
        });
        p.gain = gain;
        var t = ctx.spell.done(p.board, 'team'), g = ctx.spell.done(p.board, 'game');
        if (t || g) p.winner = t ? 'team' : 'game';
        p.phase = 'summary';
      }
      ctx.commit();
    },

    /* ----- TV ----- */
    renderHost: function (v) {
      var p = v.pub, e = v.esc, ranker = v.player(p.ranker), board = v.spell.html(p.board);
      if (p.phase === 'over') {
        var won = p.winner === 'team';
        return (won ? v.confetti() : '') + board + '<div class="po-over ' + (won ? 'won' : 'lost') + '"><p class="eyebrow">Final</p>' +
          '<h1>' + (won ? 'The Team spelled it first.' : 'The Game spelled it first.') + '</h1>' +
          '<p class="po-sub">' + (won ? 'You know each other suspiciously well.' : 'Do you people even know each other?') + '</p>' +
          '<p class="eyebrow">Best mind readers</p>' + leaderboard(v) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button>' +
          '<button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'rank') {
        var all = [p.ranker].concat(p.guessers), waiting = all.filter(function (id) { return !p.locked[id]; });
        var canForce = p.locked[p.ranker] && p.guessers.some(function (id) { return p.locked[id]; }) && waiting.length;
        return board + '<h1 class="po-q"><small>Round ' + p.round + '</small>How does <span style="color:' + e(ranker.color) + '">' + e(ranker.name) + '</span> rank these, love to loathe?</h1>' +
          '<div class="po-cards">' + p.items.map(function (it, i) {
            return '<div class="po-card" style="--i:' + i + '">' + tile(p.letters[i]) + '<span>' + e(it) + '</span></div>';
          }).join('') + '</div>' +
          '<div class="po-status">' + all.map(function (id) {
            return '<span class="po-who' + (p.locked[id] ? ' in' : '') + '">' + v.chip(v.player(id), id === p.ranker ? '<em>ranking</em>' : '') +
              '<small>' + (p.locked[id] ? 'Locked in' : 'Thinking') + '</small></span>';
          }).join('') + '</div>' +
          (canForce ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Reveal without waiting for ' + waiting.length + ' more</button></div>' : '');
      }
      var r = p.result, shown = p.phase === 'summary' ? 5 : Math.min(5, p.step);
      var rows = [0, 1, 2, 3, 4].map(function (pos) {
        var open = pos >= 5 - shown, fresh = p.phase === 'reveal' && pos === 5 - shown, item = r.actual[pos], o = r.out[item];
        return '<div class="po-row' + (open ? ' ' + o : '') + (fresh ? ' fresh' : '') + '">' +
          '<div class="po-pos"><b>' + (pos + 1) + '</b><span>' + LABELS[pos] + '</span></div>' +
          '<div class="po-cell guess">' + e(p.items[r.group[pos]]) + '</div>' +
          '<div class="po-mark">' + (open ? (o === 'team' ? '\u2713' : o === 'none' ? '\u2248' : '\u2717') : '') + '</div>' +
          '<div class="po-cell actual">' + (open ? tile(p.letters[item]) + e(p.items[item]) : '<i>?</i>') + '</div></div>';
      }).join('');
      var foot = '';
      if (p.phase === 'summary') {
        foot = '<div class="po-sum"><p>' + gainText(p.gain) + '</p>' +
          '<button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button></div>';
      }
      return board + '<div class="po-table"><div class="po-headrow"><span></span><span>The room guessed</span><span></span>' +
        '<span>' + e(ranker.name) + ' actually said</span></div>' + rows + '</div>' + foot;
    },

    /* ----- phones ----- */
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, L = v.local, me = v.me, ranker = v.player(p.ranker);
      var isRanker = me === p.ranker, isGuesser = p.guessers.indexOf(me) >= 0;
      var board = v.spell.html(p.board);
      var addCard = '<form class="po-add" data-extra="1" data-local="addCard"><label for="po-new">Add your own card to the deck</label>' +
        '<div class="row"><input id="po-new" name="text" maxlength="40" autocomplete="off" placeholder="Uncle Ray\u2019s chili" required>' +
        '<button class="ghost">Add</button></div>' + (p.custom ? '<small>' + p.custom + ' homemade cards in the deck</small>' : '') + '</form>';
      if (p.phase === 'over') {
        return board + '<h1>' + (p.winner === 'team' ? 'The Team wins.' : 'The Game wins.') + '</h1>' +
          '<p class="muted">You read ' + (p.scores[me] || 0) + ' spots right this game.</p>' +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'rank') {
        if (!isRanker && !isGuesser) return '<h1>You\u2019re in next round.</h1><p class="muted">This one started before you joined.</p>' + v.fact() + addCard;
        if (p.locked[me]) {
          return '<h1>Locked in.</h1><p class="muted">' + (isRanker ? 'Poker face. Your ranking stays secret.' : 'Argue your case out loud while you wait.') + '</p>' + board + v.fact() + addCard;
        }
        if (L.round !== p.round) { L.round = p.round; L.slots = [null, null, null, null, null]; L.sentAt = 0; }
        var placed = L.slots.filter(function (x) { return x !== null; }).length;
        var sending = L.sentAt && v.now - L.sentAt < 4000;
        var tray = [0, 1, 2, 3, 4].filter(function (i) { return L.slots.indexOf(i) < 0; });
        return '<h1>' + (isRanker ? 'Rank these in your own order.' : 'Where would ' + e(ranker.name) + ' place these?') + '</h1>' +
          '<div class="po-slots">' + L.slots.map(function (item, pos) {
            return '<div class="po-slot' + (item === null ? '' : ' full') + '" data-drop="' + pos + '"><span class="po-slotn"><b>' + (pos + 1) + '</b>' + LABELS[pos] + '</span>' +
              (item === null ? '' : '<div class="po-chip" data-drag="s' + pos + '" data-undo="1" data-local="unplace" data-arg="' + pos + '">' + tile(p.letters[item]) + '<span>' + e(p.items[item]) + '</span></div>') + '</div>';
          }).join('') + '</div>' +
          '<div class="po-tray" data-drop="tray">' + (tray.length ? tray.map(function (item) {
            return '<div class="po-chip" data-drag="t' + item + '" data-local="place" data-arg="' + item + '">' + tile(p.letters[item]) + '<span>' + e(p.items[item]) + '</span></div>';
          }).join('') : '<p class="muted">All placed. Tap a card to take it back.</p>') + '</div>' +
          (tray.length ? '<p class="po-hint">Drag a card to a spot, or tap it to drop it in the next open one.</p>' : '') +
          '<button class="primary" data-local="lock"' + (placed < 5 || sending ? ' disabled' : '') + '>' + (sending ? 'Sending…' : placed < 5 ? 'Place all 5 to lock in' : 'Lock it in') + '</button>';
      }
      var r = p.result, out = '';
      if (p.phase === 'reveal') out = '<h1>Watch the TV.</h1><p class="muted">See how well the room knows the Ranker, one card at a time.</p>' + board;
      else {
        if (isRanker) out = '<h1>The room read ' + r.out.filter(function (o) { return o === 'team'; }).length + ' of your 5.</h1>';
        else if (r.guesses[me]) {
          out = '<h1>You got ' + r.per[me] + ' of 5.</h1><ol class="po-list done">' + r.guesses[me].map(function (item, pos) {
            var ok = item === r.actual[pos];
            return '<li class="' + (ok ? 'hit' : 'miss') + '"><b>' + (pos + 1) + '</b><span>' + e(p.items[item]) + '</span><em>' + (ok ? '\u2713' : '\u2717') + '</em></li>';
          }).join('') + '</ol>';
        } else out = '<h1>Round over.</h1>';
        out += '<p class="po-gain">' + gainText(p.gain) + '</p>' + board;
        if (v.isBoss) out += '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button>';
        else out += '<p class="muted">Waiting for the next round.</p>';
      }
      return out + addCard;
    },
    onLocal: function (v, name, arg, form) {
      var L = v.local, n = Number(arg), i;
      if (name === 'place') { i = L.slots.indexOf(null); if (i >= 0 && L.slots.indexOf(n) < 0) L.slots[i] = n; }
      else if (name === 'unplace') L.slots[n] = null;
      else if (name === 'drop' && form) {
        var fromSlot = arg.charAt(0) === 's', src = Number(arg.slice(1)), item = fromSlot ? L.slots[src] : src;
        if (item === null || item === undefined) return;
        if (form.to === 'tray') { if (fromSlot) L.slots[src] = null; }
        else {
          var to = Number(form.to), there = L.slots[to];
          if (fromSlot) { L.slots[src] = there; L.slots[to] = item; }
          else { L.slots[to] = item; }
        }
      }
      else if (name === 'lock' && L.slots.indexOf(null) < 0) { L.sentAt = Party.now(); return { type: 'rank', order: L.slots.slice() }; }
      else if (name === 'addCard' && form) return { type: 'addCard', text: form.text };
    }
  });
})();
