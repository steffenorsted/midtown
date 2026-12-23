// The rules of Midtown. No drawing and no network in here: every function takes a game state and
// either reads it or returns a new one, so the same code runs the game, the computer players and the tests.

export const FACTORY = 0, SCIENCE = 1, CULTURE = 2, DIAMOND = 3, WILD = 4, ALIEN = 5;
export const DISTRICTS = [
  { name: 'Factory', points: 2 }, { name: 'Science', points: 3 },
  { name: 'Culture', points: 3 }, { name: 'Diamond', points: 4 },
];
export const CARD_NAMES = ['Factory', 'Science', 'Culture', 'Diamond', 'Wild', 'Alien'];
// 44 district cards and 4 alien cards. The rules mention wild cards but not how many: 4 leaves 10 per district.
export const DECK = [10, 10, 10, 10, 4, 4];
export const PARK_TILES = 15;

// ---------- The two city maps ----------
// The large map is read off the photo of the board. The small map isn't shown anywhere: 6x6 with four equal districts.
function makeMap(size, districtAt) {
  const d = [], near = [], hood = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    d.push(districtAt(r, c));
    const at = (dr, dc) => r + dr >= 0 && r + dr < size && c + dc >= 0 && c + dc < size ? (r + dr) * size + c + dc : -1;
    near.push([at(-1, 0), at(0, 1), at(1, 0), at(0, -1)].filter(x => x >= 0));
    const h = [];
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
      if (Math.abs(dr) + Math.abs(dc) <= 2 && (dr || dc) && at(dr, dc) >= 0) h.push(at(dr, dc));
    hood.push(h);
  }
  return { size, d, near, hood, points: d.map(x => DISTRICTS[x].points) };
}
const edge = i => i < 2 || i > 5;
export const MAPS = {
  8: makeMap(8, (r, c) => edge(r) && edge(c) ? FACTORY : edge(r) ? SCIENCE : edge(c) ? CULTURE : DIAMOND),
  6: makeMap(6, (r, c) => r < 3 ? (c < 3 ? SCIENCE : FACTORY) : (c < 3 ? DIAMOND : CULTURE)),
};
export const mapOf = s => MAPS[s.size];

// ---------- Setup ----------
export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function newGame(n, rnd = Math.random) {
  const size = n === 2 ? 6 : 8, cells = size * size, fill = v => Array(cells).fill(v);
  const s = {
    phase: 'park', n, size,
    park: fill(0), own: fill(-1), h: fill(0), ship: fill(-1),       // h: 0 empty, 1 block, 2 tower-block
    blocks: Array(n).fill(n === 4 ? 10 : 13), towers: Array(n).fill(n === 4 ? 6 : 8), parks: PARK_TILES,
    deck: shuffle(DECK.flatMap((k, i) => Array(k).fill(i)), rnd), disc: [], hands: Array.from({ length: n }, () => []),
    first: Math.floor(rnd() * n), played: [], holder: -1, idle: 0, turns: 0, last: null,
  };
  s.turn = s.first;
  return s;
}
export const copy = s => ({
  ...s, park: s.park.slice(), own: s.own.slice(), h: s.h.slice(), ship: s.ship.slice(), blocks: s.blocks.slice(),
  towers: s.towers.slice(), deck: s.deck.slice(), disc: s.disc.slice(), hands: s.hands.map(x => x.slice()), played: s.played.slice(),
});

