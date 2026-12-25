"""Attacks against a running Couch Party room. An extra browser tab plays the attacker: it can read and
write everything on the room's message channel, exactly as anyone who knows the room code can.

Needs Python with Playwright and Google Chrome. Run from the repo folder:  python3 tools/attacks.py
(or pass the folder:  python3 tools/attacks.py /path/to/couch-party)"""
import sys, os, time, json, subprocess
from playwright.sync_api import sync_playwright
PORT = 8790
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); errs = []; results = []
def check(name, ok, detail=''):
    results.append(ok); print(('PASS  ' if ok else 'FAIL  ') + name + (('  [' + str(detail) + ']') if detail != '' else ''), flush=True)

ATTACKER = r"""
window.A = (() => {
  const te = new TextEncoder();
  const b64 = buf => { let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  let key, pk, bc, log = [], timer = null;
  const sign = async d => b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, te.encode(d)));
  const api = {
    async init(code) {
      bc = new BroadcastChannel('couch-party-' + code); bc.onmessage = e => log.push(e.data);
      key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      pk = b64(await crypto.subtle.exportKey('raw', key.publicKey)); return pk;
    },
    raw(m, times) { for (let i = 0; i < (times || 1); i++) bc.postMessage(m); },
    async signed(body, times, badSig) { const d = JSON.stringify(body), s = badSig ? 'AAAA' + (await sign(d)).slice(4) : await sign(d); for (let i = 0; i < (times || 1); i++) bc.postMessage({ t: body.t, n: body.n, k: pk, d, s }); },
    clear() { log = []; },
    count(t) { return log.filter(m => m && m.t === t).length; },
    lastOf(t) { const a = log.filter(m => m && m.t === t); return a.length ? a[a.length - 1] : null; },
    text() { return JSON.stringify(log); },
    async fakeState(code, times, badSig) {
      const real = api.lastOf('state'); const b = real ? JSON.parse(real.d) : { t: 'state', v: 2, c: code, pv: {}, hk: '', s: { code, phase: 'lobby', players: [], champ: {}, opts: {}, gameId: 'pecking-order', run: 0 } };
      b.n = Date.now() + 1e7; b.h = ['zzzzzzzzzzzzzzzzzz', Date.now() + 1e7]; b.now = Date.now();
      b.s.players = [{ id: 'p0000000000000000', name: 'HACKED', color: '#f00', on: true }]; b.s.vip = 'p0000000000000000';
      await api.signed(b, times, badSig);
    },
    spamStates(code, ms, badSig) { timer = setInterval(() => api.fakeState(code, 1, badSig), ms); },
    stop() { clearInterval(timer); },
    flood(n, pid, code) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        const r = i % 5;
        bc.postMessage(r === 0 ? { t: 'act', pid: 'host', a: { sys: 'newroom' } } : r === 1 ? { junk: Math.random() } : r === 2 ? 'just a string' :
          r === 3 ? { t: 'act', d: JSON.stringify({ t: 'act', c: code, pid, a: { sys: 'addbot' }, at: Date.now() + i }), s: 'A'.repeat(86) } : { t: 'hello', d: '{"broken json', s: 'x' });
      }
      return Math.round(performance.now() - t0);
    }
  };
  return api;
})();
"""

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome'); c = b.new_context(viewport={'width': 1500, 'height': 850})
        base = f'http://localhost:{PORT}/'
        def page(tag, w=390, h=800):
            p = c.new_page(); p.set_viewport_size({'width': w, 'height': h})
            p.on('pageerror', lambda e: errs.append(tag + ' ' + str(e))); return p
        tv = page('tv', 1500, 850); tv.goto(base + '?local=1#host'); tv.wait_for_selector('.code')
        code = tv.inner_text('.code').strip(); join = tv.get_attribute('.qr', 'data-join')
        room = lambda: tv.evaluate('JSON.parse(localStorage.getItem("cp-host"))')
        humans = lambda: [p for p in room()['s']['players'] if not p.get('bot')]
        bots = lambda: [p for p in room()['s']['players'] if p.get('bot')]
        def join_phone(name, url, tag):
            p = page(tag); p.goto(url); p.evaluate('localStorage.removeItem("cp-player")'); p.reload()
            p.wait_for_selector('#nm'); p.fill('#nm', name); p.click('form button'); return p
        alice = join_phone('Alice', join, 'alice'); alice.wait_for_selector('text=You’re in')            # scanned the QR code
        bob = join_phone('Bob', base + f'?room={code}&local=1', 'bob'); bob.wait_for_selector('text=You’re in')   # typed the code
        alice_id = humans()[0]['id']
        check('two phones joined, ids are key fingerprints', len(humans()) == 2 and all(len(p['id']) == 17 and p['id'][0] == 'p' for p in humans()), [p['name'] for p in humans()])

        atk = page('attacker', 600, 400); atk.goto(base + 'css/style.css'); atk.evaluate(ATTACKER); atk_pk = atk.evaluate(f'A.init("{code}")')
        time.sleep(3.5)   # let it overhear a state message

        # 1. The old hole: a network message claiming to be the TV.
        atk.evaluate(f'A.raw({{t:"act",pid:"host",a:{{sys:"newroom"}}}}, 3); A.raw({{t:"act",pid:"host",a:{{sys:"kick",pid:"{alice_id}"}}}}, 3)')
        atk.evaluate(f'A.signed({{t:"act",c:"{code}",pid:"host",a:{{sys:"newroom"}},at:Date.now()}}, 3)')
        time.sleep(1.2)
        check('a phone cannot press TV-only buttons (new room, remove player)', tv.inner_text('.code').strip() == code and len(humans()) == 2)

        # 2. Acting as another player.
        atk.evaluate(f'A.signed({{t:"act",c:"{code}",pid:"{alice_id}",a:{{sys:"addbot"}},at:Date.now()}}, 3)')
        atk.evaluate(f'A.signed({{t:"hello",c:"{code}",pid:"{alice_id}",pk:"{atk_pk}",dp:"{atk_pk}",name:"HACKED",at:Date.now()+5}}, 3)')
        atk.evaluate(f'A.signed({{t:"leave",c:"{code}",pid:"{alice_id}",at:Date.now()+9}}, 3)')
        time.sleep(1.2)
        check('nobody can act, rename or leave as another player', len(bots()) == 0 and [p['name'] for p in humans()] == ['Alice', 'Bob'])

        # 3. Recording a real button press and playing it back.
        atk.evaluate('A.clear()'); alice.click('text=Add a bot'); time.sleep(1.2)
        rec = atk.evaluate('A.lastOf("act")')
        check('attacker overheard the leader\'s signed button press', bool(rec) and len(bots()) == 1)
        atk.evaluate('m => A.raw(m, 6)', rec); time.sleep(1.2)
        check('replaying a recorded press does nothing', len(bots()) == 1, f'{len(bots())} bot(s)')
        alice.click('text=Remove bot'); time.sleep(.8); atk.evaluate('m => A.raw(m, 6)', rec); time.sleep(1.0)
        check('still nothing after the state has moved on', len(bots()) == 0)

        # 4. Pretending to be the TV: fake state, tampered real state, attempts to make the real TV step aside.
        atk.evaluate(f'A.fakeState("{code}", 5, false)')
        real = atk.evaluate('A.lastOf("state")')
        if real:
            tampered = dict(real); tampered['d'] = real['d'].replace('Alice', 'HACKED'); tampered['n'] = real['n'] + 5
            atk.evaluate('m => A.raw(m, 3)', tampered)
        atk.evaluate(f'A.signed({{t:"host",c:"{code}",n:Date.now()+1e7,h:["zzzzzzzzzzzzzzzzzz",Date.now()+1e7]}}, 3)')
        atk.evaluate(f'A.raw({{t:"host",h:["zzzz",9e15]}}, 3); A.raw({{t:"state",s:{{code:"{code}",players:[{{id:"x",name:"HACKED"}}],phase:"lobby"}},h:["zzzz",9e15]}}, 3)')
        time.sleep(1.5)
        seen = alice.inner_text('body') + bob.inner_text('body') + tv.inner_text('body')
        check('phones ignore a fake or tampered TV, and the real TV keeps the room', 'HACKED' not in seen and 'old copy' not in seen and tv.locator('[data-ui=takeover]').count() == 0 and alice.locator('text=You’re in').count() == 1 and bob.locator('text=You’re in').count() == 1)

        # 5. Private info: secret roles must not be readable on the wire.
        carol = join_phone('Carol', join, 'carol'); carol.wait_for_selector('text=You’re in')
        atk.evaluate('A.clear()')
        tv.click('.gamecard:has-text("The Impostor")'); tv.click('button.primary.xl'); tv.click('text=Start game')
        for p in (alice, bob, carol): p.wait_for_selector('.im-card', timeout=8000)
        time.sleep(1)
        secret = room()['secret']; subject = secret['subject']; wire = atk.evaluate('A.text()')
        cards = [p.inner_text('.im-card') for p in (alice, bob, carol)]
        check('each phone got its own role card', sum(subject in x for x in cards) == 2 and sum('impostor' in x.lower() for x in cards) == 1, f'subject "{subject}"')
        check('the secret subject never appears in anything sent over the channel', subject not in wire and atk.evaluate('A.count("priv")') >= 3, f'{atk.evaluate("A.count(chr)".replace("chr", chr(34) + "priv" + chr(34)))} sealed messages, {len(wire)} characters overheard')
        pub = json.dumps(room()['s']['game'])
        check('the public state says neither the subject nor who the impostor is', subject not in pub and 'impostor' not in pub.lower(), 'public fields: ' + ', '.join(sorted(room()['s']['game'].keys())))
        tv.click('[data-ui=end]'); tv.click('[data-ui=end]'); tv.wait_for_selector('.code')

        # 6. Lock the room, then try to join as someone new.
        tv.click('text=Lock room'); time.sleep(.5)
        carol.reload(); carol.wait_for_selector('text=You’re in', timeout=8000)      # (reloaded before anyone else touches this browser's saved identity)
        check('someone already in a locked room can refresh and come back', len(humans()) == 3)
        dave = join_phone('Dave', join, 'dave'); dave.wait_for_selector('h1:has-text("locked")', timeout=8000)
        check('a locked room turns new people away', len(humans()) == 3 and 'locked' in dave.inner_text('h1'))
        tv.click('text=Unlock room'); time.sleep(.3); dave.click('text=Rejoin room'); dave.wait_for_selector('text=You’re in', timeout=8000)
        check('unlocking lets them in', len(humans()) == 4)

        # 7. HTML in a name.
        evil = join_phone('<img src=x onerror=window.__pwn=1>', join, 'evil'); evil.wait_for_selector('text=You’re in'); time.sleep(.8)
        pwned = [p.evaluate('typeof window.__pwn') for p in (tv, alice, bob)]
        check('HTML typed as a name is shown as text, never run', all(x == 'undefined' for x in pwned) and tv.evaluate('document.querySelectorAll(".chips img, .lobby img").length') == 0 and '<img src=x' in tv.inner_text('.chips.big'))

        # 8. Flood and oversize.
        ms = atk.evaluate(f'A.flood(6000, "{alice_id}", "{code}")'); atk.evaluate('A.raw({t:"act", d:"x".repeat(300000), s:"y"}, 2)')
        t0 = time.time(); alice.click('text=Add a bot'); ok = False
        while time.time() - t0 < 6:
            if len(bots()) == 1: ok = True; break
            time.sleep(.2)
        check('after 6,000 junk messages the room still answers', ok and tv.inner_text('.code').strip() == code, f'junk sent in {ms} ms, real tap answered in {time.time() - t0:.1f}s')

        # 9. Asking the TV to repeat itself, over and over.
        atk.evaluate('A.clear()')
        atk.evaluate(f'(() => {{ let n = 0; const t = setInterval(() => {{ for (let i = 0; i < 10; i++) A.raw({{t:"sync",c:"{code}",pid:"x",s:1}}); if (++n > 30) clearInterval(t); }}, 100); }})()')
        time.sleep(5); n_states = atk.evaluate('A.count("state")')
        check('300 "send it again" requests in 3 seconds get a handful of answers, not 300', n_states <= 10, f'{n_states} state messages')

        # 10. Racing a phone that typed the code: fake TV messages with a bad signature must not confuse it.
        atk.evaluate(f'A.spamStates("{code}", 40, true)')
        erin = join_phone('Erin', base + f'?room={code}&local=1', 'erin'); erin.wait_for_selector('text=You’re in', timeout=9000)
        atk.evaluate('A.stop()')
        check('badly signed fake TV messages cannot stop a typed-code join', 'Erin' in [p['name'] for p in humans()])
        # ...and with VALID signatures from the attacker's own key, a QR join is still safe because the link names the real TV.
        atk.evaluate(f'A.spamStates("{code}", 30, false)')
        frank = join_phone('Frank', join, 'frank'); frank.wait_for_selector('text=You’re in', timeout=9000)
        body = frank.inner_text('body'); atk.evaluate('A.stop()')
        check('a QR join ignores an attacker\'s self-signed fake TV', 'Frank' in [p['name'] for p in humans()] and 'HACKED' not in body)

        # 11. A phone whose clock is ten minutes wrong still joins, and counts down on the TV's clock.
        skew = c.new_page(); skew.set_viewport_size({'width': 390, 'height': 800}); skew.add_init_script('const _n = Date.now.bind(Date); Date.now = () => _n() + 600000;')
        skew.goto(join); skew.evaluate('localStorage.removeItem("cp-player")'); skew.reload(); skew.fill('#nm', 'Skewed'); skew.click('form button'); skew.wait_for_selector('text=You’re in', timeout=9000)
        time.sleep(3.5); drift = skew.evaluate('Party.now() - (Date.now() - 600000)')
        check('a phone with a clock 10 minutes off joins and follows the TV\'s clock', 'Skewed' in [p['name'] for p in humans()] and abs(drift) < 1500, f'{drift:.0f} ms from TV time')
        b.close()
finally:
    srv.terminate()
print('page errors:', errs)
print(f'{sum(results)} of {len(results)} checks passed')
