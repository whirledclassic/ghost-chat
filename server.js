// Ghost chat: end-to-end encrypted, nothing stored, no dependencies.
// Run:  node server.js
const http = require('http');
const rooms = new Map(); // room id -> open connections (memory only)

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Notes</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#10161f;color:#e8eef5;font:16px system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
header,form,#join{display:flex;gap:8px;padding:10px;flex-wrap:wrap}
input,button{font:inherit;padding:12px;border-radius:6px;border:1px solid #3a4a60;background:#1a2432;color:inherit}
input{flex:1;min-width:0;-webkit-user-select:text;user-select:text}
button{background:#9fd8cb;color:#10161f;border:0}
#wipe{background:#ffb4a2}
#status{flex:1;align-self:center}
#log{flex:1;overflow:auto;padding:10px}
.msg{border:1px dashed #3a4a60;border-radius:6px;padding:12px;margin-bottom:8px;overflow-wrap:anywhere;touch-action:none}
#cover{position:fixed;inset:0;background:#10161f;display:none}
[hidden]{display:none!important}@media print{body{display:none}}
</style></head><body>
<div id="join"><input id="name" placeholder="Nickname" maxlength="20" autocomplete="off">
<input id="key" type="password" placeholder="Paste secret key" autocomplete="off">
<button id="make">Make new key</button><button id="go">Join chat</button></div>
<header hidden><span id="status">Connecting</span><button id="copy">Copy key</button><button id="wipe">Wipe all</button></header>
<div id="log"></div>
<form hidden><input id="text" placeholder="Message" maxlength="1000" autocomplete="off" autocorrect="off" spellcheck="false"><button>Send</button></form>
<div id="cover"></div><script src="/app.js"></script></body></html>`;

// Everything below runs in the browser. The server never sees the key.
function client() {
  const $ = s => document.querySelector(s);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const seen = new Set();
  let aes, room, secret, nick, source;

  $('#make').onclick = () => {
    $('#key').value = b64(crypto.getRandomValues(new Uint8Array(32)));
    navigator.clipboard.writeText($('#key').value)
      .then(() => alert('Key copied. Share it in person.'))
      .catch(() => { $('#key').type = 'text'; });
  };

  $('#go').onclick = async () => {
    secret = $('#key').value.trim();
    let raw;
    try { raw = unb64(secret); } catch (e) {}
    if (!raw || raw.length !== 32) return alert('That key is not valid. Make or paste a full key.');
    nick = $('#name').value.trim() || 'anon';
    const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits', 'deriveKey']);
    const params = info => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('ghost-v1'), info: enc.encode(info) });
    room = b64(await crypto.subtle.deriveBits(params('room'), base, 128));
    aes = await crypto.subtle.deriveKey(params('message'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    $('#key').value = '';
    $('#join').hidden = true;
    $('header').hidden = $('form').hidden = false;
    source = new EventSource('/listen?room=' + encodeURIComponent(room));
    source.addEventListener('count', e => { $('#status').textContent = e.data + ' here now'; });
    source.onerror = () => { $('#status').textContent = 'Reconnecting'; };
    source.onmessage = async e => {
      try {
        const box = JSON.parse(e.data);
        const m = JSON.parse(dec.decode(await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: unb64(box.iv), additionalData: enc.encode(room) }, aes, unb64(box.data))));
        if (seen.has(m.id) || Math.abs(Date.now() - m.at) > 120000) return; // blocks replays
        seen.add(m.id);
        if (m.wipe) $('#log').textContent = ''; else show(m);
      } catch (err) {} // wrong key or tampered: ignore
    };
  };

  async function send(body) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = enc.encode(JSON.stringify({ ...body, id: b64(crypto.getRandomValues(new Uint8Array(12))), at: Date.now() }));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(room) }, aes, plain);
    const res = await fetch('/send?room=' + encodeURIComponent(room), { method: 'POST', body: JSON.stringify({ iv: b64(iv), data: b64(data) }) });
    if (!res.ok) alert('Not sent. Try again.');
  }

  // Text is only on screen while held, and is destroyed after 30 seconds.
  function show(m) {
    const el = document.createElement('div');
    const hidden = String(m.from) + ': hold to read';
    el.className = 'msg';
    el.textContent = hidden;
    el.onpointerdown = () => { el.textContent = String(m.from) + ': ' + String(m.text); };
    el.onpointerup = el.onpointercancel = el.onpointerleave = () => { el.textContent = hidden; };
    $('#log').append(el);
    $('#log').scrollTop = $('#log').scrollHeight;
    setTimeout(() => { el.remove(); m.text = ''; }, 30000);
  }

  $('form').onsubmit = e => {
    e.preventDefault();
    const text = $('#text').value;
    $('#text').value = '';
    if (text) send({ from: nick, text });
  };
  $('#wipe').onclick = () => { $('#log').textContent = ''; send({ wipe: true }); };
  $('#copy').onclick = () => navigator.clipboard.writeText(secret);

  // Black out and erase when you leave the app.
  const hide = () => { $('#cover').style.display = 'block'; $('#log').textContent = ''; $('#text').value = ''; };
  const back = () => { $('#cover').style.display = 'none'; };
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : back());
  addEventListener('blur', hide);
  addEventListener('focus', back);
  document.addEventListener('contextmenu', e => e.preventDefault());
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const room = url.searchParams.get('room') || '';
  const head = type => ({
    'Content-Type': type, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"
  });
  const reply = (code, type, body) => { res.writeHead(code, head(type)); res.end(body); };

  if (url.pathname === '/') return reply(200, 'text/html; charset=utf-8', PAGE);
  if (url.pathname === '/app.js') return reply(200, 'text/javascript', '(' + client + ')()');
  if (!room || room.length > 40) return reply(404, 'text/plain', '');

  if (url.pathname === '/listen') {
    const set = rooms.get(room) || new Set();
    if (set.size >= 20 || (!rooms.has(room) && rooms.size >= 100)) return reply(429, 'text/plain', '');
    rooms.set(room, set.add(res));
    res.writeHead(200, { ...head('text/event-stream'), 'X-Accel-Buffering': 'no' });
    const count = () => set.forEach(r => r.write('event: count\ndata: ' + set.size + '\n\n'));
    count();
    const ping = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => {
      clearInterval(ping);
      set.delete(res);
      if (set.size) count(); else rooms.delete(room);
    });
    return;
  }

  if (url.pathname === '/send' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 12000) req.destroy(); });
    req.on('end', () => {
      try {
        const { iv, data } = JSON.parse(body);
        const line = 'data: ' + JSON.stringify({ iv: String(iv), data: String(data) }) + '\n\n';
        (rooms.get(room) || []).forEach(r => r.write(line)); // relayed, never saved
        reply(204, 'text/plain', '');
      } catch (e) { reply(400, 'text/plain', ''); }
    });
    return;
  }
  reply(404, 'text/plain', '');
}).listen(process.env.PORT || 3000);
