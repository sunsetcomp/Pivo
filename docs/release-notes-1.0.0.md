Pivo 1.0.0 — first public release (fork of VODKA 0.8.1)

Pivo pairs the VODKA 0.8.1 runtime core with a rebuilt desktop launcher in a warm honey palette.

Highlights
- Pivo Launcher 1.0.0 (Tauri 2): auto-detects VODKA / Larp / CNF-Larp / direct runtimes, writes profiles for FPS, VRAM budget, upscaler, frame generation and texture detail.
- PIVOPROF fallback: settings are saved even when the runtime has no settings.ini yet (data\PIVOPROF\settings.ini).
- Honey theme accents, Pivo logo, avatar and favicon.
- Config safety: existing launcher-config.json is backed up once as launcher-config.json.pivo-original.
- Runner list prioritises Pivo folders and reports upstream info (VODKA 0.8.1, GPL-3.0-or-later).
- 15 UI languages, save import, presets, tweaks with rollback, diagnostics, logs, overlays and tools.

Verified
- npm run build, npm test (8), npm run check:i18n (359 keys)
- cargo test (25), cargo clippy -- -D warnings
- pivo-launcher.exe released

Based on VODKA 0.8.1 by skuza. License: GPL-3.0-or-later.
Full changelog: CHANGELOG.md