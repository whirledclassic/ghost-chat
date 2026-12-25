# Ghost Chat

**End-to-end encrypted. Nothing stored. No dependencies.**

The server only ever sees encrypted blobs. It never receives the secret key and never sees plaintext. Rooms exist only in RAM and vanish when the last person leaves.

## Run it yourself (recommended – no company hosts your process)

### 1. Start the server

```bash
git clone https://github.com/whirledclassic/ghost-chat
cd ghost-chat
node server.js
```

It listens on port 3000.

### 2. Give it a public URL (no open ports, free)

Use **Cloudflare Tunnel** (open-source client, free):

```bash
# Install once (macOS / Linux / Windows)
# https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/

# Quick temporary public URL (no account needed for quick tunnels)
cloudflared tunnel --url http://localhost:3000
```

It prints a public `https://....trycloudflare.com` link. Share that link + the secret key.

For a permanent named tunnel you can set one up free with a Cloudflare account (still runs on *your* machine).

Alternative free tunnels: `npx localtunnel --port 3000` or ngrok.

### Why this is safer than hosted services

- The Node process runs on **your** computer.
- The tunnel only proxies traffic; the encryption keys and plaintext never leave the browsers.
- Even if someone inspected the tunnel or the memory of the process, they only see ciphertext + random room IDs.

## How the encryption works

1. You generate or paste a 32-byte secret key (base64).
2. Browser derives:
   - Room ID (via HKDF)
   - AES-256-GCM key (via HKDF)
3. Every message is encrypted *before* it leaves the browser.
4. Server just relays the `{iv, data}` blobs to the other people in the same room.
5. Messages auto-delete from the screen after 30 seconds (hold to read).
6. Leaving the tab instantly blacks out and wipes the chat.

The server has **zero knowledge** of the content.

## Local only (no public URL)

Just open `http://localhost:3000` on devices on the same network (or use the same browser profiles).

## License

MIT
