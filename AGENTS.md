# AGENTS.md — Desk Glance PWA (LG Phoenix 4)

## Project Purpose
A single-purpose, high-contrast, glanceable Progressive Web App (PWA) built specifically for a repurposed **LG Phoenix 4** (Android 8.1.0, Chrome 101, 5.0" 1280×720 IPS LCD, 2 GB RAM) used as a pickup-and-check / landscape desk reminder display for credit card statement alerts, payment due dates, doctor appointments, and quick to-dos.

## Hardware & Browser Constraints
- **Target Device:** LG Phoenix 4 (`360×640` CSS px portrait, `640×360` CSS px landscape, 2.0 devicePixelRatio).
- **Browser Engine:** Chrome 101 (supports modern ES2022 JS `?.`, `??`, `async/await`, CSS Grid, Flexbox `gap`, Service Workers, and standalone Web App Manifest).
- **Performance Budget (2 GB RAM / Snapdragon 425):**
  - Zero external JS frameworks, icon fonts, or heavy animation libraries.
  - Inline crisp SVG icons and keep total app shell size under 50 KB.
  - Avoid continuous `requestAnimationFrame` loops; update the clock on a clean 1-second or 15-second `setInterval` and pause timers when `document.hidden` is true.
- **Display Tuning (5.0" IPS LCD):**
  - Use deep slate/charcoal surfaces (`#11141A` background, `#1A1F29` cards) rather than pure `#000000` for optimal IPS LCD contrast and readability.
  - No burn-in pixel shifting needed (IPS LCD panel).
- **Security & Privacy:** Never store account numbers, balances, passwords, or PII in `tasks.json`, `localStorage`, or URL parameters. Use short, non-sensitive reminder titles only.

## Directory Layout
- `index.html` — Main PWA entry point with viewport meta, theme color `#11141A`, and manifest link.
- `manifest.json` — Standalone display mode (`"display": "standalone"`), `"orientation": "any"`, and local SVG/PNG icons.
- `sw.js` — Cache-first app shell + network-first `data/tasks.json` service worker for offline resilience.
- `css/styles.css` — Responsive portrait (`360×640`) and landscape (`640×360`) IPS-tuned dark-mode styles.
- `js/app.js` — Data loader, urgency tier calculator, local completion toggles (`localStorage`), and visibility-aware clock/date header.
- `data/tasks.json` — Local V1 data source with schema ready for V2 Google Calendar / Apps Script JSON swap.

## Workflow & Verification Rules
1. Enter **Plan mode** (`Shift+Tab`) before creating or modifying files; test responsive layout specifically at **360×640** and **640×360** in DevTools device emulation.
2. Keep `data/tasks.json` decoupled behind a single `DATA_URL` constant in `js/app.js` so V2 can switch to a Google Calendar JSON endpoint by changing one line.
3. Verify offline behavior: toggling a task's "done" state must persist in `localStorage` across reloads and survive Wi-Fi drops.
4. **Auto-commit & push verified changes:** After every successful, verified code change, automatically stage, commit with a concise message, and push to `origin main` so GitHub Pages updates immediately for testing on the LG Phoenix 4.