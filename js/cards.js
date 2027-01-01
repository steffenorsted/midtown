// The printed cards and symbols, as SVG.
import { WILD, ALIEN } from './engine.js?v=0.4.11';
import { ICONS, ICON_NAMES, CARD_FRAME } from './icons.js?v=0.4.11';

export const icon = (name, attrs = '') => { const i = ICONS[name]; return `<svg viewBox="-1 -1 ${i.w + 2} ${i.h + 2}" ${attrs}><path d="${i.d}"/></svg>`; };
const at = (name, x, y, s, turned) => { const i = ICONS[name]; return `<path d="${i.d}" transform="translate(${x} ${y})${turned ? ' rotate(180)' : ''} scale(${s}) translate(${-i.w / 2} ${-i.h / 2})"/>`; };
// The printed card, with its corner symbol enlarged so it reads on a phone.
export function cardArt(k) {
  if (k === WILD) return `<svg viewBox="0 0 182 236"><path d="${CARD_FRAME}" transform="scale(1 .937)" stroke="#cfc8b6"/><g stroke="#2f2a27" stroke-width="1.2"><path d="M14 14h152v170h-152z" fill="#fdfcfa" stroke="none"/>${at('diamond', 91, 40, 1.35)}${at('science', 141, 98, 1.35)}${at('culture', 41, 98, 1.25)}${at('factory', 91, 156, 1.3)}<path d="M62 69l58 58M120 69l-58 58" stroke="#cfc8b6"/></g></svg>`;
  const name = k === ALIEN ? 'alien' : ICON_NAMES[k];
  return `<svg viewBox="0 0 182 236"><path d="${CARD_FRAME}" transform="scale(1 .937)" stroke="#cfc8b6"/><path d="M52 60h80v130h-80z" fill="#fdfcfa"/><g stroke="#2f2a27" stroke-width="1.1">${at(name, 91, 108, 2.7)}</g></svg>`;
}
