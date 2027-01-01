import test from 'node:test';
import assert from 'node:assert/strict';
import { copy, newGame, widen, play, endTurn, movesFor, legalMoves, actionsLeft, canEnd, victims, scores, MAPS, DECK, WILD, ALIEN } from '../js/engine.js';

// A 3-player game on the full map, at player 0's turn, with an empty board and one park at row 3, column 3.
const at = (r, c) => r * 8 + c;
function board(pieces = [], hand = [4, 4, 4]) {
  const s = newGame(3); s.turn = 0; s.open = 3; play(s, { t: 'start', c: at(3, 3) }); s.hands[0] = hand;
  for (const [r, c, o, h = 1] of pieces) { s.own[at(r, c)] = o; s.h[at(r, c)] = h; s.blocks[o]--; }
  return s;
}
const block = (r, c) => ({ t: 'block', c: at(r, c), k: 4 }), tower = (r, c) => ({ t: 'tower', c: at(r, c), k: 4 });
const count = (map, d) => MAPS[map].d.filter(x => x === d).length;

test('maps: 16 spaces per district on the full map, 8 on the half map; every game uses the full one', () => {
  assert.deepEqual([0, 1, 2, 3].map(d => count('full', d)), [16, 16, 16, 16]);
  assert.deepEqual([0, 1, 2, 3].map(d => count('half', d)), [8, 8, 8, 8]);
  assert.deepEqual([2, 3, 4].map(n => newGame(n).map), ['full', 'full', 'full']);
});
test('a saved game from the half map carries on in the left half of the full one', () => {
  const s = newGame(2), n = v => Array(32).fill(v); Object.assign(s, { map: 'half', park: n(0), own: n(-1), h: n(0), ship: n(-1) });
  s.own[2 * 4 + 3] = 1; s.h[2 * 4 + 3] = 2; s.park[7 * 4] = 1;
  const w = widen(s); assert.equal(w.own[2 * 8 + 3], 1); assert.equal(w.h[2 * 8 + 3], 2); assert.equal(w.park[56], 1);
  assert.equal(w.own.filter(o => o >= 0).length, 1); assert.deepEqual(scores(w), scores(s)); assert.equal(widen(w), w); assert.equal(widen(null), null);
});
test('setup: 12 blocks each, 10 with four players', () => {
  assert.deepEqual([2, 3, 4].map(n => newGame(n).blocks[0]), [12, 12, 10]);
});
test('setup: alien cards are spread evenly and never on top', () => {
  for (let g = 0; g < 300; g++) {
    const s = newGame(2), all = [...s.deck, s.open], a = all.flatMap((k, i) => k === ALIEN ? [i] : []);
    assert.equal(all.length, 48); assert.equal(a.length, DECK[ALIEN]); assert.notEqual(s.open, ALIEN);
    for (let i = 1; i < a.length; i++) assert(a[i] - a[i - 1] >= 7 && a[i] - a[i - 1] <= 17);
  }
});
test('start: the first park goes in the district of the top card, which is then discarded', () => {
  const s = newGame(3); s.open = 2;
  assert(legalMoves(s).length === 16 && legalMoves(s).every(m => MAPS.full.d[m.c] === 2));
  play(s, legalMoves(s)[0]); assert.deepEqual(s.disc, [2]); assert(s.hands.every(h => h.length === 3));
  const w = newGame(3); w.open = WILD; assert.equal(legalMoves(w).length, 64);
});
test('building: within two spaces of a park', () => {
  const ok = new Set(movesFor(board(), 4).filter(m => m.t === 'block').map(m => m.c));
  for (const [r, c] of [[2, 3], [1, 3], [2, 4], [3, 5]]) assert(ok.has(at(r, c)));
  for (const [r, c] of [[0, 3], [1, 4], [3, 3], [5, 5]]) assert(!ok.has(at(r, c)));
});
test('building: flipping a block makes a tower worth twice as much and uses no new piece', () => {
  const s = board([[2, 3, 0]]), left = s.blocks[0], points = scores(s)[0];
  play(s, tower(2, 3)); assert.equal(scores(s)[0], points * 2); assert.equal(s.blocks[0], left);
});
test('demolishing image 2: two blocks on opposite or adjacent sides', () => {
  for (const [a, b] of [[[2, 3], [2, 5]], [[1, 4], [2, 3]]]) {
    const s = board([[2, 4, 1]]);
    play(s, block(...a)); assert.equal(s.own[at(2, 4)], 1);
    play(s, block(...b)); assert.equal(s.own[at(2, 4)], -1);
    assert.equal(s.blocks[1], 12); assert.equal(scores(s)[1], 0);
  }
});
test('demolishing: a block and a tower take a block but not a tower', () => {
  assert.deepEqual(victims(board([[2, 3, 0, 2], [2, 4, 1]]), block(2, 5)), [at(2, 4)]);
  assert.deepEqual(victims(board([[2, 3, 0, 2], [2, 4, 1, 2]]), block(2, 5)), []);
});
test('demolishing image 3: a tower falls when a flip makes the second tower', () => {
  const s = board([[2, 4, 1, 2], [2, 3, 0, 2], [2, 5, 0]]);
  play(s, tower(2, 5)); assert.equal(s.own[at(2, 4)], -1); assert.equal(s.blocks[1], 12);
});
test('demolishing: several at once', () => {
  assert.equal(victims(board([[2, 3, 1], [3, 4, 1], [3, 5, 0], [1, 3, 0]]), block(2, 4)).length, 2);
});
test('demolishing: only the attacker\'s own action counts', () => {
  const s = board([[2, 3, 1], [2, 5, 1]]);
  play(s, block(2, 4)); assert.equal(s.own[at(2, 4)], 0);
  s.turn = 1; assert.deepEqual(victims(s, tower(2, 3)), [at(2, 4)]);
});
test('aliens: flatten all four neighbours, own ones too, but not the park; one ship per player', () => {
  const s = board([[2, 3, 1], [3, 4, 2, 2], [4, 3, 0], [2, 4, 1]], [5, 5, 0]);
  play(s, { t: 'ship', c: at(3, 3), k: 5 });
  assert.deepEqual([at(2, 3), at(3, 4), at(4, 3), at(2, 4)].map(i => s.own[i]), [-1, -1, -1, 1]);
  assert.equal(s.park[at(3, 3)], 1); assert.equal(s.ship[at(3, 3)], 0);
  assert(movesFor(s, 5).every(m => m.t === 'lift'));
});
test('cards: three different means two are played, a pair means all three, in any order', () => {
  const after = (hand, ...cards) => { const s = board([], hand); s.played = cards; return actionsLeft(s); };
  assert.equal(after([0, 1, 2]), 2);
  assert.equal(after([0, 0, 1]), 3);
  assert.equal(after([0, 0], 1), 2);
  assert.equal(after([2], 0, 1), 0);
  assert.equal(after([0, 0, 4]), 3);
  assert.equal(after([0, 1, 4]), 2);      // a wild card doesn't complete a pair
});
test('cards: the turn can\'t end while a card still has to be played', () => {
  const s = board([], [3, 1, 0]);
  assert(!canEnd(s)); play(s, { t: 'park', c: at(3, 2), k: 3 });
  assert(!canEnd(s)); play(s, { t: 'park', c: at(0, 3), k: 1 }); assert(canEnd(s));
});
test('cards: two wild cards go in the same district', () => {
  const s = board([], [4, 4, 0]); play(s, block(2, 3));
  assert(movesFor(s, 4).length && movesFor(s, 4).every(m => MAPS.full.d[m.c] === 3));
  play(s, tower(2, 3)); endTurn(s); assert.equal(s.wildIn, -1);
});
test('the end: the last block starts the final round, and demolishing it changes nothing', () => {
  const s = board([[2, 3, 1], [2, 4, 0]]); s.blocks[0] = 1;
  play(s, { t: 'block', c: at(3, 4), k: 4 }); assert.equal(s.holder, 0);
  endTurn(s); s.hands[1] = [4, 4, 4]; play(s, block(2, 5)); play(s, block(1, 4));
  assert(s.blocks[0] > 0); assert.equal(s.holder, 0);
  endTurn(s); assert.equal(s.phase, 'play'); endTurn(s); assert.equal(s.phase, 'over');
});
test('random games keep every piece and card accounted for, and end', () => {
  for (let g = 0; g < 150; g++) {
    const n = 2 + g % 3, s = newGame(n), blocks = s.blocks[0];
    for (let k = 0; s.phase !== 'over'; k++) {
      assert(k < 20000);
      const m = legalMoves(s);
      if (!m.length) endTurn(s); else play(s, m[Math.floor(Math.random() * m.length)]);
      for (let i = 0; i < n; i++) assert.equal(s.blocks[i] + s.own.filter(o => o === i).length, blocks);
      assert.equal(s.deck.length + s.disc.length + s.hands.flat().length + (s.phase === 'park'), 48);
      assert.equal(s.parks + s.park.filter(Boolean).length, 15);
    }
  }
});

test('the points are kept after each round, and a copy does not change the original', () => {
  const s = newGame(3); s.phase = 'play';
  s.own[0] = s.first; s.h[0] = 1;
  const t = copy(s);
  for (let i = 0; i < 6; i++) endTurn(t);
  assert.equal(t.hist.length, 2); assert.equal(s.hist.length, 0);
  assert.deepEqual(t.hist[1], scores(t));
  endTurn(t); assert.equal(t.hist.length, 2);
  t.holder = (t.turn + 1) % 3; endTurn(t);                    // over in the middle of a round
  assert.equal(t.phase, 'over'); assert.equal(t.hist.length, 3);
});
