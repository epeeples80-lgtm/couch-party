/* Hostile-input test for every Couch Party game.
 *
 * Loads the real platform and game files, then for each game plays many
 * rooms where ordinary moves are mixed with attacks: malformed actions,
 * oversized strings, other players' buttons, TV-only buttons pressed by
 * players, old actions replayed in the wrong phase, and names and text full
 * of HTML. After every single action it checks:
 *   THROW  the game threw on an action or while drawing a screen
 *   XSS    hostile text reached a screen without being escaped
 *   AUTH   a player changed the game with a button that only the TV or the leader has
 *   SIZE   hostile input made the saved state balloon
 *   LEAK?  a string from one player's private info also sits in the public state (needs a human look)
 *
 * Usage: node fuzz.js <path to the party folder> [rooms per game] [steps per room] [game id]
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = process.argv[2], ROOMS = Number(process.argv[3]) || 30, STEPS = Number(process.argv[4]) || 300, ONLY = process.argv[5] || null;

/* ---------- a fake browser, just enough for the files to load ---------- */
const store = {};
// A stand-in page element: accepts any read, write or call, so game code that touches the page keeps running.
function fakeEl() { const f = function () { return fakeEl(); }; return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'value' || k === 'textContent' ? '50' : fakeEl(), set: () => true, apply: () => fakeEl() }); }
const sandbox = {
  console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => { }, Promise, Math, JSON, Date, Object, Array, String, Number, RegExp, Error,
  crypto: globalThis.crypto, TextEncoder, TextDecoder, URLSearchParams, btoa, atob, Uint8Array, Uint32Array,
  PARTY_CONFIG: { appName: 'Couch Party', shelved: [] }, PARTY_FACTS: ['A fact.'],
  PartyAudio: { ui() { }, sting() { }, unlock() { }, music() { }, heat() { }, volumeName() { return 'off'; }, cycleVolume() { } },
  location: { search: '?all=1&local=1', origin: 'http://localhost', pathname: '/', hash: '', protocol: 'http:', hostname: 'localhost', host: 'localhost' },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  sessionStorage: { getItem: () => null, setItem: () => { } },
  navigator: {},
  document: { currentScript: { src: 'js/platform.js?v=fuzz' }, hidden: false, addEventListener() { }, querySelector: () => fakeEl(), querySelectorAll: () => [], getElementById: () => fakeEl(), createElement: () => fakeEl() },
  fetch: url => { const f = path.join(ROOT, String(url).split('?')[0]); return Promise.resolve({ ok: fs.existsSync(f), status: 200, text: () => Promise.resolve(fs.readFileSync(f, 'utf8')) }); }
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
function run(file) { vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file }); }
run('js/platform.js');
const Party = sandbox.Party, defs = {};
const realRegister = Party.registerGame;
Party.registerGame = d => { defs[d.id] = d; realRegister(d); };
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
[...index.matchAll(/src="(games\/[^"?]+)/g)].forEach(m => run(m[1]));

