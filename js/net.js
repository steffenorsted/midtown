// Playing together. There is no game server: the whole table is one document that every phone keeps a copy of.
// Copies travel through two free public message brokers (MQTT), encrypted with a key made from the room code.
// The brokers also hold on to the latest copy, so a phone that was asleep or reloaded catches up at once.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', SALT = 'midtown-table-v1';
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? new URLSearchParams(location.search).get('relay') : null;   // tests only
const BROKERS = local ? local.split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export const newCode = () => [...crypto.getRandomValues(new Uint32Array(6))].map(x => LETTERS[x % LETTERS.length]).join('');
export const cleanCode = t => String(t || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
export const newer = (a, b) => !b || a.rev > b.rev || (a.rev === b.rev && a.by < b.by);   // same answer on every phone

async function secrets(code) {
  const enc = new TextEncoder(), raw = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: 200000 }, raw, 384));
  return {
    key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    topic: 'midtown1/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join(''),
  };
}

// on: { doc(d), seen(id), status(online) }.  getDoc returns this phone's latest copy.
export async function openRoom(code, myId, getDoc, on) {
  const { key, topic } = await secrets(code), live = topic + '/live';
  let closed = false; const up = new Set();
  const seal = async o => {
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(o))));
    const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12); return out;
  };
  const open = async d => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, key, d.slice(12))));

  const lines = BROKERS.map(url => {
    const c = mqtt.connect(url, { reconnectPeriod: 2500, connectTimeout: 9000, keepalive: 25, queueQoSZero: false, timerVariant: 'native' });
    c.on('connect', () => c.subscribe({ [topic]: { qos: 1 }, [live]: { qos: 0 } }, err => {
      if (err || closed) return;
      up.add(c); on.status(true); say('hello');
      // The broker sends its copy first. Only then is ours worth sending, and only if it is the newer one.
      setTimeout(() => { const d = getDoc(); if (d && (!c.has || newer(d, c.has))) put(c, d); }, 1200);
    }));
    c.on('close', () => { up.delete(c); if (!closed) on.status(up.size > 0); });
    c.on('error', () => {});                                    // 'close' follows and it tries again by itself
    c.on('message', async (t, data) => {
      try {
        if (!data.length) return;
        const m = await open(data); if (closed) return;
        if (t === topic) {
          if (!c.has || newer(m, c.has)) c.has = { rev: m.rev, by: m.by };
          const mine = getDoc();
          if (!mine || newer(m, mine)) on.doc(m); else if (newer(mine, m)) put(c, mine);
        } else {
          if (m.id !== myId) on.seen(m.id);
          if (m.t === 'hello' && m.id !== myId) { const d = getDoc(); if (d) put(c, d); }
        }
      } catch { /* not for us */ }
    });
    return c;
  });
  async function put(c, d) {
    const data = await seal(d), now = getDoc();
    if (c.connected && !closed && now && now.rev === d.rev && now.by === d.by) c.publish(topic, data, { qos: 1, retain: true });
  }
  async function say(t) { const data = await seal({ t, id: myId }); for (const c of lines) if (c.connected) c.publish(live, data); }
  const beat = setInterval(() => say('here'), 7000);
  const wake = () => { if (document.visibilityState === 'visible') { for (const c of lines) if (!c.connected) c.reconnect(); say('hello'); } };
  document.addEventListener('visibilitychange', wake);
  return {
    send(d) { for (const c of lines) put(c, d); },
    close(forget) {
      for (const c of lines) { if (forget && c.connected) c.publish(topic, '', { qos: 1, retain: true }); c.end(!forget); }
      closed = true; clearInterval(beat); document.removeEventListener('visibilitychange', wake);
    },
  };
}
