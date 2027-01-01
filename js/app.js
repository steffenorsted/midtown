// The screens, the hand of cards, and who gets to do what. The table is one document:
//   { room, rev, by, players: [{ id, name, bot, auto }], game, undo }
// Every change makes a new revision, saves it on this phone and, in a room, sends it to the others.
import * as E from './engine.js?v=0.4.5';
import { think, LEVELS } from './bot.js?v=0.4.5';
import { createBoard, PALETTES, COLOR_NAMES } from './board3d.js?v=0.4.5';
import { ICON_NAMES, LOGO } from './icons.js?v=0.4.5';
import { icon, cardArt } from './cards.js?v=0.4.5';
import { createSide } from './side.js?v=0.4.5';
import { CHANGES } from './changes.js?v=0.4.5';
import { createIntro } from './intro.js?v=0.4.5';
import { openRoom, newCode, cleanCode, newer } from './net.js?v=0.4.5';

// The beta is one player against the computer. Set this to true to bring back tables for friends.
const FRIENDS = false;
const SAVE = 2;                               // goes up when saved games from older rules can't be continued

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const load = k => { try { return JSON.parse(localStorage.getItem('midtown.' + k)); } catch { return null; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem('midtown.' + k) : localStorage.setItem('midtown.' + k, JSON.stringify(v)); } catch { /* private mode */ } };

const me = load('me') || { id: crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now(), name: '', palette: 'wood', sound: true };
save('me', me);
// Tests shorten the computer players' pauses by adding ?fast.
const pace = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('fast') ? 0.04 : 1;

let doc = null, net = null, online = false, wantSeat = false;
let picked = -1, mode = 'build', parkChosen = false, board, hero, intro, above = false;
const seen = new Map();                       // player id -> when we last heard from them
const colors = () => PALETTES[me.palette]?.colors || PALETTES.wood.colors;
const seat = () => doc ? doc.players.findIndex(p => p.id === me.id) : -1;
const isBot = p => !!(p.bot || p.auto);
const myTurn = () => doc?.game && doc.game.phase !== 'over' && doc.game.turn === seat() && !doc.players[seat()].auto;
const nameOf = i => i === seat() ? 'You' : doc.players[i].name;

// ---------- Changing the table ----------
function commit(change) {
  const before = doc, next = { ...doc, players: doc.players.map(p => ({ ...p })), game: doc.game && E.copy(doc.game) };
  change(next); next.rev++; next.by = me.id; doc = next;
  save(doc.room || 'solo', doc); net?.send(doc); render(before);
}
function receive(d) {
  if (doc && !newer(d, doc)) return;
  const before = doc; doc = d; save(doc.room, doc);
  if (wantSeat && seat() < 0) { if (!doc.game && doc.players.length < 4) return sit(before); if (doc.game) wantSeat = false; }
  render(before);
}
const sit = () => commit(d => d.players.push({ id: me.id, name: me.name }));

// ---------- Moves ----------
function act(m) {
  picked = -1; trail.clear();
  const pair = doc.game.played.length === 0 && m.k !== undefined;
  commit(d => { if (m.t !== 'start' && !d.undo) d.undo = E.copy(d.game); E.play(d.game, m); });
  // Holding the other half of a pair: that card is the natural next one, often to flip the block just placed.
  if (pair && myTurn()) { const i = doc.game.hands[seat()].indexOf(m.k); if (i >= 0 && playable(m.k).length) { picked = i; startMode(); renderHand(); } }
}
const finish = () => { picked = -1; trail.clear(); commit(d => { d.undo = null; E.endTurn(d.game); }); };
const playable = k => E.actionsLeft(doc.game) ? E.movesFor(doc.game, k) : [];
const kindOf = m => m.t === 'park' ? 'park' : 'build';
// Every card starts out as a building. Only a card that can't build anywhere starts as a park.
function startMode() { mode = 'build'; parkChosen = false; if (!movesNow().length) mode = 'park'; }
function movesNow() {
  if (!myTurn()) return [];
  if (doc.game.phase === 'park') return E.legalMoves(doc.game);
  if (picked < 0) return [];
  const k = doc.game.hands[seat()][picked], all = playable(k);
  return k === E.ALIEN ? all : all.filter(m => kindOf(m) === mode);
}
function tapped(c) {
  const m = c === null ? null : movesNow().find(x => x.c === c);
  if (m?.t === 'park' && !parkChosen) return parkSheet(m);
  if (m) return act(m);
  if (myTurn() && picked < 0 && doc.game.phase === 'play' && E.actionsLeft(doc.game)) toast('Pick a card first');
}

