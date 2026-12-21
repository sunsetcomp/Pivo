# Pivo 1.7.0

## Runtime (hot-path GPU allocations)
- **Unpromoted shader-translation cache is nested by shader hash** — a lookup borrows `self.hash` instead of cloning a composite `(hash, stage, quad)` key on every call.
- **Shared pipeline lookup borrows `&str`** — `shared()` probes the map by the key string and clones the key only when a new pipeline entry is created.
- **Pipeline name index is bounded** — released pipelines leave dead entries in the index that are now swept when an address is reused and every 256 insertions; the index stays bounded by the pipelines currently retained (with a new regression test).
- **Post-build slot answers are dropped on buffer release** — `untake` now forgets the slot answers keyed at the released buffer's addresses (which held the `PostBuild` GPU resource for the whole process) and re-records fresh answers on the next build.

## Verified
- `cargo test --release -p larp-gpu --locked`: 1852 unit tests pass (2 new slot/index tests). The `shipped_replacements` integration test fails in this environment both before and after the change (pre-existing).
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (29 launcher tests).
- `npm run tauri build` produced `pivo-launcher.exe` 1.7.0 (FileVersion 1.7.0).
- Version bumped across launcher package, Tauri config, Cargo manifests, state, `main.ts`, README and site.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.0/Pivo-1.7.0-win64.zip) | Pivo Launcher 1.7.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.7.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.0/Pivo-Source-1.7.0.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.0/banner.png) | Project banner. |

> No game files or prebuilt runtime binaries are included.
