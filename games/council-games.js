/* Council games: The Kingdom, The Boardroom, The Colony.
 *
 * One engine, three worlds. Most of the table is loyal. A few are secretly
 * working to wreck the place. Each round:
 *   1. A crisis. Everyone votes in private on what to do.
 *   2. The leader (it rotates) appoints two people to carry it out.
 *   3. Those two each choose in private how they do the job. Loyal players
 *      can only do it right. Traitors can cut corners. The wildcard can skim.
 *   4. The TV shows the damage and how many of the two did it wrong, never who.
 *   5. The leader may pay to investigate one of the two.
 * Loyal players win if nothing hits zero by the last round. People only.
 *
 * Everything in a world's config is safe to tune after playtesting.
 */
(function () {
  'use strict';

  function traitorCount(n) { return n >= 10 ? 3 : n >= 7 ? 2 : 1; }
  function clamp(n) { return Math.max(0, Math.min(10, n)); }

  function make(W) {
    function deal(ctx) {
      var p = ctx.pub, sec = ctx.secret;
      p.round++;
      p.leader = p.order[(p.round - 1 + p.offset) % p.order.length];
      var c = sec.deck.pop();
      p.crisis = { title: c[0], options: c.slice(1).map(function (o) { return { t: o[0], fx: o[1] }; }) };
      p.phase = 'vote'; p.done = {}; p.result = null; sec.votes = {}; sec.acts = {};
    }
    function tally(ctx) {
      var p = ctx.pub, sec = ctx.secret, count = [0, 0, 0];
      Object.keys(sec.votes).forEach(function (id) { count[sec.votes[id]]++; });
      var top = Math.max.apply(null, count), lead = [0, 1, 2].filter(function (i) { return count[i] === top; });
      var choice = lead.length === 1 ? lead[0] : (lead.indexOf(sec.votes[p.leader]) >= 0 ? sec.votes[p.leader] : lead[0]);
      p.result = { choice: choice, count: count, execs: null, wrong: null, delta: null, probe: null };
      p.phase = 'appoint'; p.done = {};
    }
    function resolve(ctx) {
      var p = ctx.pub, sec = ctx.secret, r = p.result, d = p.crisis.options[r.choice].fx.slice(), wrong = 0;
      r.execs.forEach(function (id) {
        var a = sec.acts[id];
        if (a === 'corner') { wrong++; var low = 0; p.stats.forEach(function (v, i) { if (v + d[i] < p.stats[low] + d[low]) low = i; }); d[low] -= W.cornerCost; }
        else if (a === 'skim') { wrong++; d[W.costStat] -= 1; sec.wealth++; }
      });
      r.wrong = wrong; r.delta = d;
      p.stats = p.stats.map(function (v, i) { return clamp(v + d[i]); });
      p.phase = 'result';
      if (p.stats.some(function (v) { return v <= 0; })) p.fallen = true;
      ctx.sfx(wrong ? 'bad' : 'good');
    }
    function finish(ctx) {
      var p = ctx.pub, sec = ctx.secret;
      p.winner = p.fallen ? 'traitor' : 'loyal'; p.roles = sec.roles; p.wealth = sec.wealth; p.phase = 'over';
      p.order.forEach(function (id) {
        var role = sec.roles[id];
        if ((role === 'loyal' && p.winner === 'loyal') || (role === 'traitor' && p.winner === 'traitor')) ctx.award(id, 2);
        if (role === 'wild' && sec.wealth >= W.wildGoal) ctx.award(id, 3);
      });
      ctx.sfx('win');
    }
    function bars(p, delta) {
      return '<div class="cn-bars" style="--n:' + W.stats.length + '">' + W.stats.map(function (s, i) {
        var d = delta ? delta[i] : 0;
        return '<div class="sv-bar' + (p.stats[i] <= 2 ? ' low' : '') + '"><span>' + s + '</span><div><i style="width:' + p.stats[i] * 10 + '%"></i></div><b>' + p.stats[i] + (d ? '<em>' + (d > 0 ? '+' + d : d) + '</em>' : '') + '</b></div>';
      }).join('') + '</div>';
    }
    function fxText(fx) {
      return fx.map(function (n, i) { return n ? '<span class="' + (n > 0 ? 't' : 'h') + '">' + (n > 0 ? '+' : '') + n + ' ' + W.stats[i] + '</span>' : ''; }).filter(Boolean).join(' ');
    }
    function roleName(r) { return r === 'traitor' ? W.traitor : r === 'wild' ? W.wild : W.loyal; }

    Party.registerGame({
      id: W.id, time: W.time, kind: W.kind, name: W.name, color: W.color, noBots: true, tagline: W.tagline, minPlayers: 4,
      howTo: [
        'Read your secret role. ' + W.loyal + 's want the group to survive; ' + W.traitor + 's want it to fall.' + (W.wild ? ' With enough players, a ' + W.wild + ' pursues a separate secret goal.' : ''),
        'Debate each crisis and vote privately on a response. Check the resource changes before voting; tied votes favor the current leader when possible.',
        'The ' + W.leader + ' appoints two other players. They execute the decision privately. Loyal players act faithfully; traitors may sabotage.' + (W.wild ? ' The wildcard may skim for personal gain.' : ''),
        'The TV reveals how many of the appointed players sabotaged or cheated, but not who. The leader can spend one resource to investigate one of them.',
        'Loyal players win by keeping every resource above zero for ' + W.rounds + ' rounds. Traitors win if any resource reaches zero.' + (W.wild ? ' The wildcard wins by skimming twice.' : '')
      ],
      setup: function (ctx) {
        var p = ctx.pub, sec = ctx.secret, ids = ctx.shuffle(ctx.players.map(function (x) { return x.id; })), n = ids.length;
        p.round = 0; p.rounds = W.rounds; p.order = ids; p.offset = 0; p.stats = W.stats.map(function () { return W.start; });
        p.fallen = false; p.winner = null; p.roles = null;
        sec.roles = {}; sec.wealth = 0;
        var mix = ctx.shuffle(ids), t = traitorCount(n);
        mix.forEach(function (id, i) { sec.roles[id] = i < t ? 'traitor' : (W.wild && n >= 6 && i === t) ? 'wild' : 'loyal'; });
        var traitors = mix.slice(0, t);
        ids.forEach(function (id) {
          ctx.priv[id] = { role: sec.roles[id], mates: sec.roles[id] === 'traitor' ? traitors.filter(function (x) { return x !== id; }) : [] };
        });
        p.hasWild = ids.some(function (id) { return sec.roles[id] === 'wild'; }); p.traitors = t;
        sec.deck = ctx.shuffle(W.crises);
        deal(ctx);
      },
      onAction: function (ctx, pid, a) {
        var p = ctx.pub, sec = ctx.secret, r = p.result, inGame = p.order.indexOf(pid) >= 0;
        if (a.type === 'vote' && p.phase === 'vote' && inGame && !p.done[pid] && a.i >= 0 && a.i <= 2) {
          sec.votes[pid] = a.i; p.done[pid] = true;
          if (p.order.every(function (id) { return p.done[id]; })) tally(ctx);
          ctx.commit();
        } else if (a.type === 'force' && p.phase === 'vote' && ctx.isBoss(pid) && Object.keys(sec.votes).length) { tally(ctx); ctx.commit(); }
        else if (a.type === 'appoint' && p.phase === 'appoint' && pid === p.leader && Array.isArray(a.ids) && a.ids.length === 2 && a.ids[0] !== a.ids[1] &&
          a.ids.every(function (id) { return p.order.indexOf(id) >= 0 && id !== p.leader; })) {
          r.execs = a.ids; p.phase = 'execute'; p.done = {}; ctx.commit();
        } else if (a.type === 'act' && p.phase === 'execute' && r.execs.indexOf(pid) >= 0 && !p.done[pid]) {
          var role = sec.roles[pid], ok = a.how === 'right' || (a.how === 'corner' && role === 'traitor') || (a.how === 'skim' && role === 'wild');
          if (!ok) return;
          sec.acts[pid] = a.how; p.done[pid] = true;
          if (r.execs.every(function (id) { return p.done[id]; })) resolve(ctx);
          ctx.commit();
        } else if (a.type === 'probe' && p.phase === 'result' && pid === p.leader && !r.probe && !p.fallen && r.execs.indexOf(a.who) >= 0 && p.stats[W.costStat] > 1) {
          p.stats[W.costStat] -= 1; r.probe = { who: a.who, clean: sec.acts[a.who] === 'right' }; ctx.sfx('reveal'); ctx.commit();
        } else if (a.type === 'next' && p.phase === 'result' && (pid === p.leader || ctx.isBoss(pid))) {
          if (p.fallen || p.round >= p.rounds) finish(ctx); else deal(ctx);
          ctx.commit();
        } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
      },

      renderHost: function (v) {
        var p = v.pub, e = v.esc, r = p.result, leader = v.player(p.leader);
        if (p.phase === 'over') {
          var good = p.winner === 'loyal';
          return (good ? v.confetti() : '') + '<div class="po-over ' + (good ? 'won' : 'lost') + '"><p class="eyebrow">' + e(W.name) + '</p><h1>' + (good ? W.winLine : W.loseLine) + '</h1>' + bars(p) +
            '<p class="eyebrow">Who was who</p><ul class="hl-picks">' + p.order.map(function (id) {
              var role = p.roles[id];
              return '<li class="' + (role === 'loyal' ? 'hit' : 'ouch') + '">' + v.chip(v.player(id)) + '<span>' + roleName(role) + (role === 'wild' ? ', skimmed ' + p.wealth + ' time' + (p.wealth === 1 ? '' : 's') : '') + '</span><b></b></li>';
            }).join('') + '</ul><div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
        }
        var head = '<p class="eyebrow">' + W.roundWord + ' ' + p.round + ' of ' + p.rounds + ' \u00b7 ' + W.leader + ': ' + e(leader.name) + '</p>' + bars(p, p.phase === 'result' ? r.delta : null);
        var who = function (ids, word) {
          return '<div class="po-status">' + ids.map(function (id) { return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Done' : word) + '</small></span>'; }).join('') + '</div>';
        };
        var opts = function (pick) {
          return '<div class="cn-opts">' + p.crisis.options.map(function (o, i) {
            return '<div class="cn-opt' + (pick === i ? ' on' : pick != null ? ' off' : '') + '"><b>' + 'ABC'[i] + '</b><span>' + e(o.t) + '</span><small>' + fxText(o.fx) + '</small>' + (r && pick != null ? '<em>' + r.count[i] + ' vote' + (r.count[i] === 1 ? '' : 's') + '</em>' : '') + '</div>';
          }).join('') + '</div>';
        };
        if (p.phase === 'vote') {
          var left = p.order.filter(function (id) { return !p.done[id]; }).length;
          return head + '<h1 class="cn-crisis">' + e(p.crisis.title) + '</h1>' + opts(null) + '<p class="gm-rule">Argue it out, then vote on your phone.</p>' + who(p.order, 'Deciding') +
            (left && left < p.order.length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count votes without ' + left + ' more</button></div>' : '');
        }
        if (p.phase === 'appoint') return head + '<h1 class="cn-crisis">' + e(p.crisis.title) + '</h1>' + opts(r.choice) + '<p class="gm-rule"><b>' + e(leader.name) + '</b>, pick two people to carry this out. Everyone else: lobby for the job, or against it.</p>';
        if (p.phase === 'execute') return head + '<h1 class="cn-crisis">' + e(p.crisis.options[r.choice].t) + '</h1><p class="gm-rule">The job is in the hands of these two. What they do next is between them and their phone.</p>' + who(r.execs, 'Working');
        var names = r.execs.map(function (id) { return e(v.player(id).name); }).join(' and ');
        return head + '<h1 class="po-q ' + (r.wrong ? 'wrong' : 'right') + '">' + (r.wrong === 0 ? 'Done by the book.' : r.wrong === 1 ? 'One of them botched it.' : 'Both of them botched it.') + '</h1>' +
          '<p class="gm-rule">' + names + ' carried out: ' + e(p.crisis.options[r.choice].t) + '</p>' +
          (r.probe ? '<p class="cn-probe ' + (r.probe.clean ? 'clean' : 'dirty') + '">Investigation: ' + e(v.player(r.probe.who).name) + (r.probe.clean ? ' did the job right.' : ' botched it on purpose.') + '</p>' : '') +
          (p.fallen ? '<p class="gm-rule h">' + W.stats.filter(function (s, i) { return p.stats[i] <= 0; }).join(' and ') + ' hit zero.</p>' : '') +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.fallen || p.round >= p.rounds ? 'See how it ends' : 'Next ' + W.roundWord.toLowerCase()) + '</button>' +
          (!r.probe && !p.fallen && r.wrong ? '<span class="muted">' + e(leader.name) + ' can pay 1 ' + W.stats[W.costStat] + ' to investigate one of them.</span>' : '') + '</div>';
      },

      renderPlayer: function (v) {
        var p = v.pub, e = v.esc, me = v.me, pr = v.priv, r = p.result, L = v.local;
        if (p.phase === 'over') return '<h1>' + (p.winner === 'loyal' ? W.winLine : W.loseLine) + '</h1><p class="muted">You were a ' + roleName(p.roles[me] || 'loyal').toLowerCase() + '.</p>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
        if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next game.</h1>' + v.fact();
        if (!pr) return '<h1>Sealing your orders…</h1>';
        var card = '<details class="cn-role ' + pr.role + '"><summary>Your secret side (tap to peek)</summary><b>' + roleName(pr.role) + '</b><span>' +
          (pr.role === 'traitor' ? W.traitorGoal + (pr.mates.length ? ' With you: ' + pr.mates.map(function (id) { return e(v.player(id).name); }).join(', ') + '.' : ' You work alone.') : pr.role === 'wild' ? W.wildGoal2 : W.loyalGoal) + '</span></details>';
        if (p.phase === 'vote') {
          if (p.done[me]) return '<h1>Vote\u2019s in.</h1>' + card + v.fact();
          return '<h1>' + e(p.crisis.title) + '</h1><div class="stack">' + p.crisis.options.map(function (o, i) {
            return '<button class="cn-vote" data-act=\'{"type":"vote","i":' + i + '}\'><b>' + 'ABC'[i] + '</b><span>' + e(o.t) + '<small>' + fxText(o.fx) + '</small></span></button>';
          }).join('') + '</div>' + card;
        }
        if (p.phase === 'appoint') {
          if (me !== p.leader) return '<h1>' + e(v.player(p.leader).name) + ' is choosing two people.</h1><p class="muted">Now\u2019s the time to say who you trust.</p>' + card;
          L.pick = (L.pickRound === p.round ? L.pick : []) || []; L.pickRound = p.round;
          return '<h1>You\u2019re the ' + W.leader + '. Pick two to do the job.</h1><div class="stack">' + p.order.filter(function (id) { return id !== me; }).map(function (id) {
            var on = L.pick.indexOf(id) >= 0;
            return '<button class="sv-pick' + (on ? ' on' : '') + '" data-local="tog" data-arg="' + e(id) + '">' + (on ? '\u2713 ' : '') + e(v.player(id).name) + '</button>';
          }).join('') + '</div><button class="primary" data-local="appoint"' + (L.pick.length === 2 ? '' : ' disabled') + '>Appoint them</button>' + card;
        }
        if (p.phase === 'execute') {
          if (r.execs.indexOf(me) < 0) return '<h1>It\u2019s out of your hands.</h1><p class="muted">Watch their faces.</p>' + card;
          if (p.done[me]) return '<h1>Done.</h1><p class="muted">Act natural.</p>' + card;
          return '<h1>The job is yours. How do you do it?</h1><p class="muted">' + e(p.crisis.options[r.choice].t) + '</p><div class="stack">' +
            '<button class="primary" data-act=\'{"type":"act","how":"right"}\'>' + W.rightLabel + '</button>' +
            (pr.role === 'traitor' ? '<button class="cn-bad" data-act=\'{"type":"act","how":"corner"}\'>' + W.cornerLabel + '</button>' : '') +
            (pr.role === 'wild' ? '<button class="cn-bad" data-act=\'{"type":"act","how":"skim"}\'>' + W.skimLabel + '</button>' : '') + '</div>' +
            (pr.role === 'loyal' ? '<p class="muted">You\u2019re loyal, so this is your only option. Nobody else knows that.</p>' : '');
        }
        var out = '<h1>' + (r.wrong === 0 ? 'Clean job.' : r.wrong + ' of the two botched it.') + '</h1>';
        if (me === p.leader) {
          if (!r.probe && !p.fallen && p.stats[W.costStat] > 1) out += '<p class="muted">Investigate one of them for 1 ' + W.stats[W.costStat] + '?</p><div class="stack">' + r.execs.map(function (id) {
            return '<button class="ghost" data-act=\'' + e(JSON.stringify({ type: 'probe', who: id })) + '\'>Investigate ' + e(v.player(id).name) + '</button>';
          }).join('') + '</div>';
          out += '<button class="primary" data-act=\'{"type":"next"}\'>Move on</button>';
        } else if (v.isBoss) out += '<button class="ghost" data-act=\'{"type":"next"}\'>Move on</button>';
        return out + card + v.fact();
      },
      onLocal: function (v, name, arg) {
        var L = v.local; L.pick = L.pick || [];
        if (name === 'tog') { var i = L.pick.indexOf(arg); if (i >= 0) L.pick.splice(i, 1); else if (L.pick.length < 2) L.pick.push(arg); }
        else if (name === 'appoint' && L.pick.length === 2) { var ids = L.pick.slice(); L.pick = []; return { type: 'appoint', ids: ids }; }
      }
    });
  }

  make({
    id: 'the-kingdom', time: '25 min', kind: 'Hidden traitors', name: 'The Kingdom', color: '#c9a227', rounds: 6, start: 6, cornerCost: 2, costStat: 0, wild: true, wildGoal: 2,
    tagline: 'Six seasons without a king. Keep the realm alive while conspirators maneuver for its collapse.',
    stats: ['Treasury', 'Stability', 'Army'], leader: 'Regent', roundWord: 'Season', loyal: 'Loyalist', traitor: 'Conspirator', wild: 'Usurper',
    loyalGoal: 'Keep the kingdom standing until the king returns.', traitorGoal: 'Bring the kingdom down. Botch jobs when you\u2019re appointed, and steer votes toward ruin.',
    wildGoal2: 'You don\u2019t care who wins. Quietly help yourself to the treasury twice and the throne is yours.',
    rightLabel: 'Carry it out faithfully', cornerLabel: 'Botch it on purpose', skimLabel: 'Skim some for myself',
    winLine: 'The kingdom stands.', loseLine: 'The kingdom has fallen.',
    crises: [
      ['The treasury is nearly empty, but the people demand a week-long festival.', ['Cancel the festival', [1, -2, 0]], ['Borrow gold from the kingdom next door', [-2, 1, 0]], ['Sell the royal collection of decorative horses', [1, 0, -2]]],
      ['The army wants new boots. All of them. Today.', ['Buy the boots', [-2, 0, 1]], ['Order the peasants to knit socks instead', [0, -1, -1]], ['Announce that bare feet build character', [1, 0, -2]]],
      ['A dragon has moved into the royal vineyard.', ['Send the army', [0, 1, -2]], ['Pay it to leave', [-2, 1, 0]], ['Declare it a tourist attraction', [1, -2, 0]]],
      ['The royal chef quit and took every recipe.', ['Hire the expensive one from the coast', [-2, 1, 0]], ['Make the soldiers cook', [0, 0, -2]], ['Turnips until further notice', [1, -2, 0]]],
      ['A wizard offers to double the gold. Probably.', ['Take the deal', [-2, 1, 0]], ['Arrest him for suspicious robes', [0, -1, -1]], ['Make him royal treasurer', [1, -1, -1]]],
      ['The king next door is \u201cjust visiting\u201d with 4,000 soldiers.', ['Throw a welcome feast', [-2, 1, 0]], ['Put every soldier on the wall', [0, -2, 1]], ['Pretend nobody is home', [0, -1, -1]]],
      ['The peasants have formed a union.', ['Meet their demands', [-2, 1, 0]], ['Send the guards to have a word', [0, -2, 0]], ['Promise everything, deliver later', [0, -1, -1]]],
      ['The crown is missing and the coronation rehearsal is Friday.', ['Commission a new crown', [-2, 1, 0]], ['Search every house in the city', [0, -2, 0]], ['Use a very nice hat', [1, -1, -1]]],
      ["The royal messenger delivered every invitation to the wrong castle.",["Send a diplomatic apology",[-1,1,-1]],["Throw a second banquet",[-2,1,0]],["Declare the invitations collectible",[1,-2,0]]],
      ["A visiting duke insists his goose is a legitimate heir.",["Hold a public hearing",[0,1,-2]],["Pay the duke to go home",[-2,1,0]],["Give the goose a minor title",[1,-2,0]]]
    ]
  });
  make({
    id: 'the-boardroom', time: '25 min', kind: 'Hidden traitors', name: 'The Boardroom', color: '#3fd0e0', rounds: 6, start: 6, cornerCost: 2, costStat: 0, wild: true, wildGoal: 2,
    tagline: 'Six quarters to keep the company alive. Somebody at this table is actively rooting for bankruptcy.',
    stats: ['Cash', 'Reputation', 'Morale'], leader: 'CEO', roundWord: 'Quarter', loyal: 'Executive', traitor: 'Corporate raider', wild: 'Opportunist',
    loyalGoal: 'Keep the company in business for six quarters.', traitorGoal: 'Drive the company into the ground. Botch the work when you\u2019re put in charge of it.',
    wildGoal2: 'Company up, company down, who cares. Pad your expenses twice and you win no matter what.',
    rightLabel: 'Do it properly', cornerLabel: 'Cut every corner', skimLabel: 'Expense something nice',
    winLine: 'The company survives another year.', loseLine: 'The company is bankrupt.',
    crises: [
      ['The CFO accidentally bought 40,000 office chairs.', ['Open a furniture division', [-2, 1, 0]], ['Sell them at a painful loss', [-1, 0, -1]], ['Fire the CFO and deny everything', [1, -2, 0]]],
      ['The CEO wants a private jet.', ['Buy the jet', [-2, 0, 1]], ['Lease half a jet with a rival', [-1, -1, 0]], ['Say no and brace for the mood', [1, 0, -2]]],
      ['An intern published everyone\u2019s salary.', ['Raises for everybody', [-2, 0, 1]], ['Blame a software glitch', [0, -2, 0]], ['Promote the intern for transparency', [0, 1, -2]]],
      ['The customer chatbot has started insulting customers.', ['Shut it off and hire people', [-2, 1, 0]], ['Call it an edgy rebrand', [1, -2, 0]], ['Make employees answer chats on weekends', [0, 1, -2]]],
      ['Someone spent $80,000 on the company retreat.', ['Go anyway, it\u2019s paid for', [-1, 0, 1]], ['Cancel and eat the deposit', [-1, 0, -1]], ['Livestream it as marketing', [0, -2, 1]]],
      ['A competitor offers to buy the company.', ['Take the meeting', [1, -1, -1]], ['Refuse loudly in the press', [0, 1, -1]], ['Counter by offering to buy them', [-2, 1, 0]]],
      ['Employees want a four-day workweek.', ['Agree', [-2, 0, 1]], ['Offer free bagels instead', [0, 0, -2]], ['Five days, but one is \u201cfocus day\u201d', [0, -1, -1]]],
      ['Our best-selling product is being recalled. It occasionally makes goose noises.', ['Full recall', [-2, 1, 0]], ['Market the goose noises', [1, -2, 0]], ['Mandatory overtime to fix every unit', [0, 1, -2]]],
      ["The new office coffee machine has booked itself a vacation.",["Replace the machine",[-2,0,1]],["Introduce a bring-your-own-coffee policy",[1,0,-2]],["Make the malfunction a marketing campaign",[0,-1,1]]],
      ["The annual company awards have accidentally been sent to a competitor.",["Order replacement trophies",[-2,0,1]],["Invite the competitor to share the stage",[0,1,-2]],["Declare the mailroom employee a visionary",[1,-2,0]]]
    ]
  });
  make({
    id: 'the-colony', time: '25 min', kind: 'Hidden traitors', name: 'The Colony', color: '#ff7a45', rounds: 6, start: 6, cornerCost: 2, costStat: 2, wild: false, wildGoal: 99,
    tagline: 'Keep the colony breathing until rescue arrives. The alien agents have other plans.',
    stats: ['Oxygen', 'Food', 'Energy', 'Structure'], leader: 'Commander', roundWord: 'Sol', loyal: 'Colonist', traitor: 'Alien agent', wild: '',
    loyalGoal: 'Keep the colony alive until the rescue ship arrives.', traitorGoal: 'Make this place unlivable. Sabotage the work when you\u2019re sent to do it.', wildGoal2: '',
    rightLabel: 'Do the job right', cornerLabel: 'Sabotage it', skimLabel: '',
    winLine: 'The rescue ship is here. Everyone\u2019s breathing.', loseLine: 'The colony has gone dark.',
    crises: [
      ['A dust storm has wrecked the solar array.', ['Power oxygen and heating only', [0, -2, -1, 1]], ['Power the greenhouse and comms', [-2, 1, -1, 0]], ['Send a crew out to fix it mid-storm', [-1, 0, 1, -2]]],
      ['The greenhouse has a fungus. It is spreading. It is also delicious.', ['Burn the affected crops', [0, -2, 0, 0]], ['Eat it and hope', [-1, 1, 0, -1]], ['Seal the greenhouse for a week', [1, -2, -1, 0]]],
      ['A supply pod landed 40 kilometers away.', ['Send the rover now', [0, 2, -2, -1]], ['Wait for calm weather', [-1, -1, 0, 0]], ['Strip parts from the habitat to build a second rover', [0, 1, 0, -2]]],
      ['Something is knocking on the outside of airlock three.', ['Open it', [-2, 0, 0, 0]], ['Weld it shut', [0, 0, -1, -1]], ['Turn off the lights and wait', [0, 0, -2, 0]]],
      ['The water recycler is making a noise like a dying goose.', ['Shut it down for repairs', [-1, -1, 0, 1]], ['Keep running it and pray', [0, 0, 0, -2]], ['Reroute power to the backup', [0, 0, -2, 0]]],
      ['Morale is low. Someone suggests using the reactor to make popcorn.', ['Movie night, popcorn and all', [0, -1, -1, 0]], ['Absolutely not', [-1, 0, 0, -1]], ['Double shifts will cheer everyone up', [-1, -1, 1, 0]]],
      ['A crack is spreading across the main dome.', ['Patch it with everything we have', [0, 0, -1, 1]], ['Move everyone to the small dome', [-2, 0, 0, 0]], ['Paint over it', [0, 0, 0, -2]]],
      ['The rescue ship asks you to build a landing beacon.', ['Pull power from life support', [-2, 0, -1, 1]], ['Use the greenhouse lamps', [0, -2, 0, 1]], ['Build it by hand over two days', [0, -1, 0, -1]]],
      ["A maintenance robot has mistaken the greenhouse for its personal art studio.",["Reprogram the robot",[-1,0,1,-1]],["Recover the crops",[0,1,-2,0]],["Quarantine the greenhouse",[1,-2,-1,0]]],
      ["The habitat\u2019s automatic doors now respond only to compliments.",["Repair the sensors",[0,0,-2,1]],["Move essential work to one wing",[-2,0,0,1]],["Install manual doors on key rooms",[0,-1,-1,1]]]
    ]
  });
})();
