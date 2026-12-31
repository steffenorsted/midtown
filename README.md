# Midtown

Version 0.4, beta. A phone version of the board game Midtown: one player against one to three computer opponents.

A game by Richard Hogan. Game design, card art and symbols © Richard Hogan. This is a non-commercial beta version, for test purposes only.

Play it at https://steffenorsted.github.io/midtown/

## How it works

It is a plain web page with no build step and no server of its own.

- `js/engine.js` holds the rules, `js/bot.js` the computer players, `js/board3d.js` the 3D table, `js/cards.js` the cards, `js/intro.js` the introduction and `js/app.js` the screens.
- `js/side.js` draws the dark line beside the board (along its cut edge in the introduction) and the district symbols beyond it.
- `js/net.js` connects phones so friends can share a table. It is switched off with `FRIENDS` in `js/app.js`.
- The `?v=` in the script addresses makes phones fetch new files together. Change it everywhere when you publish a new version.
- Each merge into `main` adds 0.1 to the version: the "Beta" labels in `index.html`, `js/app.js` and `tools/artifact.py`, the `?v=` addresses and `package.json`. Add what changed to `js/changes.js`, the list the Beta label opens.
- `python3 tools/artifact.py .artifact` makes the copy that runs as a Claude artifact.
- Run the rules tests with `npm test`. To try it locally, serve the folder with any web server.

## Choices where the rules leave room

The rules are the two-page sheet from October 2026.

- The deck has 10 cards for each district, 4 wild cards and 4 alien cards, and there are 15 park tiles.
- A new tower on an empty space takes two cards for that district: one places the block, one flips it.
- Any district card can place a park instead of building.
- Cards have to be played as long as one fits. If none of your cards fits at the start of a turn, you swap one and the turn ends.
- "Within two spaces of a park" counts steps along rows and columns, so a diagonal neighbour is two steps away.
- Two players also use the whole board. The sheet says to play on half of it. The introduction shows its examples on half the board.
- Points are counted at the end, but the running total is shown during the game.
