// The table: a 3D copy of the printed board and the wooden pieces. It draws a game state and reports taps;
// it knows nothing about turns or cards.
import * as THREE from '../vendor/three.module.min.js';
import { MAPS } from './engine.js?v=0.4.11';
import { ICONS, ICON_NAMES, LOGO } from './icons.js?v=0.4.11';

export const PALETTES = {
  wood: { name: 'Painted wood', colors: ['#e6a038', '#26467a', '#8d469c', '#2b918c'], park: '#0f8463' },
  print: { name: 'Rulebook', colors: ['#fcb862', '#5784ac', '#c993b6', '#699e78'], park: '#abca6e' },
};
export const COLOR_NAMES = ['Orange', 'Blue', 'Purple', 'Teal'];

// A block is an L-shaped piece of wood lying down. Flipped on its side, the same piece is a tower.
const SIDE = 0.78, NOTCH = 0.37, BLOCK_H = 0.44, PARK_H = 0.09, THICK = 0.09;

// Where each row and column of the full map sits, around 0,0. Streets, the river and the park strip make some gaps wider.
const POS = [], FRAME = 0.62; { let x = 0; for (let i = 0; i < 8; i++) { if (i) x += 1 + (i === 4 ? 0.3 : i === 2 || i === 6 ? 0.32 : 0); POS.push(x); } POS.forEach((v, i) => { POS[i] = v - x / 2; }); }
const TOWN = POS[7] + 0.72, EDGE = TOWN + FRAME;
// The half map is the full one cut along the park strip, so it only needs its columns moved to the middle.
const layout = name => ({ name, map: MAPS[name], hx: name === 'half' ? EDGE / 2 : EDGE, hz: EDGE, ox: name === 'half' ? EDGE / 2 : 0, turned: false });

