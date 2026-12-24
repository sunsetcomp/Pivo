fn main() {
    println!("cargo:rerun-if-changed=icons/icon.ico");
    build_id();
    tauri_build::build()
}

/// Embeds `VODKA_BUILD_ID` (set by `scripts/build-release.ps1`) as `BUILD_ID`
/// in `main.rs` so the release script can verify the packaged launcher binary
/// was produced by this build and is not stale.
fn build_id() {
    println!("cargo:rerun-if-env-changed=VODKA_BUILD_ID");
    let id = std::env::var("VODKA_BUILD_ID").ok().filter(|v| !v.is_empty());
    println!("cargo:rustc-env=VODKA_BUILD_ID={}", id.as_deref().unwrap_or("dev"));
}