// ---------- Reading the state ----------
export function scores(s) {
  const out = Array(s.n).fill(0), { points } = mapOf(s);
  for (let i = 0; i < s.own.length; i++) if (s.own[i] >= 0) out[s.own[i]] += points[i] * s.h[i];
  return out;
}
export const empty = (s, i) => !s.park[i] && s.own[i] < 0 && s.ship[i] < 0;
export const nearPark = (s, i) => mapOf(s).hood[i].some(j => s.park[j]);
// Three actions if the first two cards were a pair, otherwise two.
export function actionsLeft(s) {
  const p = s.played;
  if (s.phase !== 'play') return 0;
  if (p.length < 2) return 2 - p.length;
  return p.length === 2 && p[0] === p[1] && p[0] >= 0 ? 1 : 0;
}
export function movesFor(s, card) {
  const me = s.turn, map = mapOf(s), out = [];
  if (card === ALIEN) {
    const mine = s.ship.includes(me);
    for (let c = 0; c < s.own.length; c++) {
      if (s.ship[c] >= 0) out.push({ t: 'lift', c, k: card });
      else if (!mine && s.own[c] < 0) out.push({ t: 'ship', c, k: card });
    }
    return out;
  }
  for (let c = 0; c < s.own.length; c++) {
    if (card !== WILD && map.d[c] !== card) continue;
    if (empty(s, c)) {
      if (s.blocks[me] && nearPark(s, c)) out.push({ t: 'block', c, k: card });
      if (s.parks) out.push({ t: 'park', c, k: card });
    } else if (s.own[c] === me && s.h[c] === 1 && s.towers[me]) out.push({ t: 'tower', c, k: card });
  }
  return out;
}
export function legalMoves(s) {
  if (s.phase === 'park') return s.park.map((_, c) => ({ t: 'start', c }));
  if (!actionsLeft(s)) return [];
  const kinds = [...new Set(s.hands[s.turn])], out = kinds.flatMap(k => movesFor(s, k));
  // Nothing fits: the rules demand one card per turn, so one is swapped.
  return out.length || s.played.length ? out : kinds.map(k => ({ t: 'toss', k }));
}
export const canEnd = s => s.phase === 'play' && s.played.length > 0;

// Which pieces fall if the current player builds on c. Only pieces next to the new one can be enclosed by it.
export function victims(s, m) {
  const me = s.turn, map = mapOf(s);
  if (m.t === 'ship') return map.near[m.c].filter(i => s.own[i] >= 0);
  if (m.t !== 'block' && m.t !== 'tower') return [];
  const strength = i => i === m.c ? (m.t === 'tower' ? 2 : 1) : s.own[i] === me ? s.h[i] : 0;
  return map.near[m.c].filter(v => s.own[v] >= 0 && s.own[v] !== me && strength(m.c) >= s.h[v]
    && map.near[v].filter(i => strength(i) >= s.h[v]).length >= 2);
}

// ---------- Changing the state ----------
function raze(s, i) {
  const o = s.own[i];
  s.blocks[o]++; if (s.h[i] === 2) s.towers[o]++;
  s.own[i] = -1; s.h[i] = 0;
}
function endMarker(s) {
  if (s.holder >= 0 && s.blocks[s.holder] > 0) {
    const from = s.holder; s.holder = -1;
    for (let k = 1; k < s.n; k++) if (!s.blocks[(from + k) % s.n]) { s.holder = (from + k) % s.n; break; }
  }
  if (s.holder < 0 && !s.blocks[s.turn]) s.holder = s.turn;
}
// Changes s in place. The caller vouches that the move is legal.
export function play(s, m) {
  const me = s.turn, fallen = victims(s, m).map(i => ({ c: i, o: s.own[i], h: s.h[i] }));
  s.last = { ...m, by: me, fallen };
  if (m.t === 'start') {
    s.park[m.c] = 1; s.parks--; s.phase = 'play';
    for (let i = 0; i < s.n; i++) draw(s, i);
    return s;
  }
  const hand = s.hands[me]; hand.splice(hand.indexOf(m.k), 1); s.disc.push(m.k);
  if (m.t === 'toss') { s.played.push(-1, -1); s.idle++; return s; }     // -1: no more actions this turn
  s.played.push(m.k); s.idle = 0;
  if (m.t === 'block') { s.own[m.c] = me; s.h[m.c] = 1; s.blocks[me]--; }
  if (m.t === 'tower') { s.h[m.c] = 2; s.towers[me]--; }
  if (m.t === 'park') { s.park[m.c] = 1; s.parks--; }
  if (m.t === 'ship') s.ship[m.c] = me;
  if (m.t === 'lift') s.ship[m.c] = -1;
  for (const f of fallen) raze(s, f.c);
  endMarker(s);
  return s;
}
function draw(s, i, rnd = Math.random) {
  while (s.hands[i].length < 3) {
    if (!s.deck.length) { s.deck = shuffle(s.disc, rnd); s.disc = []; }
    s.hands[i].push(s.deck.pop());
  }
}
export function endTurn(s, rnd = Math.random) {
  draw(s, s.turn, rnd);
  s.last = { t: 'end', by: s.turn, fallen: [] };
  s.played = []; s.turns++;
  s.turn = (s.turn + 1) % s.n;
  if (s.turn === s.holder || s.idle >= s.n * 2) s.phase = 'over';
  return s;
}
export function winners(s) {
  const sc = scores(s), top = Math.max(...sc);
  return sc.flatMap((x, i) => x === top ? [i] : []);
}
