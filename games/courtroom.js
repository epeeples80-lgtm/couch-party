/* Courtroom
 *
 * A ridiculous case. One of you is the Defendant. Two of you are lawyers,
 * one is the Judge, the rest are witnesses and jurors. Everyone gets private
 * notes on their phone. The Judge runs the trial from their phone, lawyers
 * can shout OBJECTION, and the bench votes on a verdict. Then everyone votes
 * for the best performance. People only.
 *
 * Add your own cases to CASES. Keep them silly and made up.
 */
(function () {
  'use strict';

  var STAGES = [
    { id: 'brief', title: 'Read your notes', line: 'Everyone check your phone. You have a role and a secret. Stay in character.' },
    { id: 'opening', title: 'Opening arguments', line: 'Prosecution first, then the defense. Thirty seconds each. Be dramatic.' },
    { id: 'witness', title: 'Witnesses', line: 'Judge, call any witnesses or the defendant. Let both lawyers question them.' },
    { id: 'closing', title: 'Closing arguments', line: 'Last word from each lawyer. Defense goes last.' }
  ];
  var CASES = [
    { title: 'The People vs. Grandma', charge: 'For three straight Christmases the defendant passed off store-bought cookies as homemade, and accepted every compliment.',
      evidence: ['A grocery receipt dated December 23rd.', 'An eyewitness who says the oven was never turned on.', 'A photo of the defendant carrying a bakery box.', 'Conflicting testimony from the family dog sitter.'],
      defendant: 'You did it. But the first batch burned, the smoke alarm went off, and you panicked. You regret nothing.',
      prosecutor: 'You found crumbs from a brand you recognize in the defendant\u2019s car. You can\u2019t prove whose crumbs they are.',
      defense: 'Your client really did bake the cookies the year before the alleged incidents. Insist that their reputation speaks for itself.',
      witnesses: ['You were at the grocery store that afternoon and saw something suspicious. You are also hiding that you ate six cookies before dinner.', 'You were the dog sitter. You saw a bakery box, but you owe the defendant twenty dollars and would rather not upset them.'] },
    { title: 'The Case of the Missing Remote', charge: 'The defendant hid the television remote during the fourth quarter and then helped everyone look for it.',
      evidence: ['The remote was found inside a bag of chips.', 'The defendant\u2019s team was losing at the time.', 'A couch cushion was found suspiciously fluffed.', 'A text that reads: \u201cthey\u2019ll never find it.\u201d'],
      defendant: 'You did hide it, but only because someone kept flipping to a cooking show. You consider yourself a hero.',
      prosecutor: 'You have a witness who heard the chip bag rustle right before the remote vanished.', defense: 'The text was about a birthday present. Probably. Go with it.',
      witnesses: ['You sat next to the defendant. You saw their hand go into the chip bag and come out empty. You also wanted the cooking show.', 'You found the remote. You have told the story four different ways tonight and you can\u2019t remember which one was true.'] },
    { title: 'The Monopoly Affair', charge: 'The defendant, serving as banker, became mysteriously wealthy during a family game of Monopoly.',
      evidence: ['An orange $500 bill found in the defendant\u2019s sock.', 'The bank came up $2,000 short.', 'The defendant bought Boardwalk on turn three.', 'The game ended when the board was flipped.'],
      defendant: 'You took a small loan from the bank. You were going to pay it back. Everyone does it.', prosecutor: 'The defendant has been banker in every game since 2015 and has won every one.',
      defense: 'Nobody actually read the rules. Argue that banker loans might be legal.',
      witnesses: ['You saw the defendant making change for themselves a lot. You also stole a hotel when nobody was looking.', 'You flipped the board. You would like the court to focus on anything else.'] },
    { title: 'Unauthorized Use of the Good Towels', charge: 'The defendant knowingly used the decorative guest towels, which are not for using, to dry their actual hands.',
      evidence: ['One towel found damp and slightly crooked.', 'A faint smell of barbecue sauce.', 'The regular towel was hanging right there.', 'A guest reports hearing \u201ceh, it\u2019s fine\u201d from the bathroom.'],
      defendant: 'You used the towel. You did not know there were two kinds of towel. You still don\u2019t really believe it.', prosecutor: 'The towels have been untouched since 2011. There is a framed sign.',
      defense: 'There is no sign. The prosecutor made up the sign. Demand to see the sign.',
      witnesses: ['You were next in the bathroom. The towel was damp. You then used it too and you are terrified.', 'You bought the towels. You have opinions about how this family treats nice things.'] },
    { title: 'The Squirrel Conspiracy', charge: 'The defendant trained neighborhood squirrels to steal tomatoes from the garden next door.',
      evidence: ['A squirrel seen carrying a tomato toward the defendant\u2019s porch.', 'A tiny whistle found in the defendant\u2019s pocket.', 'Twelve pounds of peanuts bought in one month.', 'The defendant\u2019s tomato sandwich habit.'],
      defendant: 'You feed the squirrels. You did not train them. They did this on their own and frankly you\u2019re proud.', prosecutor: 'A neighbor heard the defendant say \u201cgood boy\u201d to a squirrel.',
      defense: 'The whistle is for a dog. Your client does not own a dog. Work around that.',
      witnesses: ['You live across the street. You saw squirrels line up on the fence like they were waiting for orders.', 'You are the garden\u2019s owner. You have lost nineteen tomatoes and you named every one.'] },
    { title: 'The Barbecue Impostor', charge: 'The defendant posed as a barbecue expert at the church cook-off and judged the brisket with total confidence.',
      evidence: ['The defendant called a rib a \u201cmeat handle.\u201d', 'A judging sheet that just says \u201cgood\u201d eleven times.', 'The defendant\u2019s apron still had the price tag on it.', 'A blue ribbon awarded to a store-bought potato salad.'],
      defendant: 'You have never smoked a brisket in your life. You just wanted free barbecue. It was worth it.', prosecutor: 'The real judge was stuck in traffic. The defendant took his name tag.',
      defense: 'Your client has eaten a great deal of barbecue. Argue that this is expertise.',
      witnesses: ['You won the blue ribbon with store-bought potato salad and you would like this trial to end quickly.', 'You spent fourteen hours on a brisket and got a \u201cgood.\u201d You want justice.'] },
    {"title":"The Great Leftover Heist","charge":"The defendant ate the one container labeled DO NOT TOUCH and then put the empty container back in the refrigerator.","evidence":["A container with the label peeled halfway off.","A photograph of the defendant holding a suspiciously familiar fork.","A receipt for replacement takeout, purchased after midnight.","A family group chat asking who finished the leftovers."],"defendant":"You ate them. The label was in all caps, which you interpreted as a challenge. You did replace the food, technically.","prosecutor":"Your leftovers were missing, but the replacement meal was much better. Try not to mention that.","defense":"Argue that an empty container in the refrigerator is a sincere invitation to start fresh.","witnesses":["You saw the defendant open the refrigerator. You were also eating someone else\u2019s dessert at the time.","The replacement food was yours. You are now on the wrong side of two separate leftover disputes."]},
    {"title":"The Unauthorized Family Photographer","charge":"The defendant knowingly posted the only family photo in which everybody else had their eyes closed.","evidence":["Forty-seven nearly identical photos.","A zoomed-in image showing the defendant smiling perfectly.","A message from a cousin that reads PLEASE DELETE THAT.","The defendant\u2019s claim that the lighting was excellent."],"defendant":"You selected the photo because it was the only one where you looked good. You thought the others looked spontaneous.","prosecutor":"You were mid-sneeze. You have been saving screenshots for the trial.","defense":"Focus on the artistic merits of spontaneity. Never admit that the previous photo was better.","witnesses":["You took the photo and told everyone to hold still. Nobody did.","You commented \u201cbeautiful family\u201d before looking closely. You stand by your comment."]},
    {"title":"The People vs. The Neighborhood DJ","charge":"The defendant is accused of playing the same song eleven times at the neighborhood block party, despite repeated complaints.","evidence":["An eleven-song playlist with the same title on every line.","A photo of the defendant wearing headphones and smiling.","A handwritten request marked PLAY IT AGAIN.","A disconnected speaker cable found under the table."],"defendant":"You\u2019re innocent. You were wearing headphones because the speakers stopped working. Someone else was playing music from a phone under the table.","prosecutor":"You counted eleven repetitions. You did not actually see who changed the music. Someone owes this neighborhood an apology.","defense":"Your client was troubleshooting a dead speaker. Ask the witnesses who was standing near the table with a phone.","witnesses":["You wrote PLAY IT AGAIN as a joke. Somebody took you seriously, and you are not prepared to confess.","You were playing the song from your phone to keep the party going. You thought everybody liked it. Try to sound helpful."]},
    {"title":"The Case of the Borrowed Lawn Chair","charge":"The defendant allegedly stole a neighbor\u2019s favorite lawn chair and displayed it proudly at their own cookout.","evidence":["Two almost identical folding chairs.","A faded name tag with part of the lettering missing.","A photo of the chair in the defendant\u2019s yard.","A yard-sale receipt with the word CHAIR written on it."],"defendant":"You bought the chair at a yard sale. It has a broken cup holder and you have emotionally committed to repairing it.","prosecutor":"The neighbor insists it is their chair because it has a broken cup holder. You have not checked their garage.","defense":"You have a receipt. Demand a proper cup-holder comparison before anyone calls your client a thief.","witnesses":["You sold the chair at the yard sale. You cannot remember whether it came from your garage or your partner\u2019s truck.","The neighbor loaned their chair to you last week. It is still in your garage, and you really should return it."]},
    {"title":"The Great Group Chat Incident","charge":"The defendant allegedly sent a picture of a shopping list to the entire neighborhood group chat, then blamed autocorrect.","evidence":["A screenshot of the offending message: EGGS, SOAP, DON'T FORGET TOMATOES.","A phone left unattended at a cookout.","Six replies debating which tomatoes to buy.","A very passionate follow-up message about eggs."],"defendant":"You typed the list in the group chat by mistake. You swear someone else hit Send. You did write the follow-up about eggs.","prosecutor":"The message came from the defendant\u2019s account. You have already printed the screenshot and practiced your opening argument.","defense":"Typing and sending are different things. Establish who had access to the phone before the message was sent.","witnesses":["You borrowed the defendant\u2019s phone to check the time. You may have touched the screen, but you were holding a plate of ribs.","You accidentally replied to the message and started the tomato debate. You would like the defendant to take the blame for all of it."]}
  ];

  function assign(ctx) {
    var p = ctx.pub, sec = ctx.secret, ids = ctx.shuffle(p.order), c = sec.deck.pop(), n = ids.length;
    // rotate the defendant so everyone gets a turn in the hot seat
    var d = p.order[(p.caseNo) % p.order.length]; ids = [d].concat(ids.filter(function (x) { return x !== d; }));
    p.caseNo++;
    p.roles = {}; p.roles[ids[0]] = 'Defendant'; p.roles[ids[1]] = 'Prosecutor'; p.roles[ids[2]] = 'Defense'; p.roles[ids[3]] = 'Judge';
    var w = 0;
    ids.slice(4).forEach(function (id) { if (w < 2 && (n >= 6 || w < 1)) { p.roles[id] = 'Witness'; w++; } else p.roles[id] = 'Juror'; });
    p.judge = ids[3]; p.defendant = ids[0];
    p.title = c.title; p.charge = c.charge; p.evidence = c.evidence; p.shown = 0; p.stage = 0; p.phase = 'trial';
    p.shout = null; p.done = {}; p.verdict = null; p.awards = null; sec.votes = {}; sec.best = {};
    var wi = 0;
    ids.forEach(function (id) {
      var r = p.roles[id], note = r === 'Defendant' ? c.defendant : r === 'Prosecutor' ? c.prosecutor : r === 'Defense' ? c.defense :
        r === 'Witness' ? c.witnesses[wi++ % 2] : r === 'Judge' ? 'You run this trial. Keep it moving, rule on objections however you like, and call the vote when you\u2019ve heard enough.' : 'Watch closely. You vote on the verdict. You may be bribed with snacks.';
      ctx.priv[id] = { role: r, note: note };
    });
    // the bench: everyone who isn't the defendant or a lawyer votes on the verdict
    p.bench = ids.filter(function (id) { return ['Defendant', 'Prosecutor', 'Defense'].indexOf(p.roles[id]) < 0; });
  }
  function verdict(ctx) {
    var p = ctx.pub, sec = ctx.secret, g = 0, n = 0;
    Object.keys(sec.votes).forEach(function (id) { if (sec.votes[id]) g++; else n++; });
    var guilty = g > n; p.verdict = { guilty: guilty, g: g, n: n }; p.phase = 'best'; p.done = {};
    Object.keys(p.roles).forEach(function (id) {
      var r = p.roles[id];
      if ((r === 'Prosecutor' && guilty) || ((r === 'Defense' || r === 'Defendant') && !guilty)) p.scores[id] = (p.scores[id] || 0) + 2;
      if (r === 'Judge') p.scores[id] = (p.scores[id] || 0) + 1;
    });
    ctx.sfx(guilty ? 'bad' : 'good');
  }
  function awards(ctx) {
    var p = ctx.pub, sec = ctx.secret, count = {}, top = 0, best = [];
    Object.keys(sec.best).forEach(function (id) { count[sec.best[id]] = (count[sec.best[id]] || 0) + 1; });
    Object.keys(count).forEach(function (id) { if (count[id] > top) { top = count[id]; best = [id]; } else if (count[id] === top) best.push(id); });
    best.forEach(function (id) { p.scores[id] = (p.scores[id] || 0) + 2; });
    p.awards = { best: best, count: count }; p.phase = 'result'; ctx.sfx('win');
  }

  Party.registerGame({
    id: 'courtroom', time: '15 min a case', kind: 'Improv', name: 'Courtroom', color: '#e0a15e', noBots: true, minPlayers: 4,
    tagline: "A ridiculous crime. Questionable evidence. The finest legal minds this living room has ever produced.",
    options: [{ id: 'cases', label: 'Cases', def: '2', choices: [{ v: '1', label: '1' }, { v: '2', label: '2' }, { v: '3', label: '3' }] }],
    howTo: [
      "Read your secret role and case notes. Four players are the Defendant, Prosecutor, Defense lawyer and Judge. Extra players are witnesses or jurors.",
      "The Judge runs the trial. Make opening arguments, question witnesses, reveal evidence and make closing arguments. Improvise using your secret notes.",
      "Lawyers can object; the Judge rules. If there are no separate witnesses, question the defendant.",
      "The Judge, witnesses and jurors vote guilty or not guilty. A tie means not guilty. The winning lawyer and any acquitted Defendant earn 2 points; the Judge earns 1.",
      "Everyone votes for their favorite performer (not themselves). Each top-voted performer earns 2 points."
    ],
    setup: function (ctx) {
      var p = ctx.pub;
      p.order = ctx.players.map(function (x) { return x.id; }); p.cases = Math.min(Number(ctx.opts.cases) || 2, CASES.length);
      p.caseNo = 0; p.scores = {}; p.order.forEach(function (id) { p.scores[id] = 0; });
      ctx.secret.deck = ctx.shuffle(CASES);
      assign(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, role = p.roles && p.roles[pid], chair = pid === p.judge || ctx.isBoss(pid);
      if (a.type === 'step' && p.phase === 'trial' && chair) {
        if (p.stage < STAGES.length - 1) p.stage++; else { p.phase = 'verdict'; p.done = {}; }
        p.shout = null; ctx.sfx('reveal'); ctx.commit();
      } else if (a.type === 'evidence' && p.phase === 'trial' && chair && p.shown < p.evidence.length) { p.shown++; p.shout = null; ctx.sfx('reveal'); ctx.commit(); }
      else if (a.type === 'object' && p.phase === 'trial' && (role === 'Prosecutor' || role === 'Defense')) { p.shout = { by: pid, text: 'OBJECTION!', n: ctx.now }; ctx.sfx('bad'); ctx.commit(); }
      else if (a.type === 'rule' && p.phase === 'trial' && pid === p.judge && p.shout) { p.shout = { by: pid, text: a.ok ? 'SUSTAINED.' : 'OVERRULED.', n: ctx.now }; ctx.sfx(a.ok ? 'good' : 'tick'); ctx.commit(); }
      else if (a.type === 'verdict' && p.phase === 'verdict' && p.bench.indexOf(pid) >= 0 && !p.done[pid]) {
        sec.votes[pid] = !!a.guilty; p.done[pid] = true;
        if (p.bench.every(function (id) { return p.done[id]; })) verdict(ctx);
        ctx.commit();
      } else if (a.type === 'best' && p.phase === 'best' && p.order.indexOf(pid) >= 0 && !p.done[pid] && p.order.indexOf(a.who) >= 0 && a.who !== pid) {
        sec.best[pid] = a.who; p.done[pid] = true;
        if (p.order.every(function (id) { return p.done[id]; })) awards(ctx);
        ctx.commit();
      } else if (a.type === 'force' && ctx.isBoss(pid)) {
        if (p.phase === 'verdict' && Object.keys(sec.votes).length) { verdict(ctx); ctx.commit(); }
        else if (p.phase === 'best' && Object.keys(sec.best).length) { awards(ctx); ctx.commit(); }
      } else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.caseNo >= p.cases) { p.phase = 'over'; ctx.awardRank(p.scores); } else assign(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      if (p.phase === 'over') {
        return v.confetti() + '<div class="po-over won"><p class="eyebrow">Court is adjourned</p><h1>The court rests. Nobody rests easy.</h1>' + v.rank(p.scores, function (n) { return n + ' pts'; }) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>New docket</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var cast = '<div class="ct-cast">' + p.order.map(function (id) { return '<span>' + v.chip(v.player(id)) + '<small>' + p.roles[id] + '</small></span>'; }).join('') + '</div>';
      var head = '<p class="eyebrow">Case ' + p.caseNo + ' of ' + p.cases + '</p><h1 class="ct-title">' + e(p.title) + '</h1><p class="ct-charge">' + e(p.charge) + '</p>';
      if (p.phase === 'trial') {
        var st = STAGES[p.stage];
        return head + (p.shout ? '<div class="ct-shout" data-n="' + p.shout.n + '"><b>' + p.shout.text + '</b><span>' + e(v.player(p.shout.by).name) + '</span></div>' : '') +
          '<div class="ct-stage"><small>Now</small><b>' + st.title + '</b><span>' + st.line + '</span></div>' +
          (p.shown ? '<ol class="ct-ev">' + p.evidence.slice(0, p.shown).map(function (x, i) { return '<li' + (i === p.shown - 1 ? ' class="fresh"' : '') + '><b>Exhibit ' + 'ABCD'[i] + '</b>' + e(x) + '</li>'; }).join('') + '</ol>' : '') + cast;
      }
      if (p.phase === 'verdict') return head + '<h1 class="po-q">The bench is voting.</h1><div class="po-status">' + p.bench.map(function (id) {
        return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Voted' : 'Deliberating') + '</small></span>';
      }).join('') + '</div><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      var vd = '<div class="ct-verdict ' + (p.verdict.guilty ? 'g' : 'n') + '"><b>' + (p.verdict.guilty ? 'GUILTY' : 'NOT GUILTY') + '</b><span>' + p.verdict.g + ' guilty, ' + p.verdict.n + ' not guilty</span></div>';
      if (p.phase === 'best') return head + vd + '<p class="gm-rule">Now vote on your phone: who gave the best performance?</p><div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Count the votes now</button></div>';
      return head + vd + '<p class="gm-rule">Best performance: <b class="t">' + p.awards.best.map(function (id) { return e(v.player(id).name) + ' as the ' + p.roles[id]; }).join(', ') + '</b></p>' +
        v.rank(p.scores, function (n) { return n + ' pts'; }) + '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.caseNo >= p.cases ? 'Final scores' : 'Next case') + '</button></div>';
    },
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, pr = v.priv;
      if (p.phase === 'over') return '<h1>Court is adjourned.</h1>' + v.rank(p.scores) + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>New docket</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.order.indexOf(me) < 0) return '<h1>You\u2019re in the gallery.</h1><p class="muted">You\u2019ll get a role in the next game.</p>';
      if (!pr) return '<h1>Finding your case file…</h1>';
      var card = '<div class="ct-card"><small>You are the</small><b>' + pr.role + '</b><span>' + e(pr.note) + '</span></div>';
      if (p.phase === 'trial') {
        var out = card, last = p.stage === STAGES.length - 1;
        if (pr.role === 'Prosecutor' || pr.role === 'Defense') out += '<button class="ct-obj" data-act=\'{"type":"object"}\'>OBJECTION!</button>';
        if (me === p.judge) {
          out += '<p class="eyebrow">Judge\u2019s bench: ' + STAGES[p.stage].title + '</p>';
          if (p.shout && p.shout.text === 'OBJECTION!') out += '<div class="row"><button class="ghost grow" data-act=\'{"type":"rule","ok":true}\'>Sustained</button><button class="ghost grow" data-act=\'{"type":"rule","ok":false}\'>Overruled</button></div>';
          if (p.shown < p.evidence.length) out += '<button class="ghost" data-act=\'{"type":"evidence"}\'>Reveal Exhibit ' + 'ABCD'[p.shown] + '</button>';
          out += '<button class="primary" data-act=\'{"type":"step"}\'>' + (last ? 'Call the vote' : 'Move to ' + STAGES[p.stage + 1].title.toLowerCase()) + '</button>';
        }
        return out;
      }
      if (p.phase === 'verdict') {
        if (p.bench.indexOf(me) < 0) return '<h1>The bench is voting.</h1><p class="muted">Look innocent. Or smug.</p>' + card;
        if (p.done[me]) return '<h1>Vote cast.</h1>';
        return '<h1>Your verdict?</h1><button class="hl-btn lo" data-act=\'{"type":"verdict","guilty":true}\'>Guilty</button><button class="hl-btn hi" data-act=\'{"type":"verdict","guilty":false}\'>Not guilty</button>';
      }
      if (p.phase === 'best') {
        if (p.done[me]) return '<h1>Thanks.</h1>';
        return '<h1>Best performance?</h1><div class="stack">' + p.order.filter(function (id) { return id !== me; }).map(function (id) {
          return '<button class="im-vote" data-act=\'' + e(JSON.stringify({ type: 'best', who: id })) + '\'>' + v.chip(v.player(id)) + '<small class="muted">&nbsp;' + p.roles[id] + '</small></button>';
        }).join('') + '</div>';
      }
      return '<h1>' + (p.verdict.guilty ? 'Guilty.' : 'Not guilty.') + '</h1><p class="muted">Your score: <b>' + (p.scores[me] || 0) + '</b></p>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.caseNo >= p.cases ? 'Final scores' : 'Next case') + '</button>' : '');
    }
  });
})();
