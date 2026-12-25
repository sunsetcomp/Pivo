<div align="center">

# 🍯 Pivo

**A reworked and optimized fork of [VODKA](https://github.com/skuza/vodka) — a Grand Theft Auto VI recompilation runtime and desktop front-end for Windows.**

[![Latest release](https://img.shields.io/github/v/release/sunsetcomp/Pivo?style=for-the-badge&label=latest&color=f2b02a&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/releases/latest)
[![Downloads](https://img.shields.io/endpoint?url=https://sunsetcomp.github.io/Pivo/badges/downloads.json&style=for-the-badge)](https://github.com/sunsetcomp/Pivo/releases)
[![Release count](https://img.shields.io/endpoint?url=https://sunsetcomp.github.io/Pivo/badges/releases.json&style=for-the-badge)](https://github.com/sunsetcomp/Pivo/releases)
[![Launcher downloads](https://img.shields.io/endpoint?url=https://sunsetcomp.github.io/Pivo/badges/archives.json&style=for-the-badge)](https://github.com/sunsetcomp/Pivo/releases)

[![Stars](https://img.shields.io/github/stars/sunsetcomp/Pivo?style=for-the-badge&color=f2b02a&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/stargazers)
[![Forks](https://img.shields.io/github/forks/sunsetcomp/Pivo?style=for-the-badge&color=f2b02a&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/forks)
[![License](https://img.shields.io/github/license/sunsetcomp/Pivo?style=for-the-badge&color=f2b02a&labelColor=1a1206)](LICENSE)
[![Discussions](https://img.shields.io/badge/discussions-join-f2b02a?style=for-the-badge&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/discussions)
[![Fluxer](https://img.shields.io/badge/Fluxer-community-5b4dee?style=for-the-badge&labelColor=1a1206)](https://fluxer.gg/lwgea7Sl)

</div>

![Pivo banner](docs/banner.png)

<div align="center">

![Pivo live statistics](https://sunsetcomp.github.io/Pivo/badges/overview.svg)

<sub>Counters are built from public GitHub release assets and repository data and auto-updated by GitHub Actions.</sub>

</div>

> **Pivo** keeps the proven VODKA base and rebuilds it with Pivo runtime tuning, direct game launch through `pivo.exe`, a honey in-game overlay and a rebuilt desktop launcher.
> Independent fork of VODKA by **skuza** · Fork, runtime and launcher changes by **sunsetcomp** · **GPL-3.0-or-later**.

<div align="center">

⭐ **If Pivo helps you, please [give it a star on GitHub](https://github.com/sunsetcomp/Pivo/stargazers) — it really helps the project grow.**

</div>

<div align="center">

[🌐 Live statistics](https://sunsetcomp.github.io/Pivo/) · [⬇ Releases](https://github.com/sunsetcomp/Pivo/releases) · [💬 Discussions](https://github.com/sunsetcomp/Pivo/discussions) · [💜 Fluxer](https://fluxer.gg/lwgea7Sl)

</div>

---

## 📦 Download

| ⬇️ Pivo Launcher | 🧱 Source code | ✅ Checksums |
| :---: | :---: | :---: |
| [![Download Pivo 1.7.7](https://img.shields.io/badge/⬇_Pivo--1.7.7-win64-f2b02a?style=for-the-badge&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/releases/latest) | [![Source 1.7.7](https://img.shields.io/badge/⬇_Source--1.7.7-f2b02a?style=for-the-badge&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/releases/latest) | [![SHA256SUMS](https://img.shields.io/badge/SHA256SUMS-f2b02a?style=for-the-badge&labelColor=1a1206)](https://github.com/sunsetcomp/Pivo/releases/latest) |

> No game files or prebuilt runtime binaries are bundled. GPL-3.0-or-later.

---

## What's new in 1.7.7

- **Faster GPU pipeline startup:** on a warm start, listed pipelines whose manifest blob is already on disk are skipped before queueing when preload is not allowed — no more tens of thousands of no-op jobs.
- **Pipeline worker pool fixed:** steady workers are sized by CPU and installed RAM and now sleep during bulk building, then join gameplay up to the in-world cap (previously a busy PC could be left with only the startup-burst count, e.g. 2 workers). In-world pipeline concurrency default raised to `logical / 3` (1–8) capped by RAM.
- **Memory:** root signature cache is bounded to 1024 entries (old-device entries dropped first); VRAM texture-heap reserve below 6 GiB returns to VODKA's 1/16 (256–1024 MiB); the movie prompt cache no longer leaks a duplicate entry on every call past its limit.
- **Build:** local builds get `-Ctarget-cpu=native` via `.cargo/config.toml`; the PGO script restores `RUSTFLAGS` and builds its training pass with LTO off / 16 codegen units. The published win64 archive keeps the generic x86-64 baseline so it runs on any CPU.

---

## ✨ Why Pivo

| Area | VODKA upstream | Pivo |
| --- | --- | --- |
| ⚙️ **Runtime binary** | `vodka.exe` + `vodka-launcher.exe` | **`pivo.exe`**; Pivo Launcher runs the game itself: `pivo.exe run game_scarlett_master.exe --execute --console series-s\|series-x --stream-budget N -- -skipToIIS` |
| 🧠 **VRAM tuning** | stock paths | **+0.5 texture LOD bias** by default when `LARP_MIP_BIAS` is unset, wider **1/12 texture-heap reserve** (320–1280 MB) for 8 GB cards under compositor pressure |
| ⚡ **Performance build** | release profile | Fat LTO + `codegen-units = 1` + ready **PGO script** (`scripts/build-pivo-pgo.ps1`) |
| 🍯 **In-game menus** | ember default | **Honey** palette and Pivo-branded F9 performance overlay / F10 settings menu (Pivo mark, `PIVO` header and version); 7 selectable overlay themes in the launcher |
| 🖥️ **Launcher** | upstream UI | **Pivo Launcher** — standalone Pivo Dark UI (sidebar, hero banner, launch dock, honey accent), auto-detects only the Pivo runtime, **Auto-Optimize** by GPU/VRAM, presets, save import, tweaks with rollback, 4 UI languages, What's New |
| 🎮 **Game launching** | external launcher window | Pivo Launcher finds the Pivo runtime folder (`pivo.exe`, console binary) and launches GTA VI itself, exactly like VODKA's launcher does — no runner picker, no LARP/Vodka/CNF |
| 🛡️ **Settings safety** | — | `PIVOPROF` fallback (`data\PIVOPROF\settings.ini`) + one-time `launcher-config.json.pivo-original` backup |

---

## 📊 Live project statistics

The statistics card and badges above are rendered in the repository README and refreshed automatically by GitHub Actions. Only verifiable public GitHub data is shown:

- **Live site:** https://sunsetcomp.github.io/Pivo/ — downloads (all GitHub release assets — launcher + source `.zip` packages and other release files), release history, actual launcher UI languages (4: English, Русский, Deutsch, Español) and code composition by bytes from GitHub Linguist. Telemetry, device/install counts and invented counters are intentionally not shown.
- **README badges:** release count, total downloads and launcher downloads (generated by `.github/workflows/stats.yml`); stars, forks and license use live shields.io GitHub counters.
- **Data pipeline:** `scripts/update-stats.mjs` runs on schedule, on every release and on demand; it refreshes `site/stats.json` + `site/badges/*.json` and deploys the site to the `gh-pages` branch.

```powershell
# manual run (the workflow does this for you automatically)
$env:GITHUB_TOKEN = "<token>"
node scripts/update-stats.mjs
```

---

## 🚀 Quick start

1. Download **`Pivo-1.7.7-win64.zip`** from [Releases](https://github.com/sunsetcomp/Pivo/releases/latest) and unpack it.
2. Build the Pivo runtime from source (`cargo build --release -p larp` → `pivo.exe`) or use an existing VODKA runtime folder (`vodka.exe`).
3. Start **Pivo Launcher.exe** — the honey window opens; use **Add Port / Build** to select the runtime folder and the game folder (`game_scarlett_master.exe`).
4. Pick a profile or press **✨ Auto-optimize**, choose an in-game menu theme, and press **Play**.

> Pivo never redistributes game files. No prebuilt runtime binaries or game files are included in the launcher archive.

---

## 🧱 Repository layout

```text
apps/larp/          GTA VI recomp runtime CLI (builds pivo.exe)
crates/             runtime libraries: loader, HLE, GPU, overlay, shaders, formats, game
shaders/            replacement shader pipeline assets
launcher/           Pivo Launcher (TypeScript + Tauri 2, 4 UI languages)
site/               live statistics dashboard (GitHub Pages)
docs/               banner, release notes, upstream VODKA docs archive
scripts/            update-stats.mjs, build-pivo-pgo.ps1, upstream release tools
```

---

## 🛠️ Build from source

### Pivo runtime (`pivo.exe`)

Requirements: Rust 1.88+, Windows 10/11, MSVC toolchain.

```powershell
cargo build --release -p larp
# output: target\release\pivo.exe

# optional profile-guided optimization build (extra CPU-bound gain)
rustup component add llvm-tools-preview
.\scripts\build-pivo-pgo.ps1 -TrainCommand ".\target\pgo-instr\release\pivo.exe run D:\Games\GTA6\game_scarlett_master.exe --execute"
```

Runtime tuning switches: `LARP_MIP_BIAS` (Pivo default `+0.5`; set `off`/`0` to disable), `--stream-budget N`, `LARP_ASYNC_COMPUTE`, `LARP_CUT_PSO_PRELOAD` (exact cutscene PSO prediction; default on on native Windows, set `0` to disable), `LARP_OPT_RELEASE_HELD` (non-blocking release of held submissions; default on, set `0` to disable), `LARP_SUBMIT_AHEAD` (opt-in asynchronous queue submission).

### Pivo Launcher

Requirements: Node.js 20+, Rust 1.88+, Tauri 2 prerequisites on Windows (WebView2, MSVC build tools).

```powershell
cd launcher
npm install
npm run build
npm test
npm run check:i18n
npm run tauri build        # embeds the frontend; ALWAYS use this for releases
cd src-tauri
cargo test
cargo clippy -- -D warnings
```

Output: `launcher\src-tauri\target\release\pivo-launcher.exe`.

---

## ⚙️ Configuration

Pivo reads the usual VODKA-compatible runtime files:

- `<runtime>\launcher-config.json` or `%APPDATA%\app.skuza.vodka\launcher-config.json` — game folder, cache/data paths, theme, skin, launch options
- `<dataDir>\7952987A\settings.ini` — runtime settings/upscaler values
- `<runtime>\data\PIVOPROF\settings.ini` — Pivo profile fallback for FPS, upscaler, frame generation, texture detail and extended keys
- `options.ini` in legacy Larp / CNF-Larp folders
- `ui.json` → `overlay_theme` — selected in-game menu palette (`honey`, `ember`, `vice`, `ocean`, `leonida`, `obsidian`, `zinc`)
- `LARP_OVERLAY_THEME`, `LARP_GAME_DIR`, `LARP_CACHE_DIR`, `LARP_DATA_DIR`, `LARP_SHADER_REPLACE` — set by Pivo Launcher on launch

Backups: `launcher-config.json.pivo-original` is written once before Pivo edits an existing config.

---

## 💛 Credits & License

- **skuza** and VODKA contributors — the upstream runtime architecture and base: https://github.com/skuza/vodka
- **sunsetcomp** — Pivo runtime tuning, direct launch, Honey overlay, Pivo Launcher and live statistics site

Licensed under **GPL-3.0-or-later** (see `LICENSE`). Pivo is an unofficial community fork and is not affiliated with Rockstar Games, Take-Two Interactive, or the VODKA project.

<div align="center">

**[🌐 Live statistics](https://sunsetcomp.github.io/Pivo/) · [⬇ Releases](https://github.com/sunsetcomp/Pivo/releases) · [⭐ Star Pivo](https://github.com/sunsetcomp/Pivo/stargazers) · [💬 Discussions](https://github.com/sunsetcomp/Pivo/discussions) · [💜 Fluxer](https://fluxer.gg/lwgea7Sl)**

<sub>Made with 🍯 by sunsetcomp · GPL-3.0-or-later</sub>

</div>