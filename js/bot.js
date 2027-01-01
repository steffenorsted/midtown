// The computer players. They only use what a person at the table can see: the board, the discard pile and their own hand.
//
// Easy   plays for points and often picks a so-so move.
// Medium searches its whole turn and weighs how exposed every building is.
// Hard   does the same, then plays out the others' next turns with guessed hands and keeps what holds up best.
import { DECK, WILD, ALIEN, mapOf, copy, scores, legalMoves, play, endTurn, canEnd, shuffle, empty, nearPark } from './engine.js?v=0.4.11';

export const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

// Chance that a rival holds a card for each district, counted from the cards `me` can't see.
function odds(s, me) {
  const left = DECK.slice();
  for (const k of s.disc) left[k]--;
  for (const k of s.hands[me]) left[k]--;
  const all = left.reduce((a, b) => a + b, 0) || 1;
  return [0, 1, 2, 3].map(d => 1 - (1 - Math.min(1, (left[d] + left[WILD]) / all)) ** 3);
}

function value(s, me, p, careful) {
  const map = mapOf(s), sc = scores(s), n = s.n;
  let best = -1, sum = 0;
  for (let i = 0; i < n; i++) if (i !== me) { best = Math.max(best, sc[i]); sum += sc[i]; }
  const lead = sc[me] - best;
  let v = sc[me] - 0.65 * best - 0.35 * sum / (n - 1);
  if (careful) for (let i = 0; i < s.own.length; i++) {
    const o = s.own[i];
    if (o < 0) continue;
    // How likely is this building to be enclosed by any one rival before its owner plays again?
    let safe = 1;
    for (let r = 0; r < n; r++) {
      if (r === o || (o !== me && r !== me)) continue;
      let ready = 0; const open = [];
      for (const j of map.near[i]) {
        if (s.own[j] === r) { if (s.h[j] >= s.h[i]) ready++; else open.push(p[map.d[j]]); }
        else if (s.h[i] === 1 && s.blocks[r] && empty(s, j) && nearPark(s, j)) open.push(p[map.d[j]]);
      }
      open.sort((a, b) => b - a);
      let hit = 0;
      if (ready >= 1 && open.length) hit = 1 - open.reduce((a, q) => a * (1 - q), 1);
      else if (open.length > 1) hit = open[0] * open[1] * 0.45;
      safe *= 1 - hit;
    }
    const worth = map.points[i] * s.h[i] * (1 - safe);
    v += o === me ? -0.8 * worth : 0.22 * worth;
  }
  // The end: closing the game is good for the leader and bad for everyone else.
  if (s.holder === me && s.phase !== 'over') v += lead > 0 ? 6 + lead * 0.5 : -9;
  if (s.phase === 'over') v += lead > 0 ? 60 : lead < 0 ? -60 : 0;
  // Strong cards are worth keeping for a better moment.
  for (const k of s.hands[me]) v += k === ALIEN ? 2.2 : k === WILD ? 1.6 : 0;
  if (s.ship.includes(me)) v -= 0.8;
  return v;
}

// Every sensible way to play the whole turn, best first: [{ v, moves, s }]
function turns(s, me, { beam, careful, noise = 0 }) {
  const p = careful ? odds(s, me) : null;
  let front = [{ s, moves: [], v: 0 }]; const done = [];
  for (let depth = 0; depth < 3 && front.length; depth++) {
    const next = [];
    for (const f of front) {
      const moves = legalMoves(f.s);
      if (!moves.length) { done.push(f); continue; }                 // all cards that fit have been played
      for (const m of moves) {
        const t = play(copy(f.s), m);
        next.push({ s: t, moves: [...f.moves, m], v: value(t, me, p, careful) + (noise ? (Math.random() - 0.5) * noise : 0) });
      }
    }
    next.sort((a, b) => b.v - a.v);
    // Parks score nothing themselves, so a few are carried along for what they open up.
    front = [...next.slice(0, beam), ...next.slice(beam).filter(x => x.moves.at(-1).t === 'park').slice(0, Math.ceil(beam / 3))];
  }
  done.push(...front.filter(f => !legalMoves(f.s).length && !done.includes(f)));
  const seen = new Set();
  return done.sort((a, b) => b.v - a.v).filter(d => {
    const key = d.s.own.join() + d.s.h.join() + d.s.park.join() + d.s.ship.join() + d.s.hands[me].join();
    return !seen.has(key) && seen.add(key);
  });
}

// Deals the unseen cards out again at random, so the search can't peek.
function guess(s, me) {
  const t = copy(s), pool = shuffle([...t.deck, ...t.hands.flatMap((h, i) => i === me ? [] : h)]);
  t.hands = t.hands.map((h, i) => i === me ? h : pool.splice(0, h.length));
  t.deck = pool;
  return t;
}

const pause = () => new Promise(r => setTimeout(r));

// Returns the moves for the whole turn.
export async function think(s, level, { ms = 1100, rounds = 24 } = {}) {
  const me = s.turn, map = mapOf(s);
  if (s.phase === 'park') {
    const good = legalMoves(s).map(m => m.c).sort((a, b) => map.hood[b].length - map.hood[a].length + Math.random() * 4 - 2);
    return [{ t: 'start', c: good[0] }];
  }
  if (level === 'easy') {
    const all = turns(s, me, { beam: 8, careful: false, noise: 5 });
    return all[0].moves;
  }
  const all = turns(s, me, { beam: 14, careful: true });
  if (level !== 'hard' || all.length < 2) return all[0].moves;

  const top = all.slice(0, 8).map(x => ({ ...x, sum: 0 })), stop = Date.now() + ms;
  for (let k = 0; k < rounds; k++) {
    const world = guess(s, me);
    for (const cand of top) {
      let t = copy(cand.s);
      t.hands = t.hands.map((h, i) => i === me ? h : world.hands[i].slice()); t.deck = world.deck.slice();
      endTurn(t);
      while (t.phase === 'play' && t.turn !== me) {
        const reply = turns(t, t.turn, { beam: 3, careful: false })[0];
        t = endTurn(reply ? copy(reply.s) : t);
      }
      cand.sum += value(t, me, odds(t, me), true);
    }
    await pause();
    if (k >= 2 && Date.now() > stop) break;
  }
  top.sort((a, b) => b.sum - a.sum);
  return top[0].moves;
}
export { canEnd };
