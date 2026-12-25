# Couch Party

Party games on the TV. Everyone plays from their phone. No accounts, no app.

## Play

1. Open the site on the TV (or a laptop plugged into it) and choose **Host a room on this screen**.
2. Everyone scans the QR code, or opens the site on their phone and types the 4-letter room code.
3. The first person in is the leader and can pick the game and start it from their phone. The TV has the same buttons.

The TV page is the game. Keep it open. If it gets refreshed, the room and the game in progress come back.

## Games

Three of the four are everyone against The Game: win letters to spell COUCH PARTY before The Game does.

- **Pecking Order**: one player secretly places five cards from love to loathe, everyone else guesses the order. Each card carries a letter. Right spot: the Team wins it. Miss: The Game takes it.
- **Great Minds**: everyone writes a one-word clue for a secret word, matching clues cancel out, one player guesses.
- **Dial It In**: one player gives a clue for a hidden target between two opposites, everyone else slides a dial to find it.
- **Sketchy Telephone**: draw a prompt, pass it on, guess the drawing, draw the guess. No score.

Short a player? Add a bot from the lobby. Bots are simple scripted players that fill a seat. They never take the lead role.

Waiting screens show fun facts from around the United States. Edit the list in `js/facts.js`.

## Add a game

1. Copy `games/template-game.js` to a new file and change the `id` and `name`.
2. Add `<script src="games/your-file.js"></script>` under the other game in `index.html`.

It shows up in the lobby. The template explains the whole API: the TV owns the state, phones send actions, and each game supplies one render function for the TV and one for phones.

## How it syncs

Devices talk over Supabase Realtime broadcast channels (settings in `js/config.js`). Nothing is stored in a database. Add `?local=1` to the URL to try it with several tabs in one browser and no network.
