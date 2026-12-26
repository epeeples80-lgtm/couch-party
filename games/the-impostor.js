/* The Impostor
 *
 * Everyone gets the same secret subject on their phone, except one person
 * who only gets the category. Go around the room giving one clue each, out
 * loud. Then argue, then vote. If the impostor is caught they get one shot
 * at naming the subject. People only: bots can't talk.
 */
(function () {
  'use strict';

  var SUBJECTS = {
    Places: ['Airport', 'Waffle House', 'Dentist’s office', 'Bowling alley', 'Gas station', 'Church potluck', 'The DMV', 'Beach', 'Hardware store', 'High school gym', 'Drive-thru', 'Hospital waiting room'],
    Food: ['Biscuits and gravy', 'Sushi', 'Corn dog', 'Fruitcake', 'Deviled eggs', 'Banana pudding', 'Hot wings', 'Grits', 'Pecan pie', 'Leftover pizza', 'Boiled peanuts', 'Mac and cheese'],
    'Things at home': ['Junk drawer', 'Air fryer', 'Remote control', 'Ceiling fan', 'Garage fridge', 'Doorbell camera', 'Recliner', 'Crockpot', 'Guest towels', 'Smoke detector', 'Leaf blower', 'Christmas tree'],
    Activities: ['Tailgating', 'Karaoke', 'Jury duty', 'Fishing', 'Moving day', 'Yard sale', 'Road trip', 'Wedding reception', 'Black Friday shopping', 'Camping', 'Family photo', 'Mowing the lawn'],
    Jobs: ['Lifeguard', 'Substitute teacher', 'Tow truck driver', 'Wedding DJ', 'Mall Santa', 'Referee', 'Hairdresser', 'Mail carrier', 'Youth pastor', 'Flight attendant', 'Plumber', 'Weather forecaster'],
    Animals: ['Possum', 'Rooster', 'Alligator', 'Goat', 'Raccoon', 'Hound dog', 'Peacock', 'Mosquito', 'Armadillo', 'Squirrel', 'Catfish', 'Mule'],
    "Celebrations": ["Surprise party","Graduation","Baby shower","Family reunion","Housewarming","Birthday dinner","Anniversary","New Year celebration","Retirement party","Costume party","School dance","Cookout"],
    "Everyday problems": ["Flat tire","Forgotten password","Lost keys","Dead phone","Missed flight","Laundry mishap","Slow internet","Wrong delivery","Burned dinner","Broken zipper","Spilled drink","Power outage"],
    "Things you might rent": ["Moving truck","Movie","Formal suit","Bicycle","Cabin","Paddleboard","Storage unit","Party tent","Car","Golf cart","Costume","Tool"]
  };
  var CATS = Object.keys(SUBJECTS);

  function startRound(ctx) {
    var p = ctx.pub, sec = ctx.secret, ids = ctx.players.map(function (x) { return x.id; });
    p.round++;
    p.category = sec.cats[(p.round - 1) % sec.cats.length];
    var pool = ctx.shuffle(SUBJECTS[p.category]);
    sec.subject = pool[0]; sec.options = ctx.shuffle(pool.slice(0, 6));
    sec.impostor = ctx.pick(ids); sec.votes = {};
    p.order = ctx.shuffle(ids); p.phase = 'clue'; p.done = {}; p.result = null;
    ids.forEach(function (id) {
      ctx.priv[id] = id === sec.impostor ? { role: 'imp', options: sec.options } : { role: 'in', subject: sec.subject };
    });
  }
  function tally(ctx) {
    var p = ctx.pub, sec = ctx.secret, count = {}, top = 0, lead = [];
    Object.keys(sec.votes).forEach(function (id) { var t = sec.votes[id]; count[t] = (count[t] || 0) + 1; });
    Object.keys(count).forEach(function (id) { if (count[id] > top) { top = count[id]; lead = [id]; } else if (count[id] === top) lead.push(id); });
    var caught = lead.length === 1 && lead[0] === sec.impostor;
    p.result = { caught: caught, count: count, impostor: sec.impostor, accused: lead.length === 1 ? lead[0] : null, guess: null, guessRight: null, subject: null, gains: {} };
    if (caught) { p.phase = 'guess'; ctx.sfx('reveal'); }
    else finish(ctx);
  }
  function finish(ctx) {
    var p = ctx.pub, sec = ctx.secret, r = p.result;
    function add(id, n) { p.scores[id] = (p.scores[id] || 0) + n; r.gains[id] = (r.gains[id] || 0) + n; }
    Object.keys(sec.votes).forEach(function (id) { if (sec.votes[id] === sec.impostor && id !== sec.impostor) add(id, 2); });
    if (!r.caught) add(sec.impostor, 3);
    else if (r.guessRight) add(sec.impostor, 2);
    r.subject = sec.subject; p.phase = 'result';
    ctx.sfx(r.caught && !r.guessRight ? 'good' : 'bad');
  }

  Party.registerGame({
    id: 'the-impostor', time: '5 min a round', kind: 'Find the faker',
    name: 'The Impostor',
    color: '#a694ff',
    noBots: true,
    tagline: "Everyone shares a secret except one person. Give just enough away to sound innocent.",
    minPlayers: 3,
    options: [{ id: 'rounds', label: 'Rounds', def: '4', choices: [{ v: '3', label: '3' }, { v: '4', label: '4' }, { v: '6', label: '6' }] }],
    howTo: [
      "Your phone shows the secret subject or tells you that you're the Impostor. Impostors get its category, not the answer.",
      "Take turns giving one short clue aloud. Do not say the subject. Impostors must bluff their way through.",
      "Discuss the clues, then vote privately. To catch the Impostor, they must get more votes than anyone else. A tie lets them escape.",
      "Vote for the real Impostor to earn 2 points, even if the group misses. Impostor: earn 3 for escaping, or 2 for correctly guessing the subject after being caught."
    ],

    setup: function (ctx) {
      var p = ctx.pub;
      p.round = 0; p.rounds = Number(ctx.opts.rounds) || 4; p.scores = {};
      ctx.players.forEach(function (x) { p.scores[x.id] = 0; });
      ctx.secret.cats = ctx.shuffle(CATS);
      startRound(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'vote' && p.phase === 'clue' && ctx.isBoss(pid)) { p.phase = 'vote'; p.done = {}; ctx.commit(); }
      else if (a.type === 'cast' && p.phase === 'vote' && p.order.indexOf(pid) >= 0 && !p.done[pid] && p.order.indexOf(a.who) >= 0 && a.who !== pid) {
        sec.votes[pid] = a.who; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) tally(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'vote' && ctx.isBoss(pid) && Object.keys(sec.votes).length) { tally(ctx); ctx.commit(); }
      else if (a.type === 'guess' && p.phase === 'guess' && pid === sec.impostor && sec.options.indexOf(a.subject) >= 0) {
        p.result.guess = a.subject; p.result.guessRight = a.subject === sec.subject; finish(ctx); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.round >= p.rounds) { p.phase = 'over'; ctx.awardRank(p.scores); ctx.sfx('win'); } else startRound(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, r = p.result;
      if (p.phase === 'over') {
        return v.confetti() + '<div class="po-over won"><p class="eyebrow">Final scores</p><h1>Trust no one at this table.</h1>' + v.rank(p.scores, function (n) { return n + ' pts'; }) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var head = '<p class="eyebrow">Round ' + p.round + ' of ' + p.rounds + ' \u00b7 Category: ' + e(p.category) + '</p>';
      if (p.phase === 'clue') {
        return head + '<h1 class="po-q">One of you has no idea what we\u2019re talking about.</h1>' +
          '<p class="gm-rule">Check your phone, then give one clue each, out loud, in this order:</p>' +
          '<ol class="im-order">' + p.order.map(function (id) { return '<li>' + v.chip(v.player(id)) + '</li>'; }).join('') + '</ol>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"vote"}\'>Clues are done. Vote</button></div>';
      }
      if (p.phase === 'vote') {
        var left = p.order.filter(function (id) { return !p.done[id]; }).length;
        return head + '<h1 class="po-q">Who\u2019s faking it?</h1><p class="gm-rule">Argue it out, then vote on your phone.</p><div class="po-status">' + p.order.map(function (id) {
          return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Voted' : 'Deciding') + '</small></span>';
        }).join('') + '</div>' + (left && left < p.order.length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes without ' + left + ' more</button></div>' : '');
      }
      var imp = v.player(r.impostor);
      var votes = '<ul class="hl-picks">' + p.order.map(function (id) {
        return '<li class="' + (id === r.impostor ? 'ouch' : 'miss') + '">' + v.chip(v.player(id)) + '<span>' + (r.count[id] || 0) + ' vote' + ((r.count[id] || 0) === 1 ? '' : 's') + '</span><b>' + (r.gains && r.gains[id] ? '+' + r.gains[id] : '') + '</b></li>';
      }).join('') + '</ul>';
      if (p.phase === 'guess') {
        return head + '<h1 class="po-q">Caught. It was <span style="color:' + e(imp.color) + '">' + e(imp.name) + '</span>.</h1>' +
          '<p class="gm-rule">One last chance. ' + e(imp.name) + ' is picking the secret subject on their phone.</p>' + votes;
      }
      var line = !r.caught ? e(imp.name) + ' got away with it.' : r.guessRight ? 'Caught, but ' + e(imp.name) + ' guessed it anyway.' : 'Caught, and clueless to the end.';
      return head + '<h1 class="po-q">' + line + '</h1><p class="gm-rule">The subject was <b class="t">' + e(r.subject) + '</b>.' +
        (r.guess && !r.guessRight ? ' ' + e(imp.name) + ' guessed ' + e(r.guess) + '.' : '') + (!r.caught && r.accused ? ' The room blamed ' + e(v.player(r.accused).name) + '.' : !r.caught ? ' The vote was split.' : '') + '</p>' + votes +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final scores' : 'Next round') + '</button></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, pr = v.priv, r = p.result;
      if (p.phase === 'over') return '<h1>That\u2019s the game.</h1>' + v.rank(p.scores) + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next round.</h1>' + v.fact();
      if (!pr) return '<h1>Dealing your card…</h1>';
      var card = pr.role === 'imp'
        ? '<div class="im-card imp"><small>Category: ' + e(p.category) + '</small><b>You\u2019re the impostor.</b><span>Listen. Blend in. Don\u2019t get caught.</span></div>'
        : '<div class="im-card"><small>Category: ' + e(p.category) + '</small><b>' + e(pr.subject) + '</b><span>Give a clue. Don\u2019t make it obvious.</span></div>';
      if (p.phase === 'clue') return card + '<p class="muted">Keep this screen to yourself.</p>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"vote"}\'>Clues are done. Vote</button>' : '');
      if (p.phase === 'vote') {
        if (p.done[me]) return '<h1>Vote\u2019s in.</h1><p class="muted">Your vote is secret. Try not to look suspicious.</p>';
        return '<h1>Who\u2019s the impostor?</h1><div class="stack">' + p.order.filter(function (id) { return id !== me; }).map(function (id) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'cast', who: id })) + '\'>' + v.chip(v.player(id)) + '</button>';
        }).join('') + '</div>';
      }
      if (p.phase === 'guess') {
        if (pr.role !== 'imp') return '<h1>Got \u2019em.</h1><p class="muted">Now pray they don\u2019t guess it.</p>';
        return '<h1>You\u2019re caught. What was it?</h1><div class="stack">' + pr.options.map(function (o) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'guess', subject: o })) + '\'>' + e(o) + '</button>';
        }).join('') + '</div>';
      }
      var g = r.gains[me] || 0;
      return '<h1>' + (g ? '+' + g + ' for you.' : 'No points this round. The next clue is your chance.') + '</h1><p class="muted">Your score: <b>' + (p.scores[me] || 0) + '</b></p>' +
        (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final scores' : 'Next round') + '</button>' : '') + v.fact();
    }
  });
})();
