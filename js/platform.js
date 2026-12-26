/* Couch Party platform core.
 *
 * One screen (the TV) hosts a room and owns the game state. Phones join the
 * room with a code, send actions to the TV, and render whatever state the TV
 * broadcasts. Games are plug-ins registered with Party.registerGame(); see
 * games/template-game.js and the README for the API.
 *
 * Who can do what (the short version, the README has the rest):
 *  - Every phone and every TV makes its own key pair the first time it loads.
 *    A player's id is the fingerprint of their public key, and every message
 *    a phone sends is signed, so nobody can act as another player.
 *  - Everything the TV sends is signed too. Phones only believe the TV whose
 *    key fingerprint came with the QR code (or, for a typed code, the first
 *    TV they hear for that room).
 *  - Private info (roles, hidden words) is encrypted for one phone at a time.
 *  - TV-only buttons (remove a player, new room) never travel over the
 *    network at all, so no phone can press them.
 */
(function () {
  'use strict';

  var CFG = window.PARTY_CONFIG || {};
  var APP = CFG.appName || 'Couch Party';
  var VER = ((document.currentScript && /[?&]v=([\w.]+)/.exec(document.currentScript.src || '')) || [])[1] || '0';
  var PROTO = 2;   // message format. The TV and the phones must run the same one.
  var games = Object.create(null);
  var gameOrder = [];
  var app, mode, transport, conn = 'wait', lastHtml = null, started = false, hold = false, fatal = null;
  var params = new URLSearchParams(location.search);
  var FORCE_LOCAL = params.has('local');
  // ?test=1 runs a separate throwaway room and identity, so a check never disturbs a real game on the same browser.
  var TEST = params.has('test'), HOSTKEY = TEST ? 'cp-host-test' : 'cp-host', PLAYERKEY = TEST ? 'cp-player-test' : 'cp-player',
    HOSTIDKEY = TEST ? 'cp-hostid-test' : 'cp-hostid';
  var COLORS = ['#ffb627', '#ff6b5e', '#4fd6a8', '#6cb8ff', '#f58cd0', '#b7e04a',
    '#ff9a4d', '#a694ff', '#3fd0e0', '#ffd97a', '#e97b9c', '#8fe3b0'];
  var BOT_NAMES = ['Robo Ray', 'Botsy', 'Sprocket', 'Gizmo', 'Widget', 'Beep'];
  var MAX_PLAYERS = 12;
  var MAX_IN = 200000;       // largest message the TV will even look at, in characters
  var MAX_OUT = 240000;      // the sync service drops anything bigger than about 250 KB
  var factSeed = Math.floor(Math.random() * 1000);

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function sessGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  function hex(buf, n) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < (n || b.length); i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  function rnd(n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
  function rid() { var a = new Uint8Array(9); crypto.getRandomValues(a); return hex(a); }
  function newCode() {
    var a = 'ABCDEFGHJKLMNPQRSTVWXYZ', c = '';
    for (var i = 0; i < 4; i++) c += a[rnd(a.length)];
    return c;
  }
  function cleanName(n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, 14); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function joinUrl(code) {
    return location.origin + location.pathname + '?room=' + code + (HID ? '&k=' + HID.fp : '') + (FORCE_LOCAL ? '&local=1' : '') + (params.has('all') ? '&all=1' : '') + (TEST ? '&test=1' : '');
  }
  // Demo mode (this browser only) is something you ask for with ?local=1, or get when no sync service is set up.
  // It is never a silent fallback: if the sync library fails to load, the page says so instead.
  function isLocal() { return FORCE_LOCAL || !CFG.supabaseUrl || !CFG.supabaseKey; }
  function preflight() {
    if (!window.crypto || !crypto.subtle || !crypto.getRandomValues || !window.TextEncoder || !window.TextDecoder) {
      return 'This browser can\u2019t run Couch Party safely. Open the link in Safari or Chrome, and check that the address starts with https.';
    }
    if (!isLocal() && !window.supabase) return 'Part of the game didn\u2019t load. Check the connection, then reload.';
    return null;
  }
  // A token bucket: cap is the burst, perSec the refill.
  function bucket(b, cap, perSec) {
    var now = Date.now();
    if (b.t == null) { b.n = cap; b.t = now; }
    b.n = Math.min(cap, b.n + (now - b.t) / 1000 * perSec); b.t = now;
    if (b.n < 1) return false;
    b.n--; return true;
  }
  // Runs async jobs one at a time, in the order they were queued.
  function serial() {
    var p = Promise.resolve();
    return function (fn) { p = p.then(fn).then(null, function (e) { console.error(e); }); return p; };
  }

  /* ---------- keys, signatures, sealed private messages ---------- */
  var subtle = window.crypto && crypto.subtle, te = window.TextEncoder ? new TextEncoder() : null, td = window.TextDecoder ? new TextDecoder() : null;
  var EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
  function b64(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(s) {
    var bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  // Sixteen hex characters that stand for a public key. A player's id is 'p' plus this.
  function fingerprint(pk) {
    return Promise.resolve().then(function () { return subtle.digest('SHA-256', unb64(pk)); }).then(function (h) { return hex(h, 8); });
  }
  function newIdentity() {
    return Promise.all([subtle.generateKey(EC, true, ['sign', 'verify']), subtle.generateKey(DH, true, ['deriveKey'])]).then(function (k) {
      return Promise.all([subtle.exportKey('jwk', k[0].privateKey), subtle.exportKey('raw', k[0].publicKey),
        subtle.exportKey('jwk', k[1].privateKey), subtle.exportKey('raw', k[1].publicKey)]);
    }).then(function (x) { return { sk: x[0], pk: b64(x[1]), dk: x[2], dp: b64(x[3]) }; });
  }
  function openIdentity(st) {
    return Promise.all([subtle.importKey('jwk', st.sk, EC, false, ['sign']), subtle.importKey('jwk', st.dk, DH, false, ['deriveKey']), fingerprint(st.pk)]).then(function (x) {
      return { sign: x[0], dh: x[1], fp: x[2], pk: st.pk, dp: st.dp };
    });
  }
  // Load this device's keys, or make them. Ends with a sign-and-check round trip so a broken browser fails here, loudly.
  function identity(key) {
    var st = load(key);
    var opened = st && st.sk && st.pk && st.dk && st.dp ? openIdentity(st).then(null, function () { return null; }) : Promise.resolve(null);
    return opened.then(function (id) {
      if (id) return id;
      return newIdentity().then(function (fresh) {
        var keep = load(key) || {};
        save(key, { name: keep.name, sk: fresh.sk, pk: fresh.pk, dk: fresh.dk, dp: fresh.dp });
        return openIdentity(fresh);
      });
    }).then(function (id) {
      return sign(id, 'couch-party').then(function (s) { return verify(id.pk, 'couch-party', s); }).then(function (ok) {
        if (!ok) throw new Error('signature self-test failed');
        return seal(id, id.dp, 'couch-party');
      }).then(function (box) { return unseal(id, id.dp, box); }).then(function (text) {
        if (text !== 'couch-party') throw new Error('encryption self-test failed');
        return id;
      });
    });
  }
  function sign(id, text) { return subtle.sign(SIG, id.sign, te.encode(text)).then(b64); }
  var pubCache = {}, pubCount = 0;
  function verify(pk, text, sig) {
    return Promise.resolve().then(function () {
      if (!pubCache[pk]) {
        if (++pubCount > 300) { pubCache = {}; pubCount = 1; }
        pubCache[pk] = subtle.importKey('raw', unb64(pk), EC, false, ['verify']);
      }
      return pubCache[pk];
    }).then(function (k) { return subtle.verify(SIG, k, unb64(sig), te.encode(text)); }).then(function (ok) { return !!ok; }, function () { return false; });
  }
  var aesCache = {}, aesCount = 0;
  function sharedKey(id, theirDp) {
    var k = id.fp + ':' + theirDp;
    if (!aesCache[k]) {
      if (++aesCount > 300) { aesCache = {}; aesCount = 1; }
      aesCache[k] = Promise.resolve().then(function () { return subtle.importKey('raw', unb64(theirDp), DH, false, []); }).then(function (pub) {
        return subtle.deriveKey({ name: 'ECDH', public: pub }, id.dh, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
    }
    return aesCache[k];
  }
  function seal(id, theirDp, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return sharedKey(id, theirDp).then(function (k) { return subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, te.encode(text)); })
      .then(function (ct) { return { iv: b64(iv), ct: b64(ct) }; });
  }
  function unseal(id, theirDp, box) {
    return sharedKey(id, theirDp).then(function (k) { return subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct)); })
      .then(function (pt) { return td.decode(pt); });
  }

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
  /* Countdowns that run without redrawing the screen. A game writes
   *   <b data-clock="1735000000000"></b>                      seconds left, as text
   *   <i data-bar="1735000000000" data-span="60000"></i>      a bar that shrinks to nothing
   * using times from ctx.now / v.now, and the platform keeps them moving on every device. */
  function tickClocks() {
    var now = nowTV(), els = document.querySelectorAll('[data-clock],[data-bar]'), i, el, left, txt;
    for (i = 0; i < els.length; i++) {
      el = els[i];
      if (el.dataset.clock) {
        left = Math.max(0, Math.ceil((Number(el.dataset.clock) - now) / 1000));
        txt = left >= 60 ? Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + left % 60 : String(left);
        if (el.textContent !== txt) el.textContent = txt;
        el.classList.toggle('hot', left <= 10);
      } else {
        left = Math.max(0, Math.min(1, (Number(el.dataset.bar) - now) / (Number(el.dataset.span) || 1)));
        el.style.width = (left * 100).toFixed(1) + '%';
        el.classList.toggle('hot', (Number(el.dataset.bar) - now) <= 10000);
      }
    }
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
    var last = Date.now(), plain = null, w = null;
    function run() { last = Date.now(); fn(); }
    function usePlain() { if (plain) return; if (w) { try { w.terminate(); } catch (e) { } w = null; } plain = setInterval(run, ms); }
    try {
      w = new Worker('js/tick-worker.js?v=' + VER);
      w.onmessage = run; w.onerror = usePlain; w.postMessage(ms);
    } catch (e) { usePlain(); }
    // If the worker never ticks (blocked or failed to load), fall back to an ordinary timer.
    setTimeout(function () { if (Date.now() - last > ms * 2.5) usePlain(); }, ms * 3 + 600);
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
  var H = null, HID = null, seen = {}, hostLocal = {}, hostUi = {}, botDue = {}, lastSfx = 0;
  var hostIn = serial(), hostOut = serial(), sealed = {}, lastAt = {}, perPlayer = {}, beatNo = 0, pushQueued = false, tooBig = false;
  var bVerify = {}, bHello = {}, bSync = {}, bOld = {}, bBig = {}, bNope = {}, preCheck = {}, preCount = 0;

  function freshRoom() {
    return {
      ver: PROTO,
      s: { code: newCode(), phase: 'lobby', gameId: gameOrder[0] || null, opts: {}, players: [], vip: null, game: null, run: 0, champ: {}, sfx: null, locked: false, heat: 1 },
      secret: null, priv: {}, keys: {}, kicked: {}, at: Date.now(), n: 0, pn: 0
    };
  }
  function defaultOpts(g) {
    var o = {};
    (g && g.options || []).forEach(function (op) { o[op.id] = op.def; });
    return o;
  }
  function hostInit() {
    var saved = load(HOSTKEY);
    // A room saved by an older version of the game can't be carried over: its players have no keys.
    H = (saved && saved.ver === PROTO && saved.s && Date.now() - saved.at < 8 * 3600e3) ? saved : freshRoom();
    if (!games[H.s.gameId]) { H.s.gameId = gameOrder[0] || null; H.s.phase = 'lobby'; H.s.game = null; }
    if (H.s.phase === 'lobby') H.s.opts = Object.assign(defaultOpts(games[H.s.gameId]), H.s.opts);
    H.keys = H.keys || {}; H.priv = H.priv || {}; H.kicked = H.kicked || {}; H.s.champ = H.s.champ || {};
    H.n = Math.max((H.n || 0) + 1, Date.now());   // always ahead of anything an earlier tab sent
    lastSfx = H.s.sfx ? H.s.sfx.n : 0;
    H.s.players.forEach(function (p) { seen[p.id] = Date.now(); });
    identity(HOSTIDKEY).then(function (id) {
      HID = id;
      hostConnect();
      ticker(heartbeat, 3000);
      ticker(hostTick, 400);
      render();
    }, function (e) { console.error(e); fatal = 'This screen couldn\u2019t set up its security keys. Try another browser.'; render(); });
  }
  function hostConnect() {
    conn = 'wait'; offSince = Date.now();
    var gen = hostGen = hostGen + 1;
    if (transport) { try { transport.close(); } catch (e) { } }
    freshClient();
    transport = makeTransport(H.s.code, function (m) { if (gen === hostGen) hostIn(function () { return hostOnMsg(m); }); }, function (st) {
      if (gen !== hostGen) return;
      conn = st; offSince = st === 'on' ? 0 : (offSince || Date.now());
      if (st === 'on') { hostEmit({ t: 'host', c: H.s.code, n: H.n, h: [hostId, hostBorn] }); pushState(); }
      render();
    });
  }
  function rawSend(m) {
    if (!transport) return;
    var big = !!m.d && m.d.length > MAX_OUT;
    if (m.t === 'state' && big !== tooBig) { tooBig = big; lastHtml = null; setTimeout(render, 0); }
    if (big || (m.ct && m.ct.length > MAX_OUT)) { console.warn('Message too large to send.'); return; }
    transport.send(m);
  }
  // Sign something and send it. Jobs go out in the order they were queued.
  function hostEmit(body, text) {
    var t = transport, d = text || JSON.stringify(body);
    return hostOut(function () {
      return sign(HID, d).then(function (s) { if (t === transport) rawSend({ t: body.t, n: body.n, k: HID.pk, d: d, s: s }); });
    });
  }
  function privVersions() {
    var o = {};
    Object.keys(sealed).forEach(function (pid) { if (sealed[pid].n) o[pid] = sealed[pid].n; });
    return o;
  }
  /* Private info: each player's secrets are encrypted so only that player's phone can read them,
   * then sent once. The state message carries a version number per player, so a phone that missed
   * its copy notices and asks for it again. */
  function flushPrivs() {
    H.s.players.forEach(function (p) {
      if (p.bot || !H.keys[p.id]) return;
      var d = (H.priv && H.priv[p.id]) || null, js = JSON.stringify({ run: H.s.run, d: d });
      var o = sealed[p.id] || (sealed[p.id] = { js: null, n: 0, msg: null, b: {} });
      if (js === o.js) return;
      if (o.js === null && d === null) { o.js = js; return; }   // nothing private for this player yet
      o.js = js; o.n = H.pn = Math.max((H.pn || 0) + 1, Date.now()); o.msg = null;
      sendPriv(p.id);
    });
  }
  function sendPriv(pid) {
    var o = sealed[pid], k = H.keys[pid], t = transport;
    if (!o || !o.n || !k) return;
    var n = o.n, js = o.js, code = H.s.code;
    hostOut(function () {
      if (o.msg && o.msg.n === n) { if (t === transport) rawSend(o.msg); return; }
      return seal(HID, k.dp, '{"n":' + n + ',"c":' + JSON.stringify(code) + ',"p":' + js + '}').then(function (box) {
        var msg = { t: 'priv', to: pid, n: n, iv: box.iv, ct: box.ct };
        if (o.n === n) o.msg = msg;
        if (t === transport) rawSend(msg);
      });
    });
  }
  /* The public state gets a new number only when it actually changed. A commit that changed nothing public
   * (one player's private word list, say) sends that player's private info and nothing else. */
  var pubJs = null, seqJs = null, pubDirty = false;
  function stampState(js) {
    pubJs = js;
    if (js !== seqJs) { seqJs = js; H.n = Math.max((H.n || 0) + 1, Date.now()); pubDirty = true; }
  }
  function emitState() {
    var head = { t: 'state', v: PROTO, c: H.s.code, n: H.n, h: [hostId, hostBorn], now: Date.now(), hk: HID.dp, pv: privVersions() };
    pubDirty = false;
    hostEmit(head, JSON.stringify(head).slice(0, -1) + ',"s":' + pubJs + '}');
  }
  // Send the whole picture now, changed or not (a phone asked, or it is time for the safety-net copy).
  function pushState() {
    if (!transport || deposed || !HID) return;
    stampState(JSON.stringify(H.s));
    flushPrivs();
    emitState();
  }
  // Phones asking for the picture at the same moment (everyone joining at once) share one answer.
  var syncPushAt = 0, syncPushT = null;
  function syncPush() {
    var wait = 600 - (Date.now() - syncPushAt);
    if (wait > 0) { if (!syncPushT) syncPushT = setTimeout(function () { syncPushT = null; syncPush(); }, wait); return; }
    if (bucket(bSync, 6, 0.5)) { syncPushAt = Date.now(); pushState(); }
  }
  // Several commits in a row (one click can cause a few) become a single message.
  function queuePush() {
    if (pushQueued) return;
    pushQueued = true;
    Promise.resolve().then(function () {
      pushQueued = false;
      if (!transport || deposed || !HID) return;
      flushPrivs();
      if (pubDirty) emitState();
    });
  }
  function commit() {
    if (deposed) return;
    H.at = Date.now();
    stampState(JSON.stringify(H.s));
    save(HOSTKEY, H);
    queuePush();
    render();
  }
  function heartbeat() {
    if (deposed || !HID) return;
    if (offSince && Date.now() - offSince > 20000) { hostConnect(); return; }   // the TV's own connection died: rebuild it
    var changed = false, now = Date.now();
    H.s.players.forEach(function (p) {
      var on = p.bot || now - (seen[p.id] || 0) < 16000;
      if (p.on !== on) { p.on = on; changed = true; }
    });
    beatNo++;
    if (changed) commit();
    else if (beatNo % 5 === 0) pushState();     // the whole picture every 15 seconds, as a safety net
    else hostEmit({ t: 'beat', v: PROTO, c: H.s.code, n: H.n, h: [hostId, hostBorn], now: now, pv: privVersions() });   // otherwise just a pulse
  }
  // Bot test mode: a room with bots and no people. Every game runs, bots take every role, and the TV advances itself.
  function autoMode(st) { st = st || (H && H.s); return !!st && st.players.length > 0 && !st.players.some(function (p) { return !p.bot; }); }
  function seated(s, g) { return autoMode(s) ? s.players : s.players.filter(function (p) { return !(g && g.noBots && p.bot); }); }
  function hostCtx() {
    var g = games[H.s.gameId];
    return {
      pub: H.s.game, secret: H.secret, priv: H.priv, opts: H.s.opts, now: Date.now(), version: VER,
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
      // How urgent the music should feel: 0 calm, 1 normal, 2 racing.
      heat: function (n) { H.s.heat = n === 0 ? 0 : n === 2 ? 2 : 1; },
      isBoss: function (pid) { return pid === 'host' || pid === H.s.vip; },
      isBot: function (pid) { return H.s.players.some(function (p) { return p.id === pid && p.bot; }); },
      commit: commit, shuffle: shuffle, pick: pick, spell: spell,
      toLobby: function () { H.s.phase = 'lobby'; H.s.game = null; H.s.heat = 1; H.secret = null; H.priv = {}; commit(); }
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
    if (deposed || !HID) return;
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

  /* Everything that arrives from the network lands here. Nothing in this function trusts the sender:
   * a message has to be the right shape, the right size, signed by the key its player id is made from,
   * recent, and newer than the last one from that player before it can change anything. */
  function hostOnMsg(m) {
    if (!m || typeof m !== 'object' || deposed || !HID) return;
    var s = H.s;
    if (m.t === 'sync') {
      // A phone asking for the current picture. Unsigned, so it can only make the TV repeat itself, and not often.
      if (m.c !== s.code) return;
      var o = typeof m.pid === 'string' && Object.prototype.hasOwnProperty.call(sealed, m.pid) ? sealed[m.pid] : null;
      if (o && o.n && bucket(o.b, 3, 0.8)) sendPriv(m.pid);
      if (m.s) syncPush();
      return;
    }
    // A phone still running the version before signed messages: tell it, in the old format, to refresh.
    if (m.t === 'hello' && !m.d && typeof m.pid === 'string' && m.pid.length < 40) {
      if (bucket(bOld, 4, 0.5)) transport.send({ t: 'nope', pid: m.pid, why: 'Couch Party was updated. Refresh this page to rejoin.' });
      return;
    }
    if (typeof m.d !== 'string' || typeof m.s !== 'string' || m.d.length > MAX_IN || m.s.length > 200) return;
    if (m.t === 'state' || m.t === 'beat' || m.t === 'host') {
      // Another tab of this same browser running the same room. Two TVs fighting over one room is what makes phones
      // flicker and players appear twice, so the older one steps aside. Only this browser's own key can do that.
      if (m.k !== HID.pk || !bucket(bVerify, 200, 120)) return;
      return verify(HID.pk, m.d, m.s).then(function (ok) {
        if (!ok) return;
        var o2; try { o2 = JSON.parse(m.d); } catch (e) { return; }
        if (!o2 || o2.c !== s.code || !Array.isArray(o2.h) || o2.h[0] === hostId) return;
        if (o2.h[1] > hostBorn || (o2.h[1] === hostBorn && o2.h[0] > hostId)) { deposed = true; lastHtml = null; if (window.PartyAudio) PartyAudio.music(null); render(); }
        else hostEmit({ t: 'host', c: s.code, n: H.n, h: [hostId, hostBorn] });
      });
    }
    // Cheap checks first, so junk is thrown away before any real work is spent on it.
    if (m.d.length > 6000 && !bucket(bBig, 30, 12)) return;                 // big messages (drawings) are rare
    var b; try { b = JSON.parse(m.d); } catch (e) { return; }
    if (!b || typeof b !== 'object' || b.c !== s.code || typeof b.pid !== 'string' || !/^p[0-9a-f]{16}$/.test(b.pid)) return;
    var known = Object.prototype.hasOwnProperty.call(H.keys, b.pid) ? H.keys[b.pid] : null;
    var pk = b.t === 'hello' ? b.pk : known && known.pk;
    if (typeof pk !== 'string' || pk.length > 120) return;
    if (b.t === 'hello' && !known && !bucket(bHello, 10, 2)) return;
    // Checking a signature costs something, so it is rationed: per claimed player, and overall.
    if (!bucket(preCheck[b.pid] || (preCheck[b.pid] = {}), 60, 30) || !bucket(bVerify, 200, 120)) return;
    if (++preCount > 400) { preCheck = {}; preCount = 0; }
    // For a hello, the id has to be the fingerprint of the key that comes with it.
    var idOk = b.t === 'hello' ? fingerprint(pk).then(function (fp) { return 'p' + fp === b.pid; }, function () { return false; }) : Promise.resolve(true);
    return idOk.then(function (ok) { return ok && verify(pk, m.d, m.s); }).then(function (ok) {
      if (!ok || deposed || b.c !== H.s.code) return;
      // Recent, and newer than this player's last message: a recording played back later does nothing.
      if (typeof b.at !== 'number' || Math.abs(b.at - Date.now()) > 120000 || b.at <= (lastAt[b.pid] || 0)) return;
      lastAt[b.pid] = b.at;
      if (!bucket(perPlayer[b.pid] || (perPlayer[b.pid] = {}), 40, 15)) return;
      fromPhone(b);
    });
  }
  function nope(pid, why, always) {
    if (!always && !bucket(bNope, 8, 1.5)) return;     // refusals are rationed too
    hostEmit({ t: 'nope', v: PROTO, c: H.s.code, n: H.n, h: [hostId, hostBorn], now: Date.now(), pid: pid, why: why });
  }
  // Forget keys and counters for people who are no longer in the room, so nothing grows without limit.
  function prune() {
    var here = {}; H.s.players.forEach(function (p) { here[p.id] = 1; });
    [H.keys, lastAt, perPlayer].forEach(function (map) {
      if (Object.keys(map).length > 80) Object.keys(map).forEach(function (id) { if (!here[id]) delete map[id]; });
    });
  }
  // A checked, signed message from a phone.
  function fromPhone(b) {
    var s = H.s, pid = b.pid, p = s.players.find(function (x) { return x.id === pid; });
    if (b.t === 'hello') {
      var name = cleanName(b.name);
      if (!name || typeof b.dp !== 'string' || b.dp.length > 120) return;
      if (H.kicked[pid]) { if (b.again) delete H.kicked[pid]; else { nope(pid, 'You were removed from this room.'); return; } }
      if (!p && s.locked) { nope(pid, 'This room is locked. Ask the host to unlock it.'); return; }
      if (!p && s.players.length >= MAX_PLAYERS) { nope(pid, 'This room is full.'); return; }
      seen[pid] = Date.now();
      var old = H.keys[pid];
      H.keys[pid] = { pk: b.pk, dp: b.dp };
      prune();
      if (old && old.dp !== b.dp && sealed[pid]) { sealed[pid].msg = null; sealed[pid].js = null; }
      if (p) { p.name = name; p.on = true; }
      else {
        s.players.push({ id: pid, name: name, color: freeColor(), on: true });
        if (!s.vip) s.vip = pid;
      }
      commit();
    } else if (!p || p.bot) {
      return;                                   // everything else needs a seat in the room
    } else if (b.t === 'ping') {
      seen[pid] = Date.now();
    } else if (b.t === 'leave') {
      if (s.phase === 'lobby') removePlayer(pid);
    } else if (b.t === 'act') {
      hostAct(pid, b.a);
    }
  }
  // An action from a seated player, or (pid 'host') from this screen's own buttons. 'host' never comes off the network.
  function hostAct(pid, a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return;
    if (pid !== 'host') seen[pid] = Date.now();
    if (a.sys) sysAction(pid, a);
    else if (H.s.phase === 'play' && games[H.s.gameId]) {
      try { games[H.s.gameId].onAction(hostCtx(), pid, a); } catch (e) { console.error(e); }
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
    delete sealed[pid];
    commit();
  }
  function sysAction(pid, a) {
    var s = H.s, boss = pid === 'host' || pid === s.vip, g;
    if (!boss) return;
    if (a.sys === 'pick' && s.phase === 'lobby' && typeof a.game === 'string' && games[a.game]) {
      s.gameId = a.game; s.opts = defaultOpts(games[a.game]); commit();
    } else if (a.sys === 'opt' && s.phase === 'lobby') {
      g = games[s.gameId];
      var op = g && (g.options || []).find(function (o) { return o.id === a.id; });
      if (op && op.choices.some(function (c) { return c.v === a.v; })) { s.opts[op.id] = a.v; commit(); }
    } else if (a.sys === 'start' && s.phase === 'lobby') {
      g = games[s.gameId];
      if (!g || seated(s, g).length < (g.minPlayers || 2)) return;
      s.opts = Object.assign(defaultOpts(g), s.opts);
      if (g.howTo) { s.phase = 'intro'; commit(); } else beginGame(g);
    } else if (a.sys === 'go' && s.phase === 'intro') {
      beginGame(games[s.gameId]);
    } else if (a.sys === 'lobby') {
      s.phase = 'lobby'; s.game = null; s.heat = 1; H.secret = null; H.priv = {}; commit();
    } else if (a.sys === 'resetchamp' && s.phase === 'lobby') {
      s.champ = {}; commit();
    } else if (a.sys === 'lock') {
      s.locked = !s.locked; commit();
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
      if (!s.players.some(function (x) { return x.id === a.pid; })) return;
      if (String(a.pid).indexOf('bot-') !== 0) { H.kicked[a.pid] = 1; nope(a.pid, 'You were removed from this room.', true); }
      removePlayer(a.pid);
    } else if (a.sys === 'newroom' && pid === 'host') {
      H = freshRoom(); H.n = Date.now(); seen = {}; hostLocal = {}; sealed = {}; lastAt = {}; perPlayer = {}; seqJs = null;
      save(HOSTKEY, H); hostConnect(); render();
    }
  }
  function beginGame(g) {
    var s = H.s;
    s.phase = 'play'; s.run++; s.game = {}; s.heat = 1; H.secret = {}; H.priv = {}; botDue = {}; botLocal = {};
    g.setup(hostCtx());
    commit();
  }
  function hostSend(a) { if (H && HID && !deposed) hostAct('host', a); }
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
      '<b>' + (p.bot ? '\u2699' : esc(String(p.name).charAt(0).toUpperCase())) + '</b>' + esc(p.name) + (extra || '') + '</span>';
  }
  // The TV's clock, as well as this device can tell. Phones correct their own clock from the TV's messages,
  // so a countdown ends at the same moment on every screen.
  function nowTV() { return Date.now() + (mode === 'play' && P && P.off ? P.off : 0); }
  function view(me, local, sOver, privOver) {
    var s = sOver || (me === 'host' ? H.s : P.s);
    return {
      pub: s.game, players: s.players, opts: s.opts, me: me, local: local,
      isHost: me === 'host', isBoss: me === 'host' || me === s.vip, esc: esc, chip: chip, now: nowTV(),
      spell: spell, fact: factHtml, confetti: confetti,
      // TV only: the game's hidden state, for things the big screen shows that phones never need to receive.
      secret: me === 'host' ? H.secret : null,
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
    var bits = [(g.minPlayers || 2) + ' to ' + MAX_PLAYERS + ' players', g.time || '', g.kind || (g.versus ? 'Everyone vs The Game' : ''), g.noBots ? 'People only (bots can test)' : 'Bots can fill seats'].filter(Boolean);
    return '<div class="ginfo" style="--g:' + esc(g.color || '#ffb627') + '"><h2>' + esc(g.name) + '</h2><p class="gtag">' + esc(g.tagline || '') + '</p>' +
      '<p class="gmeta">' + bits.map(esc).join(' \u00b7 ') + '</p>' + (g.howTo ? '<ol class="howto">' + g.howTo.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' : '') + '</div>';
  }
  function startLabel(s, g) {
    var need = g ? (g.minPlayers || 2) : 2;
    if (!g) return { ok: false, text: 'Pick a game' };
    var have = seated(s, g).length;
    if (have < need) return { ok: false, text: 'Need ' + (need - have) + ' more ' + (g.noBots ? 'human ' : '') + ((need - have) === 1 ? 'player' : 'players') };
    return { ok: true, text: 'Get ready to play ' + g.name };
  }
  function musicLabel() { return 'Music: ' + (window.PartyAudio ? PartyAudio.volumeName() : 'off'); }
  function fatalHtml() {
    return '<div class="home"><h1 class="logo">' + esc(APP) + '</h1><p class="lede">' + esc(fatal) + '</p>' +
      '<div class="homegrid"><section><button class="primary" data-ui="reload">Reload</button></section></div></div>';
  }
  function hostHtml() {
    if (!HID) return '<p class="boot">Opening a room\u2026</p>';
    if (deposed) return '<div class="tv"><main class="stage intro"><p class="eyebrow">Room ' + esc(H.s.code) + '</p><h1 class="introname">This room is open on another screen.</h1>' +
      '<p class="gm-rule">Only one screen can run a room, so this one has stepped aside. Close this tab, or bring the game back here.</p>' +
      '<div class="po-actions"><button class="primary xl" data-ui="takeover">Move room to this screen</button></div></main></div>';
    var s = H.s, g = games[s.gameId], url = joinUrl(s.code);
    var shortUrl = (location.host + location.pathname).replace(/\/index\.html$/, '/').replace(/\/$/, '');
    var head = '<header class="tv-head"><div class="brand">' + esc(APP) + '</div>' +
      '<div class="tv-meta">' + connDot() +
      (s.phase === 'play' ? '<span class="joinhint">' + esc(g.name) + ' \u00b7 ' + (s.locked ? 'room locked' : 'join at <b>' + esc(shortUrl) + '</b> code <b class="code-sm">' + esc(s.code) + '</b>') + '</span>' : '') +
      '<button class="ghost" data-ui="music">' + musicLabel() + '</button><button class="ghost" data-ui="fs">Full screen</button></div></header>' +
      (tooBig ? '<p class="banner">This screen has more to send than the connection allows, so phones may be behind. Go back to the lobby and start the game again.</p>' : '');
    if (s.sfx && s.sfx.n !== lastSfx) { lastSfx = s.sfx.n; beep(s.sfx.k); }
    if (window.PartyAudio) {
      PartyAudio.music(s.players.length || s.phase !== 'lobby' ? s.gameId : 'lobby', s.run);
      PartyAudio.heat(s.phase === 'play' ? s.heat : s.phase === 'intro' ? 0 : 1);
    }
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
        '<section class="lobbyleft"><div class="joinbox' + (s.locked ? ' locked' : '') + '"><div class="qr" data-join="' + esc(url) + '">' + qrSvg(url) + '</div>' +
        '<div class="joinsteps"><p class="eyebrow">' + (s.locked ? 'Room locked' : 'Join on your phone') + '</p>' +
        (s.locked ? '<p class="step">Nobody new can join until you unlock it. Players already here can still come back.</p>' :
          '<p class="step">Scan the QR code, or open</p><p class="url">' + esc(shortUrl) + '</p><p class="step">and enter</p>') +
        '<p class="code">' + esc(s.code) + '</p></div></div>' + (champ || factHtml()) + '</section>' +
        '<section class="lobbyside"><div><p class="eyebrow">Players ' + s.players.length + '</p><div class="chips big">' +
        (s.players.length ? s.players.map(function (p) {
          return '<button class="chipbtn" title="Remove ' + esc(p.name) + '"' + sysBtn({ sys: 'kick', pid: p.id }) + '>' +
            chip(p, p.id === s.vip ? '<em>leader</em>' : p.bot ? '<em>bot</em>' : '') + '</button>';
        }).join('') : '<p class="muted">Waiting for players. The first to join becomes the room leader and can start games from their phone.</p>') +
        '</div><div class="botrow"><button class="ghost"' + sysBtn({ sys: 'addbot' }) + '>Add a bot</button>' +
        (bots ? '<button class="ghost"' + sysBtn({ sys: 'rmbot' }) + '>Remove bot</button>' : '') +
        '<button class="ghost"' + sysBtn({ sys: 'lock' }) + '>' + (s.locked ? 'Unlock room' : 'Lock room') + '</button></div></div>' +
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
  var P = null, PID = null, playIn = serial(), playOut = serial();
  function playInit(code) {
    var me = load(PLAYERKEY) || {}, linkPin = /^[0-9a-f]{16}$/.test(params.get('k') || '') ? params.get('k') : null;
    P = {
      id: null, name: cleanName(me.name), code: code, s: null, n: 0, hb: null, local: {}, run: null, joined: false, hostOk: false,
      lastHeard: 0, since: Date.now(), nope: null, lastHello: 0, lastAt: 0, syncAt: 0, privAt: 0,
      // Which TV to believe: the fingerprint from the QR link, or else the first TV heard for this code during this visit.
      pin: linkPin || sessGet('cp-pin-' + code) || null, stranger: 0,
      hk: null, priv: null, pvGot: 0, pvWant: 0, privFail: 0, offs: [], off: 0, warn: null
    };
    identity(PLAYERKEY).then(function (id) {
      PID = id; P.id = 'p' + id.fp;
      if (P.name) playConnect();
      render();
    }, function (e) { console.error(e); fatal = 'This phone couldn\u2019t set up its security keys. Try opening the link in Safari or Chrome.'; render(); });
    setInterval(function () {
      if (PID && P.joined && P.hostOk && transport && conn === 'on') playEmit({ t: 'ping', pid: P.id });
    }, 5000);
    setInterval(render, 1000);
    // The TV sends a pulse every 3 seconds. If we hear nothing for 13, the connection is dead: rebuild it.
    setInterval(function () {
      if (!P.joined || document.hidden) return;
      var quiet = Date.now() - Math.max(P.lastHeard, P.since);
      if (quiet > 13000) playConnect();
    }, 3000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || !P.joined) return;
      askSync(true); hello(true);
      setTimeout(function () { if (!document.hidden && Date.now() - P.lastHeard > 8000) playConnect(); }, 8000);
    });
    window.addEventListener('online', function () { if (P.joined) playConnect(); });
  }
  // Sign and send. Each message carries the room code and a time stamp that only ever goes up.
  function playEmit(body) {
    var t = transport;
    if (!t || !PID) return Promise.resolve();
    body.c = P.code; body.at = P.lastAt = Math.max(P.lastAt + 1, Math.round(nowTV()));
    var d = JSON.stringify(body);
    return playOut(function () { return sign(PID, d).then(function (s) { if (t === transport) t.send({ t: body.t, d: d, s: s }); }); });
  }
  function hello(force) {
    if (!transport || conn !== 'on' || P.nope || !P.hostOk || !PID) return;
    if (!force && Date.now() - P.lastHello < 2500) return;
    P.lastHello = Date.now();
    playEmit({ t: 'hello', pid: P.id, pk: PID.pk, dp: PID.dp, name: P.name, again: !!P.again });
  }
  // Ask the TV to repeat the current picture (state) or this phone's private info. Unsigned and harmless.
  function askSync(state) {
    var now = Date.now();
    if (!transport || conn !== 'on' || !PID) return;
    if (state) { if (now - P.syncAt < 1200) return; P.syncAt = now; } else { if (now - P.privAt < 1200) return; P.privAt = now; }
    transport.send({ t: 'sync', c: P.code, pid: P.id, s: state ? 1 : 0 });
  }
  function playConnect() {
    P.joined = true; P.since = Date.now();
    var gen = P.gen = (P.gen || 0) + 1;
    if (transport) { try { transport.close(); } catch (e) { } }
    transport = null; conn = 'wait';
    freshClient();
    transport = makeTransport(P.code, function (m) { if (gen === P.gen) playIn(function () { return playOnMsg(m); }); }, function (st) {
      if (gen !== P.gen) return;
      conn = st;
      if (st === 'on') { P.syncAt = 0; askSync(true); hello(true); }
      render();
    });
  }
  function clock(off) {
    P.offs.push(off); if (P.offs.length > 8) P.offs.shift();
    P.off = Math.max.apply(null, P.offs);       // the sample that spent the least time in transit
  }
  function playOnMsg(m) {
    if (!m || typeof m !== 'object' || !PID) return;
    if (m.t === 'priv') { if (m.to === P.id) return gotPriv(m); return; }
    // A TV that is still running the version from before signed messages. Only worth saying while we have no
    // real TV: once we do, an unsigned message is just noise (or someone trying to put up a scary screen).
    if (m.t === 'state' && m.s && !m.d) { if (!P.hostOk && P.warn !== 'old-tv') { P.warn = 'old-tv'; render(); } return; }
    if (m.t !== 'state' && m.t !== 'beat' && m.t !== 'nope') return;
    if (typeof m.d !== 'string' || typeof m.s !== 'string' || typeof m.k !== 'string' || m.k.length > 120 || m.s.length > 200) return;
    if (m.t === 'state' && P.s && m.n === P.n) return;   // a repeat of what we already have
    return fingerprint(m.k).then(function (fp) {
      if (P.pin && fp !== P.pin) { P.stranger = Date.now(); return; }     // signed by some other screen: not our TV
      return verify(m.k, m.d, m.s).then(function (good) {
        if (!good) return;
        var b; try { b = JSON.parse(m.d); } catch (e) { return; }
        if (!b || typeof b !== 'object' || b.c !== P.code || !Array.isArray(b.h)) return;
        if (!P.pin) { P.pin = fp; sessSet('cp-pin-' + P.code, fp); }
        gotHost(b);
      });
    }, function () { });
  }
  // A verified message from our TV.
  function gotHost(b) {
    var now = Date.now(), newScreen = false;
    if (P.hb && b.h[1] < P.hb[1]) return;                    // an older screen for this room: ignore it
    if (!P.hb || b.h[0] !== P.hb[0]) { P.hb = b.h; newScreen = true; }
    P.lastHeard = now; P.hostOk = true;
    if (typeof b.now === 'number') clock(b.now - now);
    if (b.v !== PROTO) { P.warn = b.v > PROTO ? 'old-phone' : 'old-tv'; render(); return; }
    P.warn = null;
    if (b.t === 'nope') {
      if (b.pid === P.id && (b.n >= P.n || newScreen)) { P.nope = String(b.why || 'You can\u2019t join this room right now.'); render(); }
      return;
    }
    if (b.t === 'beat') {
      if (!P.s || b.n > P.n || newScreen) askSync(true);     // we missed something: ask for the whole picture
      wantPriv(b.pv);
      return;
    }
    if (!b.s || !Array.isArray(b.s.players)) return;
    if (b.n < P.n && !newScreen) return;                    // older than what we have: a straggler or a replay
    P.n = b.n; P.s = b.s; P.hk = typeof b.hk === 'string' ? b.hk : P.hk;
    var here = b.s.players.some(function (p) { return p.id === P.id; });
    if (here) P.again = false;
    if (P.run !== b.s.run) {
      P.run = b.s.run;
      var sv = load('cp-local');
      P.local = (sv && sv.run === P.run && sv.code === P.code && sv.local) ? sv.local : {};
    }
    if (!here) hello(false);
    wantPriv(b.pv);
    render();
  }
  function wantPriv(pv) {
    P.pvWant = (pv && typeof pv === 'object' && Number(pv[P.id])) || 0;
    if (!P.pvWant || P.pvWant === P.pvGot) return;
    // The private message normally arrives just before the state that mentions it. Only ask if it really went missing.
    clearTimeout(P.pvT);
    P.pvT = setTimeout(function () { if (P.pvWant && P.pvWant !== P.pvGot) askSync(false); }, 450);
  }
  function gotPriv(m) {
    if (!P.hk || typeof m.iv !== 'string' || typeof m.ct !== 'string' || m.ct.length > MAX_OUT) return;
    return unseal(PID, P.hk, m).then(function (text) {
      var o = JSON.parse(text);
      if (!o || o.c !== P.code || typeof o.n !== 'number' || o.n < P.pvGot || !o.p) return;   // wrong room, or an old copy played back
      P.pvGot = o.n; P.priv = o.p; P.privFail = 0;
      render();
    }, function () {
      // Couldn't open it. If that keeps happening the TV has the wrong key for us: introduce ourselves again.
      if (++P.privFail % 3 === 0) hello(true);
    });
  }
  // While the TV can't be heard, taps are dropped instead of queued. Queued taps used to arrive in a burst later,
  // which is how one "Add a bot" turned into several.
  function playSend(a) {
    if (!transport || !PID || Date.now() - P.lastHeard > 9000) { if (window.PartyAudio) PartyAudio.ui('no'); return; }
    playEmit({ t: 'act', pid: P.id, a: a });
  }

  function playHtml() {
    var top = '<header class="ph-head"><span class="brand">' + esc(APP) + '</span><span class="roomtag">Room ' + esc(P.code) + '</span></header>';
    if (!PID) return '<div class="phone">' + top + '<main class="ph-main"><h1>Getting ready\u2026</h1></main></div>';
    if (!P.joined || P.renaming) {
      return '<div class="phone">' + top + '<main class="ph-main"><h1>' + (P.renaming ? 'Change your name' : 'What should we call you?') + '</h1>' +
        '<form data-ui="name" class="stack"><label for="nm" class="sr">Your name</label>' +
        '<input id="nm" name="name" maxlength="14" autocomplete="off" autocapitalize="words" placeholder="Your name" value="' + esc(P.renaming ? P.name : '') + '" required>' +
        '<button class="primary">' + (P.renaming ? 'Save name' : 'Join room ' + esc(P.code)) + '</button></form>' + (P.renaming ? '<button class="ghost" data-ui="norename">Cancel</button>' : '') + '</main></div>';
    }
    if (P.warn) {
      return '<div class="phone">' + top + '<main class="ph-main"><h1>' + (P.warn === 'old-phone' ? 'This phone has an old copy of the game.' : 'The TV has an old copy of the game.') + '</h1>' +
        '<p class="muted">' + (P.warn === 'old-phone' ? 'Reload to get the current one.' : 'Refresh the page on the TV, then scan the new code.') + '</p>' +
        '<button class="primary" data-ui="reload">Reload</button></main></div>';
    }
    if (P.nope) return '<div class="phone">' + top + '<main class="ph-main"><h1>' + esc(P.nope) + '</h1><p class="muted">Check with the host, then try joining again.</p><button class="primary" data-ui="rejoin">Rejoin room ' + esc(P.code) + '</button><a class="btn ghost" href="' + esc(location.pathname) + '">Try another room</a></main></div>';
    var s = P.s, me = s && s.players.find(function (p) { return p.id === P.id; });
    if (!s || !me) {
      var late = Date.now() - P.since > 8000, odd = late && !P.hostOk && P.stranger && Date.now() - P.stranger < 15000;
      return '<div class="phone">' + top + '<main class="ph-main"><h1>' + (odd ? 'Can\u2019t confirm this is your TV' : late ? 'Can\u2019t find room ' + esc(P.code) : 'Finding the room\u2026') + '</h1>' +
        (odd ? '<p class="muted">Something is answering for room ' + esc(P.code) + ', but it isn\u2019t the screen this phone was told to trust. Scan the QR code on the TV to join.</p><a class="btn ghost" href="' + esc(location.pathname) + '">Enter a different code</a>' :
          late ? '<p class="muted">Check the TV\u2019s four-letter room code. Keep the host screen open.</p><a class="btn ghost" href="' + esc(location.pathname) + '">Enter a different code</a>' : '<p class="muted">Connecting to the host screen...</p>') +
        '</main></div>';
    }
    var stale = Date.now() - P.lastHeard > 9000;
    var bar = '<header class="ph-head"><button class="mechip" data-ui="rename" title="Change your name" style="--c:' + esc(me.color) + '"><b>' + esc(String(me.name).charAt(0).toUpperCase()) + '</b>' + esc(me.name) + '<i>edit</i></button>' +
      '<span class="roomtag">Room ' + esc(s.code) + '</span></header>' +
      (stale ? '<p class="banner">Reconnecting to the TV\u2026' + (Date.now() - P.lastHeard > 30000 ? ' <button data-ui="reload">Reload</button>' : '') + '</p>' : '');
    var boss = s.vip === P.id, g = games[s.gameId];
    if (!g) return '<div class="phone">' + bar + '<main class="ph-main"><h1>This phone doesn\u2019t have that game yet.</h1><button class="primary" data-ui="reload">Reload</button></main></div>';
    if (s.phase === 'lobby') {
      var st = startLabel(s, g), bots = s.players.filter(function (p) { return p.bot; }).length;
      var inner = '<h1>You\u2019re in, ' + esc(me.name) + '.</h1>';
      if (boss) {
        inner += '<p class="muted">You\u2019re the room leader. Pick a game, then get everyone ready to play.</p>' +
          '<div class="gamegrid ph">' + gameCards(s) + '</div>' + gameInfo(g) + (g ? optionsHtml(s, g) : '') +
          '<div class="row"><button class="ghost grow"' + sysBtn({ sys: 'addbot' }) + '>Add a bot</button>' +
          (bots ? '<button class="ghost grow"' + sysBtn({ sys: 'rmbot' }) + '>Remove bot</button>' : '') + '</div>' +
          '<button class="primary"' + sysBtn({ sys: 'start' }) + (st.ok ? '' : ' disabled') + '>' + esc(st.text) + '</button>' +
          '<button class="ghost"' + sysBtn({ sys: 'lock' }) + '>' + (s.locked ? 'Unlock room' : 'Lock room so nobody new can join') + '</button>';
      } else {
        var lead = s.players.find(function (p) { return p.id === s.vip; });
        inner += '<p class="muted">' + esc(lead ? lead.name : 'The leader') + ' is picking. Up next:</p>' + gameInfo(g);
      }
      inner += '<div class="chips">' + s.players.map(function (p) { return chip(p); }).join('') + '</div>' +
        (s.champ && s.champ[P.id] ? '<p class="muted">Your championship points: <b>' + Number(s.champ[P.id]) + '</b></p>' : '') + factHtml() +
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
      '<input id="rc" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="4-letter room code" required>' +
      '<button class="primary">Join</button></form></section></div></div>';
  }

  /* =====================================================================
   * RENDER + EVENTS
   * ===================================================================== */
  function currentGame() { var s = mode === 'host' ? (H && H.s) : (P && P.s); return s && s.phase === 'play' ? games[s.gameId] : null; }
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
    var html = fatal ? fatalHtml() : mode === 'host' ? hostHtml() : mode === 'play' ? playHtml() : homeHtml();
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
    var ts = mode === 'host' ? (H && H.s) : mode === 'play' ? (P && P.s) : null;
    tickFacts(); tickClocks();
    document.body.className = 'mode-' + mode + (ts && ts.gameId && /^[a-z0-9-]+$/.test(ts.gameId) && (ts.phase !== 'lobby' || ts.players.length) ? ' g-' + ts.gameId : '');
    mount();
  }
  function send(a) { if (mode === 'host') hostSend(a); else if (mode === 'play') playSend(a); }
  function keepLocal() { if (mode === 'play' && P && P.run != null) save('cp-local', { run: P.run, code: P.code, local: P.local }); }
  function localCall(name, arg, form) {
    var g = currentGame(); if (!g || !g.onLocal) return;
    var out = g.onLocal(currentView(), name, arg, form);
    if (out) send(out);
    keepLocal(); render(); mount();
  }
  var suppressClick = false, fastAt = 0;
  function onClick(e) {
    if (suppressClick) return;
    var t = e.target.closest('[data-sys],[data-act],[data-local],[data-ui]');
    if (!t || t.disabled || t.tagName === 'FORM') return;
    // "Fast" buttons already fired when the finger went down. Only a keyboard press reaches them here.
    if ((t.hasAttribute('data-fast') && e.detail !== 0) || Date.now() - fastAt < 350) return;
    if (window.PartyAudio) { PartyAudio.unlock(); PartyAudio.ui(t.dataset.ui === 'end' || t.dataset.ui === 'leave' ? 'back' : t.classList.contains('primary') ? 'ok' : t.dataset.local === 'place' || t.dataset.local === 'unplace' ? 'pop' : 'tap'); }
    if (mode === 'host' && navigator.wakeLock && !hostUi.wake) { hostUi.wake = true; navigator.wakeLock.request('screen').catch(function () { }); }
    if (t.dataset.sys) { try { send(JSON.parse(t.dataset.sys)); } catch (err) { } }
    else if (t.dataset.act) { try { send(JSON.parse(t.dataset.act)); } catch (err) { } }
    else if (t.dataset.local) localCall(t.dataset.local, t.dataset.arg);
    else if (t.dataset.ui === 'music') { if (window.PartyAudio) PartyAudio.cycleVolume(); lastHtml = null; render(); }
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
      var go = function () { location.href = location.pathname + (FORCE_LOCAL ? '?local=1' : ''); };
      var sent = playEmit({ t: 'leave', pid: P.id });
      setTimeout(go, 600); sent.then(function () { setTimeout(go, 60); });
    }
  }
  function onSubmit(e) {
    var f = e.target; if (!f.dataset) return;
    e.preventDefault();
    if (window.PartyAudio) { PartyAudio.unlock(); PartyAudio.ui('ok'); }
    var data = {}; new FormData(f).forEach(function (v, k) { data[k] = String(v); });
    if (f.dataset.ui === 'name') {
      var n = cleanName(data.name); if (!n) return;
      P.name = n; save(PLAYERKEY, Object.assign(load(PLAYERKEY) || {}, { name: n }));
      if (P.renaming) { P.renaming = false; hello(true); } else playConnect();
      render();
    } else if (f.dataset.ui === 'code') {
      var c = data.code.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return;
      sessSet('cp-pin-' + c, '');              // typing a code is a fresh start: forget any TV remembered for it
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
   * The game gets onLocal(view, 'drop', dragId, {to: dropId}).
   * Fast buttons: a [data-local] or [data-act] button that also has data-fast fires the moment a finger
   * touches it, not on release. Use it for anything tapped quickly and repeatedly, like letter tiles. */
  var drag = null;
  function onDown(e) {
    lastPtr = Date.now();
    var f = e.target.closest && e.target.closest('[data-fast]');
    if (f && !f.disabled && (e.pointerType !== 'mouse' || e.button === 0)) {
      fastAt = Date.now();
      if (window.PartyAudio) { PartyAudio.unlock(); PartyAudio.ui(f.dataset.snd || 'tap'); }
      if (f.dataset.local) localCall(f.dataset.local, f.dataset.arg);
      else if (f.dataset.act) { try { send(JSON.parse(f.dataset.act)); } catch (err) { } }
      e.preventDefault();
      return;
    }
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
    if (mode !== 'home') fatal = preflight();
    if (!fatal) { if (mode === 'host') hostInit(); else if (mode === 'play') playInit(code); }
    render();
  }

  window.Party = {
    registerGame: function (def) {
      if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]+$/.test(def.id)) return;
      if ((CFG.shelved || []).indexOf(def.id) >= 0 && !params.has('all')) return;   // shelved: still in the code, not in the lobby
      if (!games[def.id]) gameOrder.push(def.id);
      games[def.id] = def;
      if (started) render();
    },
    start: function () {
      if (started) return;
      app = document.getElementById('app');
      started = true;
      document.addEventListener('click', onClick);
      document.addEventListener('submit', onSubmit);
      document.addEventListener('input', onInput);
      document.addEventListener('pointerdown', onDown);
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('visibilitychange', function () { if (document.hidden && hold) releaseHold(); });
      setInterval(tickFacts, 1000);
      setInterval(tickClocks, 250);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
      window.addEventListener('hashchange', route);
      route();
    },
    // The TV's clock on any device. Use it for anything timed.
    now: nowTV,
    version: VER,
    esc: esc, shuffle: shuffle, pick: pick, spell: spell
  };
})();