// ---------- Computer players ----------
// One phone thinks for them: the first player at the table who is still around.
function driver() {
  const now = Date.now();
  const p = doc.players.find(x => !isBot(x) && (x.id === me.id || now - (seen.get(x.id) || 0) < 20000));
  return p?.id === me.id;
}
// What the others did since your last move: glows on the board, and the move being made right now in words.
const trail = new Map(); let doing = null;
const deed = (m, d) => ({ start: 'places the first park', park: `places a park in ${d}`, block: `builds in ${d}`, tower: `makes a tower in ${d}`, ship: 'lands a spaceship', lift: 'sends a spaceship home', toss: 'swaps a card' })[m.t];
let thinking = false, deal = 0; // deal: counts new games, so a computer move thought out for an old one is dropped
async function drive() {
  if (thinking || !doc?.game || doc.game.phase === 'over' || !isBot(doc.players[doc.game.turn]) || !driver()) return;
  thinking = true;
  try {
    const p = doc.players[doc.game.turn], start = doc, mine = deal; let rev = doc.rev;
    const same = () => doc && deal === mine && doc.room === start.room && doc.rev === rev && doc.by === (rev === start.rev ? start.by : me.id);
    const [moves] = await Promise.all([think(E.copy(doc.game), p.bot || 'medium').catch(() => []), wait(600 * pace)]);
    for (const m of moves) {
      if (!same()) return;
      // First the space and the plan, then the piece.
      const by = doc.game.turn, map = E.mapOf(doc.game);
      doing = { k: m.k, text: `${p.name} ${deed(m, m.c >= 0 ? E.CARD_NAMES[map.d[m.c]] : '')}${m.k === E.WILD && m.t !== 'toss' ? ' with a wild card' : ''}` };
      if (m.c >= 0) { trail.delete(m.c); trail.set(m.c, { c: m.c, color: colors()[by] }); }
      renderHand();
      await wait(450 * pace);
      if (!same()) return;
      for (const c of E.victims(doc.game, m)) trail.set(c, { c, color: colors()[by] });
      commit(d => { d.undo = null; E.play(d.game, m); }); rev = doc.rev;
      await wait((m.t === 'ship' || doc.game.last.fallen.length ? 1500 : 800) * pace);
    }
    doing = null;
    if (same() && E.canEnd(doc.game)) commit(d => E.endTurn(d.game));
  } finally { doing = null; thinking = false; setTimeout(drive, 60); }
}
setInterval(() => { if (doc?.game) { drive(); renderPlayers(); } }, 3000);

// ---------- Drawing ----------
const BLOCK_ICON = '<svg viewBox="0 0 14 14"><path d="M1 1h12v7H8v5H1z"/></svg>';

// The end-of-game marker.
const FLAG = '<svg viewBox="0 0 14 14"><path d="M2 0h2v1h9l-3 4 3 4H4v5H2z"/></svg> ';
// Dark text on light paint, white on dark.
const textOn = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 140 ? '#2f2a27' : '#fff'; };