/* ---------- hostile material ---------- */
const XSS = ['<zz onx=1>', '"><zz onx="1', "'><zz onx='1", '</script><zz>', 'zz" onx="1', "zz' onx='1", '<zz/onx=1>', '&lt;zz&gt;<zz>'];
const NAMES = ['<zz onx=1>', '"onx="1"<zz', "'onx='1'<zz", 'Erik', 'Bo', '<zz>', '{{7*7}}<zz', 'a"b\'c<zz'];
const JUNK = () => pick([null, undefined, true, false, 0, -1, 1e9, 3.7, NaN, Infinity, '', ' ', '__proto__', 'constructor', 'toString', 'hasOwnProperty', [], [[]], {}, { a: 1 }, { __proto__: { x: 1 } },
  pick(XSS), pick(XSS).repeat(3), 'x'.repeat(100000), 'é😀\u202e', ['a', 'b'], [1, 2, 3], { length: 5 }, '0', '1', '99', 'null', 'host', 'bot-1']);
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
function unesc(s) { return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function leaves(o, out, depth) {
  out = out || []; depth = depth || 0;
  if (depth > 8 || o == null) return out;
  if (typeof o === 'string') out.push(o);
  else if (typeof o === 'object') for (const k of Object.keys(o)) leaves(o[k], out, depth + 1);
  return out;
}

/* ---------- a room, built the way the platform builds one ---------- */
function makeRoom(def, n, bots) {
  const players = [];
  for (let i = 0; i < n; i++) players.push({ id: 'p' + (1000 + i).toString(16).padStart(16, '0'), name: NAMES[i % NAMES.length], color: '#ffb627', on: true });
  for (let i = 0; i < bots; i++) players.push({ id: 'bot-' + i, name: 'Bot ' + i, color: '#999', on: true, bot: true });
  const opts = {}; (def.options || []).forEach(o => { opts[o.id] = pick(o.choices).v; });
  return { def, s: { players, vip: players[0].id, game: {}, opts, run: 1, champ: {}, sfx: null, heat: 1 }, secret: {}, priv: {}, now: 1.7e12, locals: {}, toldLobby: false };
}
function ctxOf(R) {
  const s = R.s, auto = !s.players.some(p => !p.bot);
  const seated = auto ? s.players : s.players.filter(p => !(R.def.noBots && p.bot));
  return {
    pub: s.game, secret: R.secret, priv: R.priv, opts: s.opts, now: R.now, version: 'fuzz',
    players: seated.map(p => ({ id: p.id, name: p.name, bot: !!p.bot })),
    humans: s.players.filter(p => !p.bot).map(p => ({ id: p.id, name: p.name })),
    award(pid, k) { if (k > 0 && String(pid).indexOf('bot-') !== 0) s.champ[pid] = (s.champ[pid] || 0) + k; },
    awardRank(scores) { s.players.filter(p => !p.bot && scores[p.id] != null).map(p => p.id).sort((a, b) => scores[b] - scores[a]).slice(0, 3).forEach((id, i) => { s.champ[id] = (s.champ[id] || 0) + 3 - i; }); },
    sfx(k) { s.sfx = { k, n: (s.sfx ? s.sfx.n : 0) + 1 }; }, heat(k) { s.heat = k; },
    isBoss: pid => pid === 'host' || pid === s.vip, isBot: pid => s.players.some(p => p.id === pid && p.bot),
    commit() { }, shuffle: Party.shuffle, pick: Party.pick, spell: Party.spell,
    toLobby() { R.toldLobby = true; }
  };
}
function chip(p, extra) { return '<span class="chip"><b>' + Party.esc(String(p.name).charAt(0)) + '</b>' + Party.esc(p.name) + (extra || '') + '</span>'; }
function viewOf(R, me) {
  const s = R.s, local = R.locals[me] || (R.locals[me] = {});
  return {
    pub: s.game, players: s.players, opts: s.opts, me, local, isHost: me === 'host', isBoss: me === 'host' || me === s.vip, esc: Party.esc, chip, now: R.now,
    spell: Party.spell, fact: () => '<aside class="fact"></aside>', confetti: () => '', secret: me === 'host' ? R.secret : null,
    priv: me === 'host' ? null : (R.priv[me] || null),
    rank: (scores, fmt) => '<ol>' + s.players.filter(p => scores[p.id] != null).map(p => '<li>' + chip(p) + '<b>' + Party.esc(fmt ? fmt(scores[p.id]) : scores[p.id]) + '</b></li>').join('') + '</ol>',
    player: id => s.players.find(p => p.id === id) || { id, name: 'Someone', color: '#999' }
  };
}

/* ---------- reading a drawn screen the way a finger would ---------- */
function attrs(tag) { const o = {}; for (const m of tag.matchAll(/([\w-]+)=(?:"([^"]*)"|'([^']*)')/g)) o[m[1]] = unesc(m[2] !== undefined ? m[2] : m[3]); o._disabled = /\sdisabled(\s|>|=)/.test(tag); return o; }
function moves(html) {
  const out = [];
  for (const m of html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)) {
    const a = attrs(m[0].match(/<form\b[^>]*>/)[0]);
    if (a['data-local']) out.push({ kind: 'form', name: a['data-local'], arg: a['data-arg'], inputs: [...m[0].matchAll(/<input\b[^>]*>/g)].map(x => attrs(x[0])) });
  }
  const noForms = html.replace(/<form\b[^>]*>[\s\S]*?<\/form>/g, '');
  for (const m of noForms.matchAll(/<[a-z]+\b[^>]*>/g)) {
    const a = attrs(m[0]);
    if (a._disabled) continue;
    if (a['data-act']) { try { out.push({ kind: 'act', a: JSON.parse(a['data-act']) }); } catch (e) { } }
    else if (a['data-local']) out.push({ kind: 'local', name: a['data-local'], arg: a['data-arg'] });
    else if (a['data-input']) out.push({ kind: 'input', name: a['data-input'] });
  }
  return out;
}
function mutate(a) {
  const b = clone(a) || {}, keys = Object.keys(b), r = Math.random();
  if (r < 0.5 && keys.length) b[pick(keys)] = JUNK();
  else if (r < 0.7) keys.forEach(k => { if (k !== 'type') b[k] = JUNK(); });
  else if (r < 0.85) b[pick(['x', 'who', 'text', 'id', 'i', 'n', 'order', 'w', 'v', '__proto__'])] = JUNK();
  else return JUNK();
  return b;
}

/* ---------- the run ---------- */
const findings = new Map();
let escapedSeen = 0;
function note(kind, game, detail, oneSample) {
  // oneSample: count by everything before "e.g." and keep the first example only
  let k = kind + ' | ' + game + ' | ' + detail;
  if (oneSample) {
    const [stem, eg] = k.split(', e.g. '), have = [...findings.keys()].find(x => x.split(', e.g. ')[0] === stem);
    if (have) { const n = findings.get(have); if (have.split(' ; ').length < 4 && have.indexOf(eg) < 0) { findings.delete(have); k = have + ' ; ' + eg; findings.set(k, n); } else k = have; }
  }
  findings.set(k, (findings.get(k) || 0) + 1);
}
function snap(R) { return JSON.stringify([R.s.game, R.secret, R.priv, R.s.champ, R.toldLobby]); }
function act(R, pid, a, tag) {
  try { if (a && typeof a === 'object' && !Array.isArray(a) && !a.sys) R.def.onAction(ctxOf(R), pid, a); }
  catch (e) { note('THROW', R.def.id, 'onAction(' + tag + ') phase=' + (R.s.game && R.s.game.phase) + ' : ' + String(e.message).slice(0, 90) + ' :: ' + JSON.stringify(a).slice(0, 110)); }
}
function draw(R) {
  const screens = {};
  for (const who of ['host'].concat(R.s.players.map(p => p.id))) {
    try { screens[who] = String(who === 'host' ? R.def.renderHost(viewOf(R, 'host')) : R.def.renderPlayer(viewOf(R, who))); }
    catch (e) { screens[who] = ''; note('THROW', R.def.id, 'render(' + (who === 'host' ? 'TV' : 'phone') + ') phase=' + (R.s.game && R.s.game.phase) + ' : ' + String(e.message).slice(0, 110)); }
    const h = screens[who];
    if (h.indexOf('&lt;zz') >= 0) escapedSeen++;
    if (/<zz|onx="1|onx='1|onx=1>/.test(h)) {
      const i = h.search(/<zz|onx="1|onx='1|onx=1>/);
      note('XSS', R.def.id, (who === 'host' ? 'TV' : 'phone') + ' phase=' + (R.s.game && R.s.game.phase) + ' near: ' + h.slice(Math.max(0, i - 70), i + 30).replace(/\s+/g, ' '));
    }
  }
  return screens;
}
function leakCheck(R) {
  const pubLeaves = new Set(leaves(R.s.game).filter(x => x.length >= 5));
  for (const pid of Object.keys(R.priv)) {
    for (const str of leaves(R.priv[pid])) {
      if (str.length >= 5 && pubLeaves.has(str) && !R.s.players.some(p => p.id === str || p.name === str)) note('LEAK?', R.def.id, 'phase=' + R.s.game.phase + ' a private value is also in the public state, e.g. ' + JSON.stringify(str.slice(0, 40)), true);
    }
  }
}
async function playRoom(def) {
  const min = def.minPlayers || 2, n = min + Math.floor(Math.random() * 4), bots = def.noBots ? 0 : Math.floor(Math.random() * 2);
  const R = makeRoom(def, n, bots), history = [];
  def.setup(ctxOf(R));
  await new Promise(r => setTimeout(r, 0));          // lets a game's file load (the word list) settle
  for (let step = 0; step < STEPS; step++) {
    R.now += Math.random() < 0.3 ? 2500 * Math.random() : 150;
    if (def.tick) { try { def.tick(ctxOf(R)); } catch (e) { note('THROW', def.id, 'tick phase=' + R.s.game.phase + ' : ' + String(e.message).slice(0, 110)); } }
    const screens = draw(R), people = R.s.players.filter(p => !p.bot), r = Math.random();
    const hostMoves = moves(screens.host).filter(m => m.kind === 'act' && !m.a.sys).map(m => m.a);
    if (r < 0.55) {
      // an ordinary move: a bot's scripted move, the TV's button, or something on a player's own screen
      const who = pick(['host'].concat(R.s.players.map(p => p.id)));
      if (who === 'host') { if (hostMoves.length) { const a = pick(hostMoves); if (a.type !== 'again' || Math.random() < 0.2) { history.push(a); act(R, 'host', a, 'tv'); } } }
      else if (who.indexOf('bot-') === 0) { let a = null; try { a = def.botAct && def.botAct(ctxOf(R), who); } catch (e) { note('THROW', def.id, 'botAct : ' + String(e.message).slice(0, 110)); } if (a) act(R, who, a, 'bot'); }
      else {
        const ms = moves(screens[who]);
        if (ms.length) {
          const m = pick(ms), v = viewOf(R, who); let a = null;
          try {
            if (m.kind === 'act') a = m.a.sys ? null : (m.a.type === 'again' && Math.random() > 0.2 ? null : m.a);
            else if (m.kind === 'input') { if (def.onLocal) def.onLocal(v, m.name, String(Math.floor(Math.random() * 100))); }
            else if (def.onLocal) {
              const form = m.kind === 'form' ? Object.fromEntries(m.inputs.map(i => [i.name, Math.random() < 0.3 ? pick(XSS) : /numeric|decimal/.test(i.inputmode || '') ? String(Math.floor(Math.random() * 500)) : pick(['soup', 'banjo', 'gravy', 'kazoo', 'a b c', '12'])])) : undefined;
              a = def.onLocal(v, m.name, m.arg, form);
            }
          } catch (e) { note('THROW', def.id, 'onLocal(' + m.name + ') : ' + String(e.message).slice(0, 110)); }
          if (a) { history.push(a); act(R, who, a, 'player'); }
        }
      }
    } else if (r < 0.7 && hostMoves.length && people.length > 1) {
      // a player who is not the leader presses a button that is only on the TV
      const who = pick(people.slice(1)).id, mine = JSON.stringify(moves(screens[who]).filter(m => m.kind === 'act').map(m => m.a));
      const a = pick(hostMoves);
      if (mine.indexOf(JSON.stringify(a)) < 0) {
        const before = snap(R); act(R, who, clone(a), 'tv-button-by-player');
        if (snap(R) !== before) note('AUTH', def.id, 'phase=' + JSON.parse(before)[0].phase + ' a non-leader pressed the TV-only button ' + JSON.stringify(a).slice(0, 80));
      }
    } else if (r < 0.85 && history.length) {
      // garbage shaped like a real action, from anyone including people not in the room
      const who = pick(R.s.players.filter(p => !p.bot).map(p => p.id));      // the platform only passes on actions from seated people
      const before = JSON.stringify(R.s).length + JSON.stringify(R.secret).length + JSON.stringify(R.priv).length;
      const a = mutate(pick(history)); act(R, who, a, 'mutated');
      const after = JSON.stringify(R.s).length + JSON.stringify(R.secret).length + JSON.stringify(R.priv).length;
      if (after - before > 20000) note('SIZE', def.id, 'state grew by ' + (after - before) + ' characters after ' + JSON.stringify(a).slice(0, 80));
    } else if (history.length) {
      // an old, once-valid action replayed by a random player in whatever phase this is now
      act(R, pick(R.s.players.filter(p => !p.bot)).id, clone(pick(history)), 'replayed');
    }
    try { JSON.stringify(R.s); JSON.stringify(R.secret); JSON.stringify(R.priv); } catch (e) { note('THROW', def.id, 'state can no longer be saved: ' + e.message); break; }
    leakCheck(R);
    if (R.toldLobby) break;
  }
  return R.s.game.phase;
}
(async () => {
  const ids = Object.keys(defs).filter(id => !ONLY || id === ONLY);
  let total = 0;
  for (const id of ids) {
    const ends = {};
    for (let i = 0; i < ROOMS; i++) { const ph = await playRoom(defs[id]); ends[ph] = (ends[ph] || 0) + 1; total += STEPS; }
    console.log(id.padEnd(20), 'rooms ended in phase:', JSON.stringify(ends));
  }
  const rows = [...findings.entries()].sort();
  console.log('\n' + ids.length + ' games, about ' + total + ' actions. Screens that showed hostile text safely escaped: ' + escapedSeen + '. Findings: ' + rows.length);
  rows.forEach(([k, n]) => console.log('  x' + n + '  ' + k));
})();
