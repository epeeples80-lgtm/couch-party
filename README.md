# Couch Party

Party games on the TV. Everyone plays from their phone. No accounts, no app.

## Play

1. Open the site on the TV (or a laptop plugged into it) and choose **Host a room on this screen**.
2. Everyone scans the QR code, or opens the site on their phone and types the 4-letter room code.
3. The first person in is the room leader and can pick a game, review the rules and start it from their phone. The TV has the same buttons.

The TV page is the game. Keep it open. If it gets refreshed, the room and the game in progress come back.

## Games

Twelve games are in the lobby. Five more (Dial It In, The Boardroom, The Colony, Sabotage Night, The Town) are shelved: still in the code, hidden from the lobby. The list is `shelved` in `js/config.js`, and adding `?all=1` to the address shows all seventeen. Pecking Order, Great Minds and Dial It In are cooperative letter races: spell COUCH PARTY before The Game does.

- **Pecking Order**: one player secretly places five cards from love to loathe, everyone else guesses the order. Each card carries a letter. Match the Ranker's spot to earn the letter. In Friendly mode (the default), a one-spot miss scores nothing; larger misses go to The Game. Classic mode gives every miss to The Game.
- **Great Minds**: everyone writes a one-word clue for a secret word, matching clues cancel out, one player guesses.
- **Dial It In**: one player gives a clue for a hidden target between two opposites, everyone else slides a dial to find it. (Shelved.)
- **Sketchy Telephone**: draw a prompt, pass it on, guess the drawing, draw the guess. No score.
- **Alphabet Soup**: seven letters in a bowl and a timer. Tap tiles to build words. Longer words score more, a word nobody else found scores double, and the golden letter is worth a bonus point.

- **Higher or Lower**: we show a wrong estimate, you call the real number higher or lower. Go Bold to double up.
- **The Impostor**: everyone gets the secret subject except one faker. Clues out loud, then vote. People only.
- **The Heist**: secretly claim your share of the vault. Ask for too much between you and nobody gets paid.
- **Survival Committee**: a ridiculous emergency, a private rumor each, and a vote on what to bring.

- **Mission Control**: your order is on your phone, the switch is on someone else's. Shout. People only.
- **Courtroom**: a silly trial with a judge, lawyers, witnesses and an OBJECTION button. People only.
- **The Kingdom**: keep the realm alive while hidden conspirators try to bring it down. The Boardroom and The Colony are shelved variations of the same rules. People only.
- **Sabotage Night** (shelved): crack codes as a team while a saboteur feeds you bad digits. People only.
- **The Town** (shelved): split up, find clues, and work out which of you keeps destroying the evidence. People only.
- **Double Agent**: two spy teams, private tips, and a mole or two. People only.

Tap any game in the lobby to see what it is and how it plays. The room takes on that game's look and music.

Competitive games pay championship points (3, 2, 1) that carry across the whole session and show in the lobby.

## Bot test mode

Add bots and no people, then start any game. The bots play it from start to finish and advance the TV automatically. Use it to watch how a game flows before you teach it, or to check a game you just changed. Bots press buttons at random, so do not judge difficulty by how they do.

Short a player? Add a bot from the lobby. Bots are simple scripted players that fill a seat. They never take the lead role.

Waiting screens show fun facts from around the United States. Edit the list in `js/facts.js`.

## Add a game

1. Copy `games/template-game.js` to a new file and change the `id` and `name`.
2. Add `<script src="games/your-file.js"></script>` under the other game in `index.html`.

It shows up in the lobby. The template explains the whole API: the TV owns the state, phones send actions, and each game supplies one render function for the TV and one for phones.

## Sound

The TV plays a different tune for each game, plus stings for reveals and wins. Phones make small click sounds. All of it is generated in the browser, so there are no audio files or streams.

The music is arranged, not looped. Each tune is a handful of short patterns in `js/music.js`, and the engine builds verses, a variation, a turnaround, a quiet breakdown and a lift out of them, with small fills in between. The order changes every time a game starts, and the key and tempo shift a little too, so game three does not sound like game one. Games can also tell the music how tense things are: it thins out on rules and results screens and speeds up when a timer is nearly out.

The first click on the TV turns sound on. The Music button in the corner steps through off, low, medium and high, and the TV remembers the setting.

## Security and fair play

There are no accounts, so the game protects itself another way.

- **Nobody can play as someone else.** Each phone makes its own key pair the first time it loads. A player's id is the fingerprint of their public key, every tap is signed, and the TV checks the signature. Recorded taps cannot be replayed: each one carries a time stamp that has to be newer than the last.
- **Nobody can pretend to be the TV.** Everything the TV sends is signed. The QR code carries the fingerprint of the TV's key, and a phone that scanned it only listens to that TV. A phone that typed the room code trusts the first TV that answers for that code, so the QR code is the safer way in.
- **Secrets stay secret.** Roles, hidden words and each player's private cards are encrypted for that one phone. Other phones receive scrambled data they cannot open. The reveal in Sketchy Telephone is drawn by the TV and never sent to phones at all.
- **TV-only buttons are TV-only.** Removing a player and making a new room code are handled inside the TV page and are not accepted from the network.
- **Lock the room.** The lobby has a Lock room button. While it is on, nobody new can join. People already in the room can still refresh and come back. Removing someone and then locking the room keeps them out.
- **Junk is ignored cheaply.** Messages that are malformed, oversized, unsigned or too frequent are dropped before they cost anything.
- **The page only runs its own code.** A content security policy in `index.html` blocks inline scripts and anything not served from this site, and the two libraries the game uses are kept in `js/vendor` instead of being loaded from a CDN.

What this does not do: anyone who has the room code can still join an unlocked room, and anyone who knows the sync service address can flood a room's channel with noise. Lock the room once everyone is in.

`tools/fuzz.js` plays every game with hostile input (HTML in names and answers, malformed and oversized actions, other players' buttons, replays) and reports crashes, unescaped text and rule bypasses. Run it with `node tools/fuzz.js .` after changing a game.

## Refreshing and stepping away

Phones remember who they are. Refresh, lock the screen or answer a text, then come back and you are in the same seat with your cards where you left them. The TV can be refreshed mid-game too.

## How it syncs

Devices talk over Supabase Realtime broadcast channels (settings in `js/config.js`). Nothing is stored in a database. The TV sends the full picture when something changes and a tiny pulse every three seconds in between; a phone that missed something asks for it again. Add `?local=1` to the URL to try it with several tabs in one browser and no network.

If you move to another Supabase project, change `js/config.js` and the two addresses in the security policy line at the top of `index.html`.

## Files

- `index.html`, `css/style.css`: the page and every game's look.
- `js/platform.js`: rooms, joining, signing, syncing, the lobby. `js/music.js`: sound. `js/facts.js`: waiting-screen facts. `js/config.js`: settings.
- `js/vendor/`: the two third-party libraries, with versions and licenses listed in its README.
- `games/`: one file per game. `games/template-game.js` explains how to write one.
- `data/soup-words.txt`: the word list for Alphabet Soup, built from the SCOWL lists by `tools/build_words.py` with crude words removed. License in `data/WORDS-LICENSE.txt`.
- `tools/`: the hostile-input test and the word-list builder. Not used by the running game.
