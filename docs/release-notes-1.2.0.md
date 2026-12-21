![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.2.0/banner.png)

# 🍯 Pivo 1.2.0 — New beer logo, verified stats & redesigned site

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's new in 1.2.0

### New Pivo identity
- **New beer-mug Pivo logo** everywhere it belongs: the repository README, project banner, site logo/favicon/OG image, launcher header and splash, in-game overlay, chat avatar, port icon and the embedded `Pivo Launcher.exe` icon.
- Fresh 1280×640 banner and matching overview statistics card with the new logo.
- The old honey “P” mark has been replaced across all assets.

### Rebuilt website & verified statistics
- **New responsive site design:** hero with latest-release card, verified stats strip, feature grid, release history, separate language panels and download panel.
- **Removed unverifiable counters:** device/install telemetry, DAU/WAU/MAU, contributors and commit-activity charts are gone from the site, `stats.json`, overview card and README. Only public GitHub API data is shown.
- **Honest downloads:** main **Downloads** counter matches GitHub's total release-asset counter (93 at release time), with a separate **Package zips** counter for launcher/source archives only (32) and a launcher/source split in release history.
- **Languages corrected:** the launcher supports **4 UI languages** (English, Русский, Deutsch, Español) according to `launcher/src/i18n.ts`, shown separately from GitHub Linguist code composition (HLSL, Rust, C++, TypeScript, CSS…).
- README badges and the auto-generated `overview.svg` card now use the verified counters; the stats workflow refreshes them automatically.

### Launcher & build fixes
- **Icon tracking:** `launcher/src-tauri/build.rs` now declares `cargo:rerun-if-changed=icons/icon.ico`, so rebuilding always embeds the current application icon instead of a cached old one.
- **Version source of truth:** `pivo_upstream_info` now reports the launcher version from `APP_VERSION` instead of a hardcoded `1.1.2` string.
- **Version 1.2.0** across launcher, Rust backend, Tauri config, package manifest and site fallbacks.
- `Pivo Launcher.exe` rebuilt with `npm run tauri build` — embedded frontend, new icon, version 1.2.0.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (25 launcher tests) and `cargo clippy -- -D warnings`.
- `npm run tauri build` — rebuilt `pivo-launcher.exe` 1.2.0; new icon verified by extracting it from the executable.
- Site workflow deployed successfully; live site and README show verified GitHub data.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.2.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.2.0/Pivo-1.2.0-win64.zip) | Ready-to-run Pivo Launcher 1.2.0 with data packs and the new Pivo icon. |
| [**Pivo-Source-1.2.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.2.0/Pivo-Source-1.2.0.zip) | Full runtime + launcher source. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.2.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.2.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive or place `Pivo Launcher.exe` beside your Pivo runtime.

### Upgrade from 1.1.2
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact.
