![Pivo banner](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.1/banner.png)

# 🍯 Pivo 1.1.1

**Runtime code tuning for 8 GB VRAM pressure, plus a PGO path for extra CPU FPS.**

Pivo 1.1.1 focuses on the game runtime itself (`crates/larp-gpu`), using Pivo's saved profiling runs (`pivo-profiling-20261216`) as the starting point.

---

## ⚙️ Runtime code changes

### Texture LOD policy — `crates/larp-gpu/src/mip_bias.rs`
Saved measurements showed the game sitting at **~7.3–7.7 GB of 8.15 GB VRAM (90–95%)** while the GPU was not pinned at 99%. Pivo now applies a mild **`+0.5` sampler LOD bias** by default when `LARP_MIP_BIAS` is unset:
- samples slightly lower-resolution mips → less texture bandwidth and cache pressure
- opt out with `LARP_MIP_BIAS=off` or `LARP_MIP_BIAS=0`
- explicit numbers and `auto` / `auto-soft` behave exactly as before

### VRAM headroom — `crates/larp-gpu/src/cardmem.rs`
The streamed-texture heap reserve was widened from **1/16 to 1/12** of the card budget, with bounds raised to **320 MB – 1280 MB**. On 8 GB cards the compositor (dwm / video wallpaper) shares the same memory; a larger reserve trims dead texture capacity earlier and reduces pressure spikes.

### Honey default — `crates/larp-overlay/src/theme.rs`
The runtime now starts with the **Honey** palette even without `LARP_OVERLAY_THEME`, so the F10 menu stays honey when launched directly.

### PGO build script — `scripts/build-pivo-pgo.ps1`
Pivo already compiles the runtime with **Fat LTO + codegen-units = 1**. The new script adds a profile-guided optimization workflow:
1. instrumented build (`-Cprofile-generate`)
2. your training run
3. `llvm-profdata merge`
4. final LTO build with `-Cprofile-use`

CPU-bound scenes typically gain a few percent to low double digits; GPU-bound scenes change little.

---

## 📦 Downloads

| Asset | What it is |
| --- | --- |
| [**Pivo-1.1.1-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.1/Pivo-1.1.1-win64.zip) | Ready-to-run Pivo Launcher 1.1.1 with data packs and honey `P` icon. |
| [**Pivo-Source-1.1.1.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.1/Pivo-Source-1.1.1.zip) | Full runtime + launcher source, including the runtime tuning and PGO script. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.1/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.1.1/banner.png) | Project banner (1280×640). |

> No game files or prebuilt VODKA binaries are bundled — build the runtime from `Pivo-Source-1.1.1.zip` or use it with your runtime tree.

---

## ✅ Verification

- `cargo check -p larp-gpu` — clean ✔
- `cargo test -p larp-overlay` — 46 tests passed ✔
- `cargo tests` for `larp-gpu` mip-bias / card-memory helpers — passed ✔
- Launcher: `npm run build`, `npm test` (8), `check:i18n`, `cargo test` (26), `cargo clippy -- -D warnings`, `cargo build --release` ✔

> Note: I did not run the full game for a new A/B capture in this session. The tuning targets the measured VRAM pressure and texture bandwidth; test on your hardware and set `LARP_MIP_BIAS=off` if you prefer maximum texture sharpness.

---

## 💛 Credits & License

Community fork of [VODKA](https://github.com/skuza/vodka) 0.8.1 by **skuza** and contributors.  
Runtime tuning, Honey overlay, Honey Glass design and packaging by **sunsetcomp**.

Licensed under **GPL-3.0-or-later**. Not affiliated with Rockstar Games or Take-Two Interactive.

**Full changelog:** [CHANGELOG.md](https://github.com/sunsetcomp/Pivo/blob/main/CHANGELOG.md)
