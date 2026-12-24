# Pivo 1.7.6

## Fixed

- **Game crashed on launch (`GAME CLOSED`, `0x887E0003`):** `pivo.exe` uses the Direct3D 12 Agility SDK (exported `D3D12SDKVersion = 620`, `D3D12SDKPath = .\D3D12\`), so it needs `D3D12\D3D12Core.dll` next to it. The 1.7.3–1.7.5 win64 archives did not ship the runtime libraries (`D3D12\`, `dlss\`, `streamline\`, `xess\`, `mfg\`, `fsr\`, `SDL3.dll`), so a fresh install or launcher auto-update crashed immediately with `The D3D12 SDK version configuration of the host exe is invalid. (0x887E0003)`.
  The win64 archive now includes the verified runtime set next to `pivo.exe`:
  - `D3D12\` — Microsoft Direct3D 12 Agility SDK 1.620.2 (`D3D12Core.dll`)
  - `dlss\` — NVIDIA DLSS 310.9.16 + Ray Reconstruction (`nvngx_dlss.dll`, `nvngx_dlssd.dll`)
  - `dlss-int8\` — DLSS INT8 Accelerator 0.4.3-bugfix2
  - `streamline\` — NVIDIA Streamline 2.14.16 (`sl.interposer.dll`, `nvngx_dlssg.dll`, …)
  - `mfg\` — Universal MFG-Unlocker 1.7.3
  - `fsr\` — AMD FidelityFX SDK 2.4.0
  - `xess\` — Intel XeSS SDK 3.0.2
  - `SDL3.dll` + `sdl3-license.txt` — SDL3 3.4.20
- **Launcher error message:** `find_last_error` now also reads `logs/play.log.err` (the runtime prints `Error: ...` there), so the launcher shows the real reason instead of a bare `GAME CLOSED`.

## Included from 1.7.5

- In-game overlay shows Pivo **1.7.6** instead of upstream VODKA `0.8.1` (runtime package version aligned with Pivo).

## Verified

- `pivo.exe --version` → `pivo 1.7.6`; launcher built as **1.7.6**.
- Runtime libraries verified by `scripts/get-runtimes.ps1` (SHA-256 and Authenticode signatures).

## Downloads

| File | Description |
| --- | --- |
| [**Pivo-1.7.6-win64.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.6/Pivo-1.7.6-win64.zip) | Pivo Launcher 1.7.6 with data packs, runtime `pivo.exe`, all runtime libraries (D3D12, DLSS, Streamline, MFG, FSR, XeSS, SDL3), shader replacements and the Pivo icon. |
| [**Pivo-Source-1.7.6.zip**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.6/Pivo-Source-1.7.6.zip) | Pivo runtime and launcher source code. |
| [**SHA256SUMS.txt**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.6/SHA256SUMS.txt) | Checksums for both archives. |
| [**banner.png**](https://github.com/sunsetcomp/Pivo/releases/download/v1.7.6/banner.png) | Project banner. |

> Extract the archive to a normal folder (for example `Downloads\Pivo-1.7.6-win64`) and start `Pivo Launcher.exe` from there. Game files are not included.
