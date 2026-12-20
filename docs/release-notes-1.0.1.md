![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.1/banner.png)

# 🍯 Pivo 1.0.1

**Honey in the game menus, a deeper launcher design, and a few careful performance touches.**

Pivo 1.0.1 is a focused update for players who want the honey look everywhere and a cleaner, faster-feeling launcher.

---

## ✨ What's new

### 🎨 Honey in-game overlay
The F10 settings menu, performance HUD and system notices now use Pivo's warm honey palette instead of the stock ember colours:
- near-black plum panels, amber highlights and cream text
- honey-accented switches, sliders, progress bars and selected rows
- new `honey` theme in `larp-overlay`, with a full token fallback so even a stock VODKA 0.8.1 runtime gets the same colours
- Pivo Launcher automatically passes `LARP_OVERLAY_THEME` on launch

### 🖥️ Honey Glass launcher design
A polish pass over the Pivo Launcher shell:
- soft amber radial glows behind the workspace
- glass header with a deeper shadow and brand glow
- pill navigation with a creamy honey gradient for the active tab
- gradient headline, rounded cards with amber hairline borders and subtle inner light
- tactile hover lift on buttons, runner rows and cards
- honey scrollbar and clear amber focus rings for keyboard navigation

### ⚡ Performance-minded launch
- Pivo keeps the VODKA 0.8.1 runtime core untouched for compatibility and feeds it the tuned launcher profile (`PIVOPROF`) and launch options as before.
- The launcher still offers TURBO priority boost, shader warm-up, safe process trimming, memory cleanup and auto-trim — use them from the Tools / profile panels when your setup benefits.
- The new overlay theme is parsed once per process through a cached `OnceLock`, so recolouring the menus adds no per-frame parsing cost.

---

## 📦 Downloads

| Asset | What it is |
| --- | --- |
| [**Pivo-1.0.1-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.1/Pivo-1.0.1-win64.zip) | Ready-to-run Pivo Launcher 1.0.1 with data packs and the honey `P` exe icon. |
| [**Pivo-Source-1.0.1.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.1/Pivo-Source-1.0.1.zip) | Full source tree: VODKA 0.8.1 core + Pivo runtime/overlay changes + Pivo Launcher 1.0.1. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.1/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.1/banner.png) | Project banner (1280×640). |

> Bring your own VODKA 0.8.1 runtime folder and game installation. No game files or VODKA runtime binaries are bundled.

---

## 🚀 Quick start

1. Download and unpack **Pivo-1.0.1-win64.zip**.
2. Launch **Pivo Launcher.exe**.
3. Point it at your VODKA runtime and game folder (`game_scarlett_master.exe`).
4. Pick a runner and profile, press **Play** — and enjoy the honey F10 menu.

---

## ✅ Verification

- `npm run build` — TypeScript check + Vite production bundle ✔
- `npm test` — 8 tests passed ✔
- `npm run check:i18n` — 359 keys, 194 static keys, no duplicates ✔
- `cargo test` — 25 launcher tests passed ✔
- `cargo test -p larp-overlay` — theme parity, contrast and canvas tests passed, including the new `honey` palette ✔
- `cargo clippy -- -D warnings` — clean ✔
- Runtime workspace `cargo check` — clean ✔

> Note: performance claims for the game itself need in-game benchmarking on your hardware; Pivo 1.0.1 does not claim measured FPS gains without a controlled A/B run.

---

## 💛 Credits & License

Community fork of [VODKA](https://github.com/skuza/vodka) 0.8.1 by **skuza** and contributors.  
Fork, in-game honey overlay, Honey Glass launcher design and packaging by **sunsetcomp**.

Licensed under **GPL-3.0-or-later**. Not affiliated with Rockstar Games or Take-Two Interactive.

**Full changelog:** [CHANGELOG.md](https://github.com/sunsetcomp/Pivo/blob/main/CHANGELOG.md)