function renderPlayers() {
  const g = doc.game, sc = E.scores(g), c = colors(), now = Date.now();
  $('game').classList.toggle('wide', g.n === 4);
  $('players').innerHTML = doc.players.map((p, i) => {
    const off = doc.room && !isBot(p) && i !== seat() && now - (seen.get(p.id) || started) > 25000;
    const ufo = g.hands[i].includes(E.ALIEN);
    return `<button class="player${ufo ? ' has-ufo' : ''}${g.turn === i && g.phase !== 'over' ? ' now' : ''}${off ? ' off' : ''}" style="--c:${c[i]};--on:${textOn(c[i])}" data-i="${i}" aria-label="${esc(nameOf(i))}: ${sc[i]} points, ${g.blocks[i]} blocks left${ufo ? ', holds an alien card' : ''}">${ufo ? icon('alien', 'class="ufo"') : ''}
      <span class="n">${g.holder === i ? FLAG : ''}${esc(nameOf(i))}</span><span class="s">${sc[i]}<span class="left">${BLOCK_ICON}${g.blocks[i]}</span></span></button>`;
  }).join('');
}
function statusText() {
  const g = doc.game, s = seat();
  if (g.phase === 'over') return 'Game over';
  if (doc.room && !online) return 'Connecting...';
  if (s < 0) return `Watching. ${doc.players[g.turn].name}'s turn`;
  if (doc.players[s].auto) return 'The computer is playing for you';
  if (g.turn !== s) return `${doc.players[g.turn].name}'s turn`;
  if (g.phase === 'park') return `You start. Place the first park in ${g.open === E.WILD ? 'any district' : `the ${E.CARD_NAMES[g.open]} district`}`;
  const left = E.actionsLeft(g), hand = g.hands[s];
  if (!left) return 'All done. End your turn';
  if (E.canEnd(g)) return 'No card fits now. End your turn';
  if (E.legalMoves(g)[0]?.t === 'toss') return 'None of your cards fit. Tap one to swap it';
  if (picked >= 0) {
    const k = hand[picked], only = k === E.WILD ? g.wildIn : k, where = only < 0 ? 'any district' : 'the ' + E.CARD_NAMES[only] + ' district';
    if (k === E.ALIEN) return playable(k).some(m => m.t === 'ship') ? 'Land on a space or park, or tap a ship to remove it' : 'Tap a ship to remove it';
    return mode === 'park' ? `Place a park in ${where}` : `Build in ${where}`;
  }
  if (!g.played.length) return left === 3 ? 'You have a pair. Play all 3 cards' : 'Your turn. Play 2 of your 3 cards';
  return left === 1 ? 'Play one more card' : `Play ${left} more cards`;
}
function renderHand() {
  const g = doc.game, s = seat(), mine = myTurn(), hand = s >= 0 ? g.hands[s] : [], c = colors();
  document.documentElement.style.setProperty('--me', c[s] || c[0]);
  document.documentElement.style.setProperty('--on-me', textOn(c[s] || c[0]));
  const toss = mine && E.legalMoves(g)[0]?.t === 'toss';
  $('hand').innerHTML = hand.map((k, i) => `<button class="card${i === picked ? ' on' : ''}" data-i="${i}" ${mine && (toss || playable(k).length) ? '' : 'disabled'} aria-pressed="${i === picked}">${cardArt(k)}<span class="label">${E.CARD_NAMES[k]}</span></button>`).join('')
    || '<span class="card back"></span>'.repeat(3);                 // not dealt yet; holds the space so the board stays put
  const k = picked >= 0 ? hand[picked] : -1, all = mine && k >= 0 && k !== E.ALIEN ? playable(k) : [];
  $('tools').innerHTML = !all.length ? '' : [['build', 'Build or flip'], ['park', `Park (${g.parks} left)`]].map(([m, t]) => `<button data-m="${m}" aria-pressed="${mode === m}" ${all.some(x => kindOf(x) === m) ? '' : 'disabled'}>${t}</button>`).join('');
  $('undo').disabled = !(mine && doc.undo); $('end').disabled = !(mine && E.canEnd(g));
  $('actions').style.visibility = mine && g.phase === 'play' ? '' : 'hidden';
  const plan = doing && g.turn !== s && g.phase !== 'over' ? doing : null;
  if (plan) $('status').innerHTML = `${plan.k >= 0 && plan.k !== E.WILD ? icon(plan.k === E.ALIEN ? 'alien' : ICON_NAMES[plan.k]) : ''}${esc(plan.text)}`;
  else $('status').textContent = statusText();
  board.trace(picked < 0 ? [...trail.values()] : []);       // out of the way while you choose a space
  board.highlight(movesNow().map(m => ({ c: m.c, color: E.victims(g, m).some(v => g.own[v] !== s) ? '#d8262c' : m.t === 'park' || m.t === 'start' ? '#3f9a3a' : c[s] })));
}
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2400); }
function float(c, text, color) {
  const p = board.screen(c), b = document.createElement('b'); b.textContent = text; b.style.cssText = `left:${p.x}px;top:${p.y}px;color:${color}`;
  $('floats').append(b); setTimeout(() => b.remove(), 1600);
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
function announce(l, old) {
  const g = doc.game, pts = E.mapOf(g).points, c = colors(), who = nameOf(l.by), mine = l.by === seat();
  if (l.t === 'block' || l.t === 'tower') { float(l.c, '+' + pts[l.c], c[l.by]); sound('wood'); }
  if (l.t === 'park' || l.t === 'start') sound('tile');
  if (l.t === 'ship' || l.t === 'lift') sound('ship');
  for (const f of l.fallen) float(f.c, '-' + pts[f.c] * f.h, c[f.o]);
  if (l.fallen.length) {
    sound('crash');
    const hit = list([...new Set(l.fallen.map(f => f.o))].map(o => o === seat() ? 'you' : o === l.by ? 'themselves' : doc.players[o].name));
    toast(l.t === 'ship' ? `Alien invasion! ${who} hit ${mine ? hit.replace('you', 'yourself') : hit}` : `${who} demolished ${l.fallen.length > 1 ? l.fallen.length + ' buildings' : 'a building'} of ${mine ? hit : hit.replace('you', 'yours')}`);
  } else if (l.t === 'toss') toast(`${who} had no card that fits and swapped one`);
  else if (l.t === 'lift') toast(`${who} sent a spaceship home`);
  else if (l.t === 'end' && g.phase === 'play') {
    // The UFO comes straight back when the new cards hold another one, which looks like a mistake unless it is said.
    const again = old.played.includes(E.ALIEN) && g.hands[l.by].includes(E.ALIEN) ? `${who} drew another UFO card` : '';
    const turn = g.turn === seat() ? (g.holder >= 0 ? 'Your last turn' : 'Your turn') : '';
    if (again || turn) toast([again, turn].filter(Boolean).join('. '));
  }
}
let overTimer;
function render(before) {
  if (!doc) return;
  if (!doc.game) { show('home'); return lobby(); }
  if (!$('game').dataset.on) show('game');
  if (sheetName === 'lobby') closeSheet();
  const old = before?.game, fresh = !old || before.room !== doc.room;
  if (old && (old.turn !== doc.game.turn || !myTurn())) picked = -1;
  board.draw(doc.game, { animate: !fresh });
  const l = doc.game.last;
  if (!fresh && l && JSON.stringify(l) + doc.game.turns !== JSON.stringify(old.last) + old.turns && doc.rev === before.rev + 1) announce(l, old);
  if (!fresh && old.holder < 0 && doc.game.holder >= 0 && doc.game.phase !== 'over') setTimeout(() => toast(`${nameOf(doc.game.holder)} placed ${doc.game.holder === seat() ? 'your' : 'their'} last block. Final round!`), 1200);
  renderPlayers(); renderHand();
  clearTimeout(overTimer);
  if (doc.game.phase === 'over') overTimer = setTimeout(gameOver, fresh ? 100 : 1300); else if (sheetName === 'over') closeSheet();
  drive();
}

// ---------- Sound: a few knocks of wood, made on the spot ----------
let audio;
function sound(kind) {
  if (!me.sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + 0.28;
    const tone = (f, to, at, len, vol, type = 'sine') => { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + len); g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len); o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + len); };
    if (kind === 'wood') { tone(420, 190, 0, .09, .35, 'triangle'); tone(1300, 600, 0, .03, .12, 'square'); }
    if (kind === 'tile') tone(260, 150, 0, .07, .3, 'triangle');
    if (kind === 'crash') for (let i = 0; i < 5; i++) tone(300 + Math.random() * 260, 110, i * .06 + Math.random() * .03, .1, .26, 'triangle');
    if (kind === 'ship') { tone(300, 900, -.2, .45, .09); tone(306, 880, -.2, .5, .09); }
  } catch { /* no sound then */ }
}

