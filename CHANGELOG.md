# Pivo Changelog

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