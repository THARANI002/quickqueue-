# QuickQueue

A smart digital token system that makes waiting fairer, shorter and calmer. This is a complete, frontend-only prototype built with plain **HTML, CSS and JavaScript**, designed in an Apple-inspired style (SF type stack, translucent bars, inset grouped lists, iOS switches, sheets, automatic light/dark mode).

No build step. No backend. Open `index.html` or host it on GitHub Pages.

## Features

- **Digital tokens** with service, name, group size and priority (Normal, VIP, Emergency)
- **Smart ETA ("AI-lite")** that blends your default service time with a learned moving average of real service times and weights larger groups
- **Wallet-style ticket** with a live progress ring, estimated call time and a tamper-checked **QR code** (download as PNG)
- **Silent mode** (vibration and screen flash), **voice announcements**, near-turn alerts and optional browser notifications
- **Live queue board** with now-serving timer, queue-clear estimate and recent history
- **Staff console**: call next, call again, finish, no-show, walk-ins, demo guests and queue reset, plus a **waiting list** to call any token or remove one, and an **N** keyboard shortcut to call the next token
- **QR / token validation** by number, pasted QR data or camera scan (where `BarcodeDetector` is supported). Tampered codes are rejected
- **Gamified waiting**: a 5-question quiz earns coins that can skip one spot (never past VIP or Emergency tokens)
- **Fairness log**, eco impact (paper slips saved) and stats
- **Data tools**: export, import (also reads the old v1 export), copy queue, erase all
- **Multi-tab sync** on the same device, so you can open the Join tab and the Staff tab side by side
- **Installable**: add to Home Screen on iPhone/Android for a full-screen, app-like experience (web manifest included)
- Accessible: keyboard friendly, ARIA labels, focus rings, reduced-motion support

## Run it

Open `index.html` in a modern browser, or serve the folder:

```bash
python -m http.server 8000    # then visit http://localhost:8000
```

### Deploy on GitHub Pages

1. Repo **Settings → Pages**
2. Source: **Deploy from a branch**, branch `main`, folder `/ (root)`
3. Your prototype will be live at `https://<your-username>.github.io/<repo-name>/`

## Try the demo flow

1. **Staff** tab → *Add demo guests*
2. **Join** tab → get your own token
3. **Staff** tab → *Call next* until it is your turn and watch the alerts fire
4. **Rewards** tab → finish a quiz round, then redeem coins to skip one place

## Project structure

```
quickqueue/
├── index.html            # App shell
├── css/style.css         # Design system (light/dark, components)
├── js/app.js             # State, queue logic, alerts, views, events
├── manifest.webmanifest  # Home Screen install metadata
├── js/vendor/qrcode.js   # qrcode 1.5.1 (MIT), bundled so it works offline
└── assets/favicon.svg
```

## How the smart ETA works

- Each visit of 1 minute or longer updates a moving average: `avg = 0.7 × avg + 0.3 × duration`
- The ETA uses `default × (1 − k) + learned × k`, where `k` grows to 1 after 5 samples
- A group of `n` people counts as `1 + 0.4 × (n − 1)` slots
- The person currently being served counts only their remaining time

## Priority and fairness rules

- Emergency tokens go ahead of VIP and Normal, VIP ahead of Normal, and first-come-first-served within each level
- Coin skips can never jump ahead of a higher priority token
- Every action is written to the fairness log

## Storage

All data is kept in this browser under `localStorage` key `quickqueue_v2`. Nothing is sent to a server, and tabs on the same browser synchronize automatically. This makes the project ready to run as a complete local demo, but it does not provide accounts, shared queues across devices, or server-side QR security. Those production features require a backend and server-side authorization; the browser-only QR check is for demo validation, not a security boundary.

## Credits

Prototype by Edgers. QR generation by [qrcode](https://github.com/soldair/node-qrcode) (MIT).