// ---------- Sheets ----------
let sheetName = '';
function sheet(name, html, bind) {
  sheetName = name; $('sheetbody').innerHTML = html;
  $('sheetbody').querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheet));
  bind?.($('sheetbody')); if (!$('sheet').open) $('sheet').showModal(); $('sheet').scrollTop = 0;
}
function closeSheet() { sheetName = ''; if ($('sheet').open) $('sheet').close(); }
$('sheet').addEventListener('cancel', e => { if (sheetName === 'lobby') { e.preventDefault(); leave(); } });
$('sheet').addEventListener('close', () => { sheetName = ''; });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet') && sheetName !== 'lobby' && sheetName !== 'join') closeSheet(); });
const picker = (id, options, value) => `<div class="pick" data-pick="${id}" role="group">${options.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(value)}">${t}</button>`).join('')}</div>`;
const onPick = (root, fn) => root.querySelectorAll('[data-pick]').forEach(p => p.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; p.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); fn(p.dataset.pick, b.dataset.v); }));

const BOT_NAMES = ['Ada', 'Hugo', 'Vera'];
function soloSheet() {
  const o = load('setup') || { n: 1, level: 'medium' };
  sheet('solo', `<h2>Against the computer</h2><h3>Opponents</h3>${picker('n', [[1, '1'], [2, '2'], [3, '3']], o.n)}<h3>How good are they?</h3>${picker('level', Object.entries(LEVELS), o.level)}<button class="main" id="go">Start game</button>`, root => {
    onPick(root, (k, v) => { o[k] = k === 'n' ? +v : v; });
    root.querySelector('#go').addEventListener('click', () => {
      save('setup', o); closeRoom();
      doc = { v: SAVE, room: null, rev: 0, by: me.id, players: [{ id: me.id, name: 'You' }, ...BOT_NAMES.slice(0, o.n).map(n => ({ id: n, name: n, bot: o.level }))], game: null, undo: null };
      closeSheet(); newGame();
    });
  });
}
function askName(title, button, then, extra = '') {
  sheet('join', `<h2>${title}</h2><form><label>Your name<input id="name" maxlength="14" autocomplete="given-name" value="${esc(me.name)}" required></label><button class="main" style="width:100%;margin-top:14px">${button}</button></form>${extra}<button class="quiet" data-close>Back</button>`, root => {
    root.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const n = root.querySelector('#name').value.trim(); if (!n) return; me.name = n; save('me', me); then(root); });
  });
}
function friendsSheet() {
  askName('Play with friends', 'Create a table', () => { const code = newCode(); enter(code, { v: SAVE, room: code, rev: 1, by: me.id, players: [{ id: me.id, name: me.name }], game: null, undo: null }); },
    '<form id="byCode"><label>Got a code from a friend?<input id="code" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCDEF"></label><button class="main second" style="width:100%;margin-top:14px">Join their table</button></form>');
  $('sheetbody').querySelector('#byCode').addEventListener('submit', e => {
    e.preventDefault(); const c = cleanCode($('code').value), n = $('name').value.trim();
    if (!n) return $('name').focus(); if (c.length < 6) return $('code').focus();
    me.name = n; save('me', me); enter(c);
  });
}

// ---------- Rooms ----------
let started = Date.now(), entry = 0;
const link = () => `${location.origin}${location.pathname}${location.search}#${doc.room}`;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); Object.assign(s, { src, onload: ok, onerror: no }); document.head.append(s); });
async function enter(code, fresh) {
  if (!window.mqtt) await Promise.all([script('vendor/mqtt.min.js'), script('vendor/qrcode.js')]);
  closeRoom(); const mine = ++entry;
  started = Date.now(); wantSeat = true; online = false; seen.clear();
  doc = fresh || load(code); history.replaceState(null, '', '#' + code);
  if (doc) { if (seat() < 0 && !doc.game && doc.players.length < 4) sit(); else render(null); }
  else sheet('lobby', `<h2>Joining table ${code}</h2><p id="joining">Looking for your friends...</p><button class="quiet" id="leave">Cancel</button>`, r => r.querySelector('#leave').addEventListener('click', leave));
  setTimeout(() => { if (mine === entry && !doc && $('joining')) $('joining').textContent = 'No answer yet. Check the code, and ask your friend to keep the game open. This keeps trying.'; }, 12000);
  const room = await openRoom(code, me.id, () => mine === entry ? doc : null, {
    doc: d => { if (mine === entry) receive(d); },
    seen: id => { if (mine !== entry) return; const isNew = !seen.has(id); seen.set(id, Date.now()); if (isNew && doc?.game) renderPlayers(); },
    status: up => { if (mine !== entry) return; online = up; if (doc?.game) $('status').textContent = statusText(); },
  });
  if (mine !== entry) room.close(); else { net = room; if (doc) net.send(doc); }
}
function closeRoom(forget) { entry++; net?.close(forget); net = null; wantSeat = false; }
function leave() {
  if (doc?.room && !doc.game && seat() >= 0) commit(d => { d.players = d.players.filter(p => p.id !== me.id); });
  const room = doc?.room, last = doc && !doc.players.some(p => !isBot(p));
  setTimeout(home, room ? 250 : 0); if (last) save(room, null);
}
function home() { closeRoom(); doc = null; picked = -1; trail.clear(); doing = null; closeSheet(); if (location.hash) history.replaceState(null, '', location.pathname + location.search); show('home'); }

