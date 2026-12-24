# Pivo 1.7.5

## Fixed

- **In-game interface showed VODKA version 0.8.1:** the F9 header pill and the F10 footer (`PIVO 0.8.1`) read the runtime package version, which was still the upstream VODKA `0.8.1`. The runtime package version (`apps/larp`) is now aligned with Pivo — **1.7.5** — so the in-game overlay, `pivo --version` and the startup log all report **1.7.5**.
- **Preview screenshots:** `crates/larp-overlay/examples/preview.rs` now renders version `1.7.5` instead of `0.7.8` / `0.7.8-beta.4`.

## Included from 1.7.4

- New Pivo in-game interface: round amber Pivo mark, pill tabs, accent marker on the selected row, pill steppers with dot pips, ringed slider knobs, amber primary buttons, rounded cards, 14 px corners, amber warning badge for notices.

## Verified

- `cargo test --release -p larp-overlay --locked` — 46/46.
- Runtime rebuilt from source (`pivo.exe`, version `1.7.5`); launcher rebuilt as **1.7.5**.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.5-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.5/Pivo-1.7.5-win64.zip) | Pivo Launcher 1.7.5 with data packs, runtime `pivo.exe` and the Pivo icon. |
| [**Pivo-Source-1.7.5.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.5/Pivo-Source-1.7.5.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.5/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.5/banner.png) | Project banner. |

> Includes the updated Pivo runtime (`pivo.exe`, built from source) with the Pivo in-game interface and version **1.7.5**. Game files are not included.