// ---------- Artwork ----------
function boardArt(L) {
  const k = 2048 / (2 * EDGE), cv = document.createElement('canvas'); cv.width = Math.round(2 * L.hx * k); cv.height = 2048;
  const g = cv.getContext('2d'), map = MAPS.full, size = 8, pos = POS, town = TOWN, half = EDGE;
  g.scale(k, k); g.translate(half, half);                      // the full board is drawn; the half map's canvas ends at the cut
  const C = 0.56, rect = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(x0, y0, x1 - x0, y1 - y0); };

  // The blue frame with its yellow lines and the name.
  rect(-half, -half, half, half, '#1f5296');
  g.strokeStyle = '#e9d44a'; g.lineWidth = 0.02; const m1 = town + FRAME * 0.55; g.strokeRect(-m1, -m1, 2 * m1, 2 * m1);
  g.lineWidth = 0.05; g.strokeRect(-town, -town, 2 * town, 2 * town);
  g.save(); g.translate(-(town + FRAME * 0.55), 0); g.rotate(Math.PI / 2);
  const lw = FRAME * 0.58 / LOGO.h * LOGO.w, ls = lw / LOGO.w; // the logo sits on the yellow line, which stops on both sides of it
  rect(-lw / 2 - 0.16, -0.05, lw / 2 + 0.16, 0.05, '#1f5296');
  g.scale(ls, ls); g.translate(-LOGO.w / 2, -LOGO.h / 2); g.fillStyle = '#ffd400'; g.fill(new Path2D(LOGO.d), 'evenodd'); g.restore();

  // Streets, then districts on top of them.
  rect(-town, -town, town, town, '#a99e9d');
  const cuts = [[0, 1], [2, 5], [6, 7]];
  {
    g.strokeStyle = '#e3c94f'; g.lineWidth = 0.02;
    for (const m of [(pos[1] + pos[2]) / 2, (pos[5] + pos[6]) / 2]) {
      g.beginPath(); g.moveTo(m, -town); g.lineTo(m, town); g.moveTo(-town, m); g.lineTo(town, m); g.stroke();
    }
  }
  for (const [r0, r1] of cuts) for (const [c0, c1] of cuts) {
    const d = map.d[r0 * size + c0];
    rect(pos[c0] - C, pos[r0] - C, pos[c1] + C, pos[r1] + C, d === 0 ? '#cfc0ad' : d === 3 ? '#ece6e1' : '#e5dcd4');
  }

  // The park strip and the river, broken by the streets, with the brick bridge where they meet.
  const S = 0.14, runs = cuts.map(([a, b]) => [pos[a] - C, pos[b] + C]);
  for (const [a, b] of runs) {
    rect(-S, a, S, b, '#b3c35f');
    g.fillStyle = '#6f9440';
    for (let y = a + 0.25, i = 0; y < b - 0.12; y += 0.42, i++) { g.beginPath(); g.arc(i % 2 ? 0.055 : -0.05, y, 0.062 + (i % 3) * 0.012, 0, 7); g.fill(); }
    g.strokeStyle = '#eef0cf'; g.lineWidth = 0.02; g.beginPath();
    for (let y = a; y <= b; y += 0.02) g.lineTo(Math.sin(y * 7.5) * 0.06, y);
    g.stroke();
  }
  for (const [a, b] of runs) {
    rect(a, -S, b, S, '#7e86cc');
    g.strokeStyle = '#a9afe3'; g.lineWidth = 0.022;
    for (const y of [-0.09, -0.03, 0.03, 0.09]) { g.beginPath(); for (let x = a; x <= b; x += 0.02) g.lineTo(x, y + Math.sin(x * 24) * 0.014); g.stroke(); }
  }
  rect(-0.17, -0.2, 0.17, 0.2, '#a5543f');
  g.strokeStyle = '#c98873'; g.lineWidth = 0.012;
  for (let y = -0.16; y < 0.2; y += 0.066) { g.beginPath(); g.moveTo(-0.17, y); g.lineTo(0.17, y); g.stroke(); }

  {
    const m = (pos[1] + pos[2]) / 2;
    g.fillStyle = '#fbf8f5';
    for (const x of [-m, m]) for (const z of [-m, m]) for (let q = 0; q < 4; q++) {
      g.save(); g.translate(x, z); g.rotate(q * Math.PI / 2);
      for (let i = -2; i <= 2; i++) g.fillRect(i * 0.04 - 0.012, 0.13, 0.024, 0.13);
      g.restore();
    }
  }

  // Building plots with their symbols, and the point value in the middle of every four.
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const x = pos[c], z = pos[r], d = map.d[r * size + c], icon = ICONS[ICON_NAMES[d]];
    g.fillStyle = '#fcfbfa'; g.strokeStyle = '#b9afa6'; g.lineWidth = 0.012; g.beginPath(); g.roundRect(x - 0.4, z - 0.4, 0.8, 0.8, 0.09); g.fill(); g.stroke();
    g.save(); g.translate(x, z); if (L.turned) g.rotate(Math.PI / 2); const s = 0.46 / 31; g.scale(s, s); g.translate(-icon.w / 2, -icon.h / 2);
    g.strokeStyle = '#4d4743'; g.lineWidth = 1.3; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(icon.d)); g.restore();
  }
  // Safari's engine garbles letters set at a fraction of a pixel, so text is set large and scaled down.
  g.font = '400 25px "Josefin Sans"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8d8077';
  const step = [[0, 1], [2, 3], [4, 5], [6, 7]];
  for (const [a, b] of step) for (const [c, e] of step) {
    g.save(); g.translate((pos[c] + pos[e]) / 2, (pos[a] + pos[b]) / 2); if (L.turned) g.rotate(Math.PI / 2);
    g.scale(0.01, 0.01); g.fillText([2, 3, 3, 4][map.d[a * size + c]], 0, 2); g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function woodGrain() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const y = i * 5.6 + Math.random() * 3; g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.12})`; g.lineWidth = 0.6 + Math.random() * 1.6;
    g.beginPath(); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x / 256 * Math.PI * 2 + i / 9) * 5); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.3, 1.3); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A soft studio for the metal ships to reflect.
function studio(renderer) {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: '#b9b4ae', side: THREE.BackSide })));
  for (const [x, y, z, w, h, d, c] of [[0, 12, 0, 12, .5, 8, 5], [-11, 5, 3, .5, 7, 9, 3], [9, 3, -9, 8, 5, .5, 1.6], [0, -9, 0, 30, .5, 30, .35]]) {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m);
  }
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}

const outline = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
function prism(pts, h, upright) {
  const b = 0.018, geo = new THREE.ExtrudeGeometry(outline(pts), { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 });
  if (upright) { geo.translate(0, 0, b - h / 2); return geo; }  // around its own middle, ready to be flipped
  geo.rotateX(Math.PI / 2); geo.translate(0, h - b, 0);      // shape x,y becomes ground x,z; it stands on y = 0
  return geo;
}
const square = s => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]];

export function createBoard(canvas, { onTap, onEdge, still = false, fixed = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 200);
  scene.environment = studio(renderer); scene.environmentIntensity = 0.32;
  const sun = new THREE.DirectionalLight('#fff6ea', 1.95); sun.position.set(-7, 13, 5); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun, new THREE.HemisphereLight('#ffffff', '#d9cfc4', 0.8));
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.2 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -THICK * 2; table.receiveShadow = true; scene.add(table);

  const grain = woodGrain(), c = SIDE / 2, q = c - NOTCH, ell = [[-c, -c], [c, -c], [c, q], [q, q], [q, c], [-c, c]];
  const geo = {
    block: prism(ell, BLOCK_H),
    tower: prism(ell, BLOCK_H, true), park: prism(square(0.78), PARK_H),
    ship: new THREE.LatheGeometry([[0, 0], [.14, .015], [.28, .075], [.36, .145], [.375, .165], [.36, .185], [.27, .265], [.14, .325], [0, .345]].map(p => new THREE.Vector2(...p)), 40),
    band: new THREE.TorusGeometry(0.366, 0.021, 8, 40).rotateX(Math.PI / 2),
    glow: new THREE.PlaneGeometry(0.82, 0.82).rotateX(-Math.PI / 2),
    halo: new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
  };
  const metal = new THREE.MeshStandardMaterial({ color: '#d3d5d7', metalness: 0.45, roughness: 0.26, envMapIntensity: 2.4 });
  const parkSide = new THREE.MeshStandardMaterial({ color: '#8d8374', roughness: 0.9 });
  let paints = [], parkTop, palette = PALETTES.wood;
  function setPalette(p) {
    palette = p;
    paints = p.colors.map(col => new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, map: grain, envMapIntensity: 0.8 }));
    parkTop = new THREE.MeshStandardMaterial({ color: p.park, roughness: 0.85 });
    glows.clear();
  }

  // ---------- Highlights ----------
  const glows = new Map();
  function glow(col) {
    if (!glows.has(col)) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 96; const g = cv.getContext('2d');
      g.fillStyle = col; g.globalAlpha = 0.26; g.fillRect(4, 4, 88, 88); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(6, 6, 84, 84);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      glows.set(col, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    }
    return glows.get(col);
  }

  let L, boardMesh, pieces = new Map(), marks = new THREE.Group(), marked = [], last = null;
  const traces = new THREE.Group(); let traced = new Set();
  scene.add(marks, traces);
  setPalette(palette);

  function setMap(name) {
    if (L?.name === name) return;
    L = layout(name);
    for (const p of pieces.values()) scene.remove(p); pieces.clear(); last = null;
    touched = false; Object.assign(view, { zoom: 1, x: 0, y: 0 });
    paintBoard(); home();
  }
  function paintBoard() {
    if (boardMesh) { scene.remove(boardMesh); boardMesh.material.forEach(m => { m.map?.dispose(); m.dispose(); }); boardMesh.geometry.dispose(); }
    const side = new THREE.MeshStandardMaterial({ color: '#8d8374', roughness: 1 });
    const top = new THREE.MeshStandardMaterial({ map: boardArt(L), roughness: 0.92, envMapIntensity: 0.5 });
    boardMesh = new THREE.Mesh(new THREE.BoxGeometry(L.hx * 2, THICK, L.hz * 2), [side, side, top, side, side, side]);
    boardMesh.position.y = -THICK / 2; table.position.y = -THICK; boardMesh.receiveShadow = true; scene.add(boardMesh);
  }
  const spot = i => [POS[i % L.map.w] + L.ox, POS[Math.floor(i / L.map.w)]];
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

  // ---------- Drawing a state ----------
  const parts = s => {                                         // every piece on the board, by a name that stays the same
    const out = new Map();
    s.own.forEach((o, i) => {
      if (s.park[i]) out.set('p' + i, { i, kind: 'park' });
      if (o >= 0 && s.h[i] === 1) out.set('b' + i + o, { i, o, kind: 'block' });
      if (o >= 0 && s.h[i] === 2) out.set('t' + i + o, { i, o, kind: 'tower' });
      if (s.ship[i] >= 0) out.set('s' + i, { i, o: s.ship[i], kind: 'ship', y: s.park[i] ? PARK_H : 0 });
    });
    return out;
  };
  function build({ i, o, kind, y = 0 }) {
    const [x, z] = spot(i), g = new THREE.Group(); g.position.set(x, y, z);
    const turn = (i * 7 + (i >> 2)) % 4;                       // blocks are put down every which way, as on a real table
    if (kind === 'park') g.add(mesh(geo.park, [parkTop, parkSide]));
    if (kind === 'block') g.add(mesh(geo.block, paints[o]));
    if (kind === 'tower') { const m = mesh(geo.tower, paints[o]); m.position.y = SIDE / 2; g.add(m); }
    if (kind === 'ship') { const b = new THREE.Mesh(geo.band, paints[o]); b.position.y = 0.165; g.add(mesh(geo.ship, metal), b); }
    if (kind === 'block' || kind === 'tower') g.rotation.y = -turn * Math.PI / 2;
    return g;
  }
  function draw(s, { animate = false } = {}) {
    setMap(s.map);
    const now = parts(s); let gone = 0, k = 0; const flips = new Set();
    for (const [id, o] of pieces) if (!now.has(id)) {
      const flip = 't' + id.slice(1);
      pieces.delete(id); gone++;
      if (id[0] === 'b' && now.has(flip)) { flips.add(flip); scene.remove(o); continue; }
      if (!animate) { scene.remove(o); continue; }
      const y = o.position.y, lift = id[0] === 's';
      tween(lift ? 700 : 460, 60 * gone, t => { if (lift) o.position.y = y + t * t * 9; else { o.scale.setScalar(Math.max(0.001, 1 - t * t)); o.position.y = y - t * 0.1; o.rotation.z = t * 0.5; } }, () => scene.remove(o));
    }
    for (const [id, p] of now) if (!pieces.has(id)) {
      const o = build(p); pieces.set(id, o); scene.add(o);
      if (!animate) continue;
      if (flips.has(id)) {
        const m = o.children[0], set = t => { m.rotation.x = (1 - t) * Math.PI / 2; m.position.y = BLOCK_H / 2 + (SIDE - BLOCK_H) / 2 * t + Math.sin(t * Math.PI) * 0.9; };
        set(0); tween(480, 0, set); continue;
      }
      const y = o.position.y, ship = p.kind === 'ship', from = ship ? 7 : 2.2;
      o.position.y = y + from;
      tween(ship ? 800 : 340, 40 * k++, t => { o.position.y = y + from * (ship ? (1 - t) ** 3 : 1 - t * t); if (ship) o.rotation.y = t * 5; });
    }
    last = s; invalidate();
  }
  // spots: [{ c, color, danger }]
  function highlight(spots) {
    marks.clear(); marked = spots;
    for (const { c, color } of spots) {
      const [x, z] = spot(c), m = new THREE.Mesh(geo.glow, glow(color));
      m.position.set(x, top(c) + 0.012, z); m.renderOrder = 2; marks.add(m);
    }
    invalidate();
  }
  // A soft glow on the board around the spaces the others changed. It lies under the pieces, so nothing covers them.
  const halos = new Map(), HALO = 1.5, FIELD = 0.8;       // the glow's width and the space inside it, in spaces
  function halo(col) {
    if (!halos.has(col)) {
      const N = 192, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
      const img = g.createImageData(N, N), rgb = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16)), reach = (HALO - FIELD) / 2, r = 0.08;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const [dx, dy] = [x, y].map(v => Math.abs((v + 0.5) / N - 0.5) * HALO - FIELD / 2 + r);
        const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;   // distance to the edge of the space
        const t = Math.max(0, 1 - Math.max(d, 0) / reach);
        img.data.set([...rgb, 255 * 0.66 * (d < 0 ? Math.max(0, 1 + d / 0.05) : t * t)], (y * N + x) * 4);
      }
      g.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      halos.set(col, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    }
    return halos.get(col);
  }
  function trace(spots) {
    traces.clear(); const now = new Set();
    for (const { c, color } of spots) {
      const [x, z] = spot(c), m = new THREE.Mesh(geo.halo, halo(color)), key = c + color; now.add(key);
      m.position.set(x, 0.008, z); m.renderOrder = 1; traces.add(m);
      if (!traced.has(key)) tween(260, 0, t => m.scale.setScalar(0.7 + 0.3 * t));   // spreads from the space, to catch the eye
    }
    traced = now; invalidate();
  }
  const top = i => !last ? 0 : last.own[i] >= 0 ? (last.h[i] === 2 ? SIDE : BLOCK_H) : last.ship[i] >= 0 ? 0.3 : last.park[i] ? PARK_H : 0;

  // ---------- Camera ----------
  const view = { yaw: 0, pitch: 0.5, zoom: 1, x: 0, y: 0 }; let W = 0, H = 0, shift = 0, touched = false;
  // The half map is twice as long as it is wide: lay it whichever way makes the spaces biggest.
  function facing() {
    if (!L || L.hx === L.hz || !W) return 0;
    const scale = (a, b) => Math.min(W / a, H / (b * 0.92));
    const gain = scale(L.hz, L.hx) / scale(L.hx, L.hz);        // turning has to be worth it, so small size changes don't flip the board
    return gain > (L.turned ? 0.9 : 1.1) ? -Math.PI / 2 : 0;
  }
  function home() {
    if (!touched) view.yaw = fixed ? view.yaw : facing();
    const turned = Math.abs(Math.sin(view.yaw)) > 0.7;
    if (L && !touched && L.turned !== turned) { L.turned = turned; paintBoard(); }
    if (onEdge && L && (touched || view.zoom > 1)) {           // the cut edge is that of the board at rest, also while you look closer
      const now = { ...view }; Object.assign(view, { yaw: L.turned ? -Math.PI / 2 : 0, zoom: 1, x: 0, y: 0 }); frame(); Object.assign(view, now);
    }
    frame();
  }
  const v3 = new THREE.Vector3();
  function frame() {
    if (!L || !W || !H) return;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const dir = new THREE.Vector3(Math.sin(view.yaw) * Math.sin(view.pitch), Math.cos(view.pitch), Math.cos(view.yaw) * Math.sin(view.pitch));
    const { hx, hz } = L, pts = []; for (const x of [-hx, hx]) for (const z of [-hz, hz]) pts.push([x, 0, z], [x * .75, 0.8, z * .8]);
    let lo = 6, hi = 120, box;
    const fit = d => {
      camera.position.copy(dir).multiplyScalar(d); camera.up.set(view.pitch < 0.02 ? -Math.sin(view.yaw) : 0, view.pitch < 0.02 ? 0 : 1, view.pitch < 0.02 ? -Math.cos(view.yaw) : 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
      box = [9, -9, 9, -9]; for (const p of pts) { v3.set(...p).project(camera); box = [Math.min(box[0], v3.x), Math.max(box[1], v3.x), Math.min(box[2], v3.y), Math.max(box[3], v3.y)]; }
      return box[1] - box[0] < 1.95 && box[3] - box[2] < 1.93;
    };
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (fit(m)) hi = m; else lo = m; }
    fit(hi); shift = (box[2] + box[3]) / 2;
    const e = camera.projectionMatrix.elements, z = view.zoom, lim = (z - 1) || 0;
    view.x = Math.max(-lim, Math.min(lim, view.x)); view.y = Math.max(-lim, Math.min(lim, view.y));
    // Zoom and pan happen on the picture, so the board keeps its perspective while you look closer.
    e[0] *= z; e[5] *= z; e[8] -= view.x; e[9] += shift * z - view.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    canvas.classList.toggle('near', z > 1);
    // Tells where the half map is cut, as two points in the picture, or null when nothing is cut on the right.
    if (onEdge && z === 1 && (hx === hz || Math.abs(Math.sin(2 * view.yaw)) < 0.04)) {
      onEdge(hx === hz || Math.cos(view.yaw) < 0.9 ? null : [-hz, hz].map(d => { v3.set(hx, 0, d).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }));
    }
    invalidate();
  }
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    W = r.width; H = r.height; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false); home();
  }
  const watch = new ResizeObserver(resize); watch.observe(canvas);
  const screen = (i, y = top(i)) => { const [x, z] = spot(i); v3.set(x, y, z).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; };
  // Looks at some spaces as closely as possible, up to a zoom, with all of them and what stands on them in the picture.
  // right gives how far the picture reaches at a height, for when something covers its right side.
  function focus(cells, most = 1, right = () => W) {
    if (!cells?.length || !W) { Object.assign(view, { zoom: 1, x: 0, y: 0 }); frame(); return; }
    const box = () => {
      const b = [1e9, -1e9, 1e9, -1e9];
      for (const i of cells) { const [cx, cz] = spot(i); for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) for (const y of [0, 0.85]) {
        v3.set(cx + x, y, cz + z).project(camera); const px = (v3.x + 1) / 2 * W, py = (1 - v3.y) / 2 * H;
        b[0] = Math.min(b[0], px); b[1] = Math.max(b[1], px); b[2] = Math.min(b[2], py); b[3] = Math.max(b[3], py);
      } }
      return b;
    };
    const edge = b => Math.min(right(Math.max(0, b[2])), right(Math.min(H, b[3])));
    for (let zoom = most; ; zoom -= 0.05) {
      zoom = Math.max(1, zoom); Object.assign(view, { zoom, x: 0, y: 0 }); frame();
      let b = box(); const dy = H / 2 - (b[2] + b[3]) / 2; b[2] += dy; b[3] += dy;
      view.x = (edge(b) - b[0] - b[1]) / W; view.y = -dy / H * 2; frame(); b = box();
      if (zoom === 1 || (b[0] > 10 && b[1] < edge(b) - 14 && b[2] > 10 && b[3] < H - 6)) return;
    }
  }
  const lookTo = (to, ms = 450) => { const a = { ...view }; tween(ms, 0, t => { for (const k in to) view[k] = a[k] + (to[k] - a[k]) * t; frame(); }); };

  // ---------- Touch ----------
  // One finger turns the board (or moves it when zoomed in), two fingers zoom, a tap picks a space.
  const fingers = new Map(); let moved = 0, pinch = null;
  if (!still) {
    canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.offsetX, e.offsetY]); if (fingers.size === 1) moved = 0; pinch = null; try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } });
    canvas.addEventListener('pointermove', e => {
      const p = fingers.get(e.pointerId); if (!p) return;
      const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; 
      if (fingers.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy); fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
        if (moved < 9) return;
        if (view.zoom > 1.05) { view.x += dx / W * 2; view.y -= dy / H * 2; }
        else { touched = true; view.yaw -= dx * 0.008; if (view.pitch > 0.02) view.pitch = Math.max(0.35, Math.min(1.12, view.pitch - dy * 0.004)); }
        frame();
      } else {
        moved = 99; fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
        const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (pinch) zoomAt(d / pinch.d, mx, my, mx - pinch.mx, my - pinch.my);
        pinch = { d, mx, my };
      }
    });
    const up = e => {
      if (!fingers.delete(e.pointerId)) return; pinch = null;
      if (e.type === 'pointerup' && moved < 9 && !fingers.size) tap(e.offsetX, e.offsetY);
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY, 0, 0); }, { passive: false });
  }
  function zoomAt(f, x, y, dx, dy) {
    const z = Math.max(1, Math.min(3.2, view.zoom * f)), r = z / view.zoom, nx = x / W * 2 - 1, ny = 1 - y / H * 2;
    view.x = nx - (nx - view.x) * r + dx / W * 2; view.y = ny - (ny - view.y) * r - dy / H * 2; view.zoom = z; frame();
  }
  // Fingers are bigger than spaces, so a tap goes to the closest highlighted one.
  function tap(x, y) {
    let best = null, near = 42;
    for (const m of marked) { const p = screen(m.c), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; best = m.c; } }
    onTap?.(best);
  }

  // ---------- Animation: frames are only drawn when something changed ----------
  let queued = false, tweens = [];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function tween(ms, wait, step, done) { tweens.push({ at: performance.now() + (calm.matches ? 0 : wait), ms: calm.matches ? 1 : Math.max(1, ms), step, done }); invalidate(); }
  function invalidate() { if (!queued) { queued = true; requestAnimationFrame(render); } }
  function render() {
    queued = false; const now = performance.now();
    const run = tweens; tweens = [];
    for (const t of run) {
      const p = Math.min(1, Math.max(0, (now - t.at) / t.ms));
      if (now >= t.at) t.step(p);
      if (p < 1) tweens.push(t); else t.done?.();
    }
    renderer.render(scene, camera);
    if (tweens.length) invalidate();
  }
  return { draw, highlight, trace, resize, screen, setPalette(p) { setPalette(p); for (const o of pieces.values()) scene.remove(o); pieces.clear(); if (last) draw(last); }, view, lookTo, facing, focus };
}
