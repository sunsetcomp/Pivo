## 1.11.0 — 2027-01-02

### Added
- **Winter palette effects:** switching the launcher to the Winter theme now adds glowing garlands with colour-cycling bulbs across the top of the window and soft falling snowflakes on a background canvas; decoration stays behind the interface, ignores pointer input and skips animation when reduced motion is requested.

### Fixed
- **Theme reset:** Reset Default in Palette Studio and Settings now returns to Honey (the launcher default) instead of the legacy Ember palette.
- **Diagnostics privacy:** short computer/user names no longer corrupt placeholder tokens or ordinary words in copied reports; long names are still scrubbed.
- **Game autodetect:** the automatic game-folder search is skipped in launcher test builds, so saved empty paths are no longer overwritten while tests run.
- **Desktop shortcut:** shortcut checks now accept the launcher started through an 8.3 short path and correctly report the existing quick-play shortcut.
- **Update history:** rollback checks match the current release number and repository host, and mirrored checksum links are validated strictly.
- **Runtime:** the runtime reports version 1.11.0 to match the launcher.

## 1.10.0 — 2026-12-30

### Changed
- **Launcher — new base:** the launcher is replaced with the VODKA 0.9.2 launcher (launcher-only), fully rebranded for Pivo: logo, wordmark, boot splash, window/executable names (`pivo-launcher.exe`), app identifier and `pivo.exe` core paths.
- **Launcher — Pivo themes:** the theme picker now adds Pivo colours to the palette set: Honey (new default), Violet, Ice and Winter, next to Ember, Obsidian, Paper, Vice, Ocean and Leonida; the window caption colour follows every theme.
- **Launcher — updates:** automatic updates check GitHub Releases of `sunsetcomp/Pivo` (`Pivo-<version>-win64.zip` + `SHA256SUMS.txt`); rollback history lists older Pivo releases from v1.0.0.
- **Launcher — game autodetect:** on first run and whenever the saved game folder is empty, the launcher searches Desktop, Downloads, Documents, Games folders and fixed drives for `game_scarlett_master.exe` and selects the folder automatically.

### Fixed
- **Runtime:** in-game settings text now names `pivo.exe` instead of `vodka.exe`; the runtime version is 1.10.0 to match the launcher.

## 1.9.0 — 2026-12-29

### Added
- **Launcher — Appearance (Оформление) page:** the Interface tab is now a full appearance screen: colour-theme cards with live preview swatches, quick accent palette swatches, palette editor and a reset to Honey.
- **Themes:** Honey (new default, amber), Vice City (pink), Ember (orange), Violet, Ice (cyan) and Winter (frosty blue + gold) now really recolour the whole launcher (pivo design tokens, panels, dock, buttons, accents); custom palette works there too.
- **Wallpapers:** six built-in 16:9 wallpapers (Honey sunset, Neon City, Dusk, Ice city, Warm traffic, Holiday) behind translucent glass panels, with a rotation timer (off / 1 / 5 / 15 min).
- **Winter background effects:** animated garlands with glowing swags across the top of the launcher and falling snowflakes on a canvas layer over the wallpaper; respects `prefers-reduced-motion` (static snow).
- **Interface sounds:** four sound packs (Honey, Crystal, Vice, Retro) with toggle/back cues and a volume slider; persisted settings (`sound_pack`, `sound_vol`).
- **Settings:** new persisted fields `wallpaper`, `wallpaper_rotate`, `sound_pack`, `sound_vol` (validated in the Rust config). Launcher music player removed.

- **Overlay (ported from LarpX):** the in-game overlay now reads the session timer from the backend (`elapsed_secs`), polls CPU/RAM through the lightweight `quick_metrics` command, chains its poll loops with `setTimeout` (no overlapping ticks), resets the chart on game state changes and draws a first-sample dot.
- **Runtime in-game menus (F9/F10):** show Pivo 1.9.0.

## 1.8.1 — 2026-12-28

### Fixed
- **Memory — shed lean-path shader translations:** the DXIL of the lean-path ("unpromoted fallback", no binding promoted) translations was kept for the whole session because `shed_dxil` walked only the slots on `Shader` and never the side table. It now sheds that DXIL too, under the same cache-check as the other slots (reloaded from the shader cache on demand). New test `shed_unpromoted_slot_frees_dxil_only_when_reloadable`.
- **Memory — bounded pipeline map:** the title-pipeline map (`SHARED`) kept every `Arc<Pending>` it ever created. Entries that were made, warmed (released unasked) and are no longer referenced by any pipeline, draw, waiter or variant are now swept on every 256th insertion. New test `sweep_shared_drops_only_released_warm_held_pipelines`.
- **Shader fingerprint test:** updated the legacy pipeline fingerprint after the `pipeline.rs` change.

