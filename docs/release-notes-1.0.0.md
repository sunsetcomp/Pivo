![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.0/banner.png)

# 🍯 Pivo 1.0.0

**A honey-themed fork of VODKA 0.8.1 with a rebuilt desktop launcher for Grand Theft Auto VI recomp setups.**

Pivo keeps the proven VODKA 0.8.1 runtime core untouched for full compatibility with existing saves, shader caches and profiles — and wraps it in a fresh, polished launcher with its own identity and version line.

---

## ✨ Highlights

| | |
| --- | --- |
| 🖥️ **Pivo Launcher 1.0.0** | Rebuilt Tauri 2 desktop app: hero dashboard, runner rail, live status pills and a clean profile flow. |
| 🎛️ **Smart profiles** | FPS limit, VRAM stream budget, upscaler, frame generation, texture detail and extended graphics keys in one place. |
| 🍯 **Honey theme** | Warm amber accents, cream-on-ink tabs and a signature gradient Play button. |
| 🔎 **Runner auto-detection** | Finds VODKA 0.8.1, Larp / CNF-Larp and direct runtimes across Desktop, Downloads, `C:\Games` and drives. |
| 🗂️ **PIVOPROF fallback** | Saves settings to `data\PIVOPROF\settings.ini` even when a runtime has no `settings.ini` yet. |
| 🛡️ **Safe config edits** | Writes a one-time `launcher-config.json.pivo-original` backup before changing an existing config. |
| 🌍 **15 languages** | English, Russian, Ukrainian, German, Spanish and more, with an i18n integrity check. |
| 🧰 **Tools built in** | Presets, save import, tweaks with rollback, overlays, diagnostics, logs and DLSS / stream helpers. |

### What makes Pivo different from VODKA

- **Own versioning:** Pivo 1.0.0 is its own project, built on the VODKA **0.8.1** upstream base.
- **New launcher UX:** Pivo Launcher replaces the stock launcher front-end with a focused dashboard and a full English-first interface.
- **Pivo-first runner sorting:** Pivo runtime folders are prioritised in the runner list.
- **Upstream transparency:** the launcher reports upstream version, license and profile location via `pivo_upstream_info`.
- **Original branding:** custom Pivo wordmark, avatar, favicon, banner, honey accent layer and a honey `P` application icon embedded in the exe.

---

## 📦 Downloads

| Asset | What it is |
| --- | --- |
| [**Pivo-1.0.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.0/Pivo-1.0.0-win64.zip) | Ready-to-run Pivo Launcher 1.0.0 with language packs, presets, save bundle and example plugin. |
| [**Pivo-Source-1.0.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.0/Pivo-Source-1.0.0.zip) | Full source tree: VODKA 0.8.1 core + Pivo Launcher 1.0.0 + docs. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.0.0/banner.png) | Project banner (1280×640). |

> **Note:** game files and VODKA runtime binaries are not included. Bring your own VODKA 0.8.1 runtime installation.

---

## 🚀 Quick start

1. Download and unpack **Pivo-1.0.0-win64.zip**.
2. Launch **Pivo Launcher.exe**.
3. Use **Add Port / Build** to point Pivo at your VODKA runtime folder and the game folder (`game_scarlett_master.exe`).
4. Pick a runner and profile, then press **Play**.

Pivo reads the usual VODKA runtime locations:
- `launcher-config.json` in the runtime folder or `%APPDATA%\app.skuza.vodka\`
- `<dataDir>\7952987A\settings.ini`
- `options.ini` in legacy Larp / CNF-Larp folders
- `data\PIVOPROF\settings.ini` as the Pivo profile fallback

---

## ✅ Verification

- `npm run build` — TypeScript check + Vite production bundle ✔
- `npm test` — 8 tests passed ✔
- `npm run check:i18n` — 359 keys, 194 static keys, no duplicates ✔
- `cargo test` — 25 tests passed ✔
- `cargo clippy -- -D warnings` — clean ✔
- `cargo build --release` — `pivo-launcher.exe` built ✔

---

## 💛 Credits & License

Pivo is a community fork of [VODKA](https://github.com/skuza/vodka) by **skuza** and contributors.  
Fork, launcher redesign, honey theme and packaging by **sunsetcomp**.

Licensed under **GPL-3.0-or-later**. Not affiliated with Rockstar Games or Take-Two Interactive.

**Full changelog:** [CHANGELOG.md](https://github.com/sunsetcomp/Pivo/blob/main/CHANGELOG.md)