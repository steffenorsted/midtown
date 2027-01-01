// The graph after a game: every player's points after each round, one line per player.
const W = 350, H = 196, L = 26, T = 10, B = 34, GAP = 15;

// hist: [[points per player], ...] with one row per round. names and colors: one per player.
export function scoreGraph(hist, names, colors, esc) {
  const rounds = hist.length, R = 14 + 7 * Math.max(...names.map(n => n.length)), top = Math.max(5, ...hist.flat());
  const step = [1, 2, 5, 10, 20, 25, 50].find(s => top / s <= 4.5) || 100, max = Math.ceil(top / step) * step;
  const x = i => rounds < 2 ? (L + W - R) / 2 : L + 8 + i * (W - R - L - 16) / (rounds - 1), y = v => T + (max - v) * (H - T - B) / max;
  const every = Math.ceil(rounds / 9), dot = rounds > 20 ? 2.5 : 4, last = hist.at(-1);
  const grid = Array.from({ length: max / step + 1 }, (_, i) => i * step).map(v => `<path class="grid" d="M${L} ${y(v)}H${W - R}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
    + hist.map((_, i) => `<path class="grid" d="M${x(i)} ${T}V${H - B}"/>` + (i === rounds - 1 || i % every === 0 && rounds - 1 - i >= every * .7 ? `<text x="${x(i)}" y="${H - B + 16}" text-anchor="middle">${i + 1}</text>` : '')).join('');
  const lines = names.map((_, p) => `<g style="--c:${colors[p]}"><path class="line" d="M${hist.map((h, i) => `${x(i)} ${y(h[p])}`).join('L')}"/>${hist.map((h, i) => `<circle cx="${x(i)}" cy="${y(h[p])}" r="${dot}"/>`).join('')}</g>`).join('');
  // Names at the ends of the lines, pushed apart where the lines end close together.
  const ends = names.map((n, p) => ({ n, p, y: y(last[p]) })).sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + GAP); });
  for (let i = ends.length - 1, low = H - B + 2; i >= 0; i--, low -= GAP) ends[i].y = Math.min(ends[i].y, low);
  const labels = ends.map(e => `<text class="name" x="${x(rounds - 1) + 10}" y="${e.y + 4}">${esc(e.n)}</text>`).join('');
  const table = `<table class="unseen"><caption>Points after each round</caption><tr><th>Round</th>${names.map(n => `<th>${esc(n)}</th>`).join('')}</tr>${hist.map((h, i) => `<tr><td>${i + 1}</td>${h.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`;
  return { x, html: `<div class="graph"><p class="reading${names.length > 3 ? ' tight' : ''}" aria-live="polite"></p><svg viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Points after each round. Use the arrow keys to read one round at a time.">${grid}<path class="cross" d="M0 ${T}V${H - B}" visibility="hidden"/>${lines}${labels}<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle">Round</text></svg>${table}</div>` };
}
// Point at a round, or touch it, to read the exact points.
export function bindGraph(root, { x }, hist, names, colors, esc) {
  const svg = root.querySelector('.graph svg'), cross = svg.querySelector('.cross'), reading = root.querySelector('.reading'); let at = -1;
  function show(i) {
    at = i; cross.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
    if (i < 0) { reading.textContent = 'Points after each round'; return; }
    cross.setAttribute('transform', `translate(${x(i)} 0)`);
    reading.innerHTML = `<b>Round ${i + 1}</b>${names.map((n, p) => `<span style="--c:${colors[p]}"><i></i>${esc(n)} ${hist[i][p]}</span>`).join('')}`;
  }
  const near = e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width; let b = 0; hist.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(b) - px)) b = i; }); show(b); };
  svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(-1); });
  svg.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(Math.max(0, Math.min(hist.length - 1, at < 0 ? (d > 0 ? 0 : hist.length - 1) : at + d))); } });
  show(-1);
}
