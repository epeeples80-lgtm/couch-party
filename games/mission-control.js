/* Mission Control
 *
 * The ship is falling apart and nobody has the whole control panel. Every
 * phone has four switches with ridiculous names. Every phone also shows one
 * order, and the switch it needs is on somebody else's phone. Yell your
 * order across the room. Flip what you hear. Finish enough repairs before
 * the hull gives out. People only: bots can't shout.
 */
(function () {
  'use strict';

  // Tune after playtesting.
  var HULL = 5, START_SECONDS = 16, MIN_SECONDS = 8, REPAIRS_PER_PLAYER = 5, BASE_REPAIRS = 6;
  var PARTS = ['Flux Dampener', 'Gravy Valve', 'Moon Brakes', 'Snack Hatch', 'Photon Squeegee', 'Panic Dial', 'Warp Blender', 'Left Antenna', 'Cosmic Wipers',
    'Turbo Kettle', 'Oxygen Bagpipes', 'Space Horn', 'Laser Toaster', 'Comet Net', 'Star Polish', 'Gyro Biscuit', 'Hull Zipper', 'Plasma Mop', 'Jelly Coupler',
    'Nebula Fan', 'Rocket Choke', 'Quantum Latch', 'Asteroid Bell', 'Thruster Mittens', 'Coolant Kazoo', 'Orbit Crank', 'Solar Blinds', 'Airlock Doormat',
    'Meteor Umbrella', 'Captain\u2019s Recliner', 'Antimatter Whisk', 'Sonar Trombone', 'Zero-G Spatula', 'Engine Tickler', 'Beacon Banjo', 'Radar Pillow',
    'Ion Spatula', 'Tractor Beam Leash', 'Black Hole Plug', 'Stardust Vacuum', 'Reactor Cozy', 'Fuel Gargler', 'Satellite Dish Towel', 'Escape Pod Bell',
    'Hyperdrive Clutch', 'Moon Dust Sifter', 'Signal Bugle', 'Gravity Ladle'];
  var VERBS = ['Flip the', 'Engage the', 'Jiggle the', 'Reboot the', 'Smack the', 'Unplug the', 'Calibrate the', 'Wind up the'];
  var ALARMS = ['Oxygen circulation has failed.', 'The cargo bay is full of bees.', 'Somebody left the airlock ajar.', 'Engine two is making a goose noise.', 'The coffee machine is venting plasma.',
    'Navigation thinks we are in Ohio.', 'The autopilot has resigned.', 'Gravity is on backwards.', 'The hull is humming a tune.', 'Life support wants a password. The captain used their birthday.'];

  function seconds(p) { return Math.max(MIN_SECONDS, START_SECONDS - Math.floor(p.fixed / 4)); }
  function give(ctx, pid) {
    var p = ctx.pub, sec = ctx.secret;
    var others = p.crew.filter(function (id) { return id !== pid; });
    var busy = Object.keys(sec.orders).map(function (id) { return sec.orders[id] && sec.orders[id].part; });
    var pool = [];
    others.forEach(function (id) { sec.panels[id].forEach(function (part) { if (busy.indexOf(part) < 0) pool.push(part); }); });
    if (!pool.length) others.forEach(function (id) { pool = pool.concat(sec.panels[id]); });
    var part = ctx.pick(pool), due = ctx.now + seconds(p) * 1000;
    sec.orders[pid] = { part: part, due: due };
    ctx.priv[pid] = { panel: sec.panels[pid], order: ctx.pick(VERBS) + ' ' + part, due: due, span: seconds(p) };
  }
  function end(ctx, won) {
    var p = ctx.pub; p.phase = 'over'; p.won = won; ctx.heat(0);
    if (won) ctx.humans.forEach(function (h) { ctx.award(h.id, 2); });
    ctx.sfx(won ? 'win' : 'bad');
  }

  Party.registerGame({
    id: 'mission-control', time: '5 to 10 min', kind: 'Co-op, loud', name: 'Mission Control', color: '#3fd0e0', noBots: true, minPlayers: 2,
    tagline: "The spaceship is falling apart. Your order is on your phone. The switch you need is on someone else’s.",
    howTo: [
      "Your phone has named switches and a timed repair order. The right switch is on someone else's screen.",
      "Read your order aloud immediately. Listen for orders that name one of your switches.",
      "Tap the named switch when someone calls it. A correct repair gives them a new order.",
      "Every expired order damages the hull. Complete the repair target before the hull reaches zero."
    ],
    setup: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, parts = ctx.shuffle(PARTS);
      p.crew = ctx.players.map(function (x) { return x.id; }); ctx.heat(1);
      p.hull = HULL; p.fixed = 0; p.goal = BASE_REPAIRS + REPAIRS_PER_PLAYER * p.crew.length; p.phase = 'play'; p.alarm = ctx.pick(ALARMS); p.last = null; p.flash = 0;
      sec.panels = {}; sec.orders = {};
      p.crew.forEach(function (id, i) { sec.panels[id] = parts.slice(i * 4, i * 4 + 4); });
      p.crew.forEach(function (id) { give(ctx, id); });
    },
    onAction: function (ctx, pid, a) {
      var p = ctx.pub, sec = ctx.secret;
      if (a.type === 'flip' && p.phase === 'play' && sec.panels[pid] && sec.panels[pid].indexOf(a.part) >= 0) {
        var owner = Object.keys(sec.orders).filter(function (id) { return sec.orders[id] && sec.orders[id].part === a.part; })[0];
        if (!owner) return;
        p.fixed++; p.last = { ok: true, part: a.part, by: pid }; p.flash++;
        if (p.fixed % 4 === 0) p.alarm = ctx.pick(ALARMS);
        if (p.fixed >= p.goal) { end(ctx, true); ctx.commit(); return; }
        ctx.sfx('tick'); give(ctx, owner); ctx.commit();
      } else if (a.type === 'again' && p.phase === 'over' && ctx.isBoss(pid)) { this.setup(ctx); ctx.commit(); }
    },
    tick: function (ctx) {
      var p = ctx.pub, sec = ctx.secret, hit = false;
      if (p.phase !== 'play') return;
      p.crew.forEach(function (id) {
        var o = sec.orders[id];
        if (o && ctx.now > o.due) {
          p.hull--; p.last = { ok: false, part: o.part }; p.flash++; hit = true;
          if (p.hull > 0) give(ctx, id);
        }
      });
      if (hit) { if (p.hull <= 0) end(ctx, false); else { ctx.sfx('bad'); ctx.heat(p.hull <= 2 ? 2 : 1); } ctx.commit(); }   // the music races when the hull is nearly gone
    },

    renderHost: function (v) {
      var p = v.pub, e = v.esc;
      if (p.phase === 'over') {
        return (p.won ? v.confetti() : '') + '<div class="po-over ' + (p.won ? 'won' : 'lost') + '"><p class="eyebrow">Mission report</p><h1>' + (p.won ? 'Ship saved. Barely.' : 'The ship is now several smaller ships.') + '</h1>' +
          '<p class="po-sub">' + p.fixed + ' of ' + p.goal + ' repairs made.' + (p.won ? ' Two championship points each.' : '') + '</p>' +
          '<div class="po-actions"><button class="primary xl" data-act=\'{"type":"again"}\'>Fly again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button></div></div>';
      }
      var hull = ''; for (var i = 0; i < HULL; i++) hull += '<i class="' + (i < p.hull ? 'on' : '') + '"></i>';
      return '<div class="mc-top"><div class="mc-hull"><small>Hull</small><div>' + hull + '</div></div>' +
        '<div class="mc-prog"><small>Repairs ' + p.fixed + ' of ' + p.goal + '</small><div><i style="width:' + Math.round(p.fixed / p.goal * 100) + '%"></i></div></div></div>' +
        '<div class="mc-alarm"><small>Warning</small><h1>' + e(p.alarm) + '</h1></div>' +
        '<p class="mc-last ' + (p.last ? (p.last.ok ? 'ok' : 'miss') : '') + '" data-n="' + p.flash + '">' + (p.last ? (p.last.ok ? e(v.player(p.last.by).name) + ' hit the ' + e(p.last.part) + '.' : 'Nobody hit the ' + e(p.last.part) + '. Hull damaged.') : 'Read your order out loud. Flip what you hear.') + '</p>' +
        '<p class="gm-rule">Orders are on your phones. The switch you need is on someone else\u2019s.</p>';
    },
    mount: function () {
      if (this._t) return;
      // One small timer moves the countdown bar. Nothing else on the screen is touched.
      this._t = setInterval(function () {
        var o = document.querySelector('.mc-order'); if (!o) return;
        var pct = Math.max(0, Math.min(100, (Number(o.dataset.due) - Party.now()) / (Number(o.dataset.span) * 1000) * 100));
        o.querySelector('.mc-timer i').style.width = pct.toFixed(1) + '%';
        o.classList.toggle('hot', pct < 30);
      }, 200);
    },
    renderPlayer: function (v) {
      var p = v.pub, e = v.esc, pr = v.priv;
      if (p.phase === 'over') return '<h1>' + (p.won ? 'You saved the ship.' : 'Mission failed. Flight insurance pending.') + '</h1>' + (v.isBoss ? '<button class="primary" data-act=\'{"type":"again"}\'>Fly again</button><button class="ghost" data-sys=\'{"sys":"lobby"}\'>Pick another game</button>' : '');
      if (p.crew.indexOf(v.me) < 0) return '<h1>You\u2019re on the next flight.</h1>' + v.fact();
      if (!pr) return '<h1>Booting your console…</h1>';
      return '<div class="mc-order" data-due="' + pr.due + '" data-span="' + pr.span + '"><small>Shout this</small><b>' + e(pr.order) + '!</b><div class="mc-timer"><i></i></div></div>' +
        '<p class="eyebrow">Your switches</p><div class="mc-panel">' + pr.panel.map(function (part) {
          return '<button class="mc-switch" data-act=\'' + e(JSON.stringify({ type: 'flip', part: part })) + '\'>' + e(part) + '</button>';
        }).join('') + '</div>';
    }
  });
})();
