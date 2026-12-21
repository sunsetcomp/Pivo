![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.5.0/banner.png)

# 🍯 Pivo 1.5.0 — runtime PSO preload and faster submission release

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's new in 1.5.0

### Runtime FPS improvements
- **Exact cutscene PSO prediction is now on by default** on native Windows in Auto preload mode (`crates/larp-gpu/src/pipeline/make.rs`). Pivo prepares the observed cutscene pipeline pairs before their first use, bounded by the existing 64-key limit and memory-headroom checks, to reduce first-use stalls (the source comments record 625–1286 ms stalls on these pairs). Set `LARP_CUT_PSO_PRELOAD=0` to disable. The broader `LARP_WARM_SIBLINGS` prediction stays opt-in.
- **Non-blocking held-list release is now on by default** (`crates/larp-gpu/src/renderopt.rs`). Queue calls, the helper and the value watcher no longer wait for another drain pass when `RELEASING` is held; the previous behaviour is available with `LARP_OPT_RELEASE_HELD=0`.
- These changes were committed to `main` with the 1.4.0 FPS-first Auto VRAM defaults (no forced `streamBudget`, RT/VSync off by default).

### Rebuilt
- `Pivo Launcher.exe` rebuilt with `npm run tauri build` (embedded frontend) — version 1.5.0.
- New 1.5.0 banner (1280×640) and updated website fallbacks.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test --locked -p larp-gpu --lib`: 1850 passed (2 unrelated DLSS model-path tests fail in this environment).
- `cargo test` (28 launcher tests) and `cargo clippy -- -D warnings`.
- `cargo check --locked -p larp` succeeds; `npm run tauri build` produced `pivo-launcher.exe` 1.5.0.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.5.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.5.0/Pivo-1.5.0-win64.zip) | Ready-to-run Pivo Launcher 1.5.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.5.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.5.0/Pivo-Source-1.5.0.zip) | Full runtime + launcher source, including the runtime PSO and submission-release improvements. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.5.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.5.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive (`cargo build --release -p larp`) or place `Pivo Launcher.exe` beside your Pivo runtime.

### Upgrade from 1.4.0
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact. Runtime improvements are in the source archive: rebuild `pivo.exe` to pick them up.
