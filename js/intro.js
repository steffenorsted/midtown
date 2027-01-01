// The introduction: six slides that show the rules happening on a real board.
import { DISTRICTS, MAPS, WILD } from './engine.js?v=0.4.11';
import { ICON_NAMES } from './icons.js?v=0.4.11';
import { icon, cardArt } from './cards.js?v=0.4.11';
import { createBoard } from './board3d.js?v=0.4.11';
import { createSide } from './side.js?v=0.4.11';

// Rows and columns on the half map. You are player 0, the rival is player 1.
const at = (r, c) => r * 4 + c;
const fill = v => Array(32).fill(v);
function scene(parks, pieces = [], ships = []) {
  const s = { map: 'half', n: 2, turn: 0, park: fill(0), own: fill(-1), h: fill(0), ship: fill(-1) };
  for (const [r, c] of parks) s.park[at(r, c)] = 1;
  for (const [r, c, o, h = 1] of pieces) { s.own[at(r, c)] = o; s.h[at(r, c)] = h; }
  for (const [r, c, o] of ships) s.ship[at(r, c)] = o;
  return s;
}
const P = [[3, 1]], near = MAPS.half.hood[at(3, 1)];
const CITY = [[0, 1, 1], [1, 0, 0], [1, 2, 0, 2], [2, 1, 1, 2], [2, 2, 1], [2, 3, 1], [3, 0, 0, 2], [3, 3, 1, 2], [4, 1, 0], [4, 2, 0, 2], [5, 0, 1], [5, 3, 0], [6, 2, 1, 2], [6, 1, 0], [7, 3, 0, 2]];
const RIVAL = [2, 1, 1], BEFORE = [[2, 0, 0], RIVAL, [3, 2, 1, 2], [4, 1, 1], [3, 0, 0], [4, 2, 0, 2]];

// frames: what the board shows, one after the other. rest: the frame to stay on when motion is turned off.
const SLIDES = [
  { title: 'Build the best city', text: 'Place blocks and towers in four districts, each worth different points. When someone places their last block, everyone else gets one more turn. Then the most points wins.',
    frames: [scene([[3, 1], [1, 1], [1, 3], [5, 2], [6, 3]], CITY, [[5, 2, 1]])], overlay: () => `<div class="symbols">${DISTRICTS.map((d, i) => `<div>${icon(ICON_NAMES[i])}<b>${d.name}</b>${d.points} points</div>`).join('')}</div>` },
  { title: 'Your cards decide where', text: 'You hold three cards, and each one builds in the district it shows. If all three differ, you play two. If you have a pair, you play all three. A wild card fits any district.',
    overlay: () => [[[3, 2, WILD], 2, 'All different: play two'], [[1, 1, 0], 3, 'A pair: play all three']].map(([hand, n, label]) => `<div class="deal"><div>${hand.map((k, i) => `<span class="card${i < n ? ' on' : ' rest'}">${cardArt(k)}</span>`).join('')}</div><b>${label}</b></div>`).join('') },
  { title: 'Stay close to a park', text: 'You can only build within two spaces of a park. Parks score nothing, and everyone shares them. Any district card can also place a new park.',
    focus: [near, 1.5], frames: [scene(P), scene(P), scene(P, [[2, 1, 0]]), scene(P, [[2, 1, 0], [3, 3, 0]])], glow: [0, 1, 1, 1], rest: 3 },
  { title: 'Flip a block into a tower', text: 'A block scores the points of its district. Play another card for that district to flip it into a tower, and it is worth double.',
    focus: [[at(2, 1), at(3, 1), at(3, 2), at(4, 2)], 1.7], frames: [scene(P), scene(P, [[3, 2, 0]]), scene(P, [[3, 2, 0, 2]])], tags: [[], [[3, 2, '4 points']], [[3, 2, '8 points']]], rest: 2 },
  { title: 'Enclose a rival', text: 'Put your buildings on any two sides of a rival\'s building and it is demolished. A block falls to blocks or towers. A tower only falls to two towers.',
    focus: [[at(2, 0), at(2, 1), at(2, 2), at(3, 1)], 1.8], frames: [scene(P, [RIVAL]), scene(P, [RIVAL, [2, 0, 0]]), scene(P, [RIVAL, [2, 0, 0], [2, 2, 0]]), scene(P, [[2, 0, 0], [2, 2, 0]])], rest: 1 },
  { title: 'Look out for aliens', text: 'An alien card lands your spaceship on a park or an empty space. It destroys every building right beside it, even your own. Parks survive.',
    focus: [[at(2, 0), at(2, 1), at(3, 0), at(3, 1), at(3, 2), at(4, 1), at(4, 2)], 1.7], frames: [scene(P, BEFORE), scene(P, BEFORE, [[3, 1, 0]]), scene(P, BEFORE.filter(b => !MAPS.half.near[at(3, 1)].includes(at(b[0], b[1]))), [[3, 1, 0]])], rest: 1 },
];

