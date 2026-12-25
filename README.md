# Couch Party

Party games on the TV. Everyone plays from their phone. No accounts, no app.

## Play

1. Open the site on the TV (or a laptop plugged into it) and choose **Host a room on this screen**.
2. Everyone scans the QR code, or opens the site on their phone and types the 4-letter room code.
3. The first person in is the leader and can pick the game and start it from their phone. The TV has the same buttons.

The TV page is the game. Keep it open. If it gets refreshed, the room and the game in progress come back.

## Games

Eleven games are in the lobby. Five more (Dial It In, The Boardroom, The Colony, Sabotage Night, The Town) are shelved: still in the code, hidden from the lobby. The list is `shelved` in `js/config.js`, and adding `?all=1` to the address shows all sixteen. Pecking Order, Great Minds and Dial It In are cooperative letter races: spell COUCH PARTY before The Game does.

- **Pecking Order**: one player secretly places five cards from love to loathe, everyone else guesses the order. Each card carries a letter. Right spot: the Team wins it. Miss: The Game takes it.
- **Great Minds**: everyone writes a one-word clue for a secret word, matching clues cancel out, one player guesses.
- **Dial It In**: one player gives a clue for a hidden target between two opposites, everyone else slides a dial to find it.
- **Sketchy Telephone**: draw a prompt, pass it on, guess the drawing, draw the guess. No score.

- **Higher or Lower**: we show a wrong estimate, you call the real number higher or lower. Go Bold to double up.
- **The Impostor**: everyone gets the secret subject except one faker. Clues out loud, then vote. People only.
- **The Heist**: secretly claim your share of the vault. Ask for too much between you and nobody gets paid.
- **Survival Committee**: a ridiculous emergency, a private rumor each, and a vote on what to bring.

- **Mission Control**: your order is on your phone, the switch is on someone else's. Shout. People only.
- **Courtroom**: a silly trial with a judge, lawyers, witnesses and an OBJECTION button. People only.
- **The Kingdom, The Boardroom, The Colony**: run the place together while hidden traitors botch the work. Same rules, three worlds. People only.
- **Sabotage Night**: crack codes as a team while a saboteur feeds you bad digits. People only.
- **The Town**: split up, find clues, and work out which of you keeps destroying the evidence. People only.
- **Double Agent**: two spy teams, private tips, and a mole or two. People only.

Tap any game in the lobby to see what it is and how it plays. The room takes on that game's look and music.

Competitive games pay championship points (3, 2, 1) that carry across the whole session and show in the lobby.

## Bot test mode

Add bots and no people, then start any game. The bots play it start to finish by themselves and the TV presses its own buttons. Use it to watch how a game flows before you teach it, or to check a game you just changed. Bots press buttons at random, so do not judge difficulty by how they do.

Short a player? Add a bot from the lobby. Bots are simple scripted players that fill a seat. They never take the lead role.

Waiting screens show fun facts from around the United States. Edit the list in `js/facts.js`.

## Add a game

1. Copy `games/template-game.js` to a new file and change the `id` and `name`.
2. Add `<script src="games/your-file.js"></script>` under the other game in `index.html`.

It shows up in the lobby. The template explains the whole API: the TV owns the state, phones send actions, and each game supplies one render function for the TV and one for phones.

## Sound

The TV plays a different background loop for each game, plus stings for reveals and wins. Phones make small click sounds. All of it is generated in the browser, so there are no audio files or streams. The first click on the TV turns sound on, and the Music button in the corner mutes the loop. Tracks live in `js/music.js`.

## Refreshing and stepping away

Phones remember who they are. Refresh, lock the screen or answer a text, then come back and you are in the same seat with your cards where you left them. The TV can be refreshed mid-game too.

## How it syncs

Devices talk over Supabase Realtime broadcast channels (settings in `js/config.js`). Nothing is stored in a database. Add `?local=1` to the URL to try it with several tabs in one browser and no network.
