/* Pecking Order
 *
 * One player is the Ranker. Five things appear. The Ranker secretly orders
 * them from love to loathe while everyone else guesses that order on their
 * own phone. The room's guesses are blended into one group answer. Every
 * spot the group gets right scores for the Team, every miss scores for the
 * House. First side to its goal wins.
 */
(function () {
  'use strict';

  var DECK = [
    'A nap on the couch', 'Cold pizza for breakfast', 'Parallel parking', 'Group texts', 'The smell of rain',
    'Karaoke night', 'Folding fitted sheets', 'A full tank of gas', 'Sock with a hole in it', 'Road trip snacks',
    'Assembling furniture', 'Free samples', 'The DMV', 'Fresh sheets', 'Reply-all emails',
    'Bubble wrap', 'A dog in a sweater', 'Stepping on a Lego', 'Brunch', 'Being early',
    'Camping in the rain', 'A perfectly ripe avocado', 'Robocalls', 'Thunderstorms at night', 'Waiting rooms',
    'Mowing the lawn', 'Surprise parties', 'Leftovers', 'Small talk in elevators', 'A new pair of socks',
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
    'Wrapping presents', 'Raisins in cookies', 'A cold drink on a hot day', 'Sand in the car', 'Sunday afternoon football',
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
    'Trampolines', 'Coupons', 'The sound of a zipper tent', 'Oatmeal raisin cookies', 'Photo booths',
    'Being right', 'Losing at Monopoly', 'An empty inbox', 'Screaming goats', 'Sweet potato casserole',
    'Garden gnomes', 'Whistling', 'A haircut you did not ask for', 'Potlucks', 'A rooster next door',
    'New car smell', 'Truck stop souvenirs', 'Dancing at weddings', 'Stale chips', 'The secret family recipe'
  ];
  var LENGTHS = { short: { team: 8, house: 12 }, standard: { team: 12, house: 18 }, long: { team: 16, house: 24 } };
  var LABELS = ['Love', 'Like', 'Meh', 'Dislike', 'Loathe'];
  var STEP_MS = 2300;

  function isPerm(o) {
    return Array.isArray(o) && o.length === 5 && o.slice().sort().join() === '0,1,2,3,4';
  }
  function draw(ctx) {
    if (ctx.secret.deck.length < 5) ctx.secret.deck = ctx.shuffle(DECK.concat(ctx.secret.custom || []));
    return ctx.secret.deck.splice(0, 5);
  }
  function startRound(ctx) {
    var p = ctx.pub, ps = ctx.players;
    p.round++;
    var ranker = ps[p.turn % ps.length]; p.turn++;
    p.ranker = ranker.id;
    p.guessers = ps.filter(function (x) { return x.id !== ranker.id; }).map(function (x) { return x.id; });
    p.items = draw(ctx);
    p.locked = {}; p.result = null; p.gain = null; p.step = 0; p.phase = 'rank';
    ctx.secret.actual = null; ctx.secret.guesses = {};
  }
  function reveal(ctx) {
    var p = ctx.pub, sec = ctx.secret, ids = Object.keys(sec.guesses);
    // Blend guesses: lowest total position wins the top spot. Ties go to the item more people put first.
    var sum = [0, 0, 0, 0, 0], firsts = [0, 0, 0, 0, 0];
    ids.forEach(function (id) { sec.guesses[id].forEach(function (item, pos) { sum[item] += pos; if (pos === 0) firsts[item]++; }); });
    var group = [0, 1, 2, 3, 4].sort(function (a, b) { return sum[a] - sum[b] || firsts[b] - firsts[a] || a - b; });
    var hits = group.map(function (item, pos) { return item === sec.actual[pos]; });
    var per = {};
    ids.forEach(function (id) {
      per[id] = sec.guesses[id].filter(function (item, pos) { return item === sec.actual[pos]; }).length;
      p.scores[id] = (p.scores[id] || 0) + per[id];
    });
    var team = hits.filter(Boolean).length;
    p.result = { actual: sec.actual, group: group, hits: hits, per: per, guesses: sec.guesses };
    p.gain = { team: team, house: 5 - team };
    p.phase = 'reveal'; p.step = 0; p.stepAt = ctx.now;
  }
  function meter(label, val, goal, cls) {
    var pct = Math.min(100, Math.round(val / goal * 100));
    return '<div class="po-meter ' + cls + '"><div class="po-meter-top"><span>' + label + '</span><b>' + val + '<i> / ' + goal + '</i></b></div>' +
      '<div class="po-bar"><div style="width:' + pct + '%"></div></div></div>';
  }
  function leaderboard(v) {
    var rows = v.players.map(function (pl) { return { pl: pl, n: v.pub.scores[pl.id] || 0 }; })
      .sort(function (a, b) { return b.n - a.n; });
    return '<ol class="po-board">' + rows.map(function (r) {
      return '<li>' + v.chip(r.pl) + '<b>' + r.n + '</b></li>';
    }).join('') + '</ol>';
  }

  Party.registerGame({
    id: 'pecking-order',
    name: 'Pecking Order',
    tagline: 'One of you ranks five things from love to loathe. The rest of you guess the order.',
    minPlayers: 2,
    options: [{
      id: 'length', label: 'Game length', def: 'standard',
      choices: [{ v: 'short', label: 'Short' }, { v: 'standard', label: 'Standard' }, { v: 'long', label: 'Long' }]
    }],

    /* ----- host logic ----- */
    setup: function (ctx) {
      var p = ctx.pub;
      p.round = 0; p.turn = Math.floor(Math.random() * ctx.players.length);
      p.team = 0; p.house = 0; p.scores = {}; p.custom = 0; p.winner = null;
      p.goal = LENGTHS[ctx.opts.length] || LENGTHS.standard;
      ctx.secret.custom = ctx.secret.custom || [];
      ctx.secret.deck = ctx.shuffle(DECK.concat(ctx.secret.custom));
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
    tick: function (ctx) {
      var p = ctx.pub;
      if (p.phase !== 'reveal' || ctx.now - p.stepAt < STEP_MS) return;
      p.step++; p.stepAt = ctx.now;
      if (p.step > 5) {
        p.team += p.gain.team; p.house += p.gain.house;
        var t = p.team >= p.goal.team, h = p.house >= p.goal.house;
        if (t || h) p.winner = (t && h) ? (p.team / p.goal.team >= p.house / p.goal.house ? 'team' : 'house') : t ? 'team' : 'house';
        p.phase = 'summary';
      }
      ctx.commit();
    },

    /* ----- TV ----- */
    renderHost: function (v) {
      var p = v.pub, e = v.esc, ranker = v.player(p.ranker);
      var score = '<div class="po-score">' + meter('Team', p.team, p.goal.team, 'team') +
        '<div class="po-round">Round ' + p.round + '</div>' + meter('The House', p.house, p.goal.house, 'house') + '</div>';
      if (p.phase === 'over') {
        var won = p.winner === 'team';
        return score + '<div class="po-over ' + (won ? 'won' : 'lost') + '"><p class="eyebrow">Final</p>' +
          '<h1>' + (won ? 'The Team wins.' : 'The House wins.') + '</h1>' +
          '<p class="po-sub">' + (won ? 'You know each other suspiciously well.' : 'Do you people even know each other?') + '</p>' +
          '<p class="eyebrow">Best mind readers</p>' + leaderboard(v) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button>' +
          '<button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'rank') {
        var waiting = [p.ranker].concat(p.guessers).filter(function (id) { return !p.locked[id]; });
        var canForce = p.locked[p.ranker] && p.guessers.some(function (id) { return p.locked[id]; }) && waiting.length;
        return score + '<h1 class="po-q">How does <span style="color:' + e(ranker.color) + '">' + e(ranker.name) + '</span> rank these, love to loathe?</h1>' +
          '<div class="po-cards">' + p.items.map(function (it, i) {
            return '<div class="po-card" style="--i:' + i + '"><span>' + e(it) + '</span></div>';
          }).join('') + '</div>' +
          '<div class="po-status">' + [p.ranker].concat(p.guessers).map(function (id) {
            var pl = v.player(id);
            return '<span class="po-who' + (p.locked[id] ? ' in' : '') + '">' + v.chip(pl, id === p.ranker ? '<em>ranking</em>' : '') +
              '<small>' + (p.locked[id] ? 'Locked in' : 'Thinking') + '</small></span>';
          }).join('') + '</div>' +
          (canForce ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Reveal without waiting for ' + waiting.length + ' more</button></div>' : '');
      }
      // reveal + summary: spots are revealed from Loathe up to Love
      var r = p.result, shown = p.phase === 'summary' ? 5 : Math.min(5, p.step);
      var rows = [0, 1, 2, 3, 4].map(function (pos) {
        var open = pos >= 5 - shown, fresh = p.phase === 'reveal' && pos === 5 - shown;
        return '<div class="po-row' + (open ? (r.hits[pos] ? ' hit' : ' miss') : '') + (fresh ? ' fresh' : '') + '">' +
          '<div class="po-pos"><b>' + (pos + 1) + '</b><span>' + LABELS[pos] + '</span></div>' +
          '<div class="po-cell guess">' + e(p.items[r.group[pos]]) + '</div>' +
          '<div class="po-mark">' + (open ? (r.hits[pos] ? '\u2713' : '\u2717') : '') + '</div>' +
          '<div class="po-cell actual">' + (open ? e(p.items[r.actual[pos]]) : '<i>?</i>') + '</div></div>';
      }).join('');
      var foot = '';
      if (p.phase === 'summary') {
        var best = Object.keys(r.per).sort(function (a, b) { return r.per[b] - r.per[a]; })[0];
        foot = '<div class="po-sum"><p><b class="t">+' + p.gain.team + '</b> Team <span class="dot"></span> <b class="h">+' + p.gain.house + '</b> The House' +
          (best && r.per[best] > 0 ? ' <span class="dot"></span> Sharpest read: ' + e(v.player(best).name) + ' with ' + r.per[best] + ' of 5' : '') + '</p>' +
          '<button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button></div>';
      }
      return score + '<div class="po-table"><div class="po-headrow"><span></span><span>The room guessed</span><span></span>' +
        '<span>' + e(ranker.name) + ' actually said</span></div>' + rows + '</div>' + foot;
    },

    /* ----- phones ----- */
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, L = v.local, me = v.me, ranker = v.player(p.ranker);
      var isRanker = me === p.ranker, isGuesser = p.guessers.indexOf(me) >= 0;
      var addCard = '<form class="po-add" data-local="addCard"><label for="po-new">Add your own card to the deck</label>' +
        '<div class="row"><input id="po-new" name="text" maxlength="40" autocomplete="off" placeholder="Uncle Ray\u2019s chili" required>' +
        '<button class="ghost">Add</button></div>' + (p.custom ? '<small>' + p.custom + ' homemade cards in the deck</small>' : '') + '</form>';
      if (p.phase === 'over') {
        return '<h1>' + (p.winner === 'team' ? 'The Team wins.' : 'The House wins.') + '</h1>' +
          '<p class="muted">You read ' + (p.scores[me] || 0) + ' spots right this game.</p>' +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'rank') {
        if (!isRanker && !isGuesser) return '<h1>You\u2019re in next round.</h1><p class="muted">This one started before you joined.</p>' + addCard;
        if (p.locked[me]) {
          return '<h1>Locked in.</h1><p class="muted">Eyes on the TV. ' +
            (isRanker ? 'No hints, no faces.' : 'Argue your case out loud while you wait.') + '</p>' + addCard;
        }
        if (L.round !== p.round) { L.round = p.round; L.order = [0, 1, 2, 3, 4]; L.sentAt = 0; }
        var sending = L.sentAt && v.now - L.sentAt < 4000;
        return '<h1>' + (isRanker ? 'Your turn. Rank these honestly.' : 'How would ' + e(ranker.name) + ' rank these?') + '</h1>' +
          '<p class="po-end top">Love</p><ol class="po-list">' + L.order.map(function (item, i) {
            return '<li><b>' + (i + 1) + '</b><span>' + e(p.items[item]) + '</span><div class="po-move">' +
              '<button aria-label="Move up" data-local="up" data-arg="' + i + '"' + (i === 0 ? ' disabled' : '') + '>\u25B2</button>' +
              '<button aria-label="Move down" data-local="down" data-arg="' + i + '"' + (i === 4 ? ' disabled' : '') + '>\u25BC</button></div></li>';
          }).join('') + '</ol><p class="po-end">Loathe</p>' +
          '<button class="primary" data-local="lock"' + (sending ? ' disabled' : '') + '>' + (sending ? 'Sending…' : 'Lock it in') + '</button>';
      }
      var r = p.result, out = '';
      if (p.phase === 'reveal') out = '<h1>Watch the TV.</h1><p class="muted">The answers are coming up one at a time.</p>';
      else {
        if (isRanker) out = '<h1>The room read ' + p.gain.team + ' of your 5.</h1>';
        else if (r.guesses[me]) {
          out = '<h1>You got ' + r.per[me] + ' of 5.</h1><ol class="po-list done">' + r.guesses[me].map(function (item, pos) {
            var ok = item === r.actual[pos];
            return '<li class="' + (ok ? 'hit' : 'miss') + '"><b>' + (pos + 1) + '</b><span>' + e(p.items[item]) + '</span><em>' + (ok ? '\u2713' : '\u2717') + '</em></li>';
          }).join('') + '</ol>';
        } else out = '<h1>Round over.</h1>';
        if (v.isBoss) out += '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button>';
        else out += '<p class="muted">Waiting for the next round.</p>';
      }
      return out + addCard;
    },
    onLocal: function (v, name, arg, form) {
      var L = v.local, i = Number(arg), t;
      if (name === 'up' && i > 0) { t = L.order[i]; L.order[i] = L.order[i - 1]; L.order[i - 1] = t; }
      else if (name === 'down' && i < 4) { t = L.order[i]; L.order[i] = L.order[i + 1]; L.order[i + 1] = t; }
      else if (name === 'lock') { L.sentAt = Date.now(); return { type: 'rank', order: L.order.slice() }; }
      else if (name === 'addCard' && form) return { type: 'addCard', text: form.text };
    }
  });
})();
