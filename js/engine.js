// The rules of Midtown, from the rule sheet of October 2026. No drawing and no network in here: every function takes a game state and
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
const TOSSED = -1;

// ---------- The two city maps ----------
// The full map is 8 x 8. Every game uses the whole map. The rule sheet gives two players
// half of it, cut along the park strip; Steffen chose the whole board, and the introduction still shows its examples on the half.
function makeMap(w, h, districtAt) {
  const d = [], near = [], hood = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    d.push(districtAt(r, c));
    const at = (dr, dc) => r + dr >= 0 && r + dr < h && c + dc >= 0 && c + dc < w ? (r + dr) * w + c + dc : -1;
    near.push([at(-1, 0), at(0, 1), at(1, 0), at(0, -1)].filter(x => x >= 0));
    const n = [];
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
      if (Math.abs(dr) + Math.abs(dc) <= 2 && (dr || dc) && at(dr, dc) >= 0) n.push(at(dr, dc));
    hood.push(n);
  }
  return { w, h, d, near, hood, points: d.map(x => DISTRICTS[x].points) };
}
const edge = i => i < 2 || i > 5;
const city = (r, c) => edge(r) && edge(c) ? FACTORY : edge(r) ? SCIENCE : edge(c) ? CULTURE : DIAMOND;
export const MAPS = { full: makeMap(8, 8, city), half: makeMap(4, 8, city) };
export const mapOf = s => MAPS[s.map];

// ---------- Setup ----------
export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// The alien cards go in last, spread evenly through the deck. The end of the list is the top of the deck.
function newDeck(rnd) {
  const deck = shuffle(DECK.flatMap((k, i) => i === ALIEN ? [] : Array(k).fill(i)), rnd), gap = deck.length / DECK[ALIEN];
  for (let i = DECK[ALIEN] - 1; i >= 0; i--) deck.splice(Math.round((i + 0.5) * gap + (rnd() - 0.5) * 4), 0, ALIEN);
  return deck;
}
export function newGame(n, rnd = Math.random) {
  const map = 'full', cells = MAPS[map].d.length, fill = v => Array(cells).fill(v), deck = newDeck(rnd);
  const s = {
    phase: 'park', n, map, open: deck.pop(),                        // open: the card that decides where the first park goes
    park: fill(0), own: fill(-1), h: fill(0), ship: fill(-1),       // h: 0 empty, 1 block, 2 tower
    blocks: Array(n).fill(n === 4 ? 10 : 12), parks: PARK_TILES,
    deck, disc: [], hands: Array.from({ length: n }, () => []),
    first: Math.floor(rnd() * n), played: [], wildIn: -1, holder: -1, idle: 0, turns: 0, last: null,
    hist: [],                                                      // everyone's points after each round
  };
  s.turn = s.first;
  return s;
}
// A game that was started on the half map carries on in the left half of the whole one.
export function widen(s) {
  if (s?.map !== 'half') return s;
  const put = (a, v) => Array.from({ length: 64 }, (_, i) => i % 8 < 4 ? a[Math.floor(i / 8) * 4 + i % 8] : v);
  return { ...s, map: 'full', park: put(s.park, 0), own: put(s.own, -1), h: put(s.h, 0), ship: put(s.ship, -1), last: null };
}
export const copy = s => ({
  ...s, park: s.park.slice(), own: s.own.slice(), h: s.h.slice(), ship: s.ship.slice(), blocks: s.blocks.slice(),
  deck: s.deck.slice(), disc: s.disc.slice(), hands: s.hands.map(x => x.slice()), played: s.played.slice(),
});

// ---------- Reading the state ----------
export function scores(s) {
  const out = Array(s.n).fill(0), { points } = mapOf(s);
  for (let i = 0; i < s.own.length; i++) if (s.own[i] >= 0) out[s.own[i]] += points[i] * s.h[i];
  return out;
}
export const empty = (s, i) => !s.park[i] && s.own[i] < 0 && s.ship[i] < 0;
export const nearPark = (s, i) => mapOf(s).hood[i].some(j => s.park[j]);
// Three different cards: two are played. A pair in the hand: all three are.
export function cardsToPlay(s) {
  const all = [...s.played, ...s.hands[s.turn]];
  return new Set(all).size < all.length ? 3 : 2;
}
export function actionsLeft(s) {
  return s.phase !== 'play' || s.played.includes(TOSSED) ? 0 : cardsToPlay(s) - s.played.length;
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
    if (card !== WILD ? map.d[c] !== card : s.wildIn >= 0 && map.d[c] !== s.wildIn) continue;      // two wild cards go in one district
    if (empty(s, c)) {
      if (s.blocks[me] && nearPark(s, c)) out.push({ t: 'block', c, k: card });
      if (s.parks) out.push({ t: 'park', c, k: card });
    } else if (s.own[c] === me && s.h[c] === 1) out.push({ t: 'tower', c, k: card });
  }
  return out;
}
export function legalMoves(s) {
  if (s.phase === 'park') return s.park.flatMap((_, c) => s.open === WILD || mapOf(s).d[c] === s.open ? [{ t: 'start', c }] : []);
  if (!actionsLeft(s)) return [];
  const kinds = [...new Set(s.hands[s.turn])], out = kinds.flatMap(k => movesFor(s, k));
  // Nothing fits at all: the rules don't cover it, so one card is swapped.
  return out.length || s.played.length ? out : kinds.map(k => ({ t: 'toss', k }));
}
// Cards have to be played for as long as one of them fits.
export const canEnd = s => s.phase === 'play' && s.played.length > 0 && !legalMoves(s).length;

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
  s.blocks[o]++;
  s.own[i] = -1; s.h[i] = 0;
}
// Changes s in place. The caller vouches that the move is legal.
export function play(s, m) {
  const me = s.turn, fallen = victims(s, m).map(i => ({ c: i, o: s.own[i], h: s.h[i] }));
  s.last = { ...m, by: me, fallen };
  if (m.t === 'start') {
    s.park[m.c] = 1; s.parks--; s.phase = 'play'; s.disc.push(s.open);
    for (let i = 0; i < s.n; i++) draw(s, i);
    return s;
  }
  const hand = s.hands[me]; hand.splice(hand.indexOf(m.k), 1); s.disc.push(m.k);
  if (m.t === 'toss') { s.played.push(TOSSED); s.idle++; return s; }
  s.played.push(m.k); s.idle = 0;
  if (m.k === WILD) s.wildIn = mapOf(s).d[m.c];
  if (m.t === 'block') { s.own[m.c] = me; s.h[m.c] = 1; s.blocks[me]--; }
  if (m.t === 'tower') s.h[m.c] = 2;
  if (m.t === 'park') { s.park[m.c] = 1; s.parks--; }
  if (m.t === 'ship') s.ship[m.c] = me;
  if (m.t === 'lift') s.ship[m.c] = -1;
  for (const f of fallen) raze(s, f.c);
  if (s.holder < 0 && !s.blocks[me]) s.holder = me;                 // the last block: everyone else gets one more turn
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
  s.played = []; s.wildIn = -1; s.turns++;
  s.turn = (s.turn + 1) % s.n;
  if (s.turn === s.holder || s.idle >= s.n * 2) s.phase = 'over';
  if (s.hist && (s.turns % s.n === 0 || s.phase === 'over')) s.hist = [...s.hist, scores(s)];   // a new list, since copies share the old one
  return s;
}
export function winners(s) {
  const sc = scores(s), top = Math.max(...sc);
  return sc.flatMap((x, i) => x === top ? [i] : []);
}
