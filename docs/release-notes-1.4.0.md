![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.4.0/banner.png)

# 🍯 Pivo 1.4.0 — FPS-first defaults from real profiling

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's new in 1.4.0

### FPS-first defaults
- **VRAM budget is now Auto by default.** Pivo no longer forces a `streamBudget` value into the runtime config or passes `--stream-budget` unless you explicitly choose a budget. The 2026-12-14 profiling report (`pivo-profiling-20261214`) showed that forced budgets made things worse on an 8 GB GPU: `streamBudget 3800` raised VRAM to 7620–7717 MB with GPU utilization at 53–71%, and `cardBudget 7200` raised VRAM to 7453–7761 MB with GPU utilization at 61%, compared with 70–86% and 7260–7375 MB with Auto.
- **Ray Tracing and VSync are off by default** for new and reset profiles (the Auto-Optimize path already disabled RT); defaults are filled in for older profiles that do not have these keys yet.
- **Budget slider starts at Auto (0)** and shows **Auto** instead of a number; presets (Quality / Balance / Speed / Max) now use Auto VRAM instead of forcing 2000–5000 MB.
- When Auto is selected, Pivo removes any old `stream_budget` key from `options.ini` / runtime config instead of leaving a stale forced limit behind.

### UI
- Budget labels updated in all four launcher languages (English, Русский, Deutsch, Español): Auto means no forced VRAM cap, Manual applies the selected value.
- "What's New" and Quick Profile descriptions explain the Auto VRAM default.

### Rebuilt
- `Pivo Launcher.exe` rebuilt with `npm run tauri build` (embedded frontend) — version 1.4.0.
- New 1.4.0 banner (1280×640) and updated website fallbacks.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (28 launcher tests) and `cargo clippy -- -D warnings`.
- `npm run tauri build` produced `pivo-launcher.exe` 1.4.0; release assets and site workflow checked.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.4.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.4.0/Pivo-1.4.0-win64.zip) | Ready-to-run Pivo Launcher 1.4.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.4.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.4.0/Pivo-Source-1.4.0.zip) | Full runtime + launcher source. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.4.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.4.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive or place `Pivo Launcher.exe` beside your Pivo runtime.

### Upgrade from 1.3.0
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact. If you previously saved a manual VRAM budget, press **Auto-optimize** or set Budget to **Auto** to use the measured default.
