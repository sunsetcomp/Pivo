# Pivo 1.8.0

## Changed

- **VODKA 0.9.2 base:** the runtime is rebased from VODKA 0.8.1 onto VODKA 0.9.2. This brings the upstream 0.9.2 feature set:
  - **Ray Reconstruction** and **raw reflections**, **full-detail reflections**, **16x anisotropic filtering**, **texture sharpness** and **smooth frame pacing**.
  - **Neural Rendering (DLSS 5)** with its resolution, passes, style, strength, detail, local tone, skin detail, auto-mask and preset controls.
  - **Reflex 2 Frame Warp** with reach, **DualSense** controller settings and remapping, **mod profiles**.
  - Reworked **GPU pipeline admission**: the PC (CPU + installed RAM) decides the worker count, free memory only moves admission.
- **Pivo additions kept on top of 0.9.2:** warm-start manifest pre-skip (`pre_skip_manifest`), borrowed-key pipeline lookup and bounded pipeline-name index, cut-PSO predictions on by default, wider 6 GiB+ VRAM reserve, bounded root signature cache, CPU/RAM-scaled in-world pipeline concurrency, and the Pivo in-game interface (Honey default theme, PIVO branding and version in the F9 performance overlay and F10 settings menu).
- **Launcher — PS5 Pro profile:** the console profile selector now offers **Series S**, **Series X** and **PS5 Pro**. PS5 Pro applies Series X plus the VODKA 0.9.2 Pro detail overrides (Ray Reconstruction on NVIDIA, Reflex Boost on NVIDIA); switching away removes the overrides still at their Pro values.
- **Launcher — VODKA 0.9.2 settings:** the Pivo launcher profile now also covers smooth frame pacing, ray reconstruction, raw and full reflections, the Neural Rendering options, frame warp and reach, texture sharpness, anisotropic filtering and the Pro detail settings, written into `settings.ini`.
- **Launcher — settings profiles (VODKA 0.9.2 style):** Settings → Game profile now has a profile bar: pick a named profile, create / rename / delete it, **import** a profile from JSON and **export** it to JSON. Named profiles are stored in `<data>\profiles.json`; import accepts Pivo profile JSON and exported VODKA 0.9.2 profiles (`launch` / `settings`).
- **Version:** runtime and launcher report **1.8.0**; the in-game F9/F10 menus show `PIVO 1.8.0`.

## Verified

- `pivo.exe --version` → `pivo 1.8.0`; launcher built as **1.8.0**.
- `cargo check --release -p larp` (runtime + all crates) passes; launcher frontend builds and its tests pass (8/8).
- Launcher profile bar: create/rename/delete profiles, JSON import/export (Pivo and VODKA 0.9.2 formats); launcher backend `cargo build --release` and frontend `tsc + vite build` pass, tests 8/8.

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.8.0-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.8.0/Pivo-1.8.0-win64.zip) | Pivo Launcher 1.8.0 with data packs, runtime `pivo.exe` 1.8.0 (VODKA 0.9.2 base), runtime libraries (D3D12, DLSS, Streamline, MFG, FSR, XeSS, SDL3), shader replacements and the Pivo icon. |
| [**Pivo-Source-1.8.0.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.8.0/Pivo-Source-1.8.0.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.8.0/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.8.0/banner.png) | Project banner. |

> Extract the archive to a normal folder (for example `Downloads\Pivo-1.8.0-win64`) and start `Pivo Launcher.exe` from there. Game files are not included.