## 1.8.0 — 2026-12-26

### Changed
- **VODKA 0.9.2 base:** the runtime is rebased from VODKA 0.8.1 onto VODKA 0.9.2. This brings the upstream 0.9.2 feature set: Ray Reconstruction and raw reflections, Neural Rendering (DLSS 5) with its resolution/passes/style/strength/detail/auto-mask/preset controls, Reflex 2 Frame Warp, smooth frame pacing, texture sharpness, 16x anisotropic filtering, full-detail reflections, DualSense controller settings and remapping, mod profiles, and the reworked GPU pipeline admission model (the PC decides the worker count, free memory only moves admission).
- **Pivo additions kept on top of 0.9.2:** warm-start manifest pre-skip (`pre_skip_manifest`), borrowed-key pipeline lookup and bounded pipeline-name index, cut-PSO predictions on by default, wider 6 GiB+ VRAM reserve, bounded root signature cache, CPU/RAM-scaled in-world pipeline concurrency, and the Pivo in-game look (Honey default theme, PIVO branding and version in the F9/F10 menus).
- **Launcher — PS5 Pro profile:** the console profile selector now offers Series S, Series X and PS5 Pro. PS5 Pro applies Series X plus the VODKA 0.9.2 Pro detail overrides (Ray Reconstruction on NVIDIA, Reflex Boost on NVIDIA); switching away removes the overrides still at their Pro values.
- **Launcher — VODKA 0.9.2 settings:** the Pivo launcher profile now also covers smooth frame pacing, ray reconstruction, raw and full reflections, the Neural Rendering options, frame warp and reach, texture sharpness, anisotropic filtering and the Pro detail settings, written into `settings.ini`.
- **Launcher — settings profiles:** the Settings → Game profile page has a settings profile bar (VODKA 0.9.2 style): pick a named profile, create / rename / delete it, import a profile from JSON and export it to JSON; named profiles are stored in `<data>\profiles.json`, import accepts Pivo and VODKA 0.9.2 profile files.
- **Version:** runtime and launcher report 1.8.0.

## 1.7.7 — 2026-12-25

### Improved
- **GPU pipeline preparation (warm start):** listed pipelines whose manifest blob is already on disk are now passed over before queueing when preload is not allowed right now (`Pending::pre_skip_manifest`), so a warm start no longer queues tens of thousands of no-op jobs (they are counted separately as `pre_skipped`).
- **Pipeline workers:** the steady worker pool is now sized by CPU and installed RAM instead of the transient free RAM at start; workers above the startup burst sleep during bulk building and join gameplay up to the in-world cap (previously they could retire early, leaving the game with only the burst count — e.g. 2 workers on a busy 32-thread PC). Reserve workers in `retire_worker` are counted from `max(initial, steady)`.
- **In-world pipeline concurrency:** the default is raised from `(logical / 6).clamp(1, 3)` to `(logical / 3).clamp(1, 8)`, capped by the installed-RAM table (still overrideable via `LARP_IN_WORLD_PIPELINE_WORKERS`).
- **Root signature cache:** bounded to 1024 entries (`root_cache_trim`): entries of other devices are dropped first when full, then the cache is cleared — no unbounded retention after a recreated device.
- **VRAM reserve on small cards:** the texture-heap reserve uses the original VODKA figures (budget/16, 256–1024 MiB) below 6 GiB of VRAM; from 6 GiB up Pivo's wider budget/12 (320–1280 MiB) is kept.
- **Movie prompt cache:** `own_movie` now evicts the oldest entry instead of leaking a new copy of the same movie on every call once `MOST_DRAWN` is reached.

### Changed
- **Build:** `.cargo/config.toml` enables `-Ctarget-cpu=native` for local builds; `scripts/build-pivo-pgo.ps1` repeats it in both PGO builds, builds the training pass with LTO off and 16 codegen units, and restores `RUSTFLAGS` afterwards. The published win64 archive keeps the generic x86-64 baseline (rustflags override) so it runs on any CPU.

## 1.7.6 — 2026-12-24

