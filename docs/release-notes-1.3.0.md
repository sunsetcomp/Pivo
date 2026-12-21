![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.3.0/banner.png)

# 🍯 Pivo 1.3.0 — reliability fixes & stricter frontend checks

**A reworked and optimized fork of VODKA — standalone GTA VI recomp runtime and Windows desktop front-end.**

## What's new in 1.3.0

### Fixed
- **Unique users counter:** the Statistics screen now calls `register_user` with `{ userId: ... }` (Tauri's camelCase argument). Previously the snake_case `user_id` key was rejected by Tauri, so the backend never received the device ID and the shared unique-user counter was not updated.
- **Overlay language/theme sync:** the in-game overlay now defaults to **English** (matching the launcher default) instead of Russian when `pivo.lang` is missing. Changing language, theme, custom palette or skin in the launcher now reloads an open overlay, so it never stays on old labels and colors.

### Code quality
- Removed unused imports, dead state variables and unused UI helpers from `main.ts` and `overlay.ts`.
- Enabled `noUnusedLocals` and `noUnusedParameters` in `launcher/tsconfig.json`; TypeScript builds now fail on dead locals/parameters, preventing leftovers from piling up again.
- **Version 1.3.0** across launcher, Rust backend, Tauri config, package manifest, README, banner and site.

### Rebuilt
- `Pivo Launcher.exe` rebuilt with `npm run tauri build` (embedded frontend) — version 1.3.0, with the Pivo beer-mug icon.
- New 1.3.0 banner (1280×640) and updated website fallbacks.

### Verified
- `npm run build`, `npm test` (8 tests), `npm run check:i18n` (359 keys).
- `cargo test` (28 launcher tests) and `cargo clippy -- -D warnings`.
- Icon extracted from the release executable; site workflow and release assets verified.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.3.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.3.0/Pivo-1.3.0-win64.zip) | Ready-to-run Pivo Launcher 1.3.0 with data packs and the Pivo icon. |
| [**Pivo-Source-1.3.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.3.0/Pivo-Source-1.3.0.zip) | Full runtime + launcher source. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.3.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.3.0/banner.png) | Project banner (1280×640). |

> No game files or prebuilt runtime binaries are bundled. Build `pivo.exe` from the source archive or place `Pivo Launcher.exe` beside your Pivo runtime.

### Upgrade from 1.2.0
Unpack the new archive over the old folder or replace `Pivo Launcher.exe`; your `data/` folder with settings, profiles and presets stays intact.