export function createIntro(root, { palette, done }) {
  const q = s => root.querySelector(s), canvas = q('canvas'), overlay = q('.overlay'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const side = createSide(root); let board, n = 0, timer, measuring = false, cut = null;
  // Every text sits in the same spot, so the box is always as tall as the longest one and the buttons never move.
  q('.words').innerHTML = SLIDES.map(s => `<article><h2>${s.title}</h2><p>${s.text}</p></article>`).join('');

  function step(slide, f, animate) {
    const s = slide.frames[f];
    board.draw(s, { animate });
    board.highlight(slide.glow?.[f] ? near.filter(i => s.own[i] < 0).map(c => ({ c, color: '#3f9a3a' })) : []);
    overlay.querySelectorAll('.tag').forEach(t => t.remove());
    for (const [r, c, text] of slide.tags?.[f] || []) {
      const p = board.screen(at(r, c)), t = document.createElement('b'); t.className = 'tag'; t.textContent = text; t.style.left = p.x + 'px'; t.style.top = p.y - 30 + 'px'; overlay.append(t);
    }
    if (slide.frames.length < 2 || calm.matches) return;
    const end = f === slide.frames.length - 1;
    timer = setTimeout(() => step(slide, end ? 0 : f + 1, !end), end ? 2600 : 1300);
  }
  function show(i) {
    clearTimeout(timer); n = Math.max(0, Math.min(SLIDES.length - 1, i)); const slide = SLIDES[n];
    root.dataset.slide = n + 1;
    q('.words').querySelectorAll('article').forEach((a, k) => a.classList.toggle('on', k === n));
    q('.dots').innerHTML = SLIDES.map((_, k) => `<i${k === n ? ' class="on"' : ''}></i>`).join('');
    q('#back').style.visibility = n ? '' : 'hidden'; q('#skip').style.visibility = n < SLIDES.length - 1 ? '' : 'hidden'; q('#next').textContent = n === SLIDES.length - 1 ? 'Start playing' : 'Next';
    overlay.innerHTML = slide.overlay?.() || ''; canvas.style.visibility = slide.frames ? '' : 'hidden';
    if (!slide.frames) return;
    const first = calm.matches ? slide.rest || 0 : 0;
    board.draw(slide.frames[first]); aim(); step(slide, first, false);
  }
  // The line is set by the first slide's board and stays put on the others, where the board runs on beneath the darker side.
  function edge(e) {
    if (!measuring) return;
    const c = canvas.getBoundingClientRect(), s = q('.scene').getBoundingClientRect();
    const x = cut = side(e ? e.map(p => ({ x: p.x + c.left, y: p.y + c.top })) : [{ x: s.right, y: 0 }, { x: s.right, y: 1 }]);
    root.style.setProperty('--inset', Math.max(0, s.right - Math.min(x(s.top), x(s.bottom))) + 'px');
    root.style.setProperty('--clip', `polygon(0 0, ${x(s.top) - s.left}px 0, ${x(s.bottom) - s.left}px 100%, 0 100%)`);
  }
  function measure() {
    root.dataset.slide = 1; board.draw(SLIDES[0].frames[0]);
    measuring = true; board.resize(); board.focus(); measuring = false;
  }
  function aim() {
    board.resize(); const [cells, most] = SLIDES[n].focus || [], c = canvas.getBoundingClientRect();
    board.focus(cells, most, y => innerWidth > innerHeight && cut ? Math.min(c.width, cut(y + c.top) - c.left) : c.width);
  }
  function open() {
    root.hidden = false;
    board ||= createBoard(canvas, { still: true, onEdge: edge });
    board.setPalette(palette()); measure(); show(0);
  }
  function close(play) { if (root.hidden) return; clearTimeout(timer); root.hidden = true; done(play); }

  q('#next').addEventListener('click', () => n === SLIDES.length - 1 ? close(true) : show(n + 1));
  q('#back').addEventListener('click', () => show(n - 1));
  q('#skip').addEventListener('click', () => close(false));
  addEventListener('keydown', e => { if (root.hidden || document.querySelector('dialog[open]')) return; if (e.key === 'ArrowRight' && n < SLIDES.length - 1) show(n + 1); if (e.key === 'ArrowLeft' && n) show(n - 1); if (e.key === 'Escape') close(false); });
  let from = null;
  root.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  root.addEventListener('touchend', e => {
    if (!from) return; const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1]; from = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0 && n < SLIDES.length - 1) show(n + 1); if (dx > 0 && n) show(n - 1); }
  }, { passive: true });
  addEventListener('resize', () => { if (!root.hidden) setTimeout(() => { measure(); show(n); }, 60); });
  return { open };
}
