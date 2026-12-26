/* Higher or Lower
 *
 * A number question and a made-up estimate. Everyone privately calls it
 * higher or lower, and can go Bold to double the stakes. The last round is
 * closest-guess-wins. Every answer here is either plain arithmetic or a
 * standard reference fact. Add more in QUESTIONS.
 */
(function () {
  'use strict';

  // [question, answer, unit, note, kind]  kind 'year' keeps estimates as years
  // References for the added general-knowledge questions:
  // https://eol.jsc.nasa.gov/Tools/orbitTutorial.htm
  // https://www.nps.gov/linc/learn/historyculture/exterior-features.htm
  // https://www.nps.gov/inde/planyourvisit/upload/Liberty-Bell-info-sheet.pdf
  // https://facts.usps.com/1963-zip-code-introduced/
  // https://science.nasa.gov/moon/top-moon-questions/
  // https://www.usmint.gov/semiquincentennial-proof-set-2026-26RG.html
  var QUESTIONS = [
    ['How many minutes are in one week?', 10080, 'minutes', '60 minutes, 24 hours, 7 days.'],
    ['How many seconds are in one day?', 86400, 'seconds', '60 times 60 times 24.'],
    ['How many hours are in a non-leap year?', 8760, 'hours', '365 days times 24.'],
    ['How many bones are in a typical adult human skeleton?', 206, 'bones', 'Babies start with around 300. They fuse.'],
    ['How many keys are on a standard piano?', 88, 'keys', '52 white and 36 black.'],
    ['How many feet are in a mile?', 5280, 'feet', 'That’s eight furlongs of 660 feet each.'],
    ['How many people signed the Declaration of Independence?', 56, 'signers', 'John Hancock’s signature is particularly large.'],
    ['How tall is Mount Everest, to the nearest foot?', 29032, 'feet', 'It was remeasured in 2020.'],
    ['How many elements are on the periodic table?', 118, 'elements', 'The last four were named in 2016.'],
    ['How many squares are on a chessboard?', 64, 'squares', 'Eight by eight.'],
    ['How many dots are on two standard six-sided dice?', 42, 'dots', '21 on each die.'],
    ['How many spaces are on a Monopoly board?', 40, 'spaces', 'Ten per side, corners shared.'],
    ['How many tiles come in a standard English-language Scrabble set?', 100, 'tiles', 'Including two blanks.'],
    ['How many dominoes are in a standard double-six set?', 28, 'dominoes', 'Every pairing from blank to six.'],
    ['How many voting seats are in the U.S. House of Representatives?', 435, 'seats', 'Delegates without full voting rights are counted separately.'],
    ['How many amendments does the U.S. Constitution have?', 27, 'amendments', 'The 27th took 202 years to ratify.'],
    ['About how many miles around is Earth at the equator?', 24901, 'miles', 'A commercial jet would need about two days.'],
    ['How far away is the Moon on average, in miles?', 238855, 'miles', 'About 30 Earths lined up.'],
    ['About how fast does light travel in a vacuum, in miles per second?', 186282, 'miles per second', 'Around the Earth seven times in one second.'],
    ['About how tall is the Statue of Liberty from the ground to the torch, in feet?', 305, 'feet', 'The statue alone is 151 feet.'],
    ['How tall is the Washington Monument, to the nearest foot?', 555, 'feet', 'It was the tallest structure in the world when it opened.'],
    ['How tall is the Gateway Arch in St. Louis, in feet?', 630, 'feet', 'And exactly as wide.'],
    ['How long is the Grand Canyon, in miles?', 277, 'miles', 'And more than a mile deep.'],
    ['How long is a marathon, in yards past 26 miles?', 385, 'yards', '26 miles, 385 yards. Thank the 1908 London Olympics.'],
    ['How many floors does the Empire State Building have?', 102, 'floors', 'Built in just over a year.'],
    ['How tall is Denali, in feet?', 20310, 'feet', 'The tallest peak in North America.'],
    ['How many U.S. fluid ounces are in a U.S. gallon?', 128, 'ounces', 'Four quarts of 32.'],
    ['How many acres are in a square mile?', 640, 'acres', 'A quarter section is 160.'],
    ['How many pounds are in a U.S. ton?', 2000, 'pounds', 'The British ton is 2,240, naturally.'],
    ['How many yards long is an American football field, including both end zones?', 120, 'yards', '100 of play plus two 10-yard end zones.'],
    ['What is the standard distance between bases on a Major League Baseball diamond, in feet?', 90, 'feet', 'The infield is laid out as a 90-foot square.'],
    ['What is a perfect score in bowling?', 300, 'points', 'Twelve strikes in a row.'],
    ['How many double stitches are on a major league baseball?', 108, 'stitches', 'Double stitches, sewn by hand.'],
    ['How many dimples are on a regulation hockey puck?', 0, 'dimples', 'Trick question. It is smooth on top. Golf balls have the dimples.', 'skip'],
    ['In what year did the Titanic sink?', 1912, '', 'April 15, on its first voyage.', 'year'],
    ['In what year did people first walk on the Moon?', 1969, '', 'July 20. Apollo 11.', 'year'],
    ['In what year was the U.S. Constitution signed?', 1787, '', 'In Philadelphia, in September.', 'year'],
    ['In what year was Georgia founded as a colony?', 1733, '', 'The last of the original thirteen.', 'year'],
    ['In what year was the first Super Bowl played?', 1967, '', 'Packers over the Chiefs.', 'year'],
    ['In what year did the Wright brothers first fly?', 1903, '', 'Twelve seconds at Kitty Hawk.', 'year'],
    ['In what year did Alaska and Hawaii become states?', 1959, '', 'Alaska in January, Hawaii in August.', 'year'],
    ['In what year was the Ford Model T introduced?', 1908, '', 'It sold for $850.', 'year'],
    ['How many hearts does an octopus have?', 3, 'hearts', 'Two for the gills, one for everything else.'],
    ['How many teeth are in a full set of adult human teeth, including wisdom teeth?', 32, 'teeth', 'Kids start with 20.'],
    ['How many colored squares are on a standard 3-by-3 Rubik\u2019s Cube?', 54, 'squares', 'Nine on each of six faces.'],
    ['How many U.S. tablespoons are in one U.S. cup?', 16, 'tablespoons', 'And three teaspoons to the tablespoon.'],
    ['How many cards are in a standard deck, excluding jokers?', 52, 'cards', 'Four suits of 13 cards each.'],
    ['How many stripes and stars are on the U.S. flag, added together?', 63, 'total', '13 stripes, 50 stars.'],
    ["You spend one million seconds waiting. About how many days is that, rounded to the nearest day?",12,"days","1,000,000 \u00f7 86,400 = about 11.57 days."],
    ["A group of 12 guests each shakes hands with every other guest once. How many handshakes?",66,"handshakes","12 \u00d7 11 \u00f7 2 = 66 unique pairs."],
    ["In what year did the U.S. Postal Service introduce five-digit ZIP Codes?",1963,"","The codes were introduced on July 1. Source: USPS.","year"],
    ["About how many times does the International Space Station orbit Earth in 24 hours?",16,"orbits","One orbit takes roughly 90 minutes. Source: NASA."],
    ["How many columns surround the exterior of the Lincoln Memorial?",36,"columns","One per state in the Union when Lincoln died. Source: National Park Service."],
    ["A family has eight people. Each sends a separate photo to each of the others. How many photo messages?",56,"messages","8 \u00d7 7 = 56 directed messages."],
    ["How many ways can 5 different people line up for a picture?",120,"orders","5 \u00d7 4 \u00d7 3 \u00d7 2 \u00d7 1 = 120."],
    ["A clock chimes the hour every hour: one chime at one, two at two, and so on. How many chimes over 12 hours?",78,"chimes","1 + 2 + ... + 12 = 78."],
    ["If a game gives you 1 point on day one and doubles that daily, how many points do you get on day 10 alone?",512,"points","2 to the ninth power is 512."],
    ["How many grams would 100 modern U.S. quarters weigh in total?",567,"grams","Each weighs 5.67 grams. Source: U.S. Mint."],
    ["About what percentage of Earth\u2019s gravity would you feel on the surface of the Moon, rounded to the nearest whole percent?",17,"percent","The Moon\u2019s surface gravity is roughly one-sixth of Earth\u2019s. Source: NASA."],
    ["How many different four-digit sequences can be made using the digits 0 through 9, including repeats and leading zeros?",10000,"codes","10 \u00d7 10 \u00d7 10 \u00d7 10, including 0000."],
    ["How much does the Liberty Bell itself weigh, in pounds?",2080,"pounds","More than a U.S. ton, not counting its yoke or clapper. Source: National Park Service."],
    ["A savings jar receives $1 on the first day, $2 on the second, and so on through day 30. How many dollars are in it?",465,"dollars","30 \u00d7 31 \u00f7 2 = 465."],
    ["Six soccer teams all play one game against each other. How many games in total?",15,"games","6 \u00d7 5 \u00f7 2 = 15."],
    ["About how many Earth days does Venus take to rotate once?",243,"days","Venus rotates once in about 243 Earth days. Source: NASA."],
    ["About how many Earth days does Venus take to orbit the Sun?",225,"days","One Venus year takes about 225 Earth days. Source: NASA."],
    ["About how many feet tall is California\u2019s General Sherman giant sequoia (rounded to the nearest foot)?",275,"feet","The National Park Service lists its height as 274.9 feet."],
    ["About how many feet around is the General Sherman tree at ground level (rounded to the nearest foot)?",103,"feet","The National Park Service measures its ground-level circumference at 102.6 feet."],
    ["About what percentage of Earth\u2019s surface is ocean?",71,"percent","The global ocean covers about 71 percent of Earth\u2019s surface. Source: NOAA."],
    ["According to NOAA, about how many feet deep is the ocean on average?",12080,"feet","NOAA estimates the average depth at 12,080 feet."],
    ["About how many feet below sea level is Challenger Deep, the deepest known part of the ocean?",35876,"feet","NOAA estimates Challenger Deep at about 35,876 feet."]
  ].filter(function (q) { return q[4] !== 'skip'; });
  var ROUNDS = 7;

  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function estimate(q) {
    var a = q[1], e;
    if (q[4] === 'year') { e = a + (Math.random() < 0.5 ? -1 : 1) * (4 + Math.floor(Math.random() * 30)); }
    else {
      var f = Math.random() < 0.5 ? 0.55 + Math.random() * 0.3 : 1.2 + Math.random() * 0.5;
      e = a * f;
      var mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, e))) - 1));
      e = Math.round(e / mag) * mag;
      if (e === a) e = a + (f > 1 ? 1 : -1) * Math.max(1, mag);
      if (e < 0) e = 0;
      if (q[2] === 'percent' && e > 95) e = 95;
    }
    return e;
  }
  function ask(ctx) {
    var p = ctx.pub, sec = ctx.secret;
    p.round++;
    var q = sec.deck.pop(); sec.q = q;
    p.done = {}; p.reveal = null; sec.picks = {};
    if (p.round > ROUNDS) { p.phase = 'final'; p.q = { text: q[0], unit: q[2], year: q[4] === 'year' }; }
    else { p.phase = 'pick'; p.q = { text: q[0], unit: q[2], est: estimate(q), year: q[4] === 'year' }; }
  }
  function settle(ctx) {
    var p = ctx.pub, sec = ctx.secret, a = sec.q[1], delta = {};
    if (p.phase === 'pick') {
      var dir = a > p.q.est ? 'hi' : 'lo';
      Object.keys(sec.picks).forEach(function (id) {
        var k = sec.picks[id], ok = k.c === dir;
        delta[id] = ok ? (k.bold ? 2 : 1) : (k.bold ? -1 : 0);
        p.scores[id] = (p.scores[id] || 0) + delta[id];
      });
      p.reveal = { answer: a, note: sec.q[3], dir: dir, picks: sec.picks, delta: delta };
      p.phase = 'reveal';
    } else {
      var ids = Object.keys(sec.picks).sort(function (x, y) { return Math.abs(sec.picks[x].n - a) - Math.abs(sec.picks[y].n - a); });
      [3, 1].forEach(function (pts, i) { if (ids[i]) { delta[ids[i]] = pts; p.scores[ids[i]] = (p.scores[ids[i]] || 0) + pts; } });
      p.reveal = { answer: a, note: sec.q[3], picks: sec.picks, delta: delta, order: ids };
      p.phase = 'finalReveal';
    }
    ctx.sfx('reveal');
  }

  Party.registerGame({
    id: 'higher-lower', time: '10 min', kind: 'Every player for themselves',
    name: 'Higher or Lower',
    color: '#ff6b5e',
    tagline: "You don't need to know the answer. You just need to know which way the game got it wrong.",
    minPlayers: 2,
    howTo: [
      "The TV shows a numerical question and an estimate that is guaranteed to be wrong.",
      "On your phone, choose whether the real answer is Higher or Lower. Your pick stays private.",
      "Play Safe: 1 point if right, 0 if wrong. Go Bold: 2 if right, lose 1 if wrong.",
      "After seven Higher or Lower questions, enter your own estimate. Closest earns 3 points, runner-up 1. Highest total wins."
    ],

    setup: function (ctx) {
      var p = ctx.pub;
      p.round = 0; p.rounds = ROUNDS; p.scores = {};
      ctx.players.forEach(function (x) { p.scores[x.id] = 0; });
      ctx.secret.deck = ctx.shuffle(QUESTIONS);
      ask(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret, everyone = ctx.players.map(function (x) { return x.id; });
      if (everyone.indexOf(pid) < 0 && !ctx.isBoss(pid)) return;
      if (a.type === 'pick' && p.phase === 'pick' && !p.done[pid] && (a.c === 'hi' || a.c === 'lo')) {
        sec.picks[pid] = { c: a.c, bold: !!a.bold }; p.done[pid] = true;
        if (everyone.every(function (id) { return p.done[id]; })) settle(ctx);
        ctx.commit();
      } else if (a.type === 'num' && p.phase === 'final' && !p.done[pid]) {
        var n = Number(String(a.n).replace(/[^0-9.\-]/g, '')); if (!isFinite(n) || String(a.n).trim() === '') return;
        sec.picks[pid] = { n: n }; p.done[pid] = true;
        if (everyone.every(function (id) { return p.done[id]; })) settle(ctx);
        ctx.commit();
      } else if (a.type === 'force' && ctx.isBoss(pid) && (p.phase === 'pick' || p.phase === 'final') && Object.keys(sec.picks).length) {
        settle(ctx); ctx.commit();
      } else if (a.type === 'next' && ctx.isBoss(pid) && p.phase === 'reveal') {
        ask(ctx); ctx.commit();
      } else if (a.type === 'next' && ctx.isBoss(pid) && p.phase === 'finalReveal') {
        p.phase = 'over'; ctx.awardRank(p.scores); ctx.sfx('win'); ctx.commit();
      } else if (a.type === 'again' && ctx.isBoss(pid) && p.phase === 'over') {
        this.setup(ctx); ctx.commit();
      }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub, a = ctx.secret.q[1];
      if (p.done[pid]) return;
      if (p.phase === 'pick') { var right = a > p.q.est ? 'hi' : 'lo'; return { type: 'pick', c: Math.random() < 0.6 ? right : (right === 'hi' ? 'lo' : 'hi'), bold: Math.random() < 0.3 }; }
      if (p.phase === 'final') return { type: 'num', n: Math.round(a * (0.7 + Math.random() * 0.6)) };
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, q = p.q, num = function (n) { return q.year ? String(n) : fmt(n); };
      if (p.phase === 'over') {
        return v.confetti() + '<div class="po-over won"><p class="eyebrow">Final scores</p><h1>Wild guesses. Surprisingly good results.</h1>' + v.rank(p.scores, function (n) { return n + ' pts'; }) +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var who = '<div class="po-status">' + v.players.filter(function (pl) { return p.scores[pl.id] != null; }).map(function (pl) {
        return '<span class="po-who' + (p.done[pl.id] ? ' in' : '') + '">' + v.chip(pl) + '<small>' + (p.done[pl.id] ? 'Locked in' : 'Thinking') + '</small></span>';
      }).join('') + '</div>';
      var left = Object.keys(p.scores).filter(function (id) { return !p.done[id]; }).length;
      var force = left && left < Object.keys(p.scores).length ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Reveal without ' + left + ' more</button></div>' : '';
      if (p.phase === 'pick') {
        return '<p class="eyebrow">Question ' + p.round + ' of ' + (p.rounds + 1) + '</p><h1 class="hl-q">' + e(q.text) + '</h1>' +
          '<div class="hl-est"><small>Our estimate</small><b>' + num(q.est) + '</b><span>' + e(q.unit) + '</span></div>' +
          '<p class="hl-ask">Higher or lower?</p>' + who + force;
      }
      if (p.phase === 'final') {
        return '<p class="eyebrow">Final question. No estimate this time.</p><h1 class="hl-q">' + e(q.text) + '</h1>' +
          '<p class="hl-ask">Type your best number. Closest takes 3 points, runner-up takes 1.</p>' + who + force;
      }
      var r = p.reveal, rows;
      if (p.phase === 'reveal') {
        rows = Object.keys(r.picks).map(function (id) {
          var k = r.picks[id], d = r.delta[id];
          return '<li class="' + (d > 0 ? 'hit' : d < 0 ? 'ouch' : 'miss') + '">' + v.chip(v.player(id)) + '<span>' + (k.c === 'hi' ? 'Higher' : 'Lower') + (k.bold ? ', Bold' : '') + '</span><b>' + (d > 0 ? '+' + d : d) + '</b></li>';
        }).join('');
        return '<p class="eyebrow">' + e(q.text) + '</p><div class="hl-ans ' + r.dir + '"><b>' + num(r.answer) + '</b><span>' + e(q.unit) + '</span><em>' + (r.dir === 'hi' ? 'Higher' : 'Lower') + ' than ' + num(q.est) + '</em></div>' +
          '<p class="gm-rule">' + e(r.note) + '</p><ul class="hl-picks">' + rows + '</ul>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.round >= p.rounds ? 'Final question' : 'Next question') + '</button></div>';
      }
      rows = r.order.map(function (id) {
        return '<li class="' + (r.delta[id] ? 'hit' : 'miss') + '">' + v.chip(v.player(id)) + '<span>' + num(r.picks[id].n) + '</span><b>' + (r.delta[id] ? '+' + r.delta[id] : '') + '</b></li>';
      }).join('');
      return '<p class="eyebrow">' + e(q.text) + '</p><div class="hl-ans hi"><b>' + num(r.answer) + '</b><span>' + e(q.unit) + '</span></div>' +
        '<p class="gm-rule">' + e(r.note) + '</p><ul class="hl-picks">' + rows + '</ul>' +
        '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"next"}\'>See who won</button></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, q = p.q, L = v.local, mine = p.scores[me];
      var score = mine != null ? '<p class="muted">Your score: <b>' + mine + '</b></p>' : '';
      var next = function (label) { return v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + label + '</button>' : ''; };
      if (p.phase === 'over') return '<h1>That\u2019s the game.</h1>' + v.rank(p.scores) + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (mine == null) return '<h1>You\u2019re in next game.</h1>' + v.fact();
      if (p.phase === 'pick') {
        if (p.done[me]) return '<h1>Locked in.</h1><p class="muted">No take-backs.</p>' + score + v.fact();
        return '<p class="eyebrow">' + e(q.text) + '</p><div class="hl-est ph"><small>Our estimate</small><b>' + (q.year ? q.est : fmt(q.est)) + '</b><span>' + e(q.unit) + '</span></div>' +
          '<div class="seg wide"><button class="' + (L.bold ? '' : 'on') + '" data-local="safe">Safe: 1 point</button><button class="' + (L.bold ? 'on' : '') + '" data-local="bold">Bold: 2 or lose 1</button></div>' +
          '<button class="hl-btn hi" data-local="hi">\u25B2 Higher</button><button class="hl-btn lo" data-local="lo">\u25BC Lower</button>';
      }
      if (p.phase === 'final') {
        if (p.done[me]) return '<h1>Number\u2019s in.</h1>' + score + v.fact();
        return '<p class="eyebrow">Final question</p><h1>' + e(q.text) + '</h1><form class="stack" data-local="num"><label for="hl-n">Your best guess' + (q.unit ? ', in ' + e(q.unit) : '') + '</label>' +
          '<input id="hl-n" name="n" inputmode="decimal" autocomplete="off" placeholder="Just a number" required><button class="primary">Lock it in</button></form>';
      }
      var d = p.reveal.delta[me];
      return '<h1>' + (d > 0 ? 'Nice. +' + d + '.' : d < 0 ? 'Ouch. ' + d + '.' : 'Nothing this time.') + '</h1>' + score +
        next(p.phase === 'finalReveal' ? 'See who won' : p.round >= p.rounds ? 'Final question' : 'Next question') + v.fact();
    },
    onLocal: function (v, name, arg, form) {
      var L = v.local;
      if (name === 'safe') L.bold = false;
      else if (name === 'bold') L.bold = true;
      else if (name === 'hi' || name === 'lo') { var b = !!L.bold; L.bold = false; return { type: 'pick', c: name, bold: b }; }
      else if (name === 'num' && form) return { type: 'num', n: form.n };
    }
  });
})();
