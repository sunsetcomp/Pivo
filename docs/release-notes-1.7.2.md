# Pivo 1.7.2

## Fixed
- **Launcher did not start in 1.7.1:** the release script built the launcher with plain `cargo build --release` without the `tauri/custom-protocol` feature, so the frontend was not embedded into `pivo-launcher.exe`. The hidden main window waited for `ui_ready` from a frontend that never loaded (the binary pointed at `devUrl`), so nothing appeared.
- `scripts/build-release.ps1` now builds the launcher with `--features tauri/custom-protocol`, so the web UI is always embedded in release builds.

## Changed
- Launcher branding: a `by sunsetcomp` badge sits right under the Pivo logo in the sidebar (`pv-by`, black text on a honey pill).
- Version bump to **1.7.2** across `package.json`, `Cargo.toml`, `Cargo.lock` and `tauri.conf.json`.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.2-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.2/Pivo-1.7.2-win64.zip) | Pivo Launcher 1.7.2 with data packs and the Pivo icon. |
| [**Pivo-Source-1.7.2.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.2/Pivo-Source-1.7.2.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.2/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.2/banner.png) | Project banner. |

> No game files or prebuilt runtime binaries are included.