function lobby() {
  const c = colors(), first = doc.players.find(p => !isBot(p))?.id === me.id, inside = seat() >= 0;
  const q = qrcode(0, 'M'); q.addData(link()); q.make();
  sheet('lobby', `<h2>Your table</h2><p class="code">${doc.room}</p><div class="qr">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>
    <div class="row"><button class="main second" id="share">${navigator.share ? 'Send the link' : 'Copy the link'}</button></div>
    <div>${doc.players.map((p, i) => `<div class="seat" style="--c:${c[i]}"><i></i><span>${esc(p.name)}${p.id === me.id ? ' (you)' : p.bot ? `, computer, ${LEVELS[p.bot].toLowerCase()}` : ''}</span>${p.bot ? `<button class="quiet" data-level="${i}">Level</button><button class="quiet" data-out="${i}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}</div>`).join('')}</div>
    ${doc.players.length < 4 ? '<button class="quiet" id="addbot">Add a computer player</button>' : ''}
    ${!inside ? '<p>This table is full.</p>' : first ? `<button class="main" id="start" ${doc.players.length < 2 ? 'disabled' : ''}>${doc.players.length < 2 ? 'Waiting for friends to join' : `Start with ${doc.players.length} players`}</button>` : `<p>Waiting for ${esc(doc.players.find(p => !isBot(p))?.name || 'the host')} to start the game.</p>`}
    <button class="quiet" id="leave">Leave</button>`, root => {
    const on = (id, f) => root.querySelector(id)?.addEventListener('click', f);
    on('#share', async e => {
      const url = link();
      try { if (navigator.share) return await navigator.share({ title: 'Midtown', text: 'Join my game of Midtown', url }); } catch (x) { if (x.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(url); e.target.textContent = 'Link copied'; } catch { e.target.textContent = url; }
    });
    on('#addbot', () => commit(d => { const n = BOT_NAMES.find(x => !d.players.some(p => p.id === 'bot-' + x)); if (n && d.players.length < 4) d.players.push({ id: 'bot-' + n, name: n, bot: 'medium' }); }));
    on('#start', () => commit(d => { d.game = E.newGame(d.players.length); }));
    on('#leave', leave);
    root.querySelectorAll('[data-out]').forEach(b => b.addEventListener('click', () => commit(d => d.players.splice(+b.dataset.out, 1))));
    root.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => commit(d => { const p = d.players[+b.dataset.level], l = Object.keys(LEVELS); p.bot = l[(l.indexOf(p.bot) + 1) % l.length]; })));
  });
}

function gameOver() {
  if (doc?.game?.phase !== 'over') return;
  const g = doc.game, sc = E.scores(g), win = E.winners(g), c = colors(), s = seat();
  const title = win.length > 1 ? `${list(win.map(nameOf))} share the win` : win[0] === s ? 'You are the master of Midtown' : `${doc.players[win[0]].name} wins`;
  sheet('over', `<h2>${esc(title)}</h2><div>${sc.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(([v, i]) => `<div class="seat" style="--c:${c[i]}"><i></i><span>${esc(nameOf(i))}</span><b>${v}</b></div>`).join('')}</div>
    ${s >= 0 ? '<button class="main" id="again">Play again</button>' : ''}<button class="quiet" data-close>Look at the board</button><button class="quiet" id="out">Back to start</button>`, root => {
    root.querySelector('#again')?.addEventListener('click', () => { closeSheet(); newGame(); });
    root.querySelector('#out').addEventListener('click', () => { save(doc.room || 'solo', null); home(); });
  });
}
function newGame() { deal++; picked = -1; trail.clear(); doing = null; commit(d => { d.players.forEach(p => { delete p.auto; }); d.undo = null; d.game = E.newGame(d.players.length); }); }
// Asked when the game, not the player, switched the card to a park.
function parkSheet(m) {
  sheet('park', `<h2>Place another park?</h2><p>Are you sure? Your ${E.CARD_NAMES[m.k]} card can't build or flip anything right now, so it can only place a park.</p>
    <button class="main" id="place">Place the park</button><button class="quiet" data-close>Not now</button>`, root =>
    root.querySelector('#place').addEventListener('click', () => { closeSheet(); if (movesNow().some(x => x.t === 'park' && x.c === m.c)) act(m); }));
}
function stopSheet() {
  if (!doc?.game) return;
  if (doc.game.phase === 'over') return gameOver();
  sheet('stop', `<h2>Restart or quit?</h2>
    ${doc.room ? '' : '<button class="main second" id="restart">Restart</button><p class="muted">Starts a new game against the same opponents. This game is lost.</p>'}
    <button class="main second" id="quit">Quit</button><p class="muted">Goes back to the start screen. Your game is saved, so you can continue it later.</p>
    <button class="main" data-close>Keep playing</button>`, root => {
    root.querySelector('#restart')?.addEventListener('click', () => { closeSheet(); newGame(); });
    root.querySelector('#quit').addEventListener('click', home);
  });
}
function playerSheet(i) {
  const p = doc.players[i], g = doc.game, s = seat(), human = !p.bot, ufos = g.hands[i].filter(k => k === E.ALIEN).length;
  sheet('player', `<h2>${esc(i === s ? 'You' : p.name)}</h2><p>${COLOR_NAMES[i]}${p.bot ? `, computer (${LEVELS[p.bot].toLowerCase()})` : ''}. ${E.scores(g)[i]} points, ${g.blocks[i]} blocks left.</p>${ufos ? `<p class="holds">${icon('alien', 'class="ufo"')}${i === s ? 'You have' : esc(p.name) + ' has'} ${ufos > 1 ? ufos + ' UFO cards' : 'a UFO card'}.</p>` : ''}
    ${human && doc.room && s >= 0 && i !== s && !p.auto ? `<p class="muted">If ${esc(p.name)} has left, the computer can take over. They can step back in at any time.</p><button class="main" id="auto">Let the computer play for ${esc(p.name)}</button>` : ''}
    ${p.auto && i === s ? '<button class="main" id="back">Take my seat back</button>' : ''}<button class="quiet" data-close>Close</button>`, root => {
    root.querySelector('#auto')?.addEventListener('click', () => { closeSheet(); commit(d => { d.players[i].auto = true; d.undo = null; }); });
    root.querySelector('#back')?.addEventListener('click', () => { closeSheet(); commit(d => { delete d.players[i].auto; }); });
  });
}
function menuSheet() {
  sheet('menu', `<h2>Midtown <button class="beta" id="new" aria-label="Beta 0.4. See what is new">Beta 0.4</button></h2><p>A game by Richard Hogan</p><button class="quiet" id="help">How to play</button><h3>Piece colours</h3>${picker('palette', Object.entries(PALETTES).map(([k, p]) => [k, p.name]), me.palette)}<h3>Sound</h3>${picker('sound', [[true, 'On'], [false, 'Off']], me.sound)}
    ${doc?.room ? `<button class="quiet" id="invite">Copy the link to this table</button>` : ''}<button class="quiet" id="tostop">Restart or quit</button><button class="main" data-close>Keep playing</button>`, root => {
    onPick(root, (k, v) => { me[k] = k === 'sound' ? v === 'true' : v; save('me', me); if (k === 'palette' && PALETTES[v]) { board.setPalette(PALETTES[v]); hero.setPalette(PALETTES[v]); renderPlayers(); renderHand(); } });
    root.querySelector('#help').addEventListener('click', rulesSheet); root.querySelector('#new').addEventListener('click', changesSheet); root.querySelector('#tostop').addEventListener('click', stopSheet);
    root.querySelector('#invite')?.addEventListener('click', async e => { try { await navigator.clipboard.writeText(link()); e.target.textContent = 'Link copied'; } catch { e.target.textContent = link(); } });
  });
}
function changesSheet() {
  sheet('changes', `<h2>Changelog</h2>${CHANGES.map(([v, list]) => `<h3>Beta ${v}</h3><ul>${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`).join('')}<button class="main" data-close>Close</button>`);
}
function rulesSheet() {
  sheet('rules', `<h2>How to play</h2><p>Own the most valuable city when the game ends.</p>
    <div class="symbols">${E.DISTRICTS.map((d, i) => `<div>${icon(ICON_NAMES[i])}<b>${d.name}</b>${d.points} points</div>`).join('')}</div>
    <h3>Your turn</h3><ul><li>Three different cards: play two of them. A pair in your hand: play all three.</li><li>Each card builds once, in the district it shows. Then you draw back up to 3.</li><li>A wild card fits any district. Two wild cards are a pair, and both must go in the same district.</li></ul>
    <h3>Building</h3><ul><li><b>Park:</b> on any empty space. No points, but everyone can build near it.</li><li><b>Block:</b> on an empty space within two spaces of a park. A diagonal counts as two. Worth the district's points.</li><li><b>Tower:</b> flip a block you already have. Worth double. With a pair you can place a block and flip it in the same turn.</li></ul>
    <h3>Demolishing</h3><ul><li>Enclose a rival's building on any two sides with your own and it goes back to its owner. Spaces that do this glow red.</li><li>Two blocks, or a block and a tower, take down a block. Only two towers take down a tower.</li><li>It has to be your own move that closes the gap. Moving in between two rival buildings is safe until that rival acts.</li></ul>
    <h3>Aliens</h3><ul><li>An alien card lands your spaceship on a park or an empty space. It destroys the buildings on all four sides, your own too. Parks survive.</li><li>The ship then sits there until someone plays an alien card to remove it.</li></ul>
    <h3>The end</h3><ul><li>When someone places their last block, everyone else gets one more turn. A block counts once, a tower twice. Most points wins.</li></ul>
    <p class="muted">Turn the board with one finger, zoom with two.</p><button class="quiet" id="tour">Show the introduction</button><button class="main" data-close>Got it</button>`, root => root.querySelector('#tour').addEventListener('click', () => { closeSheet(); intro.open(); }));
}

// ---------- Screens ----------
let heroReady = false;
async function show(name) {
  const game = name === 'game'; $('home').hidden = game;
  if (game) $('game').dataset.on = 1; else { delete $('game').dataset.on; $('resume').hidden = !resumable(); }
  if (!game && !heroReady) { heroReady = true; heroCity(); }
}
const resumable = () => { const d = load('solo'); return d?.v === SAVE && d.game && d.game.phase !== 'over' ? { ...d, game: E.widen(d.game), undo: E.widen(d.undo) } : null; };
// The start screen shows a finished-looking city, played by the computer's own rules.
function heroCity() {
  const s = E.newGame(4); s.phase = 'play';
  const put = (r, c, o, h = 1) => { s.own[r * 8 + c] = o; s.h[r * 8 + c] = h; };
  for (const [r, c] of [[1, 2], [2, 6], [3, 1], [4, 5], [6, 0], [6, 3], [5, 7]]) s.park[r * 8 + c] = 1;
  [[0, 2, 2], [0, 6, 0, 2], [1, 4, 3], [1, 7, 1, 2], [2, 1, 1], [2, 2, 2, 2], [2, 3, 3, 2], [2, 5, 2], [3, 0, 1], [3, 5, 3, 2], [3, 6, 2, 2], [3, 4, 0], [4, 1, 0], [4, 4, 2], [4, 7, 0, 2], [5, 2, 3], [5, 5, 1, 2], [5, 6, 0, 2], [6, 1, 3], [7, 1, 2, 2], [7, 3, 0, 2], [7, 6, 3, 2], [7, 7, 3], [6, 2, 1]].forEach(a => put(...a));
  s.ship[3 * 8 + 1] = 1; s.ship[6 * 8 + 3] = 2;
  hero.view.yaw = 0.72; hero.view.pitch = 0.98; hero.view.zoom = innerWidth < innerHeight ? 1.32 : 1.1; hero.draw(s); hero.resize();
}

$('hand').addEventListener('click', e => {
  const b = e.target.closest('.card'); if (!b || !myTurn()) return;
  const i = +b.dataset.i, k = doc.game.hands[seat()][i];
  if (E.legalMoves(doc.game)[0]?.t === 'toss') return act({ t: 'toss', k });
  picked = picked === i ? -1 : i;
  if (picked >= 0 && k !== E.ALIEN) startMode();
  renderHand();
});
$('tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { mode = b.dataset.m; parkChosen = mode === 'park'; renderHand(); } });
$('undo').addEventListener('click', () => { if (myTurn() && doc.undo) { picked = -1; commit(d => { d.game = E.copy(d.undo); d.undo = null; }); } });
$('end').addEventListener('click', () => { if (myTurn() && E.canEnd(doc.game)) finish(); });
$('menu').addEventListener('click', menuSheet); document.querySelectorAll('[data-changes]').forEach(b => b.addEventListener('click', changesSheet)); $('stop').addEventListener('click', stopSheet);
$('players').addEventListener('click', e => { const b = e.target.closest('.player'); if (b) playerSheet(+b.dataset.i); });
$('viewbtn').addEventListener('click', () => { above = !above; board.lookTo(above ? { yaw: Math.round(board.view.yaw / (Math.PI / 2)) * Math.PI / 2, pitch: 0.001, zoom: 1, x: 0, y: 0 } : { yaw: board.facing(), pitch: 0.5, zoom: 1, x: 0, y: 0 }); $('viewbtn').setAttribute('aria-label', above ? 'Look from the side' : 'Look from above'); });
$('logo').innerHTML = `<svg viewBox="0 0 ${LOGO.w} ${LOGO.h}" aria-hidden="true"><path fill-rule="evenodd" d="${LOGO.d}"/></svg>`;
$('solo').addEventListener('click', soloSheet);
$('friends').hidden = !FRIENDS; $('friends').addEventListener('click', friendsSheet);
$('rules').addEventListener('click', () => intro.open());
$('resume').addEventListener('click', () => { doc = resumable(); if (doc) render(null); });
function followLink() {
  if (!FRIENDS) return;
  const code = cleanCode(location.hash.slice(1)); if (code.length !== 6 || doc?.room === code) return;
  if (load(code)) enter(code); else askName(`Join table ${code}`, 'Join the game', () => enter(code));
}
addEventListener('hashchange', followLink);

await Promise.all(['300 20px "Josefin Sans"', '400 20px "Josefin Sans"', '400 17px "Nunito Sans"'].map(f => document.fonts.load(f).catch(() => {})));
try {
  const side = createSide($('game'));
  board = createBoard($('board'), { onTap: tapped, onEdge: e => {
    const r = $('board').getBoundingClientRect(), x = $('panel').getBoundingClientRect().left;
    const cut = side(e ? e.map(p => ({ x: p.x + r.left, y: p.y + r.top })) : [{ x, y: 0 }, { x, y: 1 }]);
    $('board').style.setProperty('--clip', `polygon(0 0, ${cut(r.top) - r.left}px 0, ${cut(r.bottom) - r.left}px 100%, 0 100%)`);
    $('game').style.setProperty('--cut', Math.min(cut(0), cut(r.top)) + 'px');
  } }); hero = createBoard($('hero'), { still: true, fixed: true });
  board.setPalette(PALETTES[me.palette] || PALETTES.wood); hero.setPalette(PALETTES[me.palette] || PALETTES.wood);
  intro = createIntro($('intro'), { palette: () => PALETTES[me.palette] || PALETTES.wood, done: play => { save('intro', 1); if (play && !doc) soloSheet(); } });
  show('home'); followLink();
  if (!load('intro') && !doc) intro.open();
} catch (e) {
  console.error(e); sheet('error', '<h2>This browser can\'t draw the board</h2><p>Midtown needs WebGL. Try opening the link in Safari or Chrome.</p>');
}
