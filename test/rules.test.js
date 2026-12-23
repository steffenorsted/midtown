import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, play, endTurn, movesFor, legalMoves, actionsLeft, victims, scores, MAPS, DECK, copy } from '../js/engine.js';

// A 3-player game on the large map, at player 0's turn, with an empty board and one park at row 3, column 3.
const at = (r, c) => r * 8 + c;
function board(pieces = [], hand = [4, 4, 4]) {
  const s = newGame(3); s.turn = 0; play(s, { t: 'start', c: at(3, 3) }); s.hands[0] = hand;
  for (const [r, c, o, h = 1] of pieces) { s.own[at(r, c)] = o; s.h[at(r, c)] = h; s.blocks[o]--; if (h === 2) s.towers[o]--; }
  return s;
}
const block = (r, c) => ({ t: 'block', c: at(r, c), k: 4 }), tower = (r, c) => ({ t: 'tower', c: at(r, c), k: 4 });

test('large map matches the printed board: 16 spaces per district, diamonds in the middle', () => {
  assert.deepEqual([0, 1, 2, 3].map(d => MAPS[8].d.filter(x => x === d).length), [16, 16, 16, 16]);
  assert.equal(MAPS[8].d[at(3, 3)], 3); assert.equal(MAPS[8].d[0], 0);
  assert.equal(DECK.reduce((a, b) => a + b), 48);
});
test('build scenario 1: within two spaces of a park, diagonal neighbour included', () => {
  const ok = new Set(movesFor(board(), 4).filter(m => m.t === 'block').map(m => m.c));
  for (const [r, c] of [[2, 3], [1, 3], [2, 4], [3, 5]]) assert(ok.has(at(r, c)));
  for (const [r, c] of [[0, 3], [1, 4], [3, 3], [5, 5]]) assert(!ok.has(at(r, c)));
});
test('demolition 1 and 2: opposite or adjacent sides', () => {
  for (const [a, b] of [[[2, 3], [2, 5]], [[1, 4], [2, 3]]]) {
    const s = board([[2, 4, 1]]);
    play(s, block(...a)); assert.equal(s.own[at(2, 4)], 1);
    play(s, block(...b)); assert.equal(s.own[at(2, 4)], -1);
    assert.equal(s.blocks[1], 13); assert.equal(scores(s)[1], 0);
  }
});
test('demolition 3: a piece already on the board counts', () => {
  assert.deepEqual(victims(board([[2, 3, 0], [2, 4, 1]]), block(2, 5)), [at(2, 4)]);
});
test('demolition 4: a tower-block only falls to two tower-blocks', () => {
  const s = board([[2, 4, 1, 2], [2, 3, 0], [2, 5, 0]]);
  play(s, tower(2, 3)); assert.equal(s.h[at(2, 4)], 2);
  play(s, tower(2, 5)); assert.equal(s.own[at(2, 4)], -1); assert.equal(s.towers[1], 8);
});
test('demolition 5: several pieces at once', () => {
  assert.equal(victims(board([[2, 3, 1], [3, 4, 1], [3, 5, 0], [1, 3, 0]]), block(2, 4)).length, 2);
});
test('demolition 6: walking into an enclosure is safe until the rival acts', () => {
  const s = board([[2, 3, 1], [2, 5, 1]]);
  play(s, block(2, 4)); assert.equal(s.own[at(2, 4)], 0);
  s.turn = 1; assert.deepEqual(victims(s, tower(2, 3)), [at(2, 4)]);
});
test('alien invasion: flattens all four neighbours, own ones too, but not the park', () => {
  const s = board([[2, 3, 1], [3, 4, 2, 2], [4, 3, 0], [2, 4, 1]], [5, 5, 0]);
  play(s, { t: 'ship', c: at(3, 3), k: 5 });
  assert.deepEqual([at(2, 3), at(3, 4), at(4, 3), at(2, 4)].map(i => s.own[i]), [-1, -1, -1, 1]);
  assert.equal(s.park[at(3, 3)], 1); assert.equal(s.ship[at(3, 3)], 0);
  assert(movesFor(s, 5).every(m => m.t === 'lift'));
});
test('a pair gives three actions only when it is played first', () => {
  const after = (hand, ...cards) => { const s = board([], hand); s.played = cards; return actionsLeft(s); };
  assert.equal(after([0, 0, 1]), 2);
  assert.equal(after([1], 0, 0), 1);
  assert.equal(after([0], 0, 1), 0);
  assert.equal(after([1], 0, 4), 0);      // a wild card doesn't complete a pair
  assert.equal(after([], 0, 0, 1), 0);
});
test('end-of-game marker: moves on when its holder is hit, and the game stops on reaching it', () => {
  const s = board([[2, 4, 1], [2, 3, 0]]);
  s.holder = 1; s.blocks[1] = 0; s.blocks[2] = 0;
  play(s, block(2, 5)); assert.equal(s.holder, 2);
  endTurn(s); assert.equal(s.phase, 'play'); assert.equal(s.turn, 1);
  s.hands[1] = [4, 4, 4]; play(s, { t: 'park', c: 0, k: 4 }); endTurn(s); assert.equal(s.phase, 'over');
});
test('random games keep every piece and card accounted for, and end', () => {
  for (let g = 0; g < 150; g++) {
    const n = 2 + g % 3, s = newGame(n), blocks = s.blocks[0], towers = s.towers[0];
    for (let k = 0; s.phase !== 'over'; k++) {
      assert(k < 20000);
      const m = legalMoves(s);
      if (!m.length || (s.played.length && Math.random() < .2)) endTurn(s); else play(s, m[Math.floor(Math.random() * m.length)]);
      for (let i = 0; i < n; i++) {
        assert.equal(s.blocks[i] + s.own.filter(o => o === i).length, blocks);
        assert.equal(s.towers[i] + s.own.filter((o, c) => o === i && s.h[c] === 2).length, towers);
      }
      assert.equal(s.deck.length + s.disc.length + s.hands.flat().length, 48);
      assert.equal(s.parks + s.park.filter(Boolean).length, 15);
    }
  }
});
