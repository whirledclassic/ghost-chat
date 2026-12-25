# Ghost Chat

End-to-end encrypted, nothing stored, no dependencies.

Messages are AES-GCM encrypted in the browser. The server only relays ciphertext and never sees the key or plaintext. Rooms live only in memory. Messages disappear from the screen after 30 seconds (hold-to-read).

## Quick start (local)

```bash
node server.js
```

Open http://localhost:3000

1. Click **Make new key** (or paste a shared key)
2. Share the key in person / out-of-band
3. Join with the same key on another device/browser

## Deploy as a real site (free)

Any Node host works. Easiest free options:

### Render (recommended)
1. Go to [render.com](https://render.com) → New → Web Service
2. Connect the GitHub repo `whirledclassic/ghost-chat`
3. Runtime: Node
4. Build command: leave empty (or `echo ready`)
5. Start command: `node server.js`
6. Deploy

You get a public URL like `https://ghost-chat-xxxx.onrender.com`

### Railway / Fly.io / others
Same idea: point at this repo, start command `node server.js`, set `PORT` if required.

## How it works

- Key stays in the browser only
- Room ID + AES key derived via HKDF from the secret
- Server-Sent Events for live delivery
- Replay protection + 2-minute message window
- Auto black-out + wipe on tab hide / blur
- Max 20 people per room, 100 rooms total (in-memory)

## License

MIT
