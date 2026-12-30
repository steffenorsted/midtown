// The dark line that follows the board's cut edge from the top of the screen to the bottom, on top of everything,
// and the side of the screen beyond it, with the district symbols barely visible in the background.
import { ICONS, ICON_NAMES } from './icons.js?v=0.3.0';

// The symbols lie scattered in different sizes and turns, the same way every time. The scatter repeats after W x H.
const W = 1100, H = 1000;
function scatter() {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const put = [];
  for (const [size, count] of [[190, 5], [130, 9], [85, 16], [52, 30]]) for (let k = 0, tries = 0; k < count && tries < 900; tries++) {
    const s = size * (0.85 + rnd() * 0.3), x = rnd() * W, y = rnd() * H;
    const gap = (a, b, m) => { const d = Math.abs(a - b); return Math.min(d, m - d); };
    const far = p => Math.hypot(gap(p.x, x, W), gap(p.y, y, H));
    if (put.some(p => far(p) < (p.s + s) * 0.58 + 10)) continue;
    // Not the same symbol as the nearest one.
    const near = put.reduce((m, p) => !m || far(p) < far(m) ? p : m, null), n = near ? (near.n + 1 + Math.floor(rnd() * 3)) % 4 : 0;
    put.push({ x, y, s, n, turn: Math.round(rnd() * 70 - 35) }); k++;
  }
  // One that sticks out of the tile comes back in on the other side.
  return put.flatMap(p => [-W, 0, W].flatMap(dx => [-H, 0, H].map(dy => ({ ...p, x: p.x + dx, y: p.y + dy })))).filter(p => p.x > -p.s && p.x < W + p.s && p.y > -p.s && p.y < H + p.s).map(({ x, y, s, n, turn }) => {
    const i = ICONS[ICON_NAMES[n]];
    return `<path d="${i.d}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn}) scale(${(s / 30).toFixed(2)}) translate(${-i.w / 2} ${-i.h / 2})"/>`;
  }).join('');
}
export function createSide(root) {
  const id = 'symbols-' + root.id;
  root.insertAdjacentHTML('afterbegin', `<svg class="side" aria-hidden="true"><defs><pattern id="${id}" width="${W}" height="${H}" patternUnits="userSpaceOnUse">${scatter()}</pattern></defs><path class="shade"/><path fill="url(#${id})"/></svg>`);
  root.insertAdjacentHTML('beforeend', '<svg class="side line" aria-hidden="true"><path/></svg>');
  const areas = root.querySelectorAll('.side:not(.line) > path'), line = root.querySelector('.line path');
  // Two points on the line, in screen pixels. Gives back where the line meets a height.
  return ([a, b]) => {
    const x = y => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), p = `${x(0)} 0L${x(innerHeight)} ${innerHeight}`;
    areas.forEach(e => e.setAttribute('d', `M${p}H${innerWidth}V0z`)); line.setAttribute('d', `M${p}`);
    return x;
  };
}
