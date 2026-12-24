# Pivo 1.7.4

## New in-game interface

The F9 performance overlay, F10 settings menu and top-of-screen notices are now drawn in Pivo's own style instead of VODKA's old layout:

- **Header:** round amber Pivo mark with an inner ring, `PIVO` wordmark and the version in a rounded pill.
- **F9 performance overlay:**
  - upright headline FPS figure with an amber `FPS` caption and a right-aligned `real FPS` column;
  - render → output resolution with an amber arrow and the frame-generation badge as an outlined pill;
  - graph caption with an accent bullet and a rounded millisecond pill, 1% low frame stats in a soft card;
  - limiter card with an amber (or warning) rail; resource meters filled with the accent colour;
  - memory bar with round segment dots in the legend; 14 px panel corners.
- **F10 settings menu:**
  - rounded pill tabs (no leaning slabs), uppercase group headings, accent marker on the selected row;
  - pill steppers with dot pips, ringed slider knobs, amber primary buttons, filled key caps;
  - rounded cards (12 px) for VRAM and info panels; 14 px panel corners;
  - footer with Pivo key hints and status.
- **Notices:** amber round warning badge instead of the slanted tab, 14 px corners.

Hit-testing geometry, opacity handling, keyboard/scroll behaviour and all overlay APIs are unchanged. `cargo test --release -p larp-overlay --locked`: **46/46**.

## Fixed

- Launcher reports **1.7.4** (`APP_VERSION`, `VERSION_FALLBACK`, manifests and `tauri.conf.json`).

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.4-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.4/Pivo-1.7.4-win64.zip) | Pivo Launcher 1.7.4 with data packs, runtime `pivo.exe` and the Pivo icon. |
| [**Pivo-Source-1.7.4.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.4/Pivo-Source-1.7.4.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.4/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.4/banner.png) | Project banner. |

> Includes the updated Pivo runtime (`pivo.exe`, built from source) with the new Pivo in-game F9 performance overlay, F10 settings menu and notices. Game files are not included.
