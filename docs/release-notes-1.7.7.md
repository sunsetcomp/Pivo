# Pivo 1.7.7

## Improved

- **GPU pipeline preparation on a warm start:** listed pipelines whose manifest blob is already on disk are now passed over before queueing (`Pending::pre_skip_manifest`) when preload is not allowed right now, so a warm start no longer queues tens of thousands of no-op jobs; they are counted separately as `pre_skipped`.
- **Pipeline workers:** the steady worker pool is now sized by CPU and installed RAM instead of the transient free RAM at start; workers above the startup burst sleep during bulk building and join gameplay up to the in-world cap (previously a busy PC could be left with only the burst count, e.g. 2 workers on a 32-thread host). `retire_worker` now counts reserve workers from `max(initial, steady)`.
- **In-world pipeline concurrency:** the default is raised from `(logical / 6).clamp(1, 3)` to `(logical / 3).clamp(1, 8)`, capped by the installed-RAM table (override: `LARP_IN_WORLD_PIPELINE_WORKERS`).
- **Root signature cache bounded:** at most 1024 entries (`root_cache_trim`): other-device entries are dropped first when full, then the cache is cleared — no unbounded retention after a recreated D3D12 device.

## Fixed

- **VRAM reserve on small cards:** the texture-heap reserve uses the original VODKA figures (budget/16, 256–1024 MiB) below 6 GiB of VRAM; from 6 GiB up Pivo's wider budget/12 (320–1280 MiB) stays.
- **Movie prompt cache leak:** `own_movie` evicts the oldest entry instead of leaking a new copy of the same movie on every call once `MOST_DRAWN` is reached.

## Changed

- **Build:** `.cargo/config.toml` enables `-Ctarget-cpu=native` for local builds; `scripts/build-pivo-pgo.ps1` repeats it in both PGO builds, builds the training pass with LTO off and 16 codegen units, and restores `RUSTFLAGS` afterwards. The published win64 archive keeps the generic x86-64 baseline (rustflags override) so it runs on any CPU.

## Verified

- `pivo.exe --version` → `pivo 1.7.7`; launcher built as **1.7.7**.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.7-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.7/Pivo-1.7.7-win64.zip) | Pivo Launcher 1.7.7 with data packs, runtime `pivo.exe` 1.7.7, runtime libraries (D3D12, DLSS, Streamline, MFG, FSR, XeSS, SDL3), shader replacements and the Pivo icon. |
| [**Pivo-Source-1.7.7.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.7/Pivo-Source-1.7.7.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.7/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.7/banner.png) | Project banner. |

> Extract the archive to a normal folder (for example `Downloads\Pivo-1.7.7-win64`) and start `Pivo Launcher.exe` from there. Game files are not included.
