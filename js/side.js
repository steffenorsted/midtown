// The black line that follows the board's cut edge from the top of the screen to the bottom, on top of everything,
// and the side of the screen beyond it, with the district symbols barely visible in the background.
import { ICONS, ICON_NAMES } from './icons.js?v=0.3.0';

const TILE = 340, SIZE = 3.6;
const symbol = (n, x, y) => { const i = ICONS[ICON_NAMES[n]]; return `<path d="${i.d}" transform="translate(${x} ${y}) scale(${SIZE}) translate(${-i.w / 2} ${-i.h / 2})"/>`; };
export function createSide(root) {
  const id = 'symbols-' + root.id;
  root.insertAdjacentHTML('afterbegin', `<svg class="side" aria-hidden="true"><defs><pattern id="${id}" width="${TILE}" height="${TILE}" patternUnits="userSpaceOnUse">${symbol(0, 85, 85)}${symbol(1, 255, 85)}${symbol(3, 85, 255)}${symbol(2, 255, 255)}</pattern></defs><path class="shade"/><path fill="url(#${id})"/></svg>`);
  root.insertAdjacentHTML('beforeend', '<svg class="side line" aria-hidden="true"><path/></svg>');
  const areas = root.querySelectorAll('.side:not(.line) > path'), line = root.querySelector('.line path');
  // Two points on the line, in screen pixels. Gives back where the line meets a height.
  return ([a, b]) => {
    const x = y => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), H = innerHeight, p = `${x(0)} 0L${x(H)} ${H}`;
    areas.forEach(e => e.setAttribute('d', `M${p}H${innerWidth}V0z`)); line.setAttribute('d', `M${p}`);
    return x;
  };
}
