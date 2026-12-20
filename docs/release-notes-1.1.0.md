![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.0/banner.png)

# 🍯 Pivo 1.1.0

**Your game menus, your colours. One-click optimization. A proper welcome screen.**

Pivo 1.1.0 adds the quality-of-life features players asked for most — all in English, with the same honey identity.

---

## ✨ What's new

### 🎨 Pick your in-game menu theme
A new **In-game menus** section in the launcher lets you choose the palette used by the F10 settings menu, performance HUD and notifications:
- **Honey** (default) — warm amber on near-black plum
- **Ember**, **Vice**, **Ocean**, **Leonida**, **Obsidian**, **Zinc** — the classic VODKA palettes
- The pick is saved to `ui.json` (`overlay_theme`) and passed on every launch via `LARP_OVERLAY_THEME`, including shader warm-up
- Honey still sends full colour tokens as a fallback, so even a stock VODKA 0.8.1 runtime shows the same colours

### ⚡ Auto-Optimize profile
One click on **✨ Auto-optimize** picks a preset based on the detected GPU and VRAM:
- 15+ GB / high-end RTX 40–50 or RX 7900 → **Quality**
- 10+ GB → **Balance**
- 8 GB and below → **Speed**
- Also turns **RT off** and **VSync off** for steadier frame times and lower input latency

### 🆕 What's New screen
After each update Pivo greets you with a compact **What's New** window listing the release highlights. You can reopen it any time from the **What's new in 1.1.0** button in the side panel — it won't show automatically again until the next version.

---

## 📦 Downloads

| Asset | What it is |
| --- | --- |
| [**Pivo-1.1.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.0/Pivo-1.1.0-win64.zip) | Ready-to-run Pivo Launcher 1.1.0 with data packs and honey `P` icon. |
| [**Pivo-Source-1.1.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.0/Pivo-Source-1.1.0.zip) | Full source tree: VODKA 0.8.1 core + Pivo runtime/overlay changes + Pivo Launcher 1.1.0. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.0/banner.png) | Project banner (1280×640). |

> Bring your own VODKA 0.8.1 runtime folder and game installation. No game files or VODKA runtime binaries are bundled.

---

## 🚀 Quick start

1. Download and unpack **Pivo-1.1.0-win64.zip**.
2. Launch **Pivo Launcher.exe**.
3. Point it at your VODKA runtime and game folder (`game_scarlett_master.exe`).
4. Pick a profile or hit **Auto-optimize**, choose your in-game menu theme, press **Play**.

---

## ✅ Verification

- `npm run build` — TypeScript check + Vite production bundle ✔
- `npm test` — 8 tests passed ✔
- `npm run check:i18n` — 359 keys, 194 static keys, no duplicates ✔
- `cargo test` — launcher tests passed, including overlay theme spec ✔
- `cargo clippy -- -D warnings` — clean ✔
- `cargo test -p larp-overlay` — 46 tests passed ✔
- `cargo check -p larp-gpu` — clean ✔

> Performance results of Auto-Optimize depend on your hardware and game scene; test a few spots and adjust if needed.

---

## 💛 Credits & License

Community fork of [VODKA](https://github.com/skuza/vodka) 0.8.1 by **skuza** and contributors.  
Fork, in-game honey overlay, Honey Glass design and packaging by **sunsetcomp**.

Licensed under **GPL-3.0-or-later**. Not affiliated with Rockstar Games or Take-Two Interactive.

**Full changelog:** [CHANGELOG.md](https://github.com/sunsetcomp/Pivo/blob/main/CHANGELOG.md)
