#requires -Version 5.1
<#
.SYNOPSIS
    Build a PGO-optimized Pivo runtime (pivo.exe / vodka runtime) for extra CPU FPS.

.DESCRIPTION
    Profile-guided optimization lets LLVM lay out the hottest recompiler and D3D12
    submission paths from a real play session. Typical gain on CPU-bound scenes is
    a few percent to low double digits; GPU-bound scenes change little.

    Prerequisites:
      rustup component add llvm-tools-preview

.PARAMETER TrainCommand
    Command line that starts the instrumented build and plays a representative scene,
    for example:
        .\scripts\build-pivo-pgo.ps1 -TrainCommand ".\target\pgo-instr\release\pivo.exe run C:\Games\GTA6\game_scarlett_master.exe --execute"

.PARAMETER ProfDir
    Directory for .profraw files (default: target\pgo-data).

.EXAMPLE
    .\scripts\build-pivo-pgo.ps1 -TrainCommand ".\target\pgo-instr\release\pivo.exe run D:\Games\GTA6\game_scarlett_master.exe --execute"
#>
param(
    [Parameter(Mandatory = $true)][string]$TrainCommand,
    [string]$ProfDir = "",
    [string]$TargetDir = ""
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $ProfDir) { $ProfDir = Join-Path $root "target\pgo-data" }
if (-not $TargetDir) { $TargetDir = Join-Path $root "target\pgo-instr" }
New-Item -ItemType Directory -Path $ProfDir -Force | Out-Null
Get-ChildItem -LiteralPath $ProfDir -Filter "*.profraw" -ErrorAction SilentlyContinue | Remove-Item -Force

$sysroot = (& rustc --print sysroot).Trim()
$hostTriple = (& rustc -vV | Select-String -Pattern '^host:').ToString().Split(' ')[1].Trim()
$profdata = Join-Path $sysroot "lib\rustlib\$hostTriple\bin\llvm-profdata.exe"
if (-not (Test-Path -LiteralPath $profdata)) {
    $cmd = Get-Command llvm-profdata -ErrorAction SilentlyContinue
    if ($cmd) { $profdata = $cmd.Source }
}
if (-not (Test-Path -LiteralPath $profdata)) {
    throw "llvm-profdata not found. Run: rustup component add llvm-tools-preview"
}

$profForward = ($ProfDir -replace '\\', '/')
$oldRustFlags = $env:RUSTFLAGS
try {
    Write-Host "[1/4] Building instrumented runtime (LTO off, 16 codegen units for a faster training build)..."
    # RUSTFLAGS replaces .cargo/config.toml's target rustflags, so repeat
    # -Ctarget-cpu=native here for both builds.
    $env:RUSTFLAGS = "-Cprofile-generate=$profForward -Ctarget-cpu=native"
    $env:CARGO_PROFILE_RELEASE_LTO = "off"
    $env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS = "16"
    & cargo build --release -p larp --target-dir $TargetDir
    if ($LASTEXITCODE -ne 0) { throw "instrumented build failed" }

    Write-Host "[2/4] Training run: $TrainCommand"
    Push-Location $root
    try { Invoke-Expression $TrainCommand } finally { Pop-Location }
    $raw = @(Get-ChildItem -LiteralPath $ProfDir -Filter "*.profraw" -ErrorAction SilentlyContinue)
    if ($raw.Count -eq 0) { throw "No .profraw files in $ProfDir. The instrumented runtime did not run or wrote profiles elsewhere." }

    Write-Host "[3/4] Merging $($raw.Count) profile file(s)..."
    $merged = Join-Path $ProfDir "pivo.profdata"
    & $profdata merge -output=$merged @($raw | ForEach-Object { $_.FullName })
    if ($LASTEXITCODE -ne 0) { throw "llvm-profdata merge failed" }

    Write-Host "[4/4] Building final LTO release runtime with profile data..."
    # The final build must use the repository's Fat LTO + codegen-units = 1.
    Remove-Item Env:CARGO_PROFILE_RELEASE_LTO -ErrorAction SilentlyContinue
    Remove-Item Env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS -ErrorAction SilentlyContinue
    $profUse = ($merged -replace '\\', '/')
    $env:RUSTFLAGS = "-Cprofile-use=$profUse -Cllvm-args=-pgo-warn-missing-function -Ctarget-cpu=native"
    & cargo build --release -p larp
    if ($LASTEXITCODE -ne 0) { throw "PGO release build failed" }
    Write-Host "Done. Optimized runtime: $root\target\release\pivo.exe"
} finally {
    if ($null -eq $oldRustFlags) {
        Remove-Item Env:RUSTFLAGS -ErrorAction SilentlyContinue
    } else {
        $env:RUSTFLAGS = $oldRustFlags
    }
    Remove-Item Env:CARGO_PROFILE_RELEASE_LTO -ErrorAction SilentlyContinue
    Remove-Item Env:CARGO_PROFILE_RELEASE_CODEGEN_UNITS -ErrorAction SilentlyContinue
}