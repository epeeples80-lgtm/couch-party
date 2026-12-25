/* Couch Party platform core.
 *
 * One screen (the TV) hosts a room and owns the game state. Phones join the
 * room with a code, send actions to the TV, and render whatever state the TV
 * broadcasts. Games are plug-ins registered with Party.registerGame(); see
 * games/template-game.js and the README for the API.
 */
(function () {
  'use strict';

  var CFG = window.PARTY_CONFIG || {};
  var APP = CFG.appName || 'Couch Party';
  var games = {};
  var gameOrder = [];
  var app, mode, transport, conn = 'wait', lastHtml = null, started = false, hold = false;
  var params = new URLSearchParams(location.search);
  var FORCE_LOCAL = params.has('local');
  // ?test=1 runs a separate throwaway room and identity, so a check never disturbs a real game on the same browser.
  var TEST = params.has('test'), HOSTKEY = TEST ? 'cp-host-test' : 'cp-host', PLAYERKEY = TEST ? 'cp-player-test' : 'cp-player';
  var COLORS = ['#ffb627', '#ff6b5e', '#4fd6a8', '#6cb8ff', '#f58cd0', '#b7e04a',
    '#ff9a4d', '#a694ff', '#3fd0e0', '#ffd97a', '#e97b9c', '#8fe3b0'];
  var BOT_NAMES = ['Robo Ray', 'Botsy', 'Sprocket', 'Gizmo', 'Widget', 'Beep'];
  var MAX_PLAYERS = 12;
  var factSeed = Math.floor(Math.random() * 1000);

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function newCode() {
    var a = 'ABCDEFGHJKLMNPQRSTVWXYZ', c = '';
    for (var i = 0; i < 4; i++) c += a[Math.floor(Math.random() * a.length)];
    return c;
  }
  function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function joinUrl(code) {
    return location.origin + location.pathname + '?room=' + code + (FORCE_LOCAL ? '&local=1' : '') + (params.has('all') ? '&all=1' : '') + (TEST ? '&test=1' : '');
  }
  function isLocal() { return FORCE_LOCAL || !window.supabase || !CFG.supabaseUrl || !CFG.supabaseKey; }

  /* ---------- the letter race: everyone vs The Game, first to spell COUCH PARTY ---------- */
  var PHRASE = 'COUCHPARTY';
  var spell = {
    PHRASE: PHRASE,
    fresh: function () { return { team: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], game: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }; },
    bag: function () { return shuffle(PHRASE.split('')); },
    // Give a specific letter. Returns true if that side still needed it.
    give: function (b, side, letter) {
      for (var i = 0; i < 10; i++) if (PHRASE[i] === letter && !b[side][i]) { b[side][i] = 1; return true; }
      return false;
    },
    // Give any letter that side still needs. Returns the letter, or null.
    giveAny: function (b, side) {
      var open = []; b[side].forEach(function (v, i) { if (!v) open.push(i); });
      if (!open.length) return null;
      var i = pick(open); b[side][i] = 1; return PHRASE[i];
    },
    take: function (b, side, letter) {
      for (var i = 9; i >= 0; i--) if (PHRASE[i] === letter && b[side][i]) { b[side][i] = 0; return; }
    },
    done: function (b, side) { return b[side].every(Boolean); },
    needs: function (b, side) { return PHRASE.split('').filter(function (c, i) { return !b[side][i]; }); },
    html: function (b) {
      function row(side, label) {
        var need = spell.needs(b, side);
        return '<div class="sp-row ' + side + '"><span class="sp-name">' + label + '</span><div class="sp-tiles">' +
          PHRASE.split('').map(function (c, i) { return (i === 5 ? '<i class="sp-gap"></i>' : '') + '<b class="' + (b[side][i] ? 'on' : '') + '">' + c + '</b>'; }).join('') +
          '</div><span class="sp-need">' + (need.length ? 'Needs ' + need.join(' ') : 'Done') + '</span></div>';
      }
      return '<div class="sp">' + row('team', 'Team') + row('game', 'The Game') + '</div>';
    }
  };
  // The fact's HTML never changes, so it never forces a redraw. The text is swapped in place.
  function factNow() { var f = window.PARTY_FACTS || []; return f.length ? f[(Math.floor(Date.now() / 14000) + factSeed) % f.length] : ''; }
  function factHtml() {
    if (!(window.PARTY_FACTS || []).length) return '';
    return '<aside class="fact"><b>While you wait</b><span data-fact></span></aside>';
  }
  function tickFacts() {
    var t = factNow(), els = document.querySelectorAll('[data-fact]');
    for (var i = 0; i < els.length; i++) if (els[i].textContent !== t) els[i].textContent = t;
  }
  function confetti() {
    var out = '<div class="confetti" aria-hidden="true">';
    for (var i = 0; i < 36; i++) out += '<i style="--x:' + ((i * 37) % 100) + ';--d:' + ((i * 13) % 30) / 10 + 's;--c:' + COLORS[i % COLORS.length] + ';--r:' + ((i * 53) % 360) + 'deg"></i>';
    return out + '</div>';
  }

  /* ---------- transport: Supabase Realtime broadcast, or same-browser demo ---------- */
  var sb = null;
  function freshClient() {
    if (isLocal()) return;
    if (sb) { try { sb.removeAllChannels(); sb.realtime.disconnect(); } catch (e) { } }
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } }
    });
  }
  // Timers that keep running when the TV's browser tab is in the background.
  function ticker(fn, ms) {
    try {
      var w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},' + ms + ')'], { type: 'text/javascript' })));
      w.onmessage = fn; return;
    } catch (e) { }
    setInterval(fn, ms);
  }
  function makeTransport(code, onMsg, onStatus) {
    if (isLocal()) {
      var bc = new BroadcastChannel('couch-party-' + code);
      bc.onmessage = function (e) { onMsg(e.data); };
      setTimeout(function () { onStatus('on'); }, 0);
      return { send: function (m) { bc.postMessage(m); }, close: function () { bc.close(); } };
    }
    if (!sb) freshClient();
    var ch = sb.channel('couch-party-' + code, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'm' }, function (e) { onMsg(e.payload); });
    ch.subscribe(function (st) {
      onStatus(st === 'SUBSCRIBED' ? 'on' : (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') ? 'off' : 'wait');
    });
    return {
      send: function (m) { try { ch.send({ type: 'broadcast', event: 'm', payload: m }); } catch (e) { } },
      close: function () { try { sb.removeChannel(ch); } catch (e) { } }
    };
  }

  /* =====================================================================
   * HOST (the TV)
   * ===================================================================== */
  var hostGen = 0, hostId = rid(), hostBorn = Date.now(), deposed = false, offSince = 0, lastBotAdd = 0;
  var H = null, seen = {}, hostLocal = {}, hostUi = {}, botDue = {}, privT = {}, lastSfx = 0, audio = null;

  function freshRoom() {
    return {
      s: { code: newCode(), phase: 'lobby', gameId: gameOrder[0] || null, opts: {}, players: [], vip: null, game: null, run: 0, champ: {}, sfx: null },
      secret: null, priv: {}, keys: {}, at: Date.now()
    };
  }
  function defaultOpts(g) {
    var o = {};
    (g && g.options || []).forEach(function (op) { o[op.id] = op.def; });
    return o;
  }
  function hostInit() {
    var saved = load(HOSTKEY);
    H = (saved && saved.s && Date.now() - saved.at < 8 * 3600e3) ? saved : freshRoom();
    if (!games[H.s.gameId]) { H.s.gameId = gameOrder[0] || null; H.s.phase = 'lobby'; H.s.game = null; }
    if (H.s.phase === 'lobby') H.s.opts = Object.assign(defaultOpts(games[H.s.gameId]), H.s.opts);
    H.keys = H.keys || {}; H.priv = H.priv || {}; H.s.champ = H.s.champ || {};
    lastSfx = H.s.sfx ? H.s.sfx.n : 0;
    H.s.players.forEach(function (p) { seen[p.id] = Date.now(); });
    hostConnect();
    ticker(heartbeat, 3000);
    ticker(hostTick, 400);
  }
  function hostConnect() {
    conn = 'wait'; offSince = Date.now();
    var gen = hostGen = hostGen + 1;
    Object.keys(privT).forEach(function (id) { try { privT[id].t.close(); } catch (e) { } }); privT = {};
    if (transport) { try { transport.close(); } catch (e) { } }
    freshClient();
    transport = makeTransport(H.s.code, function (m) { if (gen === hostGen) hostOnMsg(m); }, function (st) {
      if (gen !== hostGen) return;
      conn = st; offSince = st === 'on' ? 0 : (offSince || Date.now());
      if (st === 'on') { transport.send({ t: 'host', h: [hostId, hostBorn] }); pushState(); }
      render();
    });
    Object.keys(H.keys || {}).forEach(ensurePriv);
  }
  function pushState() { if (transport && !deposed) transport.send({ t: 'state', s: H.s, h: [hostId, hostBorn] }); }
  /* Private info: each phone listens on its own channel, named with a secret
   * only that phone and the TV know. Roles and hidden cards go there, never
   * into the shared state. */
  function ensurePriv(pid) {
    var k = H.keys[pid]; if (!k) return;
    if (privT[pid] && privT[pid].k === k) return;
    if (privT[pid]) privT[pid].t.close();
    var o = privT[pid] = { k: k, on: false, last: '' };
    o.t = makeTransport(H.s.code + '-' + k, function () { }, function (st) { o.on = st === 'on'; if (o.on) sendPriv(pid, true); });
  }
  function sendPriv(pid, force) {
    var o = privT[pid]; if (!o || !o.on) return;
    var d = { run: H.s.run, d: (H.priv && H.priv[pid]) || null }, js = JSON.stringify(d);
    if (force || js !== o.last) { o.t.send({ t: 'priv', p: d }); o.last = js; }
  }
  function commit() { if (deposed) return; H.at = Date.now(); save(HOSTKEY, H); pushState(); Object.keys(privT).forEach(function (id) { sendPriv(id); }); render(); }
  function heartbeat() {
    if (deposed) return;
    if (offSince && Date.now() - offSince > 20000) { hostConnect(); return; }   // the TV's own connection died: rebuild it
    var changed = false, now = Date.now();
    H.s.players.forEach(function (p) {
      var on = p.bot || now - (seen[p.id] || 0) < 16000;
      if (p.on !== on) { p.on = on; changed = true; }
    });
    if (changed) commit(); else pushState();
    Object.keys(privT).forEach(function (id) { sendPriv(id, true); });
  }
  // Bot test mode: a room with bots and no people. Every game runs, bots take every role, and the TV advances itself.
  function autoMode(st) { st = st || (H && H.s); return !!st && st.players.length > 0 && !st.players.some(function (p) { return !p.bot; }); }
  function seated(s, g) { return autoMode(s) ? s.players : s.players.filter(function (p) { return !(g && g.noBots && p.bot); }); }
  function hostCtx() {
    var g = games[H.s.gameId];
    return {
      pub: H.s.game, secret: H.secret, priv: H.priv, opts: H.s.opts, now: Date.now(),
      players: seated(H.s, g).map(function (p) { return { id: p.id, name: p.name, bot: !!p.bot }; }),
      humans: (autoMode() ? H.s.players : H.s.players.filter(function (p) { return !p.bot; })).map(function (p) { return { id: p.id, name: p.name }; }),
      // Championship points that carry across games for the whole session.
      award: function (pid, n) { if (n > 0 && (autoMode() || String(pid).indexOf('bot-') !== 0)) H.s.champ[pid] = (H.s.champ[pid] || 0) + n; },
      awardRank: function (scores) {
        var ids = H.s.players.filter(function (p) { return !p.bot && scores[p.id] != null; }).map(function (p) { return p.id; })
          .sort(function (a, b) { return scores[b] - scores[a]; });
        [3, 2, 1].forEach(function (n, i) { if (ids[i]) H.s.champ[ids[i]] = (H.s.champ[ids[i]] || 0) + n; });
      },
      sfx: function (k) { H.s.sfx = { k: k, n: (H.s.sfx ? H.s.sfx.n : 0) + 1 }; },
      isBoss: function (pid) { return pid === 'host' || pid === H.s.vip; },
      isBot: function (pid) { return H.s.players.some(function (p) { return p.id === pid && p.bot; }); },
      commit: commit, shuffle: shuffle, pick: pick, spell: spell,
      toLobby: function () { H.s.phase = 'lobby'; H.s.game = null; H.secret = null; H.priv = {}; commit(); }
    };
  }
  var botLocal = {}, scratch = null, introAt = 0;
  // A bot with no scripted move plays the way a person would: the TV draws that bot's phone screen off-screen and presses a button on it.
  function uiMoves(g, pid) {
    scratch = scratch || document.createElement('div');
    var v = pid === 'host' ? view('host', hostLocal) : view(pid, botLocal[pid] = botLocal[pid] || {}, H.s, (H.priv && H.priv[pid]) || null);
    try { scratch.innerHTML = pid === 'host' ? g.renderHost(v) : g.renderPlayer(v); } catch (e) { return { v: v, els: [] }; }
    var els = [].slice.call(scratch.querySelectorAll(pid === 'host' ? '[data-act]' : '[data-act],[data-local]')).filter(function (el) {
      if (el.disabled || (el.dataset.act || '').indexOf('"again"') >= 0) return false;
      if (el.closest('[data-extra]') || el.dataset.undo || (el.classList.contains('on') && !el.classList.contains('primary'))) return false;   // optional side controls: bots leave them alone
      return el.tagName === 'FORM' || !el.closest('form');
    });
    return { v: v, els: els };
  }
  function uiPress(g, pid) {
    var m = uiMoves(g, pid); if (!m.els.length) return;
    var prim = m.els.filter(function (el) { return el.classList.contains('primary') || el.tagName === 'FORM'; });
    var el = prim.length && Math.random() < 0.7 ? pick(prim) : pick(m.els), out = null;
    if (el.tagName === 'FORM') {
      var data = {};
      [].forEach.call(el.querySelectorAll('input'), function (inp) {
        var n = Number(inp.getAttribute('maxlength')) || 3, digits = '';
        if (/numeric|decimal/.test(inp.getAttribute('inputmode') || '')) { for (var i = 0; i < Math.min(n, 6); i++) digits += Math.floor(Math.random() * 10); data[inp.name] = digits; }
        else data[inp.name] = pick(['beep', 'boop', 'toaster', 'sprocket', 'gravy', 'kazoo']);
      });
      out = g.onLocal && g.onLocal(m.v, el.dataset.local, el.dataset.arg, data);
    } else if (el.dataset.act) { try { out = JSON.parse(el.dataset.act); } catch (e) { } if (out && out.sys) out = null; }
    else if (g.onLocal) out = g.onLocal(m.v, el.dataset.local, el.dataset.arg);
    if (out) g.onAction(hostCtx(), pid, out);
  }
  function hostTick() {
    if (deposed) return;
    var g = games[H.s.gameId], auto = autoMode(), now = Date.now();
    if (auto && H.s.phase === 'intro') { introAt = introAt || now; if (now - introAt > 3500) { introAt = 0; beginGame(g); } return; }
    introAt = 0;
    if (H.s.phase !== 'play' || !g) return;
    try {
      if (g.tick) g.tick(hostCtx());
      var busy = false;
      H.s.players.forEach(function (p) {
        if (!p.bot || H.s.phase !== 'play' || (g.noBots && !auto)) return;
        var scripted = g.botAct && g.botAct(hostCtx(), p.id);
        if (!scripted && !(auto && uiMoves(g, p.id).els.length)) { delete botDue[p.id]; return; }
        busy = true;
        if (!botDue[p.id]) botDue[p.id] = now + (auto ? 500 + Math.random() * 900 : 1500 + Math.random() * 3500);
        else if (now >= botDue[p.id]) {
          delete botDue[p.id];
          if (scripted) g.onAction(hostCtx(), p.id, g.botAct(hostCtx(), p.id) || scripted); else uiPress(g, p.id);
        }
      });
      // In bot test mode the TV presses its own buttons, but only once every bot is done.
      if (auto && H.s.phase === 'play' && uiMoves(g, 'host').els.length) {
        if (busy && !botDue._tv) botDue._tv = now + 15000;   // safety net so a test run can never hang
        else if (!busy && (!botDue._tv || botDue._tv - now > 2600)) botDue._tv = now + 2600;
        else if (now >= botDue._tv) { delete botDue._tv; uiPress(g, 'host'); }
      } else delete botDue._tv;
    } catch (e) { console.error(e); }
  }
  function hostOnMsg(m) {
    if (!m || typeof m !== 'object' || deposed) return;
    // Another screen is running this same room. Two TVs fighting over one room is what makes phones flicker
    // and players appear twice, so the older one steps aside and the newest one carries on.
    if ((m.t === 'state' || m.t === 'host') && m.h && m.h[0] !== hostId) {
      if (m.h[1] > hostBorn || (m.h[1] === hostBorn && m.h[0] > hostId)) { deposed = true; lastHtml = null; if (window.PartyAudio) PartyAudio.music(null); render(); }
      else transport.send({ t: 'host', h: [hostId, hostBorn] });
      return;
    }
    if (m.t === 'state' || m.t === 'host') return;
    var s = H.s, p;
    if (m.t === 'hello') {
      var name = cleanName(m.name);
      if (!m.pid || !name || String(m.pid).indexOf('bot-') === 0) return;
      H.kicked = H.kicked || {};
      if (H.kicked[m.pid]) { if (m.again) delete H.kicked[m.pid]; else { transport.send({ t: 'nope', pid: m.pid, why: 'You were removed from this room.' }); return; } }
      seen[m.pid] = Date.now();
      if (typeof m.k === 'string' && m.k.length >= 8 && m.k.length <= 40) { H.keys[m.pid] = m.k; ensurePriv(m.pid); }
      p = s.players.find(function (x) { return x.id === m.pid; });
      if (p) { p.name = name; p.on = true; }
      else {
        if (s.players.length >= MAX_PLAYERS) { transport.send({ t: 'nope', pid: m.pid, why: 'This room is full.' }); return; }
        s.players.push({ id: m.pid, name: name, color: freeColor(), on: true });
        if (!s.vip) s.vip = m.pid;
      }
      commit();
    } else if (m.t === 'ping') {
      seen[m.pid] = Date.now();
    } else if (m.t === 'leave') {
      if (s.phase === 'lobby') removePlayer(m.pid);
    } else if (m.t === 'act' && m.a) {
      if (m.pid !== 'host' && !s.players.some(function (x) { return x.id === m.pid && !x.bot; })) return;
      seen[m.pid] = Date.now();
      if (m.a.sys) sysAction(m.pid, m.a);
      else if (s.phase === 'play' && games[s.gameId]) {
        try { games[s.gameId].onAction(hostCtx(), m.pid, m.a); } catch (e) { console.error(e); }
      }
    }
  }
  function freeColor() {
    var used = H.s.players.map(function (x) { return x.color; });
    return COLORS.find(function (c) { return used.indexOf(c) < 0; }) || COLORS[0];
  }
  function removePlayer(pid) {
    var s = H.s;
    s.players = s.players.filter(function (x) { return x.id !== pid; });
    if (s.vip === pid) { var h = s.players.find(function (x) { return !x.bot; }); s.vip = h ? h.id : null; }
    commit();
  }
  function sysAction(pid, a) {
    var s = H.s, boss = pid === 'host' || pid === s.vip, g;
    if (!boss) return;
    if (a.sys === 'pick' && s.phase === 'lobby' && games[a.game]) {
      s.gameId = a.game; s.opts = defaultOpts(games[a.game]); commit();
    } else if (a.sys === 'opt' && s.phase === 'lobby') {
      g = games[s.gameId];
      var op = (g.options || []).find(function (o) { return o.id === a.id; });
      if (op && op.choices.some(function (c) { return c.v === a.v; })) { s.opts[a.id] = a.v; commit(); }
    } else if (a.sys === 'start' && s.phase === 'lobby') {
      g = games[s.gameId];
      if (!g || seated(s, g).length < (g.minPlayers || 2)) return;
      s.opts = Object.assign(defaultOpts(g), s.opts);
      if (g.howTo) { s.phase = 'intro'; commit(); } else beginGame(g);
    } else if (a.sys === 'go' && s.phase === 'intro') {
      beginGame(games[s.gameId]);
    } else if (a.sys === 'lobby') {
      s.phase = 'lobby'; s.game = null; H.secret = null; H.priv = {}; commit();
    } else if (a.sys === 'resetchamp' && s.phase === 'lobby') {
      s.champ = {}; commit();
    } else if (a.sys === 'addbot' && s.phase === 'lobby' && s.players.length < MAX_PLAYERS && Date.now() - lastBotAdd > 250) {
      lastBotAdd = Date.now();
      var taken = s.players.map(function (x) { return x.name; });
      var nm = BOT_NAMES.find(function (n) { return taken.indexOf(n) < 0; });
      if (!nm) return;
      s.players.push({ id: 'bot-' + rid(), name: nm, color: freeColor(), on: true, bot: true }); commit();
    } else if (a.sys === 'rmbot' && s.phase === 'lobby') {
      var bots = s.players.filter(function (x) { return x.bot; });
      if (bots.length) removePlayer(bots[bots.length - 1].id);
    } else if (a.sys === 'kick' && pid === 'host' && s.phase === 'lobby') {
      H.kicked = H.kicked || {}; H.kicked[a.pid] = 1;
      transport.send({ t: 'nope', pid: a.pid, why: 'You were removed from this room.' });
      removePlayer(a.pid);
    } else if (a.sys === 'newroom' && pid === 'host') {
      H = freshRoom(); seen = {}; hostLocal = {}; save(HOSTKEY, H); hostConnect(); render();
    }
  }
  function beginGame(g) {
    var s = H.s;
    s.phase = 'play'; s.run++; s.game = {}; H.secret = {}; H.priv = {}; botDue = {}; botLocal = {};
    g.setup(hostCtx());
    commit();
  }
  function hostSend(a) { hostOnMsg({ t: 'act', pid: 'host', a: a }); }
  function beep(k) { if (window.PartyAudio) PartyAudio.sting(k); }

  /* ---------- shared rendering ---------- */
  var qrCache = {};
  function qrSvg(url) {
    if (qrCache[url]) return qrCache[url];
    if (!window.qrcode) return '';
    var q = window.qrcode(0, 'M'); q.addData(url); q.make();
    return (qrCache[url] = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
  }
  function connDot() {
    var label = conn === 'on' ? (isLocal() ? 'Demo mode, this browser only' : 'Live') : conn === 'off' ? 'Offline, retrying' : 'Connecting';
    return '<span class="conn conn-' + conn + '"><i></i>' + label + '</span>';
  }
  function chip(p, extra) {
    return '<span class="chip' + (p.on === false ? ' away' : '') + (p.bot ? ' bot' : '') + '" style="--c:' + esc(p.color) + '">' +
      '<b>' + (p.bot ? '\u2699' : esc(p.name.charAt(0).toUpperCase())) + '</b>' + esc(p.name) + (extra || '') + '</span>';
  }
  function view(me, local, sOver, privOver) {
    var s = sOver || (me === 'host' ? H.s : P.s);
    return {
      pub: s.game, players: s.players, opts: s.opts, me: me, local: local,
      isHost: me === 'host', isBoss: me === 'host' || me === s.vip, esc: esc, chip: chip, now: Date.now(),
      spell: spell, fact: factHtml, confetti: confetti,
      priv: privOver !== undefined ? privOver : me === 'host' ? null : (P.priv && P.priv.run === s.run ? P.priv.d : null),
      // Ranked list of players by a score map. fmt turns a number into text.
      rank: function (scores, fmt) {
        return '<ol class="rank">' + s.players.filter(function (p) { return scores[p.id] != null; })
          .sort(function (a, b) { return scores[b.id] - scores[a.id]; })
          .map(function (p, i) { return '<li' + (i === 0 ? ' class="top"' : '') + '>' + chip(p) + '<b>' + esc(fmt ? fmt(scores[p.id]) : scores[p.id]) + '</b></li>'; }).join('') + '</ol>';
      },
      player: function (id) { return s.players.find(function (p) { return p.id === id; }) || { id: id, name: 'Someone', color: '#999' }; }
    };
  }
  function sysBtn(obj) { return " data-sys='" + esc(JSON.stringify(obj)) + "'"; }
  function optionsHtml(s, g) {
    return (g.options || []).map(function (op) {
      return '<div class="opt"><span>' + esc(op.label) + '</span><div class="seg">' + op.choices.map(function (c) {
        return '<button class="' + (s.opts[op.id] === c.v ? 'on' : '') + '"' + sysBtn({ sys: 'opt', id: op.id, v: c.v }) + '>' + esc(c.label) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
  }
  function gameCards(s) {
    return gameOrder.map(function (id) {
      var gg = games[id];
      return '<button class="gamecard' + (id === s.gameId ? ' on' : '') + '" style="--g:' + esc(gg.color || '#ffb627') + '"' + sysBtn({ sys: 'pick', game: id }) + '><strong>' + esc(gg.name) + '</strong></button>';
    }).join('');
  }
  // Everything a table needs to decide whether to play this one.
  function gameInfo(g) {
    if (!g) return '';
    var bits = [(g.minPlayers || 2) + '+ players', g.time || '', g.kind || (g.versus ? 'Everyone vs The Game' : ''), g.noBots ? 'Human players only (except bot test)' : 'Bots can fill seats'].filter(Boolean);
    return '<div class="ginfo" style="--g:' + esc(g.color || '#ffb627') + '"><h2>' + esc(g.name) + '</h2><p class="gtag">' + esc(g.tagline || '') + '</p>' +
      '<p class="gmeta">' + bits.map(esc).join(' \u00b7 ') + '</p>' + (g.howTo ? '<ol class="howto">' + g.howTo.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' : '') + '</div>';
  }
  function startLabel(s, g) {
    var need = g ? (g.minPlayers || 2) : 2;
    if (!g) return { ok: false, text: 'Pick a game' };
    var have = seated(s, g).length;
    if (have < need) return { ok: false, text: 'Need ' + (need - have) + ' more ' + (g.noBots ? 'human ' : '') + ((need - have) === 1 ? 'player' : 'players') };
    return { ok: true, text: 'Start ' + g.name };
  }
  function hostHtml() {
    if (deposed) return '<div class="tv"><main class="stage intro"><p class="eyebrow">Room ' + esc(H.s.code) + '</p><h1 class="introname">This room is open on another screen.</h1>' +
      '<p class="gm-rule">Only one screen can run a room, so this one has stepped aside. Close this tab, or bring the game back here.</p>' +
      '<div class="po-actions"><button class="primary xl" data-ui="takeover">Run the room on this screen</button></div></main></div>';
    var s = H.s, g = games[s.gameId], url = joinUrl(s.code);
    var shortUrl = (location.host + location.pathname).replace(/\/index\.html$/, '/').replace(/\/$/, '');
    var head = '<header class="tv-head"><div class="brand">' + esc(APP) + '</div>' +
      '<div class="tv-meta">' + connDot() +
      (s.phase === 'play' ? '<span class="joinhint">' + esc(g.name) + ' \u00b7 join at <b>' + esc(shortUrl) + '</b> code <b class="code-sm">' + esc(s.code) + '</b></span>' : '') +
      '<button class="ghost" data-ui="music">Music: ' + (window.PartyAudio && PartyAudio.musicOn() ? 'on' : 'off') + '</button><button class="ghost" data-ui="fs">Full screen</button></div></header>';
    if (s.sfx && s.sfx.n !== lastSfx) { lastSfx = s.sfx.n; beep(s.sfx.k); }
    if (window.PartyAudio) PartyAudio.music(s.players.length || s.phase !== 'lobby' ? s.gameId : 'lobby');
    if (s.phase === 'intro') {
      return '<div class="tv">' + head + '<main class="stage intro" style="--g:' + esc(g.color || '#ffb627') + '"><p class="eyebrow">How to play</p><h1 class="introname">' + esc(g.name) + '</h1>' +
        '<ol class="howto">' + g.howTo.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
        '<div class="po-actions"><button class="primary xl"' + sysBtn({ sys: 'go' }) + '>Start game</button>' +
        '<button class="ghost"' + sysBtn({ sys: 'lobby' }) + '>Back</button></div></main></div>';
    }
    if (s.phase === 'lobby') {
      var st = startLabel(s, g), bots = s.players.filter(function (p) { return p.bot; }).length;
      var champ = Object.keys(s.champ).length ? '<div class="champ"><p class="eyebrow">Championship</p>' + view('host', hostLocal).rank(s.champ, function (n) { return n + ' pts'; }) +
        '<button class="ghost"' + sysBtn({ sys: 'resetchamp' }) + '>Reset scores</button></div>' : '';
      return '<div class="tv">' + head + '<main class="lobby">' +
        '<section class="lobbyleft"><div class="joinbox"><div class="qr">' + qrSvg(url) + '</div>' +
        '<div class="joinsteps"><p class="eyebrow">Join on your phone</p>' +
        '<p class="step">Scan the QR code, or open</p><p class="url">' + esc(shortUrl) + '</p>' +
        '<p class="step">and enter</p><p class="code">' + esc(s.code) + '</p></div></div>' + (champ || factHtml()) + '</section>' +
        '<section class="lobbyside"><div><p class="eyebrow">Players ' + s.players.length + '</p><div class="chips big">' +
        (s.players.length ? s.players.map(function (p) {
          return '<button class="chipbtn" title="Remove ' + esc(p.name) + '"' + sysBtn({ sys: 'kick', pid: p.id }) + '>' +
            chip(p, p.id === s.vip ? '<em>leader</em>' : p.bot ? '<em>bot</em>' : '') + '</button>';
        }).join('') : '<p class="muted">Waiting for players. The first to join becomes the room leader and can start games from their phone.</p>') +
        '</div><div class="botrow"><button class="ghost"' + sysBtn({ sys: 'addbot' }) + '>Add bot</button>' +
        (bots ? '<button class="ghost"' + sysBtn({ sys: 'rmbot' }) + '>Remove bot</button>' : '') + '</div></div>' +
        '<div><p class="eyebrow">Games \u00b7 tap one to see how it plays</p><div class="gamegrid">' + gameCards(s) + '</div></div>' + (g ? optionsHtml(s, g) : '') +
        (autoMode() ? '<p class="botnote">Bot test mode: watch a full simulated game. Bots do not test fun or difficulty.</p>' : '') +
        '<div class="startrow"><button class="primary xl"' + sysBtn({ sys: 'start' }) + (st.ok ? '' : ' disabled') + '>' + esc(st.text) + '</button>' +
        '<button class="ghost"' + sysBtn({ sys: 'newroom' }) + '>New room code</button></div>' + gameInfo(g) +
        '</section></main></div>';
    }
    var body = '';
    try { body = g.renderHost(view('host', hostLocal)); } catch (e) { console.error(e); body = '<p class="muted">This game hit an error. Go back to the lobby and start again.</p>'; }
    return '<div class="tv">' + head + '<main class="stage game-' + esc(g.id) + '" style="--g:' + esc(g.color || '#ffb627') + '">' + body + '</main>' +
      (autoMode() ? '<p class="botnote">Automated test: bots are playing every role.</p>' : '') + '<footer class="tv-foot"><div class="chips">' + s.players.map(function (p) { return chip(p); }).join('') + '</div>' +
      '<button class="ghost" data-ui="end">' + (hostUi.confirmEnd ? 'Click again to end this game' : 'Back to lobby') + '</button></footer></div>';
  }

  /* =====================================================================
   * PLAYER (a phone)
   * ===================================================================== */
  var P = null;
  function playInit(code) {
    var me = load(PLAYERKEY) || {};
    if (!me.id) me.id = rid();
    if (!me.key) me.key = rid() + rid();
    save(PLAYERKEY, me);
    P = { key: me.key, priv: null, pt: null, id: me.id, name: cleanName(me.name), code: code, s: null, local: {}, run: null, joined: false, lastState: 0, since: Date.now(), nope: null, lastHello: 0 };
    if (P.name) playConnect();
    setInterval(function () {
      if (P.joined && transport && conn === 'on') transport.send({ t: 'ping', pid: P.id });
    }, 5000);
    setInterval(render, 1000);
    // The TV sends state every 3 seconds. If we hear nothing for 9, the connection is dead: rebuild it.
    setInterval(function () {
      if (!P.joined || document.hidden) return;
      var quiet = Date.now() - Math.max(P.lastState, P.since);
      if (quiet > 13000) playConnect();
    }, 3000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || !P.joined) return;
      hello(true);
      setTimeout(function () { if (!document.hidden && Date.now() - P.lastState > 8000) playConnect(); }, 8000);
    });
    window.addEventListener('online', function () { if (P.joined) playConnect(); });
  }
  function hello(force) {
    if (!transport || conn !== 'on' || P.nope) return;
    if (!force && Date.now() - P.lastHello < 2500) return;
    P.lastHello = Date.now();
    transport.send({ t: 'hello', pid: P.id, name: P.name, k: P.key, again: !!P.again });
  }
  function playConnect() {
    P.joined = true; P.since = Date.now();
    var gen = P.gen = (P.gen || 0) + 1;
    if (transport) { try { transport.close(); } catch (e) { } }
    if (P.pt) { try { P.pt.close(); } catch (e) { } P.pt = null; }
    transport = null; conn = 'wait';
    freshClient();
    transport = makeTransport(P.code, function (m) { if (gen === P.gen) playOnMsg(m); }, function (st) { if (gen !== P.gen) return; conn = st; if (st === 'on') hello(true); render(); });
    P.pt = makeTransport(P.code + '-' + P.key, function (m) { if (gen === P.gen && m && m.t === 'priv') { P.priv = m.p; render(); } }, function () { });
  }
  function playOnMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'nope' && m.pid === P.id) { P.nope = m.why; render(); return; }
    if (m.t !== 'state' || !m.s || m.s.code !== P.code) return;
    if (m.h) { if (P.hb && m.h[1] < P.hb[1]) return; P.hb = m.h; }
    P.s = m.s; P.lastState = Date.now();
    if (m.s.players.some(function (p) { return p.id === P.id; })) P.again = false;
    if (P.run !== m.s.run) {
      P.run = m.s.run;
      var sv = load('cp-local');
      P.local = (sv && sv.run === P.run && sv.code === P.code && sv.local) ? sv.local : {};
    }
    if (!m.s.players.some(function (p) { return p.id === P.id; })) hello(false);
    render();
  }
  // While the TV can't be heard, taps are dropped instead of queued. Queued taps used to arrive in a burst later,
  // which is how one "Add a bot" turned into several.
  function playSend(a) {
    if (!transport || Date.now() - P.lastState > 9000) { if (window.PartyAudio) PartyAudio.ui('no'); return; }
    transport.send({ t: 'act', pid: P.id, a: a });
  }

  function playHtml() {
    var top = '<header class="ph-head"><span class="brand">' + esc(APP) + '</span><span class="roomtag">Room ' + esc(P.code) + '</span></header>';
    if (!P.joined || P.renaming) {
      return '<div class="phone">' + top + '<main class="ph-main"><h1>' + (P.renaming ? 'Change your name' : 'What should we call you?') + '</h1>' +
        '<form data-ui="name" class="stack"><label for="nm" class="sr">Your name</label>' +
        '<input id="nm" name="name" maxlength="14" autocomplete="off" autocapitalize="words" placeholder="Your name" value="' + esc(P.renaming ? P.name : '') + '" required>' +
        '<button class="primary">' + (P.renaming ? 'Save name' : 'Join room ' + esc(P.code)) + '</button></form>' + (P.renaming ? '<button class="ghost" data-ui="norename">Cancel</button>' : '') + '</main></div>';
    }
    if (P.nope) return '<div class="phone">' + top + '<main class="ph-main"><h1>' + esc(P.nope) + '</h1><p class="muted">If that was a mistake, ask to be let back in.</p><button class="primary" data-ui="rejoin">Rejoin room ' + esc(P.code) + '</button><a class="btn ghost" href="' + esc(location.pathname) + '">Try another room</a></main></div>';
    var s = P.s, me = s && s.players.find(function (p) { return p.id === P.id; });
    if (!s || !me) {
      var late = Date.now() - P.since > 8000;
      return '<div class="phone">' + top + '<main class="ph-main"><h1>' + (late ? 'Can\u2019t find room ' + esc(P.code) : 'Finding the room…') + '</h1>' +
        (late ? '<p class="muted">Check the TV\u2019s four-letter room code. Keep the host screen open.</p><a class="btn ghost" href="' + esc(location.pathname) + '">Enter a different code</a>' : '<p class="muted">Connecting to the host screen...</p>') +
        '</main></div>';
    }
    var stale = Date.now() - P.lastState > 9000;
    var bar = '<header class="ph-head"><button class="mechip" data-ui="rename" title="Change your name" style="--c:' + esc(me.color) + '"><b>' + esc(me.name.charAt(0).toUpperCase()) + '</b>' + esc(me.name) + '<i>edit</i></button>' +
      '<span class="roomtag">Room ' + esc(s.code) + '</span></header>' +
      (stale ? '<p class="banner">Reconnecting to the TV…' + (Date.now() - P.lastState > 30000 ? ' <button data-ui="reload">Reload</button>' : '') + '</p>' : '');
    var boss = s.vip === P.id, g = games[s.gameId];
    if (s.phase === 'lobby') {
      var st = startLabel(s, g), bots = s.players.filter(function (p) { return p.bot; }).length;
      var inner = '<h1>You\u2019re in, ' + esc(me.name) + '.</h1>';
      if (boss) {
        inner += '<p class="muted">You\u2019re the room leader. Pick a game and start when everyone has joined.</p>' +
          '<div class="gamegrid ph">' + gameCards(s) + '</div>' + gameInfo(g) + (g ? optionsHtml(s, g) : '') +
          '<div class="row"><button class="ghost grow"' + sysBtn({ sys: 'addbot' }) + '>Add a bot</button>' +
          (bots ? '<button class="ghost grow"' + sysBtn({ sys: 'rmbot' }) + '>Remove bot</button>' : '') + '</div>' +
          '<button class="primary"' + sysBtn({ sys: 'start' }) + (st.ok ? '' : ' disabled') + '>' + esc(st.text) + '</button>';
      } else {
        var lead = s.players.find(function (p) { return p.id === s.vip; });
        inner += '<p class="muted">' + esc(lead ? lead.name : 'The leader') + ' is picking. Up next:</p>' + gameInfo(g);
      }
      inner += '<div class="chips">' + s.players.map(function (p) { return chip(p); }).join('') + '</div>' +
        (s.champ && s.champ[P.id] ? '<p class="muted">Your championship points: <b>' + s.champ[P.id] + '</b></p>' : '') + factHtml() +
        '<button class="ghost" data-ui="leave">Leave room</button>';
      return '<div class="phone">' + bar + '<main class="ph-main">' + inner + '</main></div>';
    }
    if (s.phase === 'intro') {
      return '<div class="phone">' + bar + '<main class="ph-main"><p class="eyebrow">How to play</p><h1>' + esc(g.name) + '</h1>' +
        '<ol class="howto">' + g.howTo.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
        (boss ? '<button class="primary"' + sysBtn({ sys: 'go' }) + '>Start game</button>' : '<p class="muted">The room leader will start the game.</p>') + '</main></div>';
    }
    var body = '';
    try { body = g.renderPlayer(view(P.id, P.local)); } catch (e) { console.error(e); body = '<p class="muted">Your phone hit an error. Refresh to reconnect to your seat.</p>'; }
    return '<div class="phone">' + bar + '<main class="ph-main">' + body + '</main></div>';
  }

  /* =====================================================================
   * HOME
   * ===================================================================== */
  function homeHtml() {
    return '<div class="home"><h1 class="logo">' + esc(APP) + '</h1>' +
      '<p class="lede">One TV. Everybody\u2019s phone. No downloads. No accounts. Just pick a game.</p>' +
      '<div class="homegrid"><section><h2>On the TV or laptop</h2><p class="muted">Open a room on the shared screen everyone can see.</p>' +
      '<a class="btn primary" href="#host">Host a room on this screen</a></section>' +
      '<section><h2>On your phone</h2><form data-ui="code" class="stack"><label for="rc" class="sr">Room code</label>' +
      '<input id="rc" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Room code" required>' +
      '<button class="primary">Join</button></form></section></div></div>';
  }

  /* =====================================================================
   * RENDER + EVENTS
   * ===================================================================== */
  function currentGame() { var s = mode === 'host' ? H.s : (P && P.s); return s && s.phase === 'play' ? games[s.gameId] : null; }
  function currentView() { return mode === 'host' ? view('host', hostLocal) : view(P.id, P.local); }
  var lastPtr = 0;
  function releaseHold() { hold = false; if (drag && drag.ghost) { drag.ghost.remove(); drag.el.classList.remove('dragging'); } drag = null; }
  var api = {
    hold: function (b) { hold = !!b; lastPtr = Date.now(); if (!hold) { keepLocal(); render(); } },
    send: function (a) { send(a); }
  };
  function mount() {
    var g = currentGame();
    if (g && g.mount) { try { g.mount(app, currentView(), api); } catch (e) { console.error(e); } }
  }
  function render() {
    if (!started) return;
    if (hold) { if (Date.now() - lastPtr < 3500) return; releaseHold(); }
    var html = mode === 'host' ? hostHtml() : mode === 'play' ? playHtml() : homeHtml();
    if (html === lastHtml) return;
    var a = document.activeElement, keep = null;
    if (a && a.id && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'range') keep = { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd };
    var sc = window.scrollY;
    app.innerHTML = html; lastHtml = html;
    if (keep) {
      var el = document.getElementById(keep.id);
      if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch (e) { } }
    }
    window.scrollTo(0, sc);
    var ts = mode === 'host' ? H.s : mode === 'play' ? P.s : null;
    tickFacts();
    document.body.className = 'mode-' + mode + (ts && ts.gameId && (ts.phase !== 'lobby' || ts.players.length) ? ' g-' + ts.gameId : '');
    mount();
  }
  function send(a) { if (mode === 'host') hostSend(a); else playSend(a); }
  function keepLocal() { if (mode === 'play' && P && P.run != null) save('cp-local', { run: P.run, code: P.code, local: P.local }); }
  function localCall(name, arg, form) {
    var g = currentGame(); if (!g || !g.onLocal) return;
    var out = g.onLocal(currentView(), name, arg, form);
    if (out) send(out);
    keepLocal(); render(); mount();
  }
  var suppressClick = false;
  function onClick(e) {
    if (suppressClick) return;
    var t = e.target.closest('[data-sys],[data-act],[data-local],[data-ui]');
    if (!t || t.disabled || t.tagName === 'FORM') return;
    if (window.PartyAudio) { PartyAudio.unlock(); PartyAudio.ui(t.dataset.ui === 'end' || t.dataset.ui === 'leave' ? 'back' : t.classList.contains('primary') ? 'ok' : t.dataset.local === 'place' || t.dataset.local === 'unplace' ? 'pop' : 'tap'); }
    if (mode === 'host' && navigator.wakeLock && !hostUi.wake) { hostUi.wake = true; navigator.wakeLock.request('screen').catch(function () { }); }
    if (t.dataset.sys) { try { send(JSON.parse(t.dataset.sys)); } catch (err) { } }
    else if (t.dataset.act) { try { send(JSON.parse(t.dataset.act)); } catch (err) { } }
    else if (t.dataset.local) localCall(t.dataset.local, t.dataset.arg);
    else if (t.dataset.ui === 'music') { PartyAudio.toggleMusic(); lastHtml = null; render(); }
    else if (t.dataset.ui === 'fs') {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () { });
    } else if (t.dataset.ui === 'end') {
      if (hostUi.confirmEnd) { hostUi.confirmEnd = false; hostSend({ sys: 'lobby' }); }
      else { hostUi.confirmEnd = true; setTimeout(function () { hostUi.confirmEnd = false; render(); }, 3500); render(); }
    } else if (t.dataset.ui === 'rename') { P.renaming = true; render(); }
    else if (t.dataset.ui === 'norename') { P.renaming = false; render(); }
    else if (t.dataset.ui === 'reload' || t.dataset.ui === 'takeover') { location.reload(); }
    else if (t.dataset.ui === 'rejoin') {
      P.nope = null; P.again = true; hello(true); render();
    } else if (t.dataset.ui === 'leave') {
      transport.send({ t: 'leave', pid: P.id });
      location.href = location.pathname + (FORCE_LOCAL ? '?local=1' : '');
    }
  }
  function onSubmit(e) {
    var f = e.target; if (!f.dataset) return;
    e.preventDefault();
    if (window.PartyAudio) { PartyAudio.unlock(); PartyAudio.ui('ok'); }
    var data = {}; new FormData(f).forEach(function (v, k) { data[k] = String(v); });
    if (f.dataset.ui === 'name') {
      var n = cleanName(data.name); if (!n) return;
      P.name = n; save(PLAYERKEY, { id: P.id, name: n, key: P.key });
      if (P.renaming) { P.renaming = false; hello(true); } else playConnect();
      render();
    } else if (f.dataset.ui === 'code') {
      var c = data.code.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return;
      location.href = location.pathname + '?room=' + c + (FORCE_LOCAL ? '&local=1' : '');
    } else if (f.dataset.local) {
      f.reset(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      localCall(f.dataset.local, f.dataset.arg, data);
    }
  }
  // Sliders and other live inputs: tell the game without re-rendering.
  function onInput(e) {
    var t = e.target; if (!t.dataset || !t.dataset.input) return;
    var g = currentGame(); if (g && g.onLocal) { g.onLocal(currentView(), t.dataset.input, t.value); keepLocal(); }
  }
  /* Drag and drop: any [data-drag="id"] can be dropped on a [data-drop="id"].
   * The game gets onLocal(view, 'drop', dragId, {to: dropId}). */
  var drag = null;
  function onDown(e) {
    lastPtr = Date.now();
    if (drag && drag.ghost) releaseHold();
    var t = e.target.closest('[data-drag]'); if (!t) return;
    drag = { el: t, id: t.dataset.drag, x: e.clientX, y: e.clientY, ghost: null };
  }
  function onMove(e) {
    lastPtr = Date.now();
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 10) return;
      var r = drag.el.getBoundingClientRect();
      drag.ox = drag.x - r.left; drag.oy = drag.y - r.top;
      drag.ghost = drag.el.cloneNode(true);
      drag.ghost.className += ' ghost-drag';
      drag.ghost.style.cssText = 'position:fixed;left:0;top:0;width:' + r.width + 'px;pointer-events:none;z-index:99;margin:0';
      document.body.appendChild(drag.ghost);
      drag.el.classList.add('dragging');
      hold = true;
    }
    e.preventDefault();
    drag.ghost.style.transform = 'translate(' + (e.clientX - drag.ox) + 'px,' + (e.clientY - drag.oy) + 'px) rotate(-2deg)';
    var under = document.elementFromPoint(e.clientX, e.clientY), d = under && under.closest('[data-drop]');
    if (drag.over && drag.over !== d) drag.over.classList.remove('over');
    if (d) d.classList.add('over');
    drag.over = d;
  }
  function onUp(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.ghost) return;
    d.ghost.remove(); d.el.classList.remove('dragging'); if (d.over) d.over.classList.remove('over');
    hold = false; suppressClick = true; setTimeout(function () { suppressClick = false; }, 60);
    var under = document.elementFromPoint(e.clientX, e.clientY), t = under && under.closest('[data-drop]');
    if (window.PartyAudio) PartyAudio.ui(t ? 'pop' : 'no');
    if (t) localCall('drop', d.id, { to: t.dataset.drop }); else render();
  }
  function route() {
    var code = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    var next = code.length === 4 ? 'play' : location.hash === '#host' ? 'host' : 'home';
    if (next === mode) return;
    if (mode) { location.reload(); return; }
    mode = next;
    if (mode === 'host') hostInit(); else if (mode === 'play') playInit(code);
    render();
  }

  window.Party = {
    registerGame: function (def) {
      if (!def || !def.id) return;
      if ((CFG.shelved || []).indexOf(def.id) >= 0 && !params.has('all')) return;   // shelved: still in the code, not in the lobby
      if (!games[def.id]) gameOrder.push(def.id);
      games[def.id] = def;
      if (started) render();
    },
    start: function () {
      app = document.getElementById('app');
      started = true;
      document.addEventListener('click', onClick);
      document.addEventListener('submit', onSubmit);
      document.addEventListener('input', onInput);
      document.addEventListener('pointerdown', onDown);
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('visibilitychange', function () { if (document.hidden && hold) releaseHold(); });
      setInterval(tickFacts, 1000);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
      window.addEventListener('hashchange', route);
      route();
    },
    esc: esc, shuffle: shuffle, pick: pick, spell: spell
  };
})();