### Fixed
- **Game crashed on launch (`GAME CLOSED`, `0x887E0003`):** `pivo.exe` uses the Direct3D 12 Agility SDK (exported `D3D12SDKVersion = 620`, `D3D12SDKPath = .\D3D12\`), so it needs `D3D12\D3D12Core.dll` next to it. The 1.7.3–1.7.5 win64 archives did not ship the runtime libraries (`D3D12\`, `dlss\`, `streamline\`, `xess\`, `mfg\`, `fsr\`, `SDL3.dll`), so a fresh install or auto-update crashed immediately with `The D3D12 SDK version configuration of the host exe is invalid. (0x887E0003)`. The win64 archive now includes the verified runtime set (Agility SDK 1.620.2, DLSS 310.9.16 with Ray Reconstruction, DLSS INT8, Streamline 2.14.16, Universal MFG-Unlocker 1.7.3, AMD FidelityFX SDK 2.4.0, Intel XeSS SDK 3.0.2, SDL3 3.4.20).
- **Launcher error message:** `find_last_error` now also reads `logs/play.log.err` (the runtime prints `Error: ...` there), so the launcher shows the real reason instead of a bare `GAME CLOSED`.

## 1.7.5 — 2026-12-24

### Fixed
- **In-game version showed VODKA 0.8.1:** the F9 header pill and F10 footer (`PIVO 0.8.1`) read the runtime package version (`apps/larp` = 0.8.1). The runtime package version is now aligned with Pivo: **1.7.5**, so the in-game overlay, `pivo --version` and the startup log all report 1.7.5.
- Preview screenshots (`crates/larp-overlay/examples/preview.rs`) now also render version 1.7.5 instead of 0.7.8-beta.4.

## 1.7.4 — 2026-12-24

### Changed
- **New Pivo in-game interface (F9 performance overlay, F10 settings menu, notices):** the menus were drawn in VODKA's old visual language (slanted slabs, italic figures, flat strips) and are now rebuilt in Pivo's own style:
  - round amber Pivo mark with an inner ring; `PIVO` wordmark with the version in a rounded pill;
  - upright headline figures (Heading face), amber `FPS` caption, right-aligned `real FPS` column, arrow `→` between render and output resolutions, frame-generation badge as an outlined pill;
  - graph caption with an accent bullet and a millisecond pill, low-frame stats in a soft card, limiter card with an amber (or warning) rail, resource meters filled with the accent colour;
  - F10: rounded pill tabs (no leaning slabs), uppercase group headings, accent marker on the selected row, pill steppers with dot pips, ringed slider knobs, amber primary buttons, filled key caps, rounded cards (12 px) and 14 px panel corners;
  - notices: amber round warning badge instead of the slanted tab, 14 px corners.
- Hit-testing geometry, opacity handling, keyboard/scroll behaviour and all overlay APIs are unchanged; `cargo test --release -p larp-overlay` — 46/46.

## 1.7.3 — 2026-12-24

### Fixed
- **Launcher showed version 1.7.0 and kept offering an update:** `APP_VERSION` (`launcher/src-tauri/src/state.rs`) and `VERSION_FALLBACK` (`launcher/src/main.ts`) were still `1.7.0` after the 1.7.1/1.7.2 bumps, so the UI displayed 1.7.0 and `check_update` compared latest 1.7.2 against 1.7.0. Both now report **1.7.3**.

## 1.7.2 — 2026-12-24

### Fixed
- **Launcher did not start in 1.7.1:** the release script built the launcher with plain `cargo build --release` without the `tauri/custom-protocol` feature, so the frontend was not embedded into `pivo-launcher.exe`. The hidden main window waited for `ui_ready` from a frontend that never loaded (it pointed at `devUrl`), so nothing appeared.
- `scripts/build-release.ps1` now builds the launcher with `--features tauri/custom-protocol`, so the web UI is always embedded in release builds.

## 1.7.1 — 2026-12-24

### Changed
- **Launcher branding:** a `by sunsetcomp` badge sits right under the Pivo logo in the sidebar (`pv-by`, black text on a honey pill).
- **Build tooling:** `scripts/build-release.ps1` now packages the Pivo names (`pivo.exe`, `pivo-launcher.exe`, `Pivo-<version>-win64.zip`).
- Version bump to **1.7.1** across `package.json`, `Cargo.toml`, `Cargo.lock` and `tauri.conf.json`.

## 1.7.0 — 2026-12-21

### Changed
- **Runtime hot-path GPU allocations:** the unpromoted shader-translation cache is now nested by shader hash so a lookup borrows `self.hash` instead of cloning a composite key on every call.
- **Shared pipeline lookup borrows `&str`:** `shared()` now probes the map by the key string first and clones only when a new pipeline entry is created.
- **Pipeline name index is bounded:** released pipelines leave dead entries that are now swept when an address is reused and every 256 insertions; the index stays bounded by currently-retained pipelines.
- **Post-build slot answers are dropped on buffer release:** `untake` now releases the slot answers keyed at the released buffer's addresses, which previously held `PostBuild` resources for the whole process.

### Verified
- `cargo test --release -p larp-gpu --locked`: 1852 unit tests pass (2 new slot/index tests); the `shipped_replacements` integration test fails in this environment both before and after the change (pre-existing).
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (29 launcher tests).
- `npm run tauri build` produced `pivo-launcher.exe` 1.7.0.

## 1.6.0 — 2026-12-21

### Changed
- **Standalone launcher:** removed the Runners section, third-party launcher selection and alternate skins. Pivo Launcher finds the Pivo runtime (`pivo.exe`), detects the GTA VI folder and starts the game directly.
- **New Pivo Dark interface:** sidebar (Play / Tools / System), hero banner, charcoal cards with amber accents and a bottom launch dock. Removed General chat, AI chat, News and the startup popup.
- **Pivo in-game menus:** F9 performance overlay and F10 settings use the Pivo mark and `PIVO <version>`; the game window title is `PIVO`; Honey is the default palette.

### Added
- **Launcher star reminder:** after the second successful game launch, Pivo asks once (RU/EN/DE/ES) to star the repository. "Later" waits 7 days; state is stored in `ui.json`.
- README: star request near the top and a link in the footer.

### Fixed
- **DLSS NR model paths with 8.3 short names:** short path components are expanded before the folder is compared with the handle-resolved path.
- **Runtime test build:** `shader_output` tests use `CARGO_BIN_EXE_pivo`.

### Verified
- `cargo build --release -p larp` produced `pivo.exe`.
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys), launcher `cargo test` (29 tests).
- `npm run tauri build` produced `pivo-launcher.exe` 1.6.0.
- Game launch verified: launcher -> Pivo runtime -> GTA VI rendered frames.

## 1.5.0 — 2026-12-21

### Changed
- **Runtime PSO prediction:** exact cutscene PSO pairs (`LARP_CUT_PSO_PRELOAD`) are now on by default on native Windows in Auto preload mode, bounded by the existing 64-key limit and memory-headroom checks; set `LARP_CUT_PSO_PRELOAD=0` to disable. The broader `LARP_WARM_SIBLINGS` prediction stays opt-in.
- **Runtime submission release:** non-blocking held-list release (`LARP_OPT_RELEASE_HELD`) is now on by default; queue calls, the helper and the value watcher no longer wait for another drain pass at a held lock. Set `LARP_OPT_RELEASE_HELD=0` for the old behaviour.

### Verified
- `cargo test --locked -p larp-gpu --lib`: 1850 passed (2 unrelated DLSS model-path tests fail in this environment).
- `cargo check --locked -p larp` succeeds; version **1.5.0** across launcher, Rust backend, Tauri config, package manifest, README, banner and site.

## 1.4.0 — 2026-12-21

### Changed
- **FPS-first defaults from profiling:** VRAM budget now defaults to **Auto** (0) in the launcher, all presets and the Rust profile defaults. Pivo writes `streamBudget` / `--stream-budget` only when a manual 512–16384 MB value is selected and removes the old `stream_budget` key at Auto. Profiling on 2026-12-14 showed forced `streamBudget 3800` and `cardBudget 7200` increased VRAM and lowered GPU utilization versus Auto.
- **RT and VSync off by default** for new/reset profiles and for older profiles missing those keys; Auto-Optimize already disabled RT.
- Budget slider, descriptions and What's New now explain Auto VRAM in all four launcher languages.
- Version **1.4.0** across launcher, Rust backend, Tauri config, package manifest, README, banner and site.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (28 launcher tests) and `cargo clippy -- -D warnings`.
- `npm run tauri build` rebuilt `pivo-launcher.exe` 1.4.0 with the Pivo icon.

## 1.3.0 — 2026-12-21

### Fixed
- **Unique users counter:** `register_user` now sends `{ userId }` (Tauri camelCase) instead of `user_id`, so the backend accepts the device ID and updates the shared counter.
- **Overlay language/theme sync:** the overlay now defaults to English (matching the launcher default) instead of Russian when `pivo.lang` is missing. Changing language, theme, custom palette or skin reloads an open overlay, so it never stays on stale labels/colors.

### Code quality
- Removed unused imports, dead variables and dead UI helpers from `main.ts` and `overlay.ts`.
- Enabled `noUnusedLocals` and `noUnusedParameters` in `launcher/tsconfig.json` — TypeScript now rejects dead code in builds and CI.
- Version **1.3.0** across launcher, Rust backend, Tauri config, package manifest, README, banner and site.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (28 launcher tests) and `cargo clippy -- -D warnings`.
- `npm run tauri build` rebuilt `pivo-launcher.exe` 1.3.0 with the Pivo icon.

## 1.2.0 — 2026-12-21

### Changed
- **New Pivo identity:** introduced the beer-mug logo across the project — site, README/banner, launcher header, splash, overlay, port icons, favicon, avatars and the embedded `Pivo Launcher.exe` icon.
- **Rebuilt website:** new responsive design with a clear hero, latest-release card, release history and separate Launcher UI languages vs GitHub Linguist code composition panels.
- **Verified statistics:** the site and README now show only public GitHub data. Removed device/install telemetry, contributors/commit charts and stale claims; downloads are split into total release downloads (all assets) and package zips (launcher + source archives), with auto-updated badges and overview card.
- **Launcher icon tracking:** `launcher/src-tauri/build.rs` now tracks `icons/icon.ico`, so rebuilding always embeds the current application icon.
- **Version reporting:** `pivo_upstream_info` now takes the launcher version from `APP_VERSION` instead of a hardcoded string.
- Updated README, banner, site fallbacks and release metadata for 1.2.0.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` and `cargo clippy -- -D warnings` in `launcher/src-tauri`; `npm run tauri build` rebuilt `pivo-launcher.exe` 1.2.0 with the new icon.

## 1.1.2 — 2026-12-20

### Fixed
- **Pivo Launcher did not open (hidden window).** The previous release binary was built with plain `cargo build --release`, so Tauri compiled without the embedded frontend (`custom-protocol`) and WebView2 tried to load `http://127.0.0.1:1430`, where no Vite server was running. The main window therefore stayed hidden behind `visible: false` forever.
- Launcher is now built with `npm run tauri build` (Tauri CLI, embedded assets + custom protocol) — verified: window opens with title **Pivo**, `Responding=True`, `data/game-dir.txt` and `ui.json` are created on a clean folder.
- README build instructions updated to `npm run tauri build` so future builds cannot repeat the mistake.

### Added
- **Pivo is now a standalone runtime:** `apps/larp` builds `pivo.exe` (renamed from `vodka.exe`). Pivo Launcher detects Pivo runtime folders, `pivo.exe` and `vodka.exe`, and launches the game directly with `pivo.exe run <game_scarlett_master.exe> --execute --console series-s|series-x --stream-budget N -- -skipToIIS` — no second VODKA launcher window needed.
- Runtime kind `pivo` in the launcher (labels, scanning, priority, maintenance, warm-up, logs); legacy `vodka-launcher.exe`-only folders still work as fallback.
- Site rewrite: Pivo is presented as a standalone GTA VI recomp runtime, version comes from the latest Pivo release, legacy `0.x`/`larp` telemetry rows are hidden, copy and spacing polished.

### Changed
- Version bumped to 1.1.2; launcher and runtime changes from 1.1.1 are included.
- README, banner and site copy present Pivo as a standalone runtime (VODKA is the upstream base, not Pivo's version).

## 1.1.1 — 2026-12-20

### Runtime code optimizations (crates/larp-gpu, crates/larp-overlay)
- **Texture LOD policy (`mip_bias.rs`):** Pivo now defaults to a mild `+0.5` sampler LOD bias when `LARP_MIP_BIAS` is unset. Based on saved profiling (`pivo-profiling-20261216`) where the game held 90–95% of 8 GB VRAM while the GPU was not pegged, this trades a touch of texture sharpness for lower texture bandwidth and working set. Opt out with `LARP_MIP_BIAS=off` or `LARP_MIP_BIAS=0`; explicit values and `auto` / `auto-soft` work as before.
- **VRAM headroom (`cardmem.rs`):** texture-heap reserve widened from 1/16 to 1/12 of the budget, bounds raised to 320 MB – 1280 MB. On 8 GB cards this keeps more free VRAM for the compositor (dwm/video wallpaper) and reduces thrash under pressure.
- **Honey by default (`larp-overlay/src/theme.rs`):** the runtime's default overlay palette is now Honey even when launched without `LARP_OVERLAY_THEME`.
- **PGO build script (`scripts/build-pivo-pgo.ps1`):** profile-guided optimization workflow for the runtime (`-Cprofile-generate` → training run → `llvm-profdata merge` → `-Cprofile-use`) on top of the existing Fat LTO + codegen-units=1 release profile.
- Runtime verification: `cargo check -p larp-gpu`, `cargo test -p larp-overlay`, unit tests for the new default bias.

### Launcher
- Pivo Launcher 1.1.1 version bump; UI and features from 1.1.0 unchanged.

## 1.1.0 — 2026-12-20

### Added
- **In-game overlay theme picker:** choose Honey, Ember, Vice, Ocean, Leonida, Obsidian or Zinc in the launcher; the choice is stored in `ui.json` as `overlay_theme` and passed to the runtime via `LARP_OVERLAY_THEME` on launch (and on shader warm-up).
- **Pivo Auto-Optimize:** one click picks a profile from the detected GPU and VRAM (Quality for 15+ GB / high-end cards, Balance for 10+ GB, Speed for 8 GB and below) and turns RT and VSync off for steadier frame times.
- **What's New screen:** appears once after each version change and can be reopened from the side panel; lists the release highlights and links to the GitHub release.

### Changed
- Pivo version line bumped to 1.1.0 (launcher, Rust backend, Tauri config, Cargo manifests, README, banner, release notes).
- Overlay theme fallback keeps full honey tokens so stock VODKA 0.8.1 runtimes show the same palette as Pivo runtimes.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (launcher, including new overlay theme spec test), `cargo clippy -- -D warnings`.
- `cargo test -p larp-overlay` (46 tests), `cargo check -p larp-gpu`.

## 1.0.1 — 2026-12-20

### Added
- **Honey in-game overlay theme:** new `honey` preset in `larp-overlay` — the F10 settings menu, performance HUD and notifications now open in Pivo's warm honey palette.
- Pivo Launcher passes `LARP_OVERLAY_THEME` on every launch (VODKA launcher, direct runtimes and legacy branches) with a full token fallback so even an unmodified VODKA 0.8.1 runtime picks up the colours.
- **Honey Glass launcher design pass:** warm radial glow background, glass header, gradient active tabs, gradient heading, rounded cards with amber borders, tactile hover states, honey scrollbar and focus rings.
- `launcher/src/theme.css` design tokens with the `honey` palette, matched by the overlay CSS-parity test.

### Changed
- Pivo version line bumped to 1.0.1 (launcher, Rust backend, Tauri config, Cargo manifests, README, banner, release notes).

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (25 launcher tests), `cargo clippy -- -D warnings`, `cargo test -p larp-overlay` (theme parity + contrast tests including `honey`).
- `pivo-launcher.exe` rebuilt with the honey `P` icon; runtime crates built in debug check.

## 1.0.0 — 2026-12-20

First public Pivo release, built on VODKA 0.8.1.

### Added
- Pivo Launcher 1.0.0 — rebuilt Tauri 2 desktop front-end with runner auto-detection, hero dashboard, profiles, presets, save import, tweaks with backup/rollback, logs and diagnostics.
- Honey theme accent layer (`launcher/src/pivo.css`): amber `#f2b02a` accents, gradient play button, cream-ink active tabs.
- New Pivo identity: Pivo SVG wordmark, avatar, favicon, 1280×640 project banner and a honey `P` application icon embedded in `pivo-launcher.exe`.
- `PIVOPROF` profile fallback (`data\PIVOPROF\settings.ini`) for FPS, upscaler, frame generation and quality keys when no runtime `settings.ini` is present.
- Runner list now prioritises Pivo folders.
- `pivo_upstream_info` command reporting upstream version, license and launcher build.
- One-time backup `launcher-config.json.pivo-original` before Pivo edits an existing launcher config.
- Upstream VODKA docs archive in `docs/upstream/` and upstream changelog in `docs/UPSTREAM-CHANGELOG.md`.

### Changed
- Launcher product name, identifier (`app.pivo.next`), data directory prefix (`PIVO_BASE_DIR`) and repository links are Pivo-branded.
- Version alignment: launcher and runtime package version 1.0.0; upstream runtime remains VODKA 0.8.1.
- Launcher default language set remains 15 locales; stale LarpX strings removed from de/es/uk language packs and the example Lua plugin.

### Verified
- Frontend: `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys, 194 static keys, no duplicates).
- Backend: `cargo test` (25 tests), `cargo clippy -- -D warnings`, release build of `pivo-launcher.exe`.