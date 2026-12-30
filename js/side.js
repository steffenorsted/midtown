// The black line that follows the board's cut edge from the top of the screen to the bottom, and the darker side behind it.
export function createSide(root) {
  root.insertAdjacentHTML('afterbegin', '<svg class="side" aria-hidden="true"><path/><path/></svg>');
  const [shade, line] = root.querySelector('.side').children;
  // Two points on the line, in screen pixels. Gives back where the line meets a height.
  return ([a, b]) => {
    const x = y => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), H = innerHeight, p = `${x(0)} 0L${x(H)} ${H}`;
    shade.setAttribute('d', `M${p}H${innerWidth}V0z`); line.setAttribute('d', `M${p}`);
    return x;
  };
}
