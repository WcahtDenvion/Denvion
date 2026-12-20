# WCAHT Wallet — Desktop (Windows & macOS)

A standalone desktop build of the WCAHT / Denvion wallet. It reuses the exact
wallet UI + engine from the browser extension and connects to the chain over
HTTPS via `https://dashboard.denvion.com/node` (the dashboard reverse-proxy that
forwards to the freshest validator, so one node being down ≠ wallet offline).

No browser, no extension install — it's a normal desktop app.

---

## What's in this folder

```
wcaht-wallet-desktop/
├── main.js            Electron main process (creates the window)
├── package.json       app metadata + electron-builder config
├── renderer/          the wallet itself
│   ├── index.html     UI shell (loads shim → libs → engine → UI)
│   ├── chrome-shim.js maps chrome.* APIs onto browser APIs (see below)
│   ├── engine.js      wallet engine (vault, keys, signing, tx, balances)
│   ├── popup.js       UI logic
│   ├── ticker.js      price ticker
│   ├── popup.css      styles
│   ├── lib/           nacl, ethers, wcaht-evm, qrcode
│   ├── icons/         app icons
│   └── assets/        lock-screen hero video
├── build/             icon.ico / icon.icns / icon.png used by the installer
└── dist/              build output (installers) — created by the build step
```

**How it works:** the extension's background service-worker is the wallet engine.
`chrome-shim.js` provides a tiny `chrome.*` layer (in-process message bus,
`chrome.storage.local` backed by `localStorage`, `chrome.alarms` via
`setInterval`, toolbar-badge no-ops) so the engine and UI run unmodified in a
plain Electron window. The encrypted vault persists in the app's local storage.

---

## Run it (any OS, for development)

```bash
npm install
npm start
```

## Releases (automated — no Mac required)

Pushing this repo to GitHub gives you one-click builds for **both** Windows and
macOS via GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)):

1. **Actions → "Build & Release" → Run workflow** — or push a `v*` tag:
   `git tag v1.0.0 && git push origin v1.0.0`.
2. A Windows runner builds `WCAHT-Wallet-Setup-<version>.exe` and a macOS runner
   builds `WCAHT-Wallet-<version>.dmg`; both are uploaded to a **draft** GitHub
   Release (tag `v<version>`, taken from `package.json`).
3. **Releases → publish the draft.** The download URLs then go live, e.g.
   `https://github.com/WcahtDenvion/Denvion/releases/download/v1.0.0/WCAHT-Wallet-Setup-1.0.0.exe`

Bump `version` in `package.json` for each new release. If the upload step fails
with `403`, set **Settings → Actions → General → Workflow permissions** to
**Read and write** and re-run.

## Build installers locally (optional)

> A single `.exe` cannot run on both operating systems — each OS produces its own
> installer. **A local macOS build must be produced on a Mac** (Apple's
> app-bundling and code-signing only run on macOS); it cannot be cross-built from
> Windows. Use the automated CI above to avoid needing a Mac at all.

### Windows (run on Windows) → `.exe`
```bash
npm install
npm run dist:win
```
Produces in `dist/`:
- `WCAHT-Wallet-Setup-1.0.0.exe` — installer (Start-menu + desktop shortcut)
- `WCAHT-Wallet-1.0.0-portable.exe` — portable, no install, double-click to run

### macOS (run on a Mac) → `.dmg`
```bash
npm install
npm run dist:mac
```
Produces `dist/WCAHT-Wallet-1.0.0.dmg` (Intel + Apple-Silicon). Because it isn't
Apple-code-signed, first launch is **right-click → Open** (Gatekeeper), or
`xcodebuild`/`codesign` with your Apple Developer ID to sign it.

### Linux (optional) → AppImage
```bash
npm run dist:linux
```

---

## Notes / limitations

- **Google-account unlock is disabled** in the desktop build (it needs the
  browser-extension identity flow). Password and PIN unlock work normally.
- `webSecurity` is relaxed in `main.js` so the wallet's HTTPS calls work from the
  local origin. Only our own bundled, trusted code runs in the window — no remote
  pages are ever loaded. To harden further, route RPC calls through the main
  process over IPC instead.
- To point the wallet at a different RPC, change `DEFAULT_NETWORK.rpcUrl` in
  `renderer/engine.js` (or use the in-app custom-network setting).
- The app icon was upscaled from the 128px extension icon; drop a crisp
  1024×1024 `build/icon.png` (and `icon.ico` / `icon.icns`) to replace it.
