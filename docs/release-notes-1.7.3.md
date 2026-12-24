# Pivo 1.7.3

## Fixed
- **Launcher showed version 1.7.0 and kept offering an update:** `APP_VERSION` (`launcher/src-tauri/src/state.rs`) and `VERSION_FALLBACK` (`launcher/src/main.ts`) were still `1.7.0` after the 1.7.1/1.7.2 bumps, so the UI displayed 1.7.0 and `check_update` compared latest 1.7.2 against 1.7.0. Both now report **1.7.3**.
- **Launcher did not start in 1.7.1:** the release script built the launcher with plain `cargo build --release` without the `tauri/custom-protocol` feature, so the frontend was not embedded. `scripts/build-release.ps1` now always passes `--features tauri/custom-protocol`.

## Changed
- Version bump to **1.7.3** across `package.json`, `Cargo.toml`, `Cargo.lock`, `tauri.conf.json`, `state.rs` and `main.ts`.
- **In-game interface included:** the win64 archive now ships the rebuilt `pivo.exe` runtime with the Pivo in-game F9 performance overlay and F10 settings menu.
- Launcher branding: a `by sunsetcomp` badge sits right under the Pivo logo in the sidebar (`pv-by`, black text on a honey pill).

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.3-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.3/Pivo-1.7.3-win64.zip) | Pivo Launcher 1.7.3 with data packs and the Pivo icon. |
| [**Pivo-Source-1.7.3.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.3/Pivo-Source-1.7.3.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.3/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.3/banner.png) | Project banner. |

> Includes the updated Pivo runtime (`pivo.exe`, built from source) with the Pivo in-game F9 performance overlay and F10 settings menu. Game files are not included.
