# Pivo 1.1.2

**Pivo** is a reworked and optimized fork of [VODKA](https://github.com/skuza/vodka) by skuza — a *Grand Theft Auto VI* recompilation runtime and desktop front-end for Windows. It keeps the VODKA base and rebuilds it with Pivo runtime tuning, direct game launch and a honey-themed launcher. Pivo launches the game itself through its runtime (`pivo.exe`), keeps the proven VODKA core, and ships with a rebuilt honey-themed launcher and a few practical additions of its own.

> Independent fork of VODKA by **skuza**. Fork, runtime and launcher modifications by **sunsetcomp**. Licensed under GPL-3.0-or-later.

**Links:** [Live statistics site](https://sunsetcomp.github.io/Pivo/) · [GitHub Discussions](https://github.com/sunsetcomp/Pivo/discussions) · [Fluxer community](https://fluxer.gg/lwgea7Sl) · [Releases](https://github.com/sunsetcomp/Pivo/releases)

![Pivo banner](docs/banner.png)

## What is inside

- **Runtime core — VODKA 0.8.1** (`apps/larp`, `crates/larp-*`, `shaders/`): the GTA VI recomp harness, loader, HLE modules, GPU host, shader replacement pipeline, settings menu and CLI. Kept intact so the upstream tuning, cache format and launch semantics remain compatible.
- **Pivo Launcher 1.1.2** (`launcher/`): Tauri 2 desktop app with a rewritten UI, 15 interface languages, runner auto-detection (VODKA, Larp / CNF-Larp, direct LarpX runtimes), profiles for VRAM/FPS/upscaler/frame generation, presets, save import, tweaks with backups, diagnostics and logs.
- **Upstream docs** (`docs/upstream/`, `docs/UPSTREAM-CHANGELOG.md`): the original VODKA architecture, performance, regression and testing notes, kept for developers.
- **Honey in-game overlay** (`crates/larp-overlay`): Pivo's own `honey` theme recolours the F10 settings menu, performance HUD and notices, and is passed to the runtime by the launcher via `LARP_OVERLAY_THEME`.

## Pivo differences from VODKA

Pivo is not a byte-for-byte repackage of the upstream launcher. On top of VODKA 0.8.1 it adds:

| Area | VODKA 0.8.1 | Pivo 1.1.2 |
| --- | --- | --- |
| Launcher | `larp-launcher` (Rust + TypeScript) | **Pivo Launcher** — rebuilt UI, honey accent layer (`launcher/src/pivo.css`) |
| Settings profile | upstream launcher owns the profile | **`PIVOPROF`** profile written to `data\PIVOPROF\settings.ini` when no runtime `settings.ini` exists, so FPS / upscaler / frame generation / quality keys are still saved |
| Runner discovery | upstream scanning | **Pivo-aware priority** in runner list, plus folder heuristics for `pivo*` runtimes |
| Upstream metadata | — | `pivo_upstream_info` Tauri command reports upstream version, license, profile location and launcher build |
| Design | default palette | **Honey Glass** launcher design — warm glows, glass header, rounded amber cards, tactile hover states; honey amber accent (`#f2b02a`), custom Pivo wordmark, avatar, favicon and exe icon |
| In-game overlay | `ember` default palette | **`honey` theme by default** for the F10 menu, perf HUD and notices; **7 selectable overlay themes** in the launcher; `LARP_OVERLAY_THEME` injected with full token fallback |
| Tuning | manual presets | **Auto-Optimize** profile chosen from detected GPU / VRAM; **What's New** screen after updates |
| Runtime code | stock VODKA 0.8.1 paths | **Pivo 1.1.2 runtime tuning:** default +0.5 texture LOD bias under VRAM pressure, wider texture reserve (1/12, 320–1280 MB), Honey overlay default, PGO build script on top of Fat LTO |
| Settings safety | launcher rewrites configs | edits to `launcher-config.json` keep a one-time `launcher-config.json.pivo-original` backup |
| Runtime | `vodka.exe` / `vodka-launcher.exe` | still executes the VODKA runtime unchanged — Pivo does not fork the runtime binary |

The VODKA runtime itself (crates, shaders, `apps/larp`) is intentionally unchanged in this release; that is what keeps saves, shader caches and profiles compatible. Pivo-specific work lives in the launcher and packaging.

## Quick start

1. Download the latest release archive (`Pivo-1.1.2-win64.zip`) and unpack it.
2. Put the Pivo `launcher` binary next to a **VODKA 0.8.1** runtime folder (`vodka.exe` / `vodka-launcher.exe`), or add the runtime and game folder through **Add Port / Build** in the launcher.
3. Point Pivo at your game directory (`game_scarlett_master.exe`). Pivo scans Desktop, Downloads, `C:\Games` and drives automatically when possible.
4. Pick a runner, configure the profile and press **Play**.

> The launcher is a front-end for the VODKA runtime. A runtime build is not bundled in the source archive; use your own VODKA 0.8.1 installation. Pivo never redistributes game files.

## Live statistics site

The project monitor lives at **https://sunsetcomp.github.io/Pivo/** and shows live data from the GitHub API plus the anonymous Pivo telemetry (unique devices, installs, DAU/WAU/MAU, versions, platforms, runners):

```powershell
# refresh the snapshot fallback used by the site
$env:GITHUB_TOKEN = "<token>"
node scripts/update-stats.mjs
```

The site source is in `site/` (deployed to the `gh-pages` branch) and works without a backend: it reads GitHub and textdb.online directly in the browser, falling back to `site/stats.json`.

## Build from source

### Runtime workspace (Pivo runtime, VODKA-based)

Optional profile-guided optimization build (additional CPU-bound gain):

```powershell
rustup component add llvm-tools-preview
.\scripts\build-pivo-pgo.ps1 -TrainCommand ".\target\pgo-instr\release\pivo.exe run D:\Games\GTA6\game_scarlett_master.exe --execute"
```

Runtime tuning switches: `LARP_MIP_BIAS` (Pivo default `+0.5`; set `off`/`0` to disable), `LARP_STREAM_BUDGET`/`--stream-budget`, `LARP_ASYNC_COMPUTE`.

Requirements: Rust 1.88+ (edition 2024), Windows 10/11, MSVC toolchain.

```powershell
cargo build --release
# the CLI is apps/larp (pivo.exe), the runtime runner is built from the workspace
```

See `docs/upstream/development/architecture.md` and `scripts/build-release.ps1` for the full upstream build flow.

### Pivo Launcher

Requirements: Node.js 20+, Rust 1.88+, Tauri 2 prerequisites on Windows (WebView2, MSVC build tools).

```powershell
cd launcher
npm install
npm run build
npm test
npm run check:i18n
npm run tauri build
cd src-tauri
cargo test
cargo clippy -- -D warnings
```

Output: `launcher\src-tauri\target\release\pivo-launcher.exe`.

Useful launcher commands:

- `npm run dev` — Vite dev server on `127.0.0.1:1430`
- `npm run build` — type-check and production frontend bundle
- `npm test` — unit tests (presets, helpers)
- `npm run check:i18n` — translation table integrity check
- `npm run tauri build` — full Tauri release build

## Repository layout

```text
apps/larp/          GTA VI recomp CLI and runtime harness (VODKA 0.8.1 core)
crates/             larp-* libraries: loader, HLE, GPU, shaders, formats, game, etc.
shaders/            replacement shader pipeline assets
scripts/            upstream release / verification scripts
docs/upstream/      VODKA 0.8.1 documentation archive
docs/banner.png     Pivo banner
launcher/           Pivo Launcher 1.1.2 (Svelte-free TS + Tauri 2)
  src/              frontend: main.ts, styles, i18n (15 languages)
  src-tauri/        Rust backend (Tauri commands, launch, tweaks, telemetry)
  data/             language packs, presets, save bundle, example plugin
```

## Configuration

Pivo reads and writes the same VODKA runtime files:

- `<runtime>\launcher-config.json` — game folder, cache/data paths, theme, skin, launch options. Pivo also accepts `%APPDATA%\app.skuza.vodka\launcher-config.json`.
- `<dataDir>\7952987A\settings.ini` — runtime settings menu/upscaler values (when the runtime uses its Data folder).
- `<runtime>\data\PIVOPROF\settings.ini` — Pivo profile fallback for FPS, upscaler, frame generation, texture detail and extended keys when no runtime settings file exists.
- `options.ini` in legacy Larp / CNF-Larp folders — synced by the launcher on launch.
- `ui.json` → `overlay_theme` — selected in-game menu palette (`honey`, `ember`, `vice`, `ocean`, `leonida`, `obsidian`, `zinc`).
- `LARP_OVERLAY_THEME` — set by Pivo on launch to the selected overlay palette (works with Pivo and stock VODKA 0.8.1 runtimes).

Backups: `launcher-config.json.pivo-original` is written once before Pivo changes an existing config.

## License

Pivo is distributed under **GPL-3.0-or-later**, inheriting the VODKA license. See `LICENSE`. Upstream copyright belongs to the VODKA authors (skuza and contributors); Pivo modifications and launcher UI belong to sunsetcomp and contributors.

## Credits

- **skuza** and VODKA contributors — VODKA 0.8.1 runtime, architecture and launcher base. Upstream project: https://github.com/skuza/vodka
- **sunsetcomp** — Pivo Launcher, honey theme, launcher integration and packaging.

Pivo is an unofficial community fork and is not affiliated with Rockstar Games, Take-Two Interactive, or the VODKA project. No game files are included.