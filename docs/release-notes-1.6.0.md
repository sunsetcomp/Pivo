![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/banner.png)

# 🍯 Pivo 1.6.0 — standalone launcher, Pivo F9/F10 menus and a fresh dark UI

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's new in 1.6.0

### Runtime
- **Pivo-branded F9/F10 menus.** The game window title now reads `PIVO | PIVO ...`, the F9 performance overlay draws the Pivo mark and `PIVO`, and the F10 settings footer shows `PIVO <version>`. CLI name/about and startup logs are `pivo` as well.
- **Honey palette stays default** for the in-game F9 HUD, F10 settings and notices; the launcher can still send one of the 7 overlay palettes.
- **DLSS NR model folders with 8.3 short names now work.** `crates/larp-gpu/src/dlss/nr/runtime.rs` expands short path components (`USER~1` and similar) before comparing the folder with the handle-resolved path, so valid local NGX model folders are no longer rejected or reported as `BAD_HASH`.
- **Runtime test build after the `pivo` rename:** `apps/larp/tests/shader_output.rs` uses `CARGO_BIN_EXE_pivo`.

### Launcher
- **Standalone Pivo Launcher.** No Runners section and no LARP / Vodka / CNF selection: Pivo auto-detects only its own optimized runtime folder (`pivo.exe`, console binary built from this VODKA fork) and starts GTA VI directly with `pivo.exe run game_scarlett_master.exe --execute --console ... -- -skipToIIS`, the same way VODKA Launcher launches the game.
- **New Pivo Dark interface** like the reference: dark sidebar (Play / Tools / System), breadcrumb titlebar, permanent launch dock with Play, flat charcoal cards with honey accents, and a generated sunset hero banner. General chat, AI chat, News and the startup Fluxer popup are removed.
- **Game launch verified:** Pivo Launcher started the Pivo runtime and the GTA VI title rendered frames; the runtime now prefers its own `launcher-config.json` for data/cache paths.
- **Star reminder:** after the second successful game launch, Pivo asks once (RU/EN/DE/ES) to star the repository; state is stored in `ui.json`.
- README asks visitors to star Pivo near the top and links the stargazers page in the footer.

### Included from 1.5.0 / 1.4.0
- `LARP_CUT_PSO_PRELOAD` (exact cutscene PSO prediction) and `LARP_OPT_RELEASE_HELD` (non-blocking held-list release) on by default.
- FPS-first Auto VRAM budget and RT/VSync off by default.

### Verified
- `cargo build --release -p larp` produced the rebranded runtime `pivo.exe`.
- `cargo test --locked -p larp-gpu --lib`: 1852 passed, 0 failed.
- `cargo test --locked -p larp`: 203 unit tests + 3 `shader_output` + 1 `untranslated_replacements` passed.
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys), launcher `cargo test` (29 tests).
- `npm run tauri build` produced `pivo-launcher.exe` 1.6.0.
- Real launch test: Pivo Launcher -> Pivo runtime -> GTA VI (`game_scarlett_master.exe`) rendered frames at the configured Series S profile.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.6.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/Pivo-1.6.0-win64.zip) | Ready-to-run Pivo Launcher 1.6.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.6.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/Pivo-Source-1.6.0.zip) | Full runtime + launcher source with standalone launch, Pivo F9/F10 branding and the new launcher UI. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive (`cargo build --release -p larp`) or place `Pivo Launcher.exe` beside your Pivo runtime (`pivo.exe`) and the game folder.

### Upgrade from 1.5.0
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact. Rebuild `pivo.exe` from the source archive to get the Pivo-branded F9/F10 menus.
