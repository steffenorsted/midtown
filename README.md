# Midtown

A phone version of the board game Midtown, for 3 or 4 players. Play with friends by sending a link, or alone against the computer.

Game design, card art and symbols by Richard Hogan, © 2024. This is a non-commercial version.

## How it works

It is a plain web page with no build step and no server of its own.

- `js/engine.js` holds the rules, `js/bot.js` the computer players, `js/board3d.js` the 3D table, `js/net.js` the connection between phones and `js/app.js` the screens.
- Friends share one table document. It is encrypted with the room code and passed through two free public message brokers (EMQX and HiveMQ), so nobody needs an account.
- Run the rules tests with `npm test`. To try it locally, serve the folder with any web server.

## Choices where the rules leave room

- The deck has 10 cards for each district, 4 wild cards and 4 alien cards.
- Two-player games are switched off (`MIN_PLAYERS` in `js/app.js`) until the small map is known. The code has a guess: 6 x 6, with one 3 x 3 area for each district.
- "Within two spaces of a park" counts steps along rows and columns, so a diagonal neighbour is two steps away. This follows build scenario 1b.
- If none of your cards can be played, you swap one of them and your turn ends.
- If the end-of-game marker leaves the game, the next player to place their last block gets it.
