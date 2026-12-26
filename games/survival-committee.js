/* Survival Committee
 *
 * You are a committee. Something ridiculous has gone wrong. You can only
 * take some of the supplies. Each of you has heard a rumor nobody else has.
 * Argue, then vote in private. The most-voted items come along, a twist
 * hits, and the story tells you how it went. Three emergencies in a row.
 * Keep Health, Supplies and Morale above zero. All outcomes are made up.
 */
(function () {
  'use strict';

  // Tune after playtesting.
  var START = { health: 6, supplies: 6, morale: 6 }, EMERGENCIES = 3, MAX = 10;
  // item: [name, health, supplies, morale, what happened, rumor one player hears]
  var SCENARIOS = [
    {
      title: 'Stranded on the island', carry: 4, cost: [1, 2, 1],
      intro: 'Your tour boat left without you. A rescue boat comes in 72 hours. You can carry four things up the beach.',
      items: [
        ['Fishing net', 1, 2, 0, 'By day two, even the person who hates fish was asking for seconds.', 'The fish here practically jump into nets.'],
        ['Solar radio', 0, 0, 2, 'The radio only gets one station, but it plays the hits.', 'The radio can\u2019t call for help. It only plays music.'],
        ['Fifty cans of beans', 0, 3, -1, 'Beans for breakfast. Beans for lunch. Morale suffered.', 'Nobody packed a can opener. Somebody will figure it out.'],
        ['Inflatable mattress', 1, 0, 1, 'Whoever got the mattress slept great. Everyone else noticed.', 'The ground here is all rocks and crabs.'],
        ['Toolbox', 1, 1, 0, 'The toolbox built a shelter that mostly stayed up.', 'There\u2019s driftwood everywhere, if you had tools.'],
        ['Karaoke machine', 0, 0, 2, 'Karaoke night was the best night on the island.', 'The karaoke machine is very loud. Boats can hear it.'],
        ['Water container', 2, 1, 0, 'Clean water. The boring choice saved the day.', 'There is one freshwater spring, a long walk away.'],
        ['Suspicious treasure map', 0, -1, 1, 'You spent a full day digging. You found a boot.', 'The treasure map was printed at a gift shop.']
      ],
      twist: {
        text: 'A storm rolls in on the second night and the rescue boat is running late.',
        mods: { 'Karaoke machine': [0, 1, 1, 'The rescue boat followed the sound of karaoke straight to your beach.'], 'Inflatable mattress': [-1, 0, -1, 'The mattress blew out to sea with someone\u2019s shoes on it.'], 'Toolbox': [1, 0, 1, 'The shelter held through the storm. The toolbox crowd won\u2019t stop mentioning it.'] }
      }
    },
    {
      title: 'Snowed in at the cabin', carry: 3, cost: [1, 2, 1],
      intro: 'One cabin, a whole group, and the road is snowed in until Thursday. The shed has supplies but you can only make one trip.',
      items: [
        ['Firewood', 2, 0, 1, 'A warm cabin fixes most arguments.', 'The cabin heater makes a clicking noise and then quits.'],
        ['Giant bag of rice', 0, 3, -1, 'Rice. So much rice.', 'Grandma can make rice taste like anything.'],
        ['Board game with missing pieces', 0, 0, 1, 'You invented new rules. They were worse.', 'The game is missing its dice. All of them.'],
        ['Generator', 1, 1, 1, 'Lights, phone chargers and a working coffee pot.', 'The generator has about one day of gas in it.'],
        ['First aid kit', 2, 0, 0, 'Somebody slipped on the porch within the hour.', 'The porch steps are solid ice.'],
        ['Case of hot chocolate', 0, 1, 2, 'Hot chocolate turned out to be load-bearing.', 'There are marshmallows hidden in the hot chocolate case.'],
        ['Snow shovel', 1, 1, 0, 'You dug out the car. It didn\u2019t help, but it felt good.', 'The snow is already up to the windows.']
      ],
      twist: {
        text: 'The power goes out on day two and a raccoon has gotten into the pantry.',
        mods: { 'Generator': [1, 1, 1, 'The generator carried the whole cabin through the outage.'], 'Giant bag of rice': [0, -2, 0, 'The raccoon found the rice. The raccoon is thriving.'], 'Firewood': [1, 0, 1, 'With the power out, the fireplace became the whole house.'] }
      }
    },
    {
      title: 'The family reunion blackout', carry: 4, cost: [1, 2, 2],
      intro: 'Sixty relatives, one park pavilion, and the power just died. The burgers are raw and Aunt Linda is asking who is in charge. You are.',
      items: [
        ['Charcoal grill', 1, 2, 1, 'Charcoal doesn\u2019t need electricity. Lunch was saved.', 'Uncle Dale has been waiting years for an excuse to light charcoal.'],
        ['Coolers of ice', 1, 2, 0, 'The potato salad lived to see another hour.', 'The potato salad has been in the sun since eleven.'],
        ['Cornhole boards', 0, 0, 2, 'The cornhole bracket got heated in a good way.', 'Two cousins have an unsettled cornhole score from last year.'],
        ['Bullhorn', 0, 0, 1, 'Whoever held the bullhorn was instantly in charge.', 'Aunt Linda must never get the bullhorn.'],
        ['Pop-up tents', 2, 0, 1, 'Shade. Blessed shade.', 'There is exactly one tree in this park.'],
        ['Box of sparklers', 0, 0, 1, 'The kids loved them. The adults counted fingers.', 'The sparklers are from 2009.'],
        ['Bug spray', 2, 0, 0, 'Nobody thanked you, which means it worked.', 'The pavilion is next to a pond.'],
        ['Karaoke machine', 0, -1, 1, 'It needed power. It became a very heavy table.', 'The karaoke machine needs an outlet.']
      ],
      twist: {
        text: 'A summer thunderstorm sends everyone running for cover.',
        mods: { 'Pop-up tents': [1, 0, 2, 'All sixty relatives fit under the tents. Barely. Memories were made.'], 'Box of sparklers': [0, 0, -1, 'The sparklers got rained on. They were probably duds anyway.'], 'Charcoal grill': [0, -1, 0, 'Rain put the coals out with a dozen burgers still on.'] }
      }
    },
    {
      title: 'The road trip breakdown', carry: 3, cost: [1, 1, 2],
      intro: 'The minivan has died somewhere between two towns nobody has heard of. The tow truck says four hours. Three things fit in your arms for the walk to the gas station.',
      items: [
        ['Cooler of snacks', 1, 2, 1, 'Snacks solve most problems for about an hour.', 'The gas station closed in 2014.'],
        ['Road atlas', 0, 1, 1, 'Dad got to read a paper map out loud. He was thrilled.', 'There is no cell signal for ten miles.'],
        ['Jumper cables', 1, 1, 0, 'A stranger in a pickup got you started again.', 'It might just be the battery.'],
        ['Portable speaker', 0, 0, 2, 'The singalong got the whole group through it.', 'Somebody has a playlist ready and has been waiting.'],
        ['Umbrella', 1, 0, 0, 'It worked as shade. Mostly for one person.', 'There isn\u2019t a cloud or a tree in sight.'],
        ['Gallon of water', 2, 1, 0, 'It was a long, hot walk. You needed all of it.', 'It is 97 degrees.'],
        ['Folding chairs', 0, 0, 1, 'You sat by the highway like it was a parade.', 'The tow truck is going to be late.']
      ],
      twist: {
        text: 'The tow truck calls back. It will be closer to eight hours.',
        mods: { 'Gallon of water': [1, 0, 0, 'Eight hours in that heat. The water was the smartest thing you carried.'], 'Folding chairs': [1, 0, 1, 'With eight hours to kill, the chairs became prime real estate.'], 'Cooler of snacks': [0, -1, 0, 'The snacks ran out at hour five. Things got tense.'] }
      }
    },
    {"title":"The overnight airport terminal","carry":3,"cost":[1,2,2],"intro":"Your entire group is stuck in a fictional airport overnight. The last kiosk closes in five minutes. You have room in your cart for three things.","items":[["Giant pretzel box",0,2,1,"The pretzels vanished before the departures board updated.","The pretzel kiosk manager packed all the leftovers into one box."],["Travel pillows",2,0,0,"Necks felt slightly less betrayed in the morning.","The terminal\u2019s benches have aggressive armrests."],["Phone charger bundle",0,1,2,"The room maintained a civilized level of battery life.","Only one wall outlet is working near your gate."],["Airport trivia book",0,0,2,"Your gate held a very competitive trivia competition.","The book is mostly pictures of old airplanes."],["Luggage cart",1,0,1,"The cart became the group\u2019s official movable couch.","The terminal is much larger than the little map suggests."],["Reusable water bottles",2,1,0,"The group stayed comfortable without buying ten-dollar bottles.","The fountains near the gate still work."],["Mystery gift-shop souvenir",0,-1,1,"You purchased a snow globe featuring an airport. Nobody knows why.","The cashier says the souvenir contains a surprise."]],"twist":{"text":"The airline changes the departure gate to the far end of the terminal just before dawn.","mods":{"Luggage cart":[1,0,1,"The cart carried the mountain of bags to the new gate."],"Phone charger bundle":[0,0,1,"Everyone got the notification before the gate changed."],"Mystery gift-shop souvenir":[0,-1,-1,"Your souvenirs rolled loose when you hurried to the gate."]}}},
    {"title":"The convention of 400 cousins","carry":3,"cost":[1,2,2],"intro":"An imaginary family reunion booked the wrong ballroom. You have one hour until everyone arrives, a supply closet, and three slots on the trolley.","items":[["Stacking chairs",1,0,1,"For once, nobody had to sit at the kids\u2019 table.","The room currently has exactly five chairs."],["Giant snack crate",0,3,1,"The snacks bought you time with the hungriest relatives.","The caterer has called twice, which is never a good sign."],["Blank name tags",0,0,2,"Two cousins finally learned they were cousins.","Half the guests have never met the other half."],["Roll of duct tape",1,1,0,"The directional signs stopped falling off the walls.","Nobody knows where the restrooms are."],["Extra tablecloths",0,1,1,"The previously mysterious chairs and tables now looked intentional.","The tables have seen some things."],["Digital photo frame",0,0,2,"The baby pictures ended three old family arguments.","Someone uploaded every Christmas photo since 2004."],["Megaphone",0,0,1,"The schedule was announced loudly and mostly ignored.","The family historian has a 97-slide presentation."]],"twist":{"text":"The caterer delivers to the ballroom next door. The family thinks lunch has been canceled.","mods":{"Giant snack crate":[0,1,1,"Emergency snacks prevented the reunion from becoming a negotiation."],"Roll of duct tape":[0,1,0,"The new signs rerouted the delivery."],"Megaphone":[0,0,-1,"Three different relatives grabbed the megaphone at once."]}}}
  ];
  var STATS = ['health', 'supplies', 'morale'];

  function clamp(n) { return Math.max(0, Math.min(MAX, n)); }
  function begin(ctx) {
    var p = ctx.pub, sec = ctx.secret, sc = sec.deck.pop(); sec.sc = sc;
    p.round++; p.title = sc.title; p.intro = sc.intro; p.carry = sc.carry;
    p.items = sc.items.map(function (i) { return i[0]; });
    p.phase = 'vote'; p.done = {}; p.result = null; sec.votes = {};
    var rumors = ctx.shuffle(sc.items);
    ctx.players.forEach(function (pl, i) { ctx.priv[pl.id] = { rumor: rumors[i % rumors.length][5] }; });
  }
  function resolve(ctx) {
    var p = ctx.pub, sec = ctx.secret, sc = sec.sc, count = {};
    Object.keys(sec.votes).forEach(function (id) { sec.votes[id].forEach(function (n) { count[n] = (count[n] || 0) + 1; }); });
    var picked = ctx.shuffle(p.items).sort(function (a, b) { return (count[b] || 0) - (count[a] || 0); }).slice(0, sc.carry);
    var d = [-sc.cost[0], -sc.cost[1], -sc.cost[2]], lines = [];
    picked.forEach(function (name) {
      var it = sc.items.filter(function (i) { return i[0] === name; })[0], m = sc.twist.mods[name];
      d[0] += it[1]; d[1] += it[2]; d[2] += it[3];
      if (m) { d[0] += m[0]; d[1] += m[1]; d[2] += m[2]; }
      lines.push({ name: name, text: m ? m[3] : it[4], twist: !!m });
    });
    var before = { health: p.stats.health, supplies: p.stats.supplies, morale: p.stats.morale };
    STATS.forEach(function (s, i) { p.stats[s] = clamp(p.stats[s] + d[i]); });
    var dead = STATS.filter(function (s) { return p.stats[s] <= 0; });
    p.result = { picked: picked, count: count, twist: sc.twist.text, lines: lines, delta: d, before: before, dead: dead };
    p.outcome = dead.length ? 'lost' : p.round >= EMERGENCIES ? 'won' : null;
    p.phase = 'result'; ctx.sfx(dead.length ? 'bad' : 'good');
  }
  function bars(st, delta) {
    return '<div class="sv-bars">' + STATS.map(function (s, i) {
      var d = delta ? delta[i] : 0;
      return '<div class="sv-bar ' + s + (st[s] <= 2 ? ' low' : '') + '"><span>' + s.charAt(0).toUpperCase() + s.slice(1) + '</span><div><i style="width:' + st[s] * 10 + '%"></i></div><b>' + st[s] + (d ? '<em>' + (d > 0 ? '+' + d : d) + '</em>' : '') + '</b></div>';
    }).join('') + '</div>';
  }

  Party.registerGame({
    id: 'survival-committee', time: '15 min', kind: 'Co-op',
    name: 'Survival Committee',
    color: '#b7e04a',
    tagline: "Disaster has struck. Unfortunately, the people in charge are all sitting on this couch.",
    minPlayers: 2,
    howTo: [
      "The TV shows what’s gone wrong, what you can bring, and how many items you can take.",
      "Read the rumor on your phone. Share what you know, argue your case, then decide what matters.",
      "Vote on the items you want. The most popular items go with the group; tied items may be chosen at random.",
      "A surprise changes the outcome. Survive three emergencies while keeping Health, Supplies and Morale above zero."
    ],

    setup: function (ctx) {
      var p = ctx.pub; p.round = 0; p.rounds = EMERGENCIES; p.outcome = null;
      p.stats = { health: START.health, supplies: START.supplies, morale: START.morale };
      p.voters = ctx.players.map(function (x) { return x.id; });
      ctx.secret.deck = ctx.shuffle(SCENARIOS);
      begin(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'ballot' && p.phase === 'vote' && p.voters.indexOf(pid) >= 0 && !p.done[pid] && Array.isArray(a.items)) {
        var mine = a.items.filter(function (n, i) { return p.items.indexOf(n) >= 0 && a.items.indexOf(n) === i; }).slice(0, p.carry);
        if (!mine.length) return;
        sec.votes[pid] = mine; p.done[pid] = true;
        if (p.voters.every(function (id) { return p.done[id]; })) resolve(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'vote' && ctx.isBoss(pid) && Object.keys(sec.votes).length) { resolve(ctx); ctx.commit(); }
      else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.outcome) { p.phase = 'over'; if (p.outcome === 'won') { ctx.humans.forEach(function (h) { ctx.award(h.id, 2); }); ctx.sfx('win'); } }
        else begin(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub;
      if (p.phase === 'vote' && p.voters.indexOf(pid) >= 0 && !p.done[pid]) return { type: 'ballot', items: ctx.shuffle(p.items).slice(0, p.carry) };
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      if (p.phase === 'over') {
        var won = p.outcome === 'won';
        return (won ? v.confetti() : '') + '<div class="po-over ' + (won ? 'won' : 'lost') + '"><p class="eyebrow">Committee adjourned</p><h1>' + (won ? 'Everybody made it home.' : 'The committee is not getting a second term.') + '</h1>' +
          '<p class="po-sub">' + (won ? 'Somehow. Two championship points each.' : 'Nobody is putting you in charge again.') + '</p>' + bars(p.stats) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Try again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var head = '<p class="eyebrow">Emergency ' + p.round + ' of ' + p.rounds + ' \u00b7 ' + e(p.title) + '</p>';
      if (p.phase === 'vote') {
        var left = p.voters.filter(function (id) { return !p.done[id]; }).length;
        return head + bars(p.stats) + '<h1 class="sv-intro">' + e(p.intro) + '</h1>' +
          '<div class="sv-items">' + p.items.map(function (n, i) { return '<div class="sv-item" style="--i:' + i + '">' + e(n) + '</div>'; }).join('') + '</div>' +
          '<p class="gm-rule">Pick ' + p.carry + '. Everyone has heard a different rumor. Argue first, then vote on your phone.</p><div class="po-status">' + p.voters.map(function (id) {
            return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Voted' : 'Arguing') + '</small></span>';
          }).join('') + '</div>' + (left && left < p.voters.length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count votes without ' + left + ' more</button></div>' : '');
      }
      var r = p.result;
      return head + bars(p.stats, r.delta) + '<p class="sv-twist"><b>Then this happened.</b> ' + e(r.twist) + '</p>' +
        '<ul class="sv-lines">' + r.lines.map(function (l) { return '<li class="' + (l.twist ? 'tw' : '') + '"><b>' + e(l.name) + '</b><span>' + e(l.text) + '</span></li>'; }).join('') + '</ul>' +
        (r.dead.length ? '<p class="gm-rule h">You ran out of ' + r.dead.join(' and ') + '.</p>' : '') +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.outcome ? 'See how it ended' : 'Next emergency') + '</button></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, L = v.local, pr = v.priv;
      if (p.phase === 'over') return '<h1>' + (p.outcome === 'won' ? 'You survived.' : 'It did not go well.') + '</h1>' + bars(p.stats) + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Try again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.voters.indexOf(me) < 0) return '<h1>You\u2019re on the next committee.</h1>' + v.fact();
      if (p.phase === 'vote') {
        if (p.done[me]) return '<h1>Ballot cast.</h1><p class="muted">It\u2019s out of your hands now.</p>' + v.fact();
        if (L.round !== p.round) { L.round = p.round; L.sel = []; }
        return '<div class="sv-rumor"><small>A rumor only you heard</small><b>' + (pr ? e(pr.rumor) : '…') + '</b></div>' +
          '<h1>Pick ' + p.carry + ' to bring.</h1><div class="stack">' + p.items.map(function (n, i) {
            var on = L.sel.indexOf(n) >= 0;
            return '<button class="sv-pick' + (on ? ' on' : '') + '" data-local="tog" data-arg="' + i + '">' + (on ? '\u2713 ' : '') + e(n) + '</button>';
          }).join('') + '</div><button class="primary" data-local="cast"' + (L.sel.length === p.carry ? '' : ' disabled') + '>' + (L.sel.length === p.carry ? 'Cast my vote' : 'Pick ' + (p.carry - L.sel.length) + ' more') + '</button>';
      }
      return '<h1>' + (p.result.dead.length ? 'The committee has some explaining to do.' : 'You made it through.') + '</h1>' + bars(p.stats, p.result.delta) +
        (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.outcome ? 'See how it ended' : 'Next emergency') + '</button>' : '<p class="muted">The story is on the TV.</p>') + v.fact();
    },
    onLocal: function (v, name, arg) {
      var L = v.local, p = v.pub;
      if (name === 'tog') { var n = p.items[Number(arg)], i = L.sel.indexOf(n); if (i >= 0) L.sel.splice(i, 1); else if (L.sel.length < p.carry) L.sel.push(n); }
      else if (name === 'cast' && L.sel.length === p.carry) return { type: 'ballot', items: L.sel.slice() };
    }
  });
})();
