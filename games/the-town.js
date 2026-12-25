/* The Town
 *
 * Something odd keeps happening in town and one of you is behind it. Each
 * incident has five possible explanations and four places to look. Every
 * place holds a clue that rules one explanation out. Split up, pick a place
 * on your phone, and report back. The troublemaker destroys the clue wherever
 * they go, so people who went to the same place find nothing. Vote on what
 * really happened. After three incidents, vote on who did it. People only.
 */
(function () {
  'use strict';

  var ROUNDS = 3, NEED = 2;   // tune after playtesting
  // [explanation, the clue that rules it out]
  var INCIDENTS = [
    { title: 'Every mailbox in town was painted purple overnight.', places: ['Hardware store', 'Town hall', 'The diner', 'High school'],
      who: [['The art teacher did it', 'The art teacher has been out of town all week at her sister\u2019s wedding.'], ['The hardware store ran a paint promotion', 'The hardware store hasn\u2019t sold a can of purple paint since spring.'],
        ['It was the senior class prank', 'The seniors were all at the away game. There is a bus log.'], ['The mayor is rebranding the town', 'The mayor is furious. His mailbox got it worst.'], ['A new mail carrier got confused', 'The mail carrier has had the same route for nineteen years.']] },
    { title: 'The statue in the square is wearing a different hat every morning.', places: ['The square', 'Thrift shop', 'Fire station', 'Library'],
      who: [['The thrift shop owner is advertising', 'The thrift shop has been closed for inventory since Monday.'], ['The fire crew is bored', 'The fire crew were out on calls all three nights.'],
        ['The librarian\u2019s knitting circle did it', 'The knitting circle only makes scarves. They are very firm about this.'], ['It\u2019s a kid on a dare', 'The hats are placed nine feet up. No ladder marks.'], ['The statue\u2019s sculptor came back', 'The sculptor moved to Arizona in 1988 and hates this town.']] },
    { title: 'Someone has been leaving zucchini on every porch.', places: ['Farmers market', 'Church kitchen', 'Community garden', 'Post office'],
      who: [['The garden club has a surplus', 'The garden club grew only tomatoes this year. There was a vote.'], ['It\u2019s the pastor\u2019s outreach idea', 'The pastor is allergic to zucchini and says so often.'],
        ['The farmers market vendor is dumping stock', 'The market vendor sold out by nine every Saturday.'], ['The mail carrier is delivering them', 'The zucchini show up at 3 a.m. The mail carrier is asleep by eight.'], ['A neighbor lost a bet', 'Nobody in town will admit to betting on anything.']] },
    { title: 'The town clock has been running exactly eleven minutes fast.', places: ['Clock tower', 'Barber shop', 'Bakery', 'Bus stop'],
      who: [['The barber wants earlier customers', 'The barber opens at ten no matter what time it is.'], ['The baker needs the bread out sooner', 'The baker uses a kitchen timer and has never looked at the clock.'],
        ['The bus driver is tired of being late', 'The bus driver retired in June. The new one is early.'], ['It\u2019s just a broken gear', 'The clock was serviced last month. The gears are perfect.'], ['The mayor wants shorter meetings', 'Town meetings have been running longer than ever.']] },
    { title: 'All the garden gnomes in town have been turned to face one house.', places: ['Garden center', 'The house in question', 'Police station', 'Coffee shop'],
      who: [['The garden center is running a stunt', 'The garden center owner had three of her own gnomes turned.'], ['The people in that house did it for attention', 'That house has been empty since March.'],
        ['The police chief is pranking the rookies', 'The chief was at a conference in Macon.'], ['The coffee shop regulars got bored', 'The regulars haven\u2019t left their table since 2019.'], ['The gnomes are from a film crew', 'No film permit has been filed in this county, ever.']] },
    {"title":"Every diner booth has been reserved for a different imaginary celebrity.","places":["Diner","Print shop","Tourist office","Community theater"],"who":[["The diner manager planned a stunt","The manager was visiting family and the bookings appeared after closing."],["The print shop owner was testing a new machine","The shop\u2019s new printer can only produce blank labels."],["The theater troupe is rehearsing","The theater is dark until next month."],["The tourist office scheduled a promotion","The office\u2019s entire budget was spent on leaflets."],["A customer made a reservation prank","The customer\u2019s phone was at the repair shop all evening."]]},
    {"title":"The town fountain is filled with numbered rubber ducks.","places":["The fountain","Toy shop","School","Park office"],"who":[["A teacher is running a math lesson","The class studied fractions indoors and never left school."],["The toy shop is clearing inventory","Its supplier delivered wooden trains rather than ducks."],["The parks department is labeling wildlife","The park office has been closed for renovations."],["The swim team is celebrating","They were competing in another county all weekend."],["The mayor launched a new mascot","The mascot proposal features a squirrel, not a duck."]]},
    {"title":"A mysterious bell rings every time someone opens the grocery store door.","places":["Grocery store","Repair shop","Radio station","Town hall"],"who":[["The grocer installed a new doorbell","The installation crew is booked for next Wednesday."],["A repair technician left behind an alarm","The technician only serviced the freezer."],["A radio producer is recording a contest","The radio station broadcast a baseball game all day."],["The town council commissioned it","No purchase or vote appears in the council minutes."],["A customer brought a novelty bell","The customer checked their bell into the lost-and-found before the noise began."]]}
  ];

  function deal(ctx) {
    var p = ctx.pub, sec = ctx.secret, inc = sec.deck.pop();
    p.round++; p.title = inc.title; p.places = inc.places; p.options = inc.who.map(function (w) { return w[0]; });
    sec.truth = Math.floor(Math.random() * 5);
    var wrong = ctx.shuffle([0, 1, 2, 3, 4].filter(function (i) { return i !== sec.truth; }));
    sec.clues = wrong.map(function (i) { return inc.who[i][1]; });   // one per place
    sec.visits = {}; sec.votes = {}; p.phase = 'visit'; p.done = {}; p.result = null;
    p.order.forEach(function (id) { ctx.priv[id] = { trouble: id === sec.trouble, found: null }; });
  }
  function search(ctx) {
    var p = ctx.pub, sec = ctx.secret, bad = sec.visits[sec.trouble];
    sec.bad = bad;
    p.order.forEach(function (id) {
      var at = sec.visits[id], t = id === sec.trouble;
      ctx.priv[id] = { trouble: t, place: p.places[at], found: t ? 'You destroyed this clue: \u201c' + sec.clues[at] + '\u201d Make something up.' : at === bad ? null : sec.clues[at], gone: !t && at === bad };
    });
    p.phase = 'meet'; p.done = {};
  }
  function decide(ctx) {
    var p = ctx.pub, sec = ctx.secret, count = [0, 0, 0, 0, 0];
    Object.keys(sec.votes).forEach(function (id) { count[sec.votes[id]]++; });
    var top = Math.max.apply(null, count), lead = [0, 1, 2, 3, 4].filter(function (i) { return count[i] === top; });
    var pick = lead.length === 1 ? lead[0] : null, right = pick === sec.truth;
    if (right) p.solved++;
    p.result = { truth: sec.truth, pick: pick, right: right, count: count, bad: p.places[sec.bad] };
    p.phase = 'result'; ctx.sfx(right ? 'good' : 'bad');
  }

  Party.registerGame({
    id: 'the-town', time: '20 min', kind: 'Mystery', name: 'The Town', color: '#8fe3b0', noBots: true, minPlayers: 4,
    tagline: "Something strange is happening in town. Find the explanation before the person quietly destroying your evidence gets away with it.",
    howTo: [
      "Each incident has five possible explanations and four locations. Pick one location to investigate; spread out.",
      "Clues eliminate explanations. One hidden Troublemaker destroys the clue at their location, including for anyone else who went there.",
      "Compare findings aloud, then vote privately for the explanation that remains most convincing. Tied votes do not solve the incident.",
      "Solve at least two of three incidents AND identify the Troublemaker in the final vote. Otherwise the Troublemaker wins."
    ],
    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret;
      p.order = ctx.players.map(function (x) { return x.id; }); p.round = 0; p.rounds = ROUNDS; p.solved = 0; p.final = null;
      sec.trouble = ctx.pick(p.order); sec.deck = ctx.shuffle(INCIDENTS); sec.accuse = {};
      deal(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, inGame = p.order.indexOf(pid) >= 0;
      if (a.type === 'go' && p.phase === 'visit' && inGame && !p.done[pid] && a.i >= 0 && a.i <= 3) {
        sec.visits[pid] = a.i; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) search(ctx);
        ctx.commit();
      } else if (a.type === 'say' && p.phase === 'meet' && inGame && !p.done[pid] && a.i >= 0 && a.i <= 4) {
        sec.votes[pid] = a.i; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) decide(ctx);
        ctx.commit();
      } else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.round >= p.rounds) { p.phase = 'accuse'; p.done = {}; } else deal(ctx);
        ctx.commit();
      } else if (a.type === 'accuse' && p.phase === 'accuse' && inGame && !p.done[pid] && p.order.indexOf(a.who) >= 0 && a.who !== pid) {
        sec.accuse[pid] = a.who; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) this.finish(ctx);
        ctx.commit();
      } else if (a.type === 'force' && ctx.isBoss(pid)) {
        if (p.phase === 'meet' && Object.keys(sec.votes).length) { decide(ctx); ctx.commit(); }
        else if (p.phase === 'accuse') { this.finish(ctx); ctx.commit(); }
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    finish: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, count = {}, top = 0, lead = [];
      Object.keys(sec.accuse).forEach(function (id) { count[sec.accuse[id]] = (count[sec.accuse[id]] || 0) + 1; });
      Object.keys(count).forEach(function (id) { if (count[id] > top) { top = count[id]; lead = [id]; } else if (count[id] === top) lead.push(id); });
      var caught = lead.length === 1 && lead[0] === sec.trouble, won = caught && p.solved >= NEED;
      p.order.forEach(function (id) {
        if (id === sec.trouble) { if (!won) ctx.award(id, 3); }
        else { if (won) ctx.award(id, 2); if (sec.accuse[id] === sec.trouble) ctx.award(id, 1); }
      });
      p.final = { won: won, caught: caught, trouble: sec.trouble, count: count }; p.phase = 'over'; ctx.sfx(won ? 'win' : 'bad');
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      var status = function (word) { return '<div class="po-status">' + p.order.map(function (id) { return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Done' : word) + '</small></span>'; }).join('') + '</div>'; };
      if (p.phase === 'over') {
        var f = p.final, t = v.player(f.trouble);
        return (f.won ? v.confetti() : '') + '<div class="po-over ' + (f.won ? 'won' : 'lost') + '"><p class="eyebrow">Town meeting adjourned</p><h1>' + (f.won ? 'The town is quiet again.' : 'The troublemaker got away with it.') + '</h1>' +
          '<p class="po-sub">It was ' + e(t.name) + ' all along. You solved ' + p.solved + ' of ' + p.rounds + ' incidents' + (f.caught ? ' and caught them.' : ' but did not identify the troublemaker with a unique vote.') + '</p>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'accuse') return '<h1 class="po-q">One of you has been behind all of it. Who?</h1><p class="gm-rule">Solved ' + p.solved + ' of ' + p.rounds + '. Vote on your phone.</p>' + status('Deciding') + '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var head = '<p class="eyebrow">Incident ' + p.round + ' of ' + p.rounds + ' \u00b7 Solved so far: ' + p.solved + '</p><h1 class="tn-title">' + e(p.title) + '</h1>';
      var opts = function (r) {
        return '<ol class="tn-opts">' + p.options.map(function (o, i) {
          return '<li class="' + (r ? (i === r.truth ? 'truth' : i === r.pick ? 'wrong' : '') : '') + '">' + e(o) + (r ? '<small>' + r.count[i] + '</small>' : '') + '</li>';
        }).join('') + '</ol>';
      };
      if (p.phase === 'visit') return head + opts() + '<p class="gm-rule">Pick a location on your phone. Spread out so the town covers more ground.</p><div class="tn-places">' + p.places.map(function (x) { return '<span>' + e(x) + '</span>'; }).join('') + '</div>' + status('Choosing');
      if (p.phase === 'meet') return head + opts() + '<p class="gm-rule">Town meeting. Say where you went and what you found. Then vote on what really happened.</p>' + status('Arguing') + '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var r = p.result;
      return head + opts(r) + '<h1 class="po-q ' + (r.right ? 'right' : 'wrong') + '">' + (r.right ? 'Solved.' : r.pick === null ? 'The town couldn\u2019t agree.' : 'Wrong. The town blamed the wrong thing.') + '</h1>' +
        '<p class="gm-rule">The evidence at <b>' + e(r.bad) + '</b> was destroyed. The troublemaker was there.</p>' +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Name the troublemaker' : 'Next incident') + '</button></div>';
    },
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, pr = v.priv;
      if (p.phase === 'over') return '<h1>' + (p.final.won ? 'The town wins.' : 'The troublemaker wins.') + '</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next game.</h1>' + v.fact();
      if (!pr) return '<h1>Walking into town…</h1>';
      var side = pr.trouble ? '<div class="cn-role traitor open"><b>You\u2019re the troublemaker.</b><span>Wherever you go, the clue is destroyed. Go where others go so you\u2019re not the only suspect, then lie about what you found.</span></div>' : '';
      if (p.phase === 'accuse') {
        if (p.done[me]) return '<h1>Accusation made.</h1>';
        return '<h1>Who is the troublemaker?</h1><div class="stack">' + p.order.filter(function (id) { return id !== me; }).map(function (id) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'accuse', who: id })) + '\'>' + v.chip(v.player(id)) + '</button>';
        }).join('') + '</div>';
      }
      if (p.phase === 'visit') {
        if (p.done[me]) return '<h1>On your way.</h1>' + side;
        return '<h1>Pick a location. Spread out and compare findings.</h1><div class="stack">' + p.places.map(function (x, i) { return '<button class="sv-pick" data-act=\'{"type":"go","i":' + i + '}\'>' + e(x) + '</button>'; }).join('') + '</div>' + side;
      }
      var found = '<div class="sv-rumor"><small>At the ' + e(pr.place || 'scene') + ' you found</small><b>' + (pr.gone ? 'Nothing. Someone got here first and the evidence is gone.' : e(pr.found || '…')) + '</b></div>';
      if (p.phase === 'meet') {
        if (p.done[me]) return found + '<h1>Vote\u2019s in.</h1>';
        return found + '<h1>Review the clues. Which explanation is still possible?</h1><div class="stack">' + p.options.map(function (o, i) { return '<button class="sv-pick" data-act=\'{"type":"say","i":' + i + '}\'>' + e(o) + '</button>'; }).join('') + '</div>' + side;
      }
      return '<h1>' + (p.result.right ? 'Case closed.' : 'Not solved.') + '</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Name the troublemaker' : 'Next incident') + '</button>' : '') + side + v.fact();
    }
  });
})();
