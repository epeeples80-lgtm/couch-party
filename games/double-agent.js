/* Double Agent
 *
 * Two rival agencies. Each mission, something is headed to one of three
 * places. Every agent is told one place it is NOT going. Double agents know
 * exactly where it is going, and secretly work for the other side.
 * Pass one private tip to anyone, then vote in private. An agency scores
 * when most of its agents pick the right place. After four missions each
 * agency votes on whether it has a mole. People only.
 */
(function () {
  'use strict';

  var ROUNDS = 4;   // tune after playtesting
  var MISSIONS = [
    ['A diplomat is carrying a mysterious briefcase. Where does it land?', ['The harbor', 'The opera house', 'The train station']],
    ['A stolen recipe for the world\u2019s best biscuit is changing hands. Where?', ['The diner', 'The county fair', 'The bowling alley']],
    ['An informant will leave a microfilm inside a hat. Which hat shop?', ['Uptown', 'Old Town', 'The airport']],
    ['A suspiciously heavy birthday cake is being delivered. Where to?', ['The embassy', 'The yacht club', 'The laundromat']],
    ['The rival director is going on \u201cvacation.\u201d Where really?', ['The mountains', 'The casino', 'The lighthouse']],
    ['A coded message will be read out at tonight\u2019s bingo. Which hall?', ['The church hall', 'The veterans\u2019 hall', 'The cruise ship']],
    ["A priceless ceremonial spoon is being delivered under a false name. Where is the rendezvous?",["The antique shop","The train museum","The hotel kitchen"]],
    ["Someone replaced a classified folder with a cookbook. Where is the original?",["The bakery","The planetarium","The records office"]],
    ["A spy hid a key inside an ugly trophy. Where will it be presented?",["The miniature golf course","The county fair","The bowling alley"]],
    ["A secret message is hidden in the announcements for a very small festival. Which venue?",["The community center","The waterfront stage","The old cinema"]],
    ["An agent disguised as a piano tuner has one last delivery. Where?",["The music school","The airport lounge","The wedding venue"]],
    ["A sealed envelope is taped beneath a restaurant table. Which restaurant?",["The pancake house","The noodle bar","The seafood shack"]]
  ];
  var NAMES = { A: 'Falcon', B: 'Otter' };

  function deal(ctx) {
    var p = ctx.pub, sec = ctx.secret, m = sec.deck.pop();
    p.round++; p.mission = m[0]; p.places = m[1]; p.phase = 'intel'; p.done = {}; p.result = null;
    sec.truth = Math.floor(Math.random() * 3); sec.tips = {}; sec.votes = {};
    p.order.forEach(function (id) {
      var dbl = sec.doubles.indexOf(id) >= 0, wrong = [0, 1, 2].filter(function (i) { return i !== sec.truth; });
      ctx.priv[id] = { team: p.team[id], double: dbl, know: dbl ? { is: sec.truth } : { not: ctx.pick(wrong) }, tips: [] };
    });
  }
  function toVote(ctx) {
    var p = ctx.pub, sec = ctx.secret;
    p.order.forEach(function (id) { ctx.priv[id].tips = sec.tips[id] || []; });
    p.phase = 'vote'; p.done = {};
  }
  function score(ctx) {
    var p = ctx.pub, sec = ctx.secret, res = { truth: sec.truth, guess: {}, ok: {} };
    ['A', 'B'].forEach(function (t) {
      var count = [0, 0, 0];
      p.order.forEach(function (id) { if (p.team[id] === t && sec.votes[id] != null) count[sec.votes[id]]++; });
      var top = Math.max.apply(null, count), lead = [0, 1, 2].filter(function (i) { return count[i] === top; });
      res.guess[t] = lead.length === 1 ? lead[0] : null; res.ok[t] = res.guess[t] === sec.truth;
      if (res.ok[t]) p.score[t]++;
    });
    p.result = res; p.phase = 'result'; ctx.sfx(res.ok.A || res.ok.B ? 'good' : 'bad');
  }

  Party.registerGame({
    id: 'double-agent', time: '15 min', kind: 'Teams and moles', name: 'Double Agent', color: '#d7c9a7', noBots: true, minPlayers: 4,
    tagline: "Two rival spy agencies. One destination. Not everyone wearing your badge is on your side.",
    howTo: [
      "Your agency is Falcon or Otter. Regular agents learn one location that is NOT the drop. Double agents know the real location and work for the other agency.",
      "Send a private tip excluding a location, true or false, to another player, or skip. Then vote for the real drop.",
      "Each agency gets one point if its unique most-voted location is correct. A tie within an agency scores nothing.",
      "After four missions, identify your agency's mole or vote No mole. A correct unique verdict earns two extra points. Most agency points wins; if the agencies tie, the double agents win."
    ],
    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, ids = ctx.shuffle(ctx.players.map(function (x) { return x.id; })), n = ids.length;
      p.order = ids; p.team = {}; ids.forEach(function (id, i) { p.team[id] = i % 2 ? 'B' : 'A'; });
      p.round = 0; p.rounds = ROUNDS; p.score = { A: 0, B: 0 }; p.final = null;
      var a = ids.filter(function (id) { return p.team[id] === 'A'; }), b = ids.filter(function (id) { return p.team[id] === 'B'; });
      sec.doubles = n >= 6 ? [ctx.pick(a), ctx.pick(b)] : [ctx.pick(ids)];
      sec.deck = ctx.shuffle(MISSIONS); sec.accuse = {};
      deal(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, inGame = p.order.indexOf(pid) >= 0;
      if (a.type === 'tip' && p.phase === 'intel' && inGame && !p.done[pid]) {
        if (a.to && p.order.indexOf(a.to) >= 0 && a.to !== pid && a.not >= 0 && a.not <= 2) (sec.tips[a.to] = sec.tips[a.to] || []).push({ from: pid, not: a.not });
        p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) toVote(ctx);
        ctx.commit();
      } else if (a.type === 'pick' && p.phase === 'vote' && inGame && !p.done[pid] && a.i >= 0 && a.i <= 2) {
        sec.votes[pid] = a.i; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) score(ctx);
        ctx.commit();
      } else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.round >= p.rounds) { p.phase = 'accuse'; p.done = {}; } else deal(ctx);
        ctx.commit();
      } else if (a.type === 'accuse' && p.phase === 'accuse' && inGame && !p.done[pid] && (a.who === 'none' || (p.order.indexOf(a.who) >= 0 && p.team[a.who] === p.team[pid] && a.who !== pid))) {
        sec.accuse[pid] = a.who; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) this.finish(ctx);
        ctx.commit();
      } else if (a.type === 'force' && ctx.isBoss(pid)) {
        if (p.phase === 'intel') { toVote(ctx); ctx.commit(); }
        else if (p.phase === 'vote' && Object.keys(sec.votes).length) { score(ctx); ctx.commit(); }
        else if (p.phase === 'accuse') { this.finish(ctx); ctx.commit(); }
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    finish: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, mole = {}, caught = {};
      ['A', 'B'].forEach(function (t) {
        var count = {}, top = 0, lead = [];
        p.order.forEach(function (id) { if (p.team[id] === t && sec.accuse[id]) count[sec.accuse[id]] = (count[sec.accuse[id]] || 0) + 1; });
        Object.keys(count).forEach(function (k) { if (count[k] > top) { top = count[k]; lead = [k]; } else if (count[k] === top) lead.push(k); });
        mole[t] = sec.doubles.filter(function (id) { return p.team[id] === t; })[0] || 'none';
        caught[t] = lead.length === 1 && lead[0] === mole[t];
        if (caught[t]) p.score[t] += 2;
      });
      var win = p.score.A === p.score.B ? null : p.score.A > p.score.B ? 'A' : 'B';
      p.order.forEach(function (id) {
        var dbl = sec.doubles.indexOf(id) >= 0, side = dbl ? (p.team[id] === 'A' ? 'B' : 'A') : p.team[id];
        if (win ? side === win : dbl) ctx.award(id, dbl ? 3 : 2);
      });
      p.final = { win: win, mole: mole, caught: caught, doubles: sec.doubles }; p.phase = 'over'; ctx.sfx('win');
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      var teams = '<div class="da-teams">' + ['A', 'B'].map(function (t) {
        return '<div class="da-team ' + t + '"><small>Team ' + NAMES[t] + '</small><b>' + p.score[t] + '</b><div class="chips">' + p.order.filter(function (id) { return p.team[id] === t; }).map(function (id) {
          return '<span class="po-who' + (p.done && p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '</span>';
        }).join('') + '</div></div>';
      }).join('') + '</div>';
      if (p.phase === 'over') {
        var f = p.final;
        return v.confetti() + teams + '<div class="po-over won"><h1>' + (f.win ? 'Team ' + NAMES[f.win] + ' wins.' : 'A tie. The double agents win.') + '</h1><p class="po-sub">' +
          (f.doubles.length ? 'Double agent' + (f.doubles.length > 1 ? 's: ' : ': ') + f.doubles.map(function (id) { return e(v.player(id).name) + ' (posing as ' + NAMES[p.team[id]] + ')'; }).join(', ') + '. ' : '') +
          ['A', 'B'].map(function (t) { return 'Team ' + NAMES[t] + (f.caught[t] ? ' called it right' : ' got it wrong') + (f.mole[t] === 'none' ? ' (no mole)' : ''); }).join('. ') + '.</p>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'accuse') return teams + '<h1 class="po-q">Is there a mole on your team?</h1><p class="gm-rule">Each team votes on its own members. Calling it right is worth 2.</p><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var head = '<p class="eyebrow">Mission ' + p.round + ' of ' + p.rounds + '</p>' + teams + '<h1 class="da-mission">' + e(p.mission) + '</h1>';
      var places = function (r) { return '<div class="da-places">' + p.places.map(function (x, i) { return '<div class="' + (r && i === r.truth ? 'truth' : '') + '">' + e(x) + '</div>'; }).join('') + '</div>'; };
      if (p.phase === 'intel') return head + places() + '<p class="gm-rule">Check your intel. Send one private tip to anyone, or keep quiet. Talking out loud is allowed. So is lying.</p><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Move on to the vote</button></div>';
      if (p.phase === 'vote') return head + places() + '<p class="gm-rule">Tips are delivered. Vote on your phone.</p><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var r = p.result;
      return head + places(r) + '<p class="gm-rule">' + ['A', 'B'].map(function (t) { return 'Team ' + NAMES[t] + ': <b class="' + (r.ok[t] ? 't' : 'h') + '">' + (r.guess[t] === null ? 'split vote' : e(p.places[r.guess[t]])) + '</b>'; }).join(' \u00b7 ') + '</p>' +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Hunt for moles' : 'Next mission') + '</button></div>';
    },
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, pr = v.priv, L = v.local;
      if (p.phase === 'over') return '<h1>' + (p.final.win ? 'Team ' + NAMES[p.final.win] + ' wins.' : 'It\u2019s a tie.') + '</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next game.</h1>' + v.fact();
      if (!pr) return '<h1>Decoding your orders…</h1>';
      var id = '<div class="da-id ' + pr.team + '"><small>Team ' + NAMES[pr.team] + (pr.double ? ' (cover)' : '') + '</small><b>' + (pr.double ? 'Double agent' : 'Agent') + '</b><span>' +
        (pr.double ? 'You secretly work for Team ' + NAMES[pr.team === 'A' ? 'B' : 'A'] + '. The drop is at <u>' + e(p.places[pr.know.is]) + '</u>. Make your cover team get it wrong.' : 'Intel: the drop is NOT at <u>' + e(p.places[pr.know.not]) + '</u>.') + '</span></div>';
      if (p.phase === 'accuse') {
        if (p.done[me]) return '<h1>Final accusation submitted.</h1>';
        return '<h1>Is there a mole on Team ' + NAMES[pr.team] + '?</h1><div class="stack">' + p.order.filter(function (x) { return x !== me && p.team[x] === pr.team; }).map(function (x) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'accuse', who: x })) + '\'>' + v.chip(v.player(x)) + '</button>';
        }).join('') + '<button class="ghost" data-act=\'{"type":"accuse","who":"none"}\'>Nobody. We\u2019re clean.</button></div>';
      }
      if (p.phase === 'intel') {
        if (p.done[me]) return id + '<h1>Tip submitted. Wait for the drop vote.</h1>';
        if (L.round !== p.round) { L.round = p.round; L.to = null; }
        if (!L.to) return id + '<h1>Send one private tip?</h1><div class="stack">' + p.order.filter(function (x) { return x !== me; }).map(function (x) {
          return '<button class="im-vote" data-local="to" data-arg="' + e(x) + '">' + v.chip(v.player(x)) + '<small class="muted">&nbsp;Team ' + NAMES[p.team[x]] + '</small></button>';
        }).join('') + '<button class="ghost" data-act=\'{"type":"tip"}\'>Say nothing</button></div>';
        return id + '<h1>Tell ' + e(v.player(L.to).name) + ' the drop is NOT at…</h1><div class="stack">' + p.places.map(function (x, i) {
          return '<button class="sv-pick" data-local="send" data-arg="' + i + '">' + e(x) + '</button>';
        }).join('') + '<button class="ghost" data-local="to" data-arg="">Back</button></div>';
      }
      var tips = '<div class="da-tips"><small>Tips you received</small>' + (pr.tips && pr.tips.length ? pr.tips.map(function (t) { return '<p><b>' + e(v.player(t.from).name) + '</b> (Team ' + NAMES[p.team[t.from]] + ') says: not at ' + e(p.places[t.not]) + '</p>'; }).join('') : '<p>Nobody sent you anything.</p>') + '</div>';
      if (p.phase === 'vote') {
        if (p.done[me]) return id + '<h1>Vote\u2019s in.</h1>';
        return id + tips + '<h1>Where is the drop?</h1><div class="stack">' + p.places.map(function (x, i) { return '<button class="sv-pick" data-act=\'{"type":"pick","i":' + i + '}\'>' + e(x) + '</button>'; }).join('') + '</div>';
      }
      return '<h1>It was ' + e(p.places[p.result.truth]) + '.</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Hunt for moles' : 'Next mission') + '</button>' : '') + id;
    },
    onLocal: function (v, name, arg) {
      var L = v.local;
      if (name === 'to') L.to = arg || null;
      else if (name === 'send' && L.to) { var to = L.to; L.to = null; return { type: 'tip', to: to, not: Number(arg) }; }
    }
  });
})();
