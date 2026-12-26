/* Game template. Copy this file, rename it, change the id, and add a
 * <script src="games/your-file.js"></script> line to index.html.
 *
 * How the platform works:
 *   - The TV owns the state. `ctx.pub` is broadcast to every phone.
 *     `ctx.secret` stays on the TV (hidden answers, the deck, and so on).
 *   - Phones send actions. The TV handles them in onAction, changes
 *     ctx.pub / ctx.secret, then calls ctx.commit() to save and broadcast.
 *   - renderHost and renderPlayer return an HTML string. Always pass player
 *     text through v.esc().
 *
 * Buttons and forms in your HTML:
 *   data-act='{"type":"buzz"}'      sends that action to onAction
 *   data-local="name" data-arg="x"  calls onLocal on this device only;
 *                                    return an action object to send one
 *   <form data-local="name">        same, with the form fields as `form`
 *   data-sys='{"sys":"lobby"}'      leader/TV only: back to the game picker
 *   data-drag="id" / data-drop="id" drag one onto the other; you get
 *                                    onLocal(v, 'drop', dragId, {to: dropId})
 *   <input data-input="name">       onLocal(v, name, value) on every change
 *
 * Extras every game can use:
 *   ctx.spell / v.spell   the COUCH PARTY letter race for everyone-vs-The-Game
 *                         games: fresh(), giveAny(board, 'team' | 'game'),
 *                         done(board, side), html(board)
 *   v.fact()              a rotating fun fact for waiting screens
 *   ctx.humans            players who are not bots (use for lead roles)
 *   botAct(ctx, botId)    return the action a bot should take now, or nothing
 *   mount(root, v, api)   runs after each render, for canvases and the like
 *
 * Private info:
 *   ctx.priv[playerId] = {...}   on the TV. It is encrypted and sent to that one phone, where it
 *                                shows up as v.priv. Use it for roles, hands and hidden answers.
 *                                Anything in ctx.pub is visible to every phone, so keep secrets out of it.
 *   v.secret                     on the TV's render only: ctx.secret, for things the big screen
 *                                shows that phones never need to receive.
 *
 * Time and tension:
 *   ctx.now / v.now / Party.now()   the TV's clock on every device. Use these, never Date.now(),
 *                                   so a countdown ends at the same moment on every screen.
 *   <b data-clock="1735000000000"></b>                  seconds left, kept up to date for you
 *   <i data-bar="1735000000000" data-span="60000"></i>  a bar that shrinks to nothing
 *   ctx.heat(0 | 1 | 2)             tell the music how tense things are: calm, normal, racing
 *
 * More button attributes:
 *   data-fast     fire on touch-down instead of on release. For anything tapped fast and often.
 *   data-extra    on a container: optional controls that test bots should leave alone.
 *
 * Never trust an action. Phones can send anything, so in onAction check the type of every field,
 * check the phase, check that this player is allowed to do this now, and cap the length of text.
 * Run "node tools/fuzz.js ." after you change a game: it attacks every game and reports what broke.
 */
Party.registerGame({
  id: 'my-game',
  name: 'My Game',
  tagline: 'One line that sells it on the lobby screen.',
  minPlayers: 2,
  // Optional lobby settings. The chosen values arrive as ctx.opts / v.opts.
  options: [
    { id: 'rounds', label: 'Rounds', def: '5', choices: [{ v: '3', label: '3' }, { v: '5', label: '5' }] }
  ],

  // TV only. Runs once when the game starts. Fill in ctx.pub and ctx.secret.
  // ctx.players is [{id, name}], ctx.shuffle(array) returns a shuffled copy.
  setup: function (ctx) {
    ctx.pub.count = 0;
    ctx.pub.last = null;
  },

  // TV only. pid is the sender's player id, or 'host' for a click on the TV.
  // ctx.isBoss(pid) is true for the TV and the room leader.
  onAction: function (ctx, pid, a) {
    if (a.type === 'buzz') {
      ctx.pub.count++;
      ctx.pub.last = pid;
      ctx.commit();
    }
  },

  // TV only, optional. Called a few times a second for timers.
  // Compare ctx.now with a timestamp you stored in ctx.pub.
  tick: function (ctx) { },

  // v = { pub, players, opts, me, isBoss, isHost, local, now, esc(), chip(player), player(id) }
  renderHost: function (v) {
    var who = v.pub.last ? v.esc(v.player(v.pub.last).name) : 'Nobody';
    return '<h1>' + v.pub.count + ' buzzes</h1><p class="muted">Last one: ' + who + '</p>';
  },
  renderPlayer: function (v) {
    return '<h1>Tap it.</h1><button class="primary" data-act=\'{"type":"buzz"}\'>Buzz</button>';
  },

  // Optional. Change v.local (kept per device for the length of the game).
  onLocal: function (v, name, arg, form) { }
});
