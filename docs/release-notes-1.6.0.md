![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/banner.png)

# 🍯 Pivo 1.6.0 — bug fixes: short DLSS NR paths and runtime tests

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's fixed in 1.6.0

### Runtime
- **DLSS NR model folders with 8.3 short names now work.** `crates/larp-gpu/src/dlss/nr/runtime.rs` expands 8.3 short components (`USER~1` and similar) before comparing a folder with the path resolved from its open handle. A short name is an alias, not a reparse redirect, so Pivo no longer rejects valid local NGX model folders with "Use absolute local NGX model folders without redirects" or returns `BAD_HASH` on the first startup.

### Launcher
- **Star reminder:** after the second successful game launch, Pivo Launcher asks once (in Russian, English, German and Spanish) to star the GitHub repository. "Later" is stored in `ui.json` and waits 7 days before asking again; "Star on GitHub" opens the stargazers page and marks the prompt done. Respects the launcher notification setting.
- README now asks visitors to star Pivo near the top and links to the stargazers page in the footer.

### Tests
- **`cargo test -p larp` builds again after the `pivo` binary rename:** `apps/larp/tests/shader_output.rs` now uses `CARGO_BIN_EXE_pivo` instead of the removed `CARGO_BIN_EXE_vodka`.

### Included from 1.5.0
- `LARP_CUT_PSO_PRELOAD` (exact cutscene PSO prediction) and `LARP_OPT_RELEASE_HELD` (non-blocking held-list release) are on by default; see 1.5.0 notes.
- FPS-first Auto VRAM budget and RT/VSync off by default from 1.4.0.

### Verified
- `cargo test --locked -p larp-gpu --lib`: 1852 passed, 0 failed.
- `cargo test --locked -p larp`: 203 unit tests + 3 `shader_output` + 1 `untranslated_replacements` passed.
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys), launcher `cargo test` (29 tests).
- `npm run tauri build` produced `pivo-launcher.exe` 1.6.0.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.6.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/Pivo-1.6.0-win64.zip) | Ready-to-run Pivo Launcher 1.6.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.6.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/Pivo-Source-1.6.0.zip) | Full runtime + launcher source, including the DLSS NR short-path and test fixes. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.6.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive (`cargo build --release -p larp`) or place `Pivo Launcher.exe` beside your Pivo runtime.

### Upgrade from 1.5.0
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact. Runtime fixes are in the source archive: rebuild `pivo.exe` to pick them up.
