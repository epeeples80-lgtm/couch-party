/* Sabotage Night
 *
 * The team is cracking safes for a shared prize. Each round there is a code.
 * Every player is shown two digits of it, and every digit is shown to two
 * players. One Operator has to type the whole code from what people tell
 * them. A saboteur or two will lie. After each round the TV shows which
 * digits were wrong, never who lied. Two investigation tokens let the team
 * check what one person was really shown. People only.
 */
(function () {
  'use strict';

  var ROUNDS = 5, PER_DIGIT = 100, TARGET = 0.7, TOKENS = 2;   // tune after playtesting
  function money(n) { return '$' + Number(n).toLocaleString('en-US'); }

  function deal(ctx) {
    var p = ctx.pub, sec = ctx.secret, n = p.order.length, L = p.len;
    p.round++; p.operator = p.order[(p.round - 1) % n]; p.phase = 'crack'; p.result = null;
    sec.code = []; for (var i = 0; i < L; i++) sec.code.push(Math.floor(Math.random() * 10));
    var seats = ctx.shuffle(p.order);
    sec.hints = {};
    seats.forEach(function (id, i) { sec.hints[id] = [i % L, (i + 1) % L].map(function (pos) { return { pos: pos, d: sec.code[pos] }; }); });
    p.order.forEach(function (id) {
      ctx.priv[id] = { sab: sec.sabs.indexOf(id) >= 0, mates: sec.sabs.filter(function (x) { return x !== id; }), hints: sec.hints[id] };
    });
  }

  Party.registerGame({
    id: 'sabotage-night', time: '20 min', kind: 'Hidden saboteur', name: 'Sabotage Night', color: '#ff4d6d', noBots: true, minPlayers: 4,
    tagline: "The whole crew knows part of the code. Someone is getting paid to make sure you never figure it out.",
    howTo: [
      "Each safe has a secret code. Your phone shows two real digits and their positions. Each position has multiple holders.",
      "Tell the Operator your digits, or lie if you're a Saboteur. The Operator enters the complete code, including their own clues.",
      "Every correct digit earns $100. After a reveal, spend an investigation to check one person's actual clues; there are only two for the entire game.",
      "Reach the prize target in five rounds to win as loyal players. Finally accuse a Saboteur for bonus points. Saboteurs win if the target is missed."
    ],
    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, n = ctx.players.length;
      p.order = ctx.shuffle(ctx.players.map(function (x) { return x.id; }));
      p.len = Math.min(6, n); p.round = 0; p.rounds = ROUNDS; p.pot = 0; p.tokens = TOKENS; p.done = {};
      p.target = Math.round(p.len * PER_DIGIT * ROUNDS * TARGET / 100) * 100; p.final = null;
      sec.sabs = ctx.shuffle(p.order).slice(0, n >= 7 ? 2 : 1); sec.accuse = {};
      deal(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'enter' && p.phase === 'crack' && pid === p.operator) {
        var s = String(a.code || '').replace(/\D/g, ''); if (s.length !== p.len) return;
        var right = sec.code.map(function (d, i) { return Number(s[i]) === d; }), gain = right.filter(Boolean).length * PER_DIGIT;
        p.pot += gain; p.result = { code: sec.code, entry: s, right: right, gain: gain, probe: null }; p.phase = 'result';
        ctx.sfx(gain === p.len * PER_DIGIT ? 'good' : 'bad'); ctx.commit();
      } else if (a.type === 'probe' && p.phase === 'result' && (pid === p.operator || ctx.isBoss(pid)) && p.tokens > 0 && !p.result.probe && p.order.indexOf(a.who) >= 0) {
        p.tokens--; p.result.probe = { who: a.who, saw: sec.hints[a.who] }; ctx.sfx('reveal'); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'result' && (pid === p.operator || ctx.isBoss(pid))) {
        if (p.round >= p.rounds) { p.phase = 'accuse'; p.done = {}; } else deal(ctx);
        ctx.commit();
      } else if (a.type === 'accuse' && p.phase === 'accuse' && p.order.indexOf(pid) >= 0 && !p.done[pid] && p.order.indexOf(a.who) >= 0 && a.who !== pid) {
        sec.accuse[pid] = a.who; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) this.finish(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'accuse' && ctx.isBoss(pid)) { this.finish(ctx); ctx.commit(); }
      else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    finish: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, won = p.pot >= p.target, count = {};
      Object.keys(sec.accuse).forEach(function (id) { count[sec.accuse[id]] = (count[sec.accuse[id]] || 0) + 1; });
      p.order.forEach(function (id) {
        var sab = sec.sabs.indexOf(id) >= 0;
        if (sab) { if (!won) ctx.award(id, 3); }
        else { if (won) ctx.award(id, 2); if (sec.sabs.indexOf(sec.accuse[id]) >= 0) ctx.award(id, 1); }
      });
      p.final = { won: won, sabs: sec.sabs, count: count }; p.phase = 'over'; ctx.sfx(won ? 'win' : 'bad');
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, op = v.player(p.operator);
      var pot = '<div class="sn-pot"><div><small>Prize pot</small><b>' + money(p.pot) + '</b></div><div><small>Target</small><b>' + money(p.target) + '</b></div><div><small>Investigations left</small><b>' + p.tokens + '</b></div></div>';
      if (p.phase === 'over') {
        var f = p.final;
        return (f.won ? v.confetti() : '') + pot + '<div class="po-over ' + (f.won ? 'won' : 'lost') + '"><h1>' + (f.won ? 'The team takes the prize.' : 'The saboteurs win.') + '</h1>' +
          '<p class="po-sub">The saboteur' + (f.sabs.length > 1 ? 's were ' : ' was ') + f.sabs.map(function (id) { return e(v.player(id).name); }).join(' and ') + '.</p><ul class="hl-picks">' + p.order.map(function (id) {
            return '<li class="' + (f.sabs.indexOf(id) >= 0 ? 'ouch' : 'miss') + '">' + v.chip(v.player(id)) + '<span>' + (f.count[id] || 0) + ' accusation' + ((f.count[id] || 0) === 1 ? '' : 's') + '</span><b></b></li>';
          }).join('') + '</ul><div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'accuse') return pot + '<h1 class="po-q">Who was feeding false digits?</h1><p class="gm-rule">Vote on your phone.</p><div class="po-status">' + p.order.map(function (id) {
        return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Voted' : 'Deciding') + '</small></span>';
      }).join('') + '</div><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var head = '<p class="eyebrow">Safe ' + p.round + ' of ' + p.rounds + ' \u00b7 Operator: ' + e(op.name) + '</p>' + pot;
      if (p.phase === 'crack') {
        var blanks = ''; for (var i = 0; i < p.len; i++) blanks += '<b>?</b>';
        return head + '<div class="sn-code">' + blanks + '</div><h1 class="po-q"><span style="color:' + e(op.color) + '">' + e(op.name) + '</span> is on the keypad. Everybody tell them your digits.</h1>' +
          '<p class="gm-rule">Every digit appears on multiple phones. Compare reports; a disagreement means at least one report is wrong.</p>';
      }
      var r = p.result;
      return head + '<div class="sn-code">' + r.code.map(function (d, i) { return '<b class="' + (r.right[i] ? 'ok' : 'bad') + '">' + d + (r.right[i] ? '' : '<small>typed ' + e(r.entry[i]) + '</small>') + '</b>'; }).join('') + '</div>' +
        '<h1 class="po-q ' + (r.gain === p.len * PER_DIGIT ? 'right' : 'wrong') + '">' + (r.gain === p.len * PER_DIGIT ? 'Cracked it. ' : r.right.filter(function (x) { return !x; }).length + ' wrong. ') + '+' + money(r.gain) + '</h1>' +
        (r.probe ? '<p class="cn-probe clean">Investigation: ' + e(v.player(r.probe.who).name) + ' was really shown ' + r.probe.saw.map(function (h) { return 'digit ' + (h.pos + 1) + ' = ' + h.d; }).join(' and ') + '.</p>' : '') +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Time to accuse' : 'Next safe') + '</button>' +
        (p.tokens && !r.probe ? '<span class="muted">' + e(op.name) + ' can spend an investigation to see what one person was really shown.</span>' : '') + '</div>';
    },
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, pr = v.priv;
      if (p.phase === 'over') return '<h1>' + (p.final.won ? 'The team won.' : 'The saboteurs won.') + '</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in next game.</h1>' + v.fact();
      if (!pr) return '<h1>Getting your digits…</h1>';
      var side = '<details class="cn-role ' + (pr.sab ? 'traitor' : 'loyal') + '"><summary>Your secret side (tap to peek)</summary><b>' + (pr.sab ? 'Saboteur' : 'Team player') + '</b><span>' +
        (pr.sab ? 'Keep the pot under the target. Lie about your digits, but not so often that you get caught.' + (pr.mates.length ? ' With you: ' + pr.mates.map(function (id) { return e(v.player(id).name); }).join(', ') + '.' : '') : 'Tell the truth and work out who isn\u2019t.') + '</span></details>';
      if (p.phase === 'accuse') {
        if (p.done[me]) return '<h1>Accusation locked. Wait for the reveal.</h1>';
        return '<h1>Who was the saboteur?</h1><div class="stack">' + p.order.filter(function (id) { return id !== me; }).map(function (id) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'accuse', who: id })) + '\'>' + v.chip(v.player(id)) + '</button>';
        }).join('') + '</div>';
      }
      var mine = '<div class="sn-hints">' + pr.hints.map(function (h) { return '<div><small>Digit ' + (h.pos + 1) + '</small><b>' + h.d + '</b></div>'; }).join('') + '</div>';
      if (p.phase === 'crack') {
        if (me !== p.operator) return '<p class="eyebrow">What you were shown</p>' + mine + '<p class="muted">Tell ' + e(v.player(p.operator).name) + ' your digits out loud.</p>' + side;
        return '<h1>You\u2019re the Operator.</h1><p class="eyebrow">What you were shown</p>' + mine + '<form class="stack" data-local="enter"><label for="sn-code">Type all ' + p.len + ' digits, in order</label>' +
          '<input id="sn-code" name="code" inputmode="numeric" maxlength="' + p.len + '" autocomplete="off" placeholder="' + '\u2022'.repeat(p.len) + '" required><button class="primary">Try the code</button></form>' + side;
      }
      var out = '<h1>+' + money(p.result.gain) + ' to the pot.</h1>';
      if (me === p.operator || v.isBoss) {
        if (p.tokens && !p.result.probe) out += '<details class="sn-probe"><summary>Spend an investigation (' + p.tokens + ' left)</summary><div class="stack">' + p.order.map(function (id) {
          return '<button class="ghost" data-act=\'' + e(JSON.stringify({ type: 'probe', who: id })) + '\'>Check ' + e(v.player(id).name) + '</button>';
        }).join('') + '</div></details>';
        out += '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Time to accuse' : 'Next safe') + '</button>';
      }
      return out + side;
    },
    onLocal: function (v, name, arg, form) { if (name === 'enter' && form) return { type: 'enter', code: form.code }; }
  });
})();
