![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.2/banner.png)

# 🍯 Pivo 1.1.2 — Launcher startup fix + standalone runtime

**Pivo Launcher now opens correctly and Pivo launches the game itself.**

---

## 🛠️ Launcher startup fix

The 1.1.1 launcher archive was built with plain `cargo build --release`. That compiles Tauri without the embedded frontend, so WebView2 tried to load the Vite dev server at `http://127.0.0.1:1430`. No dev server was running, the window stayed hidden behind `visible: false`, and the process sat in the background forever.

**Fix**
- Launcher is built through `npm run tauri build` (Tauri CLI), which embeds the compiled frontend and serves it via the Tauri custom protocol.
- Verified on a clean folder: the **Pivo** window opens, responds, creates `data/game-dir.txt` and `data/ui.json`, and shows the dashboard normally.
- README and build docs updated so future releases always use `npm run tauri build`.
- Includes all runtime tuning from 1.1.1: default +0.5 LOD bias under VRAM pressure, wider texture reserve, Honey overlay default and the PGO build script.

## 🎮 Pivo runs the game itself

Pivo is a standalone GTA VI recomp runtime, not a front-end for another launcher:
- runtime binary renamed to **`pivo.exe`** (`apps/larp` → `pivo`);
- Pivo Launcher detects `pivo.exe` (and upstream `vodka.exe` folders) and starts the game directly with `run <game_scarlett_master.exe> --execute --console series-s|series-x --stream-budget N -- -skipToIIS`;
- sets `LARP_GAME_DIR`, `LARP_CACHE_DIR`, `LARP_DATA_DIR`, `LARP_SHADER_REPLACE`, D3D12/upscaler paths and the honey overlay theme;
- no second `vodka-launcher.exe` window in the middle; legacy launcher-only folders remain supported as fallback.

## 🌐 Site redesign

The live monitor now presents Pivo as the game runtime, takes its version from the latest Pivo release (1.1.2), hides old `0.x` / `larp` telemetry rows and has cleaner spacing and copy.

---

## 📦 Downloads

| Asset | What it is |
| --- | --- |
| [**Pivo-1.1.2-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.2/Pivo-1.1.2-win64.zip) | **Working** ready-to-run Pivo Launcher 1.1.2 with data packs and honey `P` icon. |
| [**Pivo-Source-1.1.2.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.2/Pivo-Source-1.1.2.zip) | Full runtime + launcher source. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.2/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.2/banner.png) | Project banner (1280×640). |

> Delete the old broken `Pivo-1.1.1-win64` folder before unpacking 1.1.2. No game files or VODKA runtime binaries are bundled — build `pivo.exe` from the source archive or put `Pivo Launcher.exe` beside your Pivo runtime.

---

## ✅ Verification

- Clean-folder launch: process **Pivo Launcher**, window title **Pivo**, responding ✔
- `cargo check -p larp` — runtime builds with the `pivo.exe` binary ✔
- `data/ui.json` and `data/game-dir.txt` written ✔
- `npm run tauri build` — embedded frontend bundle ✔
- Launcher: `npm test` (8), `check:i18n`, `cargo test` (26), `cargo clippy -- -D warnings` ✔
- Runtime: `cargo test -p larp-overlay` (46), `cargo test -p larp-gpu mip_bias::tests` (10), `cardmem::tests` (29) ✔

---

## 💛 Credits & License

Community fork of [VODKA](https://github.com/skuza/vodka) 0.8.1 by **skuza** and contributors.  
Fork, Honey overlay, Honey Glass design and packaging by **sunsetcomp**.

Licensed under **GPL-3.0-or-later**. Not affiliated with Rockstar Games or Take-Two Interactive.

**Full changelog:** [CHANGELOG.md](https://github.com/sunsetcomp/Pivo/blob/main/CHANGELOG.md)
