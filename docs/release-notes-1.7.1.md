# Pivo 1.7.1

## Changed
- **Launcher branding:** a `by sunsetcomp` badge sits right under the Pivo logo in the sidebar (`pv-by`, black text on a honey pill).
- **Build tooling:** `scripts/build-release.ps1` now packages the Pivo names (`pivo.exe`, `pivo-launcher.exe`, `Pivo-<version>-win64.zip`) and skips the upstream shader-pack pin check when the launcher has no `pcsetup.rs`.
- Version bump to **1.7.1** across `package.json`, `Cargo.toml`, `Cargo.lock` and `tauri.conf.json`.

## Verified
- `pivo-launcher.exe` built as 1.7.1 (FileVersion 1.7.1, build ID `8164a7ce8dd7-20261224154434`), `by sunsetcomp` badge present in the embedded frontend.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.1-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.1/Pivo-1.7.1-win64.zip) | Pivo Launcher 1.7.1 with data packs and the Pivo icon. |
| [**Pivo-Source-1.7.1.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.1/Pivo-Source-1.7.1.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.1/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.1/banner.png) | Project banner. |

> No game files or prebuilt runtime binaries are included.
