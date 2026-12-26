/* The Heist
 *
 * The crew cracked the vault. Now you split it. Talk it over, then everyone
 * secretly types the share they are taking. If the demands add up to more
 * than what's in the vault, nobody gets a dime. Five vaults, each with a
 * twist. Richest crook wins.
 */
(function () {
  'use strict';

  // Tune after playtesting: vault sizes are per player, twists run in this order.
  var VAULTS = [
    { per: 20, twist: 'plain', title: 'The warm-up job', rule: 'No tricks. Just don\u2019t get greedy.' },
    { per: 25, twist: 'humble', title: 'The honor system', rule: 'If the split works, the single smallest claimant gets a $15,000 bonus. Ties earn no bonus.' },
    { per: 30, twist: 'anon', title: 'The masked job', rule: 'The cash claims appear without names. You might still work out who took what by looking at the scores.' },
    { per: 15, twist: 'tight', title: 'Slim pickings', rule: 'Small vault. If the split works, everyone who took a share gets it doubled.' },
    { per: 50, twist: 'plain', title: 'The big one', rule: 'Biggest vault of the night. Last chance to catch up.' }
  ];
  function money(n) { return '$' + Number(n * 1000).toLocaleString('en-US'); }

  function openVault(ctx) {
    var p = ctx.pub, v = VAULTS[p.round]; p.round++;
    p.pot = v.per * ctx.players.length; p.twist = v.twist; p.title = v.title; p.rule = v.rule;
    p.phase = 'demand'; p.done = {}; p.reveal = null; ctx.secret.demands = {};
  }
  function crack(ctx) {
    var p = ctx.pub, d = ctx.secret.demands, ids = Object.keys(d), total = 0, bonus = null, gains = {};
    ids.forEach(function (id) { total += d[id]; });
    var ok = total <= p.pot;
    if (ok) {
      ids.forEach(function (id) { gains[id] = d[id] * (p.twist === 'tight' ? 2 : 1); });
      if (p.twist === 'humble') {
        var low = Math.min.apply(null, ids.map(function (id) { return d[id]; })), lows = ids.filter(function (id) { return d[id] === low; });
        if (lows.length === 1) { bonus = lows[0]; gains[bonus] += 15; }
      }
      ids.forEach(function (id) { p.bank[id] = (p.bank[id] || 0) + gains[id]; });
    }
    var list = ids.map(function (id) { return { id: p.twist === 'anon' ? null : id, n: d[id] }; }).sort(function (a, b) { return b.n - a.n; });
    p.reveal = { list: list, total: total, ok: ok, bonus: bonus, gains: ok ? gains : {} };
    p.phase = 'reveal'; ctx.sfx(ok ? 'good' : 'bad');
  }

  Party.registerGame({
    id: 'the-heist', time: '15 min', kind: 'Bluffing and greed',
    name: 'The Heist',
    color: '#ffd97a',
    tagline: "The vault is open. The plan is perfect. The only thing you forgot to account for was your friends.",
    minPlayers: 3,
    howTo: [
      "Read the vault total and this job's special rule. Negotiate aloud. You can make promises you have no intention of keeping.",
      "Choose your share of the cash on your phone and lock it in. Nobody sees your demand yet.",
      "If the group asks for more cash than the vault holds, everyone walks away empty-handed. If your total fits, each player gets what they asked for, plus any job bonuses.",
      "Play five jobs with different twists. Whoever has the largest stash at the end wins."
    ],

    setup: function (ctx) {
      var p = ctx.pub; p.round = 0; p.rounds = VAULTS.length; p.bank = {};
      ctx.players.forEach(function (x) { p.bank[x.id] = 0; });
      openVault(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, ids = Object.keys(p.bank);
      if (a.type === 'demand' && p.phase === 'demand' && ids.indexOf(pid) >= 0 && !p.done[pid]) {
        var n = Math.round(Number(a.n)); if (!(n >= 0 && n <= p.pot)) return;
        sec.demands[pid] = n; p.done[pid] = true;
        if (ids.every(function (id) { return p.done[id]; })) crack(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'demand' && ctx.isBoss(pid) && Object.keys(sec.demands).length) { crack(ctx); ctx.commit(); }
      else if (a.type === 'next' && p.phase === 'reveal' && ctx.isBoss(pid)) {
        if (p.round >= p.rounds) { p.phase = 'over'; ctx.awardRank(p.bank); ctx.sfx('win'); } else openVault(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub;
      if (p.phase === 'demand' && p.bank[pid] != null && !p.done[pid]) {
        var fair = p.pot / Object.keys(p.bank).length;
        return { type: 'demand', n: Math.max(0, Math.min(p.pot, Math.round(fair * (0.6 + Math.random() * 0.8)))) };
      }
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, ids = Object.keys(p.bank);
      if (p.phase === 'over') {
        return v.confetti() + '<div class="po-over won"><p class="eyebrow">The getaway</p><h1>Count it up.</h1>' + v.rank(p.bank, money) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var head = '<p class="eyebrow">Vault ' + p.round + ' of ' + p.rounds + ' \u00b7 ' + e(p.title) + '</p>';
      if (p.phase === 'demand') {
        var left = ids.filter(function (id) { return !p.done[id]; }).length;
        return head + '<div class="he-vault"><small>In the vault</small><b>' + money(p.pot) + '</b><span>' + ids.length + ' crooks. One pile.</span></div>' +
          '<p class="gm-rule">' + e(p.rule) + ' Go over the total and everyone leaves empty-handed.</p><div class="po-status">' + ids.map(function (id) {
            return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Share locked' : 'Scheming') + '</small></span>';
          }).join('') + '</div>' + (left && left < ids.length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Open it without ' + left + ' more</button></div>' : '');
      }
      var r = p.reveal;
      return head + '<h1 class="po-q ' + (r.ok ? 'right' : 'wrong') + '">' + (r.ok ? 'Clean getaway.' : 'Alarm tripped. Nobody gets paid.') + '</h1>' +
        '<p class="gm-rule">You asked for <b>' + money(r.total) + '</b> out of <b>' + money(p.pot) + '</b>.' +
        (r.bonus ? ' ' + e(v.player(r.bonus).name) + ' asked for the least and pockets the $15,000 bonus.' : '') + (r.ok && p.twist === 'tight' ? ' Every share doubled.' : '') + '</p>' +
        '<ul class="hl-picks">' + r.list.map(function (x) {
          return '<li class="' + (r.ok ? 'hit' : 'ouch') + '">' + (x.id ? v.chip(v.player(x.id)) : '<span class="chip"><b>?</b>Somebody</span>') + '<span>took ' + money(x.n) + '</span><b></b></li>';
        }).join('') + '</ul><p class="eyebrow">The take so far</p>' + v.rank(p.bank, money) +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final count' : 'Next vault') + '</button></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, L = v.local, mine = p.bank[me];
      if (p.phase === 'over') return '<h1>You made off with ' + money(mine || 0) + '.</h1>' + v.rank(p.bank, money) + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (mine == null) return '<h1>You joined during a heist. You’ll play in the next game.</h1>' + v.fact();
      var bank = '<p class="muted">Your stash: <b>' + money(mine) + '</b></p>';
      if (p.phase === 'demand') {
        if (p.done[me]) return '<h1>Share locked.</h1><p class="muted">Keep a straight face.</p>' + bank + v.fact();
        if (L.round !== p.round) { L.round = p.round; L.n = Math.floor(p.pot / Object.keys(p.bank).length); }
        return '<p class="eyebrow">' + e(p.title) + '</p><h1>' + money(p.pot) + ' in the vault. How much are you taking?</h1><p class="muted">' + e(p.rule) + '</p>' +
          '<div class="di-slide"><div class="he-amt" id="he-amt"></div><label for="he-range" class="sr">Your share</label>' +
          '<input type="range" id="he-range" min="0" max="' + p.pot + '" step="1" data-input="amt"><div class="di-ends"><span>$0</span><span>All of it</span></div></div>' +
          '<button class="primary" data-local="lock">Lock in my share</button>' + bank;
      }
      var r = p.reveal, g = r.gains[me];
      return '<h1>' + (r.ok ? 'You got ' + money(g || 0) + '.' : 'The alarm tripped. This job paid $0.') + '</h1>' + bank +
        (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final count' : 'Next vault') + '</button>' : '') + v.fact();
    },
    mount: function (root, v) {
      var el = root.querySelector('#he-range');
      if (el && v.local.n != null) { el.value = v.local.n; root.querySelector('#he-amt').textContent = money(v.local.n); }
    },
    onLocal: function (v, name, arg) {
      if (name === 'amt') { v.local.n = Number(arg); var el = document.getElementById('he-amt'); if (el) el.textContent = money(v.local.n); }
      else if (name === 'lock') return { type: 'demand', n: v.local.n };
    }
  });
})();
