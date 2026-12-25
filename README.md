# Couch Party

Party games on the TV. Everyone plays from their phone. No accounts, no app.

## Play

1. Open the site on the TV (or a laptop plugged into it) and choose **Host a room on this screen**.
2. Everyone scans the QR code, or opens the site on their phone and types the 4-letter room code.
3. The first person in is the leader and can pick the game and start it from their phone. The TV has the same buttons.

The TV page is the game. Keep it open. If it gets refreshed, the room and the game in progress come back.

## Games

- **Pecking Order**: one player secretly ranks five things from love to loathe, everyone else guesses the order on their phone. Each spot the room gets right scores for the Team, each miss scores for the House.

## Add a game

1. Copy `games/template-game.js` to a new file and change the `id` and `name`.
2. Add `<script src="games/your-file.js"></script>` under the other game in `index.html`.

It shows up in the lobby. The template explains the whole API: the TV owns the state, phones send actions, and each game supplies one render function for the TV and one for phones.

## How it syncs

Devices talk over Supabase Realtime broadcast channels (settings in `js/config.js`). Nothing is stored in a database. Add `?local=1` to the URL to try it with several tabs in one browser and no network.
