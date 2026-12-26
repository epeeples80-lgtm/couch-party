/* Great Minds
 *
 * One player is the Guesser and must not look at anyone's phone. Everyone
 * else sees a secret word and writes a one-word clue. Clues that match each
 * other cancel out. The Guesser sees what survives and gets one guess.
 * Right: the Team wins a letter. Wrong: The Game takes one. Passing is free.
 * First side to spell COUCH PARTY wins.
 */
(function () {
  'use strict';

  // Secret word, then clue words a bot player can reach for.
  var WORDS = {
    'Pirate': ['ship', 'treasure', 'parrot', 'eyepatch'], 'Volcano': ['lava', 'erupt', 'mountain', 'ash'],
    'Pancake': ['syrup', 'breakfast', 'flip', 'stack'], 'Lighthouse': ['coast', 'beam', 'ships', 'tower'],
    'Dentist': ['teeth', 'drill', 'floss', 'cavity'], 'Tornado': ['funnel', 'twister', 'Kansas', 'siren'],
    'Cowboy': ['rodeo', 'lasso', 'boots', 'saddle'], 'Honey': ['bees', 'sweet', 'hive', 'sticky'],
    'Campfire': ['smores', 'wood', 'tent', 'sparks'], 'Astronaut': ['space', 'rocket', 'moon', 'helmet'],
    'Library': ['books', 'quiet', 'shelves', 'card'], 'Popcorn': ['movie', 'butter', 'kernel', 'microwave'],
    'Wedding': ['bride', 'rings', 'cake', 'vows'], 'Scarecrow': ['straw', 'crows', 'field', 'Oz'],
    'Pumpkin': ['orange', 'carve', 'pie', 'patch'], 'Lawnmower': ['grass', 'Saturday', 'blades', 'yard'],
    'Mailbox': ['letters', 'flag', 'postman', 'curb'], 'Skeleton': ['bones', 'spooky', 'skull', 'closet'],
    'Tractor': ['farm', 'plow', 'diesel', 'field'], 'Snowman': ['carrot', 'frosty', 'winter', 'scarf'],
    'Guitar': ['strings', 'strum', 'band', 'acoustic'], 'Mosquito': ['bite', 'itch', 'buzz', 'swat'],
    'Elevator': ['floors', 'buttons', 'lift', 'music'], 'Barbecue': ['ribs', 'smoke', 'grill', 'sauce'],
    'Airport': ['planes', 'gate', 'luggage', 'security'], 'Dinosaur': ['fossil', 'extinct', 'Jurassic', 'roar'],
    'Hammock': ['swing', 'trees', 'nap', 'backyard'], 'Rainbow': ['colors', 'rain', 'arc', 'gold'],
    'Waffle': ['iron', 'syrup', 'squares', 'breakfast'], 'Lifeguard': ['pool', 'whistle', 'rescue', 'beach'],
    'Fireworks': ['July', 'boom', 'sky', 'sparkler'], 'Grandma': ['cookies', 'quilt', 'hugs', 'rocking'],
    'Football': ['touchdown', 'helmet', 'Sunday', 'tackle'], 'Alligator': ['swamp', 'teeth', 'Florida', 'scales'],
    'Toothbrush': ['bristles', 'paste', 'morning', 'sink'], 'Parade': ['floats', 'marching', 'street', 'confetti'],
    'Peach': ['fuzzy', 'Georgia', 'cobbler', 'pit'], 'Thunder': ['lightning', 'storm', 'rumble', 'loud'],
    'Detective': ['clues', 'mystery', 'magnifying', 'case'], 'Sandcastle': ['beach', 'bucket', 'tide', 'shovel'],
    'Haircut': ['scissors', 'barber', 'trim', 'bangs'], 'Circus': ['clown', 'tent', 'acrobat', 'ringmaster'],
    'Fishing': ['rod', 'bait', 'lake', 'patience'], 'Pillow': ['sleep', 'feathers', 'fight', 'soft'],
    'Umbrella': ['rain', 'handle', 'dry', 'open'], 'Bakery': ['bread', 'flour', 'oven', 'donuts'],
    'Roller coaster': ['loops', 'scream', 'tracks', 'theme'], 'Porch': ['swing', 'rocking', 'steps', 'screen'],
    'Squirrel': ['acorn', 'tail', 'tree', 'nuts'], 'Chili': ['beans', 'spicy', 'bowl', 'cookoff'],
    'Sunburn': ['red', 'aloe', 'beach', 'peel'], 'Trampoline': ['bounce', 'springs', 'flip', 'backyard'],
    'Zipper': ['jacket', 'teeth', 'stuck', 'pants'], 'Ketchup': ['fries', 'tomato', 'bottle', 'squeeze'],
    'Church': ['steeple', 'pews', 'Sunday', 'choir'], 'Tailgate': ['truck', 'stadium', 'cooler', 'pregame'],
    "Receipt": ["paper","purchase","refund","proof"],
    "Traffic": ["jam","cars","commute","horn"],
    "Castle": ["moat","king","stone","tower"],
    "Curtain": ["window","stage","fabric","drape"],
    "Bargain": ["discount","deal","sale","cheap"],
    "Secret": ["whisper","hidden","password","confession"],
    "Mirage": ["desert","illusion","water","heat"],
    "Vacation": ["trip","hotel","relax","beach"],
    "Gravity": ["fall","Newton","Earth","weight"],
    "Pantomime": ["silent","mime","gesture","acting"],
    "Alibi": ["excuse","crime","witness","proof"],
    "Compass": ["north","needle","direction","map"],
    "Volleyball": ["net","serve","spike","beach"],
    "Antique": ["old","vintage","valuable","furniture"],
    "Picnic": ["basket","blanket","park","sandwich"],
    "Suitcase": ["luggage","travel","zipper","pack"],
    "Telescope": ["stars","lens","astronomy","observatory"],
    "Pandemonium": ["chaos","noise","panic","uproar"],
    "Apology": ["sorry","regret","forgive","mistake"],
    "Auction": ["bid","gavel","price","sale"],
    "Puzzle": ["pieces","solve","jigsaw","challenge"],
    "Biscuit": ["butter","gravy","flaky","baked"],
    "Traffic light": ["red","green","intersection","stop"],
    "Moustache": ["lip","hair","beard","wax"],
    "Flashlight": ["beam","dark","battery","torch"],
    "Firefly": ["glow","insect","summer","light"],
    "Passport": ["travel","border","stamp","identity"],
    "Confetti": ["celebration","paper","party","parade"],
    "Jealousy": ["envy","green","resentment","possessive"],
    "Marathon": ["running","race","distance","finish"]
  };
  var KEYS = Object.keys(WORDS);
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(es|s)$/, ''); }

  function startRound(ctx) {
    var p = ctx.pub, sec = ctx.secret, hs = ctx.humans;
    p.round++;
    var g = hs[p.turn % hs.length]; p.turn++;
    p.guesser = g.id;
    p.givers = ctx.players.filter(function (x) { return x.id !== g.id; }).map(function (x) { return x.id; });
    if (!sec.deck.length) sec.deck = ctx.shuffle(KEYS);
    sec.word = sec.deck.pop(); p.word = null;
    ctx.players.forEach(function (x) { ctx.priv[x.id] = x.id === g.id ? {} : { word: sec.word }; });
    p.done = {}; p.clues = null; p.guess = null; p.outcome = null; p.gain = null; p.phase = 'clue';
    sec.clues = {};
  }
  function toGuess(ctx) {
    var p = ctx.pub, sec = ctx.secret, count = {}, w = norm(sec.word);
    Object.keys(sec.clues).forEach(function (id) { var n = norm(sec.clues[id]); count[n] = (count[n] || 0) + 1; });
    p.clues = Object.keys(sec.clues).map(function (id) {
      var n = norm(sec.clues[id]);
      return { by: id, text: sec.clues[id], dead: count[n] > 1 || n === w || w.indexOf(n) >= 0 && n.length > 3 };
    });
    p.phase = 'guess';
  }
  function settle(ctx, outcome) {
    var p = ctx.pub;
    p.outcome = outcome; p.gain = null; p.word = ctx.secret.word;
    if (outcome === 'right') { var a = ctx.spell.giveAny(p.board, 'team'); if (a) p.gain = { side: 'team', letter: a }; }
    else if (outcome === 'wrong') { var b = ctx.spell.giveAny(p.board, 'game'); if (b) p.gain = { side: 'game', letter: b }; }
    p.winner = ctx.spell.done(p.board, 'team') ? 'team' : ctx.spell.done(p.board, 'game') ? 'game' : null;
    p.phase = 'result';
  }

  Party.registerGame({
    id: 'great-minds', time: '15 min', kind: 'Everyone vs The Game',
    howTo: [
      "One player guesses. Everyone else sees the same secret word. Do not say it aloud.",
      "Submit one word. Matching clues cancel out, and the game removes obvious matches to the answer. Don’t use the secret word or parts of it.",
      "The Guesser sees the remaining clues. Take one guess, or pass for free.",
      "Right: the team earns a letter. Wrong: The Game earns one. Pass: neither scores. The room leader can accept a close-enough answer. Spell COUCH PARTY first."
    ],
    name: 'Great Minds',
    color: '#4fd6a8',
    versus: true,
    tagline: "The obvious clue might be everyone's clue. Think alike just enough to get the word.",
    minPlayers: 3,

    setup: function (ctx) {
      var p = ctx.pub;
      p.round = 0; p.turn = Math.floor(Math.random() * ctx.humans.length);
      p.board = ctx.spell.fresh(); p.winner = null;
      ctx.secret.deck = ctx.shuffle(KEYS);
      startRound(ctx);
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'clue' && p.phase === 'clue' && p.givers.indexOf(pid) >= 0 && !p.done[pid]) {
        var t = String(a.text || '').trim().split(/\s+/)[0].slice(0, 16);
        if (!t) return;
        sec.clues[pid] = t; p.done[pid] = true;
        if (p.givers.every(function (id) { return p.done[id]; })) toGuess(ctx);
        ctx.commit();
      } else if (a.type === 'force' && p.phase === 'clue' && ctx.isBoss(pid) && Object.keys(sec.clues).length) {
        toGuess(ctx); ctx.commit();
      } else if (a.type === 'guess' && p.phase === 'guess' && pid === p.guesser) {
        var gtxt = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 30);
        if (!gtxt) return;
        p.guess = gtxt; settle(ctx, norm(gtxt) === norm(sec.word) ? 'right' : 'wrong'); ctx.commit();
      } else if (a.type === 'pass' && p.phase === 'guess' && pid === p.guesser) {
        settle(ctx, 'pass'); ctx.commit();
      } else if (a.type === 'fix' && p.phase === 'result' && p.outcome === 'wrong' && ctx.isBoss(pid)) {
        if (p.gain) ctx.spell.take(p.board, 'game', p.gain.letter);
        settle(ctx, 'right'); ctx.commit();
      } else if (a.type === 'next' && p.phase === 'result' && ctx.isBoss(pid)) {
        if (p.winner) p.phase = 'over'; else startRound(ctx);
        ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) {
        this.setup(ctx); ctx.commit();
      }
    },
    botAct: function (ctx, pid) {
      var p = ctx.pub;
      if (p.phase === 'clue' && p.givers.indexOf(pid) >= 0 && !p.done[pid]) return { type: 'clue', text: ctx.pick(WORDS[ctx.secret.word] || ['thing']) };
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc, g = v.player(p.guesser), board = v.spell.html(p.board);
      if (p.phase === 'over') {
        var won = p.winner === 'team';
        return (won ? v.confetti() : '') + board + '<div class="po-over ' + (won ? 'won' : 'lost') + '"><p class="eyebrow">Final</p><h1>' +
          (won ? 'The Team spelled it first.' : 'The Game spelled it first.') + '</h1>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Play again</button>' +
          '<button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      if (p.phase === 'clue') {
        var left = p.givers.filter(function (id) { return !p.done[id]; }).length, some = left < p.givers.length;
        return board + '<h1 class="po-q"><small>Round ' + p.round + '</small><span style="color:' + e(g.color) + '">' + e(g.name) + '</span> is guessing. Everyone else, check your phone and write one word.</h1>' +
          '<p class="gm-rule">Matching clues cancel each other out. ' + e(g.name) + ', no peeking at phones.</p>' +
          '<div class="po-status">' + p.givers.map(function (id) {
            return '<span class="po-who' + (p.done[id] ? ' in' : '') + '">' + v.chip(v.player(id)) + '<small>' + (p.done[id] ? 'Clue in' : 'Thinking') + '</small></span>';
          }).join('') + '</div>' +
          (some && left ? '<div class="po-actions"><button class="ghost" data-act=\'{"type":"force"}\'>Show clues without waiting for ' + left + ' more</button></div>' : '');
      }
      var live = p.clues.filter(function (c) { return !c.dead; }), dead = p.clues.length - live.length;
      if (p.phase === 'guess') {
        return board + '<h1 class="po-q"><small>Round ' + p.round + '</small><span style="color:' + e(g.color) + '">' + e(g.name) + '</span>, what\u2019s the word?</h1>' +
          '<div class="gm-clues">' + (live.length ? live.map(function (c, i) { return '<div class="gm-clue" style="--i:' + i + '">' + e(c.text) + '</div>'; }).join('') : '<p class="muted">Every clue matched or gave away the word. You can guess or pass.</p>') + '</div>' +
          '<p class="gm-rule">' + (dead ? dead + ' clue' + (dead > 1 ? 's' : '') + ' cancelled. ' : '') + 'One guess on your phone, or pass for free.</p>';
      }
      var head = p.outcome === 'right' ? 'Yes. It was ' + e(p.word) + '.' : p.outcome === 'pass' ? 'Passed. It was ' + e(p.word) + '.' : 'Nope. It was ' + e(p.word) + '.';
      return board + '<h1 class="po-q ' + p.outcome + '">' + head + '</h1>' +
        (p.guess ? '<p class="gm-rule">' + e(g.name) + ' guessed \u201c' + e(p.guess) + '\u201d.</p>' : '') +
        '<div class="gm-clues">' + p.clues.map(function (c, i) {
          return '<div class="gm-clue' + (c.dead ? ' dead' : '') + '" style="--i:' + i + '">' + e(c.text) + '<small>' + e(v.player(c.by).name) + '</small></div>';
        }).join('') + '</div>' +
        '<div class="po-sum"><p>' + (p.gain ? (p.gain.side === 'team' ? '<b class="t">Team</b> wins the letter ' : '<b class="h">The Game</b> takes the letter ') + p.gain.letter : 'No letters change hands.') + '</p>' +
        '<div class="po-actions">' + (p.outcome === 'wrong' ? '<button class="ghost" data-act=\'{"type":"fix"}\'>Accept answer</button>' : '') +
        '<button class="primary xl" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button></div></div>';
    },

    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, me = v.me, g = v.player(p.guesser), board = v.spell.html(p.board);
      var bossNext = v.isBoss ? '<button class="primary" data-act=\'{"type":"next"}\'>' + (p.winner ? 'See the final result' : 'Next round') + '</button>' : '';
      if (p.phase === 'over') {
        return board + '<h1>' + (p.winner === 'team' ? 'The Team wins.' : 'The Game wins.') + '</h1>' +
          (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Play again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      }
      if (p.phase === 'clue') {
        if (me === p.guesser) return '<h1>You\u2019re guessing this round.</h1><p class="muted">Don\u2019t look at anyone\u2019s phone. Clues are on the way.</p>' + board + v.fact();
        if (p.givers.indexOf(me) < 0) return '<h1>You\u2019re in next round.</h1>' + v.fact();
        if (p.done[me]) return '<h1>Clue sent.</h1><p class="muted">Hope nobody else thought of it.</p>' + board + v.fact();
        if (!v.priv || !v.priv.word) return '<h1>Getting the secret word…</h1>';
        return '<p class="eyebrow">The secret word</p><div class="gm-word">' + e(v.priv.word) + '</div>' +
          '<form class="stack" data-local="clue"><label for="gm-clue">One word to help ' + e(g.name) + ' guess it</label>' +
          '<input id="gm-clue" name="text" maxlength="16" autocomplete="off" autocapitalize="none" placeholder="Your clue" required>' +
          '<button class="primary">Send clue</button></form><p class="muted">One word only. Don’t use the answer or parts of it. If another player writes the same clue, both vanish.</p>';
      }
      if (p.phase === 'guess') {
        if (me !== p.guesser) return '<h1>' + e(g.name) + ' is thinking.</h1><p class="muted">Poker faces.</p>' + board + v.fact();
        var live = p.clues.filter(function (c) { return !c.dead; });
        return '<h1>What\u2019s the word?</h1><div class="gm-clues ph">' + (live.length ? live.map(function (c) { return '<div class="gm-clue">' + e(c.text) + '</div>'; }).join('') : '<p class="muted">No clues survived. Guess or pass.</p>') + '</div>' +
          '<form class="stack" data-local="guess"><label for="gm-guess" class="sr">Your guess</label>' +
          '<input id="gm-guess" name="text" maxlength="30" autocomplete="off" placeholder="Your one guess" required>' +
          '<button class="primary">Guess</button></form><button class="ghost" data-act=\'{"type":"pass"}\'>Pass, no penalty</button>';
      }
      return '<h1>' + (p.outcome === 'right' ? 'Got it: ' : 'It was ') + e(p.word) + '.</h1>' + board + bossNext +
        (v.isBoss && p.outcome === 'wrong' ? '<button class="ghost" data-act=\'{"type":"fix"}\'>Accept answer</button>' : '') +
        (v.isBoss ? '' : '<p class="muted">Waiting for the next round.</p>') + v.fact();
    },
    onLocal: function (v, name, arg, form) {
      if (name === 'clue' && form) return { type: 'clue', text: form.text };
      if (name === 'guess' && form) return { type: 'guess', text: form.text };
    }
  });
})();
