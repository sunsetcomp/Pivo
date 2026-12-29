use crate::state::AppState;
use crate::util;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};

const SKIP_DIRS: &[&str] = &[
    "windows", "programdata", "$recycle.bin", "system volume information", "recovery",
    "perflogs", "appdata", "windowsapps", "node_modules", ".git", ".cache", "users",
    "driverstore", "winsxs", "program files", "program files (x86)", "common files",
    "windows.old", "$windows.~bt", "$windows.~ws", "onedrive", "yandex.disk", "dropbox", "msocache",
    "boot", "efi", "config.msi", "documents and settings", "application data", "local settings",
    "intel", "amd", "nvidia", "temp", "tmp", "inetcache", "temporary internet files", "packages",
    "cache", "data", "logs", "shaders", "pipelines", "dlss", "fsr", "streamline", "webview",
    "target", "dist",
];

const HINT_NAMES: &[&str] = &[
    "larp", "larpcity", "cnf", "cnf-larp", "vodka", "pivo", "gta", "gta6", "gta vi", "recomp",
    "rockstar", "game", "games", "port", "ports", "whiskey", "gimzzy", "clancy", "insaneramzes",
];

fn leaf(p: &Path) -> String {
    p.file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string()
}

fn is_reparse(entry: &fs::DirEntry) -> bool {
    if let Ok(ft) = entry.file_type() {
        if ft.is_symlink() {
            return true;
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if let Ok(md) = entry.metadata() {
            if md.file_attributes() & 0x400 != 0 {
                return true;
            }
        }
    }
    false
}

fn hint_rank(name: &str) -> u8 {
    let l = name.to_lowercase();
    if HINT_NAMES.iter().any(|h| l == *h || l.starts_with(h)) { 0 } else { 1 }
}

pub fn is_launcher_folder(p: &Path) -> bool {
    let l = leaf(p).to_lowercase();
    let runtime_here = p.join("pivo.exe").exists() || p.join("vodka.exe").exists();
    if runtime_here {
        return false;
    }
    p.join("Pivo Launcher.exe").exists()
        || p.join("pivo-launcher.exe").exists()
        || p.join("Pivo.ps1").exists()
        || l == "larpstarter"
}

/// Runtime folders extracted by the Explorer zip preview live in %TEMP% and
/// usually contain only the file the user double-clicked.
fn is_temp_zip_runtime(p: &Path) -> bool {
    let tmp = std::env::temp_dir().to_string_lossy().to_lowercase();
    let pl = p.to_string_lossy().to_lowercase();
    if !pl.starts_with(tmp.trim_end_matches('\\')) {
        return false;
    }
    let name = leaf(p).to_lowercase();
    name.contains(".zip") || name.starts_with("pivo-update")
}

/// pivo.exe is built against the Agility D3D12 SDK and loads SDL3, so a folder
/// without them starts pivo.exe only to fail with 0x887E0003.
pub fn pivo_runtime_complete(p: &Path) -> bool {
    p.join("D3D12").join("D3D12Core.dll").exists() && p.join("SDL3.dll").exists()
}

fn is_console_exe(path: &Path) -> bool {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(mut f) = fs::File::open(path) else {
        return false;
    };
    let mut dos = [0u8; 0x40];
    if f.read_exact(&mut dos).is_err() || &dos[0..2] != b"MZ" {
        return false;
    }
    let pe_off = u32::from_le_bytes([dos[0x3c], dos[0x3d], dos[0x3e], dos[0x3f]]) as u64;
    if f.seek(SeekFrom::Start(pe_off)).is_err() {
        return false;
    }
    let mut hdr = [0u8; 0x60];
    if f.read_exact(&mut hdr).is_err() || &hdr[0..4] != b"PE\0\0" {
        return false;
    }
    // Optional header starts at +24, Subsystem is at +68 -> PE + 92. 3 = Windows CUI (console runtime), 2 = GUI (old Tauri launcher).
    u16::from_le_bytes([hdr[92], hdr[93]]) == 3
}

pub fn kind_of(path: &str) -> &'static str {
    let p = Path::new(path);
    if !p.is_dir() || is_launcher_folder(p) {
        return "none";
    }
    // Pivo is a standalone launcher: its runtime is the console binary pivo.exe based on VODKA.
    // The old GUI launcher (Pivo.exe, subsystem 2) is not a runtime and must never be started with run args.
    let exe = p.join("pivo.exe");
    if exe.exists() && is_console_exe(&exe) {
        return "pivo";
    }
    "none"
}

fn scan_roots(base: &Path) -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    let mut push = |p: PathBuf| {
        if !p.as_os_str().is_empty() && p.exists() && !roots.contains(&p) {
            roots.push(p);
        }
    };
    let mut cur = Some(base.to_path_buf());
    for _ in 0..5 {
        if let Some(c) = cur {
            push(c.clone());
            cur = c.parent().map(|p| p.to_path_buf());
        }
    }
    let home = std::env::var("USERPROFILE").unwrap_or_default();
    let public = std::env::var("PUBLIC").unwrap_or_else(|_| "C:\\Users\\Public".to_string());
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| format!("{}\\AppData\\Local", home));
    for d in [
        format!("{}\\Desktop", home),
        format!("{}\\Downloads", home),
        format!("{}\\Documents", home),
        format!("{}\\Saved Games", home),
        format!("{}\\Desktop", public),
        format!("{}\\Documents", public),
        format!("{}\\Programs", local),
        home.clone(),
    ] {
        push(PathBuf::from(&d));
    }
    for c in b'A'..=b'Z' {
        push(PathBuf::from(format!("{}:\\", c as char)));
    }
    for c in b'C'..=b'Z' {
        for name in ["Games", "Game", "Ports", "Recomp", "GTA"] {
            push(PathBuf::from(format!("{}:\\{}", c as char, name)));
        }
    }
    roots
}

fn copy_base_name(name: &str) -> Option<String> {
    let t = name.trim_end();
    if !t.ends_with(')') {
        return None;
    }
    let open = t.rfind('(')?;
    let inside = &t[open + 1..t.len() - 1];
    if inside.is_empty() || !inside.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    let base = t[..open].trim_end();
    if base.is_empty() {
        None
    } else {
        Some(base.to_string())
    }
}

pub fn scan_runners(base: &Path, deep: bool) -> Vec<(String, String, String)> {
    let mut res: Vec<(String, String, String)> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let home = std::env::var("USERPROFILE").unwrap_or_default().to_lowercase();
    for root in scan_roots(base) {
        let rl = root.to_string_lossy().to_string();
        let low = rl.trim_end_matches('\\').to_lowercase();
        if !seen.contains(&low) {
            let k = kind_of(&rl);
            if k != "none" && !(is_temp_zip_runtime(&root) && root != base) {
                seen.insert(low.clone());
                res.push((rl.clone(), leaf(&root), k.to_string()));
            }
        }
        let is_drive = rl.len() <= 3;
        let lf = leaf(&root).to_lowercase();
        let (max_depth, budget): (usize, usize) = if is_drive {
            (if deep { 6 } else { 4 }, if deep { 9000 } else { 2200 })
        } else if low == home {
            (if deep { 4 } else { 3 }, if deep { 2500 } else { 900 })
        } else if lf == "desktop" || lf == "downloads" || lf == "documents" || lf == "saved games" {
            (if deep { 6 } else { 4 }, if deep { 3500 } else { 1300 })
        } else if lf == "games" || lf == "game" || lf == "gta" || lf == "ports" || lf == "recomp" || lf == "programs" {
            (if deep { 6 } else { 5 }, if deep { 3500 } else { 1200 })
        } else {
            (if deep { 5 } else { 3 }, if deep { 2200 } else { 600 })
        };
        let mut queue: std::collections::VecDeque<(PathBuf, usize)> = std::collections::VecDeque::new();
        queue.push_back((root, 0));
        let mut visited = 0usize;
        let mut queued: HashSet<String> = HashSet::new();
        while let Some((dir, lvl)) = queue.pop_front() {
            if lvl >= max_depth || visited >= budget {
                continue;
            }
            let kids = match fs::read_dir(&dir) {
                Ok(r) => r,
                Err(_) => continue,
            };
            for k in kids.flatten() {
                let is_dir = k.file_type().map(|ft| ft.is_dir()).unwrap_or(false);
                if !is_dir || is_reparse(&k) {
                    continue;
                }
                visited += 1;
                if visited > budget {
                    break;
                }
                let kp = k.path();
                let kl = leaf(&kp).to_lowercase();
                if SKIP_DIRS.contains(&kl.as_str()) || is_launcher_folder(&kp) {
                    continue;
                }
                let qkey = kp.to_string_lossy().to_lowercase();
                if !queued.insert(qkey.clone()) {
                    continue;
                }
                let ks = kp.to_string_lossy().to_string();
                let kind = kind_of(&ks);
                if kind == "pivo" {
                    if is_temp_zip_runtime(&kp) && kp != base {
                        continue;
                    }
                    let skey = ks.trim_end_matches('\\').to_lowercase();
                    if seen.insert(skey) {
                        res.push((ks, leaf(&kp), kind.to_string()));
                    }
                } else if kl.starts_with("pivo") && (kl.contains("launcher") || kl.ends_with("-repo")) {
                    // Skip Pivo Launcher / pivo-repo source trees, but keep scanning Pivo runtime folders like "pivo" / "pivo-win64".
                    continue;
                } else if hint_rank(&kl) == 0 {
                    queue.push_front((kp, lvl + 1));
                } else {
                    queue.push_back((kp, lvl + 1));
                }
            }
        }
    }
    // Drop duplicate copies like "vodka-win64 (2)" when the original folder is also found.
    let found_paths: HashSet<String> = res
        .iter()
        .map(|(p, _, _)| p.trim_end_matches('\\').to_lowercase())
        .collect();
    res.retain(|(p, name, _)| {
        let base = match copy_base_name(name) {
            Some(b) => b,
            None => return true,
        };
        let parent = Path::new(p)
            .parent()
            .map(|x| x.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let orig = format!(
            "{}\\{}",
            parent.trim_end_matches('\\'),
            base.to_lowercase()
        );
        !found_paths.contains(&orig)
    });
    res.sort_by_key(|(p, _, k)| {
        let path = Path::new(p);
        let pl = p.to_lowercase();
        let kl = leaf(path).to_lowercase();
        let rank = if *k == "pivo" { -2 } else if pl.contains("pivo") { -1 } else if kl == "larp" || pl.ends_with("\\larp") { 0 } else if pl.contains("cnf") { 1 } else if *k == "vodka" { 2 } else { 3 };
        let incomplete = if *k == "pivo" && !pivo_runtime_complete(path) { 1 } else { 0 };
        (rank, incomplete)
    });
    res
}
pub fn find_game_dir_impl(state: &AppState) -> String {
    let mut hints: Vec<PathBuf> = Vec::new();
    let add = |p: PathBuf, hints: &mut Vec<PathBuf>| {
        if !p.as_os_str().is_empty() && p.exists() && p.is_dir() && !hints.contains(&p) {
            hints.push(p);
        }
    };
    let gd = state.game_dir();
    add(PathBuf::from(gd), &mut hints);
    let base = state.base.as_path();
    for anc in base.ancestors().take(5) {
        add(anc.to_path_buf(), &mut hints);
        add(anc.join("Game"), &mut hints);
        let gg = anc.join("Game").join("Game");
        add(gg, &mut hints);
    }
    let mut runtimes = scan_runners(base, false);
    let cfg_rt = state.runtime();
    if !cfg_rt.is_empty() {
        runtimes.push((cfg_rt, String::new(), String::new()));
    }
    for (rt, _, _) in &runtimes {
        let p = Path::new(rt);
        add(p.to_path_buf(), &mut hints);
        add(p.join("Game"), &mut hints);
        if let Some(par) = p.parent() {
            add(par.to_path_buf(), &mut hints);
            add(par.join("Game"), &mut hints);
            if let Some(gp) = par.parent() {
                add(gp.join("Game"), &mut hints);
            }
        }
        let f = p.join("game-dir.txt");
        if f.exists() {
            for line in util::read_text(&f).lines().take(3) {
                let v = line.trim().trim_matches('"').to_string();
                if !v.is_empty() {
                    add(PathBuf::from(&v), &mut hints);
                }
            }
        }
    }
    let home = std::env::var("USERPROFILE").unwrap_or_default();
    let public = std::env::var("PUBLIC").unwrap_or_else(|_| "C:\\Users\\Public".to_string());
    for d in [
        format!("{}\\Desktop", home),
        format!("{}\\Downloads", home),
        format!("{}\\Documents", home),
        format!("{}\\Desktop", public),
        format!("{}\\Documents", public),
        "C:\\Games".to_string(),
        "D:\\Games".to_string(),
        "E:\\Games".to_string(),
    ] {
        add(PathBuf::from(d), &mut hints);
    }
    for h in &hints {
        if h.join("game_scarlett_master.exe").exists() {
            return h.to_string_lossy().to_string();
        }
        let g = h.join("Game");
        if g.join("game_scarlett_master.exe").exists() {
            return g.to_string_lossy().to_string();
        }
    }
    let mut roots = hints.clone();
    for root in scan_roots(base) {
        if !roots.contains(&root) {
            roots.push(root);
        }
    }
    let mut queue: std::collections::VecDeque<(PathBuf, usize)> = std::collections::VecDeque::new();
    let mut queued: HashSet<String> = HashSet::new();
    for r in &roots {
        let k = r.to_string_lossy().to_lowercase();
        if queued.insert(k) {
            queue.push_back((r.clone(), 0));
        }
    }
    let mut visited = 0usize;
    let budget = if roots.len() > 14 { 9000usize } else { 6000usize };
    while let Some((dir, lvl)) = queue.pop_front() {
        if lvl > 5 || visited > budget {
            continue;
        }
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let mut kids: Vec<fs::DirEntry> = rd.flatten().collect();
        kids.sort_by_key(|e| hint_rank(&leaf(&e.path())));
        for e in kids {
            let p = e.path();
            let is_dir = e.file_type().map(|ft| ft.is_dir()).unwrap_or(false);
            if !is_dir || is_reparse(&e) {
                continue;
            }
            visited += 1;
            if visited > budget {
                break;
            }
            let l = leaf(&p).to_lowercase();
            if SKIP_DIRS.contains(&l.as_str()) || is_launcher_folder(&p) {
                continue;
            }
            let key = p.to_string_lossy().to_lowercase();
            if !queued.insert(key) {
                continue;
            }
            if p.join("game_scarlett_master.exe").exists() {
                return p.to_string_lossy().to_string();
            }
            queue.push_back((p, lvl + 1));
        }
    }
    String::new()
}
pub fn profile_dir(runtime: &str) -> Option<PathBuf> {
    let data = Path::new(runtime).join("data");
    let rd = fs::read_dir(&data).ok()?;
    for e in rd.flatten() {
        if e.path().is_dir() {
            return Some(e.path());
        }
    }
    None
}

pub(crate) fn vodka_config_path(runtime: &str) -> PathBuf {
    let local = Path::new(runtime).join("launcher-config.json");
    if local.exists() {
        return local;
    }
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    Path::new(&appdata).join("app.skuza.vodka").join("launcher-config.json")
}

fn newest_settings_ini(dir: &Path, depth: usize) -> Option<PathBuf> {
    let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
    fn walk(dir: &Path, depth: usize, best: &mut Option<(std::time::SystemTime, PathBuf)>) {
        let Ok(rd) = fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                if depth > 0 {
                    walk(&p, depth - 1, best);
                }
                continue;
            }
            let is_settings = p
                .file_name()
                .and_then(|s| s.to_str())
                .map(|n| n.eq_ignore_ascii_case("settings.ini"))
                .unwrap_or(false);
            if !is_settings {
                continue;
            }
            let Ok(md) = e.metadata() else { continue };
            let t = md.modified().unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            if best.as_ref().map(|(bt, _)| t > *bt).unwrap_or(true) {
                *best = Some((t, p));
            }
        }
    }
    walk(dir, depth, &mut best);
    best.map(|(_, p)| p)
}

fn vodka_settings_ini(runtime: &str) -> Option<PathBuf> {
    let cfg = vodka_config_path(runtime);
    if let Ok(txt) = fs::read_to_string(&cfg) {
        if let Ok(j) = serde_json::from_str::<Value>(&txt) {
            if let Some(d) = j["paths"]["dataDir"].as_str() {
                let dir = PathBuf::from(d);
                if dir.is_dir() {
                    if let Some(p) = newest_settings_ini(&dir, 2) {
                        return Some(p);
                    }
                }
            }
        }
    }
    let local_data = Path::new(runtime).join("data");
    if local_data.is_dir() {
        if let Some(p) = newest_settings_ini(&local_data, 2) {
            return Some(p);
        }
    }
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let root = Path::new(&appdata).join("app.skuza.vodka").join("data");
    if let Ok(rd) = fs::read_dir(&root) {
        for e in rd.flatten() {
            let d = e.path();
            let storage = d.join("storage").join("settings");
            if storage.is_dir() {
                if let Some(p) = newest_settings_ini(&storage, 2) {
                    return Some(p);
                }
            }
            let direct = d.join("settings.ini");
            if direct.exists() {
                return Some(direct);
            }
        }
    }
    None
}

pub fn pivo_profile_ini(runtime: &str) -> PathBuf {
    Path::new(runtime).join("data").join("PIVOPROF").join("settings.ini")
}

fn write_settings_block(si: &Path, v: &Value, fps: &str) {
    for (ini_key, field) in [
        ("upscaler", "upscaler"),
        ("upscaler_mode", "mode"),
        ("frame_generation", "fg"),
        ("frame_generator", "gen"),
        ("reflex", "reflex"),
        ("texture_detail", "tex"),
    ] {
        if let Some(val) = v[field].as_str() {
            if !val.is_empty() {
                util::set_ini(si, ini_key, val);
            }
        }
    }
    util::set_ini(si, "frame_rate", fps);
    util::set_ini(si, "desired_fps", fps);
    if let Some(extra) = v["extra"].as_object() {
        for (ik, f) in EXTRA_KEYS {
            if let Some(val) = extra.get(*f).and_then(|x| x.as_str()) {
                if !val.is_empty() && val != "default" {
                    util::set_ini(si, ik, val);
                }
            }
        }
    }
}

pub fn settings_ini(runtime: &str) -> Option<PathBuf> {
    if matches!(kind_of(runtime), "vodka" | "pivo") {
        if let Some(p) = vodka_settings_ini(runtime) {
            return Some(p);
        }
    }
    profile_dir(runtime).map(|d| d.join("settings.ini")).filter(|p| p.exists())
}

pub fn valid_res(r: &str) -> bool {
    let t = r.trim();
    let Some((w, h)) = t.split_once('x').or_else(|| t.split_once('X')) else { return false };
    let (Ok(w), Ok(h)) = (w.trim().parse::<u32>(), h.trim().parse::<u32>()) else { return false };
    (320..=7680).contains(&w) && (200..=4320).contains(&h)
}

const EXTRA_KEYS: &[(&str, &str)] = &[
    ("draw_scale", "draw_scale"),
    ("crowd_density", "crowd_density"),
    ("traffic_density", "traffic_density"),
    ("motion_blur", "motion_blur"),
    ("depth_of_field", "dof"),
    ("vignette", "vignette"),
    ("heat_haze", "heat_haze"),
    ("dark_edges", "dark_edges"),
    ("aim_vignette", "aim_vignette"),
    ("upscaler_sharpening", "sharpening"),
    ("first_person", "first_person"),
    ("graphics_quality_preset", "gfx_preset"),
    ("directional_shadow_quality", "dir_shadow"),
    ("global_illumination_quality", "gi"),
    ("lighting_quality", "lighting"),
    ("local_shadow_quality", "local_shadow"),
    ("mirror_quality", "mirror"),
    ("particle_quality", "particle"),
    ("reflection_quality", "reflection"),
    ("texture_quality", "texture_q"),
    ("volumetrics_quality", "volumetrics"),
    ("water_quality", "water"),
    ("bvh_quality", "bvh"),
    ("hair_gpu_memory_budget", "hair"),
    ("vehicle_lod_bias", "lod_bias"),
    ("vehicle_hd_count", "hd_count"),
    ("frame_pacing", "frame_pacing"),
    ("ray_reconstruction", "ray_reconstruction"),
    ("raw_reflections", "raw_reflections"),
    ("full_reflections", "full_reflections"),
    ("neural_rendering", "neural_rendering"),
    ("neural_rendering_scale", "neural_rendering_scale"),
    ("neural_rendering_passes", "neural_rendering_passes"),
    ("neural_rendering_style", "neural_rendering_style"),
    ("neural_rendering_strength", "neural_rendering_strength"),
    ("neural_rendering_detail", "neural_rendering_detail"),
    ("neural_rendering_local_tone", "neural_rendering_local_tone"),
    ("neural_rendering_skin_detail", "neural_rendering_skin_detail"),
    ("neural_rendering_auto_mask", "neural_rendering_auto_mask"),
    ("neural_rendering_preset", "neural_rendering_preset"),
    ("frame_warp", "frame_warp"),
    ("frame_warp_reach", "frame_warp_reach"),
    ("texture_sharpness", "texture_sharpness"),
    ("anisotropic_filtering", "anisotropic_filtering"),
    ("ray_directional_shadows", "ray_directional_shadows"),
    ("rt_lod_light_shadows", "rt_lod_light_shadows"),
    ("rt_dynamic_shadows", "rt_dynamic_shadows"),
    ("shadow_soft_shadows", "shadow_soft_shadows"),
    ("directional_screen_space_shadow_quality", "directional_screen_space_shadow_quality"),
    ("subsurface_scatter_quality", "subsurface_scatter_quality"),
    ("tessellation", "tessellation"),
    ("async_compute_enabled", "async_compute_enabled"),
    ("damage_models_enabled", "damage_models_enabled"),
    ("decal_quality", "decal_quality"),
    ("decoration_resolution_shift", "decoration_resolution_shift"),
    ("deepsurface_quality", "deepsurface_quality"),
    ("fur_display_quality", "fur_display_quality"),
    ("hair_simulation_quality", "hair_simulation_quality"),
    ("texture_streaming_quality", "texture_streaming_quality"),
    ("ped_max_texture_quality", "ped_max_texture_quality"),
    ("ped_prop_max_texture_quality", "ped_prop_max_texture_quality"),
    ("pom_quality", "pom_quality"),
    ("shadow_alpha_shadow_quality", "shadow_alpha_shadow_quality"),
    ("shadow_alpha_tinted_shadows", "shadow_alpha_tinted_shadows"),
    ("shadow_grass_shadows", "shadow_grass_shadows"),
    ("shadow_long_shadows", "shadow_long_shadows"),
    ("shadow_particle_shadows", "shadow_particle_shadows"),
    ("tree_tessellation_enabled", "tree_tessellation_enabled"),
    ("vehicle_max_texture_quality", "vehicle_max_texture_quality"),
    ("volumetrics_lighting_quality", "volumetrics_lighting_quality"),
    ("volumetrics_raymarch_resolution_unclamped", "volumetrics_raymarch_resolution_unclamped"),
    ("water_lighting_quality", "water_lighting_quality"),
    ("water_simulation_quality", "water_simulation_quality"),
    ("water_surface_wave_sim_quality", "water_surface_wave_sim_quality"),
    ("weapon_max_texture_quality", "weapon_max_texture_quality"),
    ("map_msaa", "map_msaa"),
    ("vrs_enabled", "vrs_enabled"),
    ("timecycle_quality", "timecycle_quality"),
];

fn profile_draft_path(state: &AppState) -> PathBuf {
    state.data.join("profile-draft.json")
}

fn read_profile_draft(state: &AppState) -> Option<Value> {
    let text = fs::read_to_string(profile_draft_path(state)).ok()?;
    let v: Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    v.is_object().then_some(v)
}

fn save_profile_draft(state: &AppState, v: &Value) -> Value {
    let profile = match v["profile"].as_str() {
        Some("x") => "x",
        Some("pro") => "pro",
        _ => "s",
    };
    if let Ok(mut c) = state.cfg.lock() {
        c.profile = profile.to_string();
    }
    state.save_cfg();
    let mut draft = if v.is_object() { v.clone() } else { json!({}) };
    draft["profile"] = json!(profile);
    let ok = serde_json::to_string_pretty(&draft)
        .ok()
        .map(|s| fs::create_dir_all(state.data.as_path()).is_ok() && fs::write(profile_draft_path(state), s).is_ok())
        .unwrap_or(false);
    json!({
        "ok": ok,
        "draft": true,
        "profile": profile,
        "settings": null,
        "vodka_config": false,
        "options": false
    })
}

pub fn read_profile_value(state: &AppState, runtime: &str) -> Value {
    let mut p = json!({
        "profile": state.profile_choice(),
        "fps": "60", "budget": 0,
        "upscaler": "dlss", "mode": "quality", "fg": "2x", "gen": "dlss",
        "reflex": "boost", "tex": "full", "res": "default"
    });
    if runtime.trim().is_empty() || kind_of(runtime) == "none" {
        if let Some(draft) = read_profile_draft(state) {
            for key in ["profile", "fps", "upscaler", "mode", "fg", "gen", "reflex", "tex", "res"] {
                if let Some(val) = draft[key].as_str() {
                    if !val.is_empty() {
                        p[key] = json!(val);
                    }
                }
            }
            if let Some(budget) = draft["budget"].as_i64() {
                p["budget"] = json!(budget);
            }
            let mut extra = draft["extra"].as_object().cloned().unwrap_or_default();
            if !extra.contains_key("rt") {
                extra.insert("rt".to_string(), json!("off"));
            }
            if !extra.contains_key("vsync") {
                extra.insert("vsync".to_string(), json!("off"));
            }
            p["extra"] = Value::Object(extra);
        } else {
            p["extra"] = json!({"rt": "off", "vsync": "off"});
        }
        return p;
    }
    let opts = Path::new(runtime).join("options.ini");
    if let Some(v) = util::read_ini(&opts, "frame_rate") {
        if ["30", "40", "60"].contains(&v.as_str()) {
            p["fps"] = json!(v);
        }
    }
    if let Some(v) = util::read_ini(&opts, "stream_budget") {
        if let Ok(n) = v.parse::<i64>() {
            if (0..=16384).contains(&n) {
                p["budget"] = json!(n);
            }
        }
    }
    let mut extra = serde_json::Map::new();
    if let Some(si) = settings_ini(runtime) {
        for (ik, f) in EXTRA_KEYS {
            if let Some(v) = util::read_ini(&si, ik) {
                if !v.is_empty() && v != "default" {
                    extra.insert((*f).to_string(), json!(v));
                }
            }
        }
        for (ini_key, field) in [
            ("upscaler", "upscaler"),
            ("upscaler_mode", "mode"),
            ("frame_generation", "fg"),
            ("frame_generator", "gen"),
            ("reflex", "reflex"),
            ("texture_detail", "tex"),
        ] {
            if let Some(v) = util::read_ini(&si, ini_key) {
                if !v.is_empty() && v != "default" {
                    p[field] = json!(v);
                }
            }
        }
        if let Some(v) = util::read_ini(&si, "frame_rate") {
            if ["30", "40", "60"].contains(&v.as_str()) {
                p["fps"] = json!(v);
            }
        }
    }
    if matches!(kind_of(runtime), "vodka" | "pivo") {
        let cfgp = vodka_config_path(runtime);
        if let Ok(t) = fs::read_to_string(&cfgp) {
            if let Ok(j) = serde_json::from_str::<Value>(&t) {
                let l = &j["launch"];
                if let Some(r) = l["resolution"].as_str() {
                    if valid_res(r) {
                        p["res"] = json!(r);
                    }
                }
                if let Some(rt) = l["rt"].as_str() {
                    if rt == "off" || rt == "hardware" {
                        extra.insert("rt".to_string(), json!(rt));
                    }
                }
                if let Some(vs) = l["vsync"].as_bool() {
                    extra.insert("vsync".to_string(), json!(if vs { "on" } else { "off" }));
                }
            }
        }
    }
    if !extra.contains_key("rt") {
        extra.insert("rt".to_string(), json!("off"));
    }
    if !extra.contains_key("vsync") {
        extra.insert("vsync".to_string(), json!("off"));
    }
    p["extra"] = Value::Object(extra);
    p
}

fn apply_vodka_launch_config(runtime: &str, v: &Value) -> bool {
    let cfg = vodka_config_path(runtime);
    if !cfg.exists() {
        return false;
    }
    let Ok(txt) = fs::read_to_string(&cfg) else { return false };
    let Ok(mut j) = serde_json::from_str::<Value>(&txt) else { return false };
    if !j["launch"].is_object() {
        j["launch"] = json!({});
    }
    let mut changed = false;
    let launch = j["launch"].as_object_mut().unwrap();
    if let Some(profile) = v["profile"].as_str() {
        let want = if profile == "x" || profile == "pro" { "series-x" } else { "series-s" };
        if launch.get("console").and_then(|x| x.as_str()) != Some(want) {
            launch.insert("console".into(), json!(want));
            changed = true;
        }
    }
    if let Some(res) = v["res"].as_str() {
        let r = res.trim();
        if valid_res(r) && launch.get("resolution").and_then(|x| x.as_str()) != Some(r) {
            launch.insert("resolution".into(), json!(r));
            changed = true;
        }
    }
    if let Some(budget) = v["budget"].as_i64() {
        if (512..=16384).contains(&budget) {
            if launch.get("streamBudget").and_then(|x| x.as_i64()) != Some(budget) {
                launch.insert("streamBudget".into(), json!(budget));
                changed = true;
            }
        } else if budget <= 0 && launch.contains_key("streamBudget") {
            launch.remove("streamBudget");
            changed = true;
        }
    }
    if let Some(extra) = v["extra"].as_object() {
        if let Some(rt) = extra.get("rt").and_then(|x| x.as_str()) {
            if (rt == "off" || rt == "hardware") && launch.get("rt").and_then(|x| x.as_str()) != Some(rt) {
                launch.insert("rt".into(), json!(rt));
                changed = true;
            }
        }
        if let Some(vs) = extra.get("vsync").and_then(|x| x.as_str()) {
            let want = vs == "on";
            if launch.get("vsync").and_then(|x| x.as_bool()) != Some(want) {
                launch.insert("vsync".into(), json!(want));
                changed = true;
            }
        }
    }
    if !changed {
        return true;
    }
    let bk = cfg.with_extension("json.pivo-original");
    if !bk.exists() {
        let _ = fs::copy(&cfg, &bk);
    }
    if let Ok(out) = serde_json::to_string_pretty(&j) {
        return fs::write(&cfg, out).is_ok();
    }
    false
}

pub fn write_profile_impl(state: &AppState, runtime: &str, v: &Value) -> Value {
    let fps = v["fps"].as_str().unwrap_or("60");
    let budget = v["budget"].as_i64().unwrap_or(0);
    let profile = match v["profile"].as_str() {
        Some("x") => "x",
        Some("pro") => "pro",
        _ => "s",
    };
    if let Ok(mut c) = state.cfg.lock() {
        c.profile = profile.to_string();
    }
    state.save_cfg();
    let opts = Path::new(runtime).join("options.ini");
    util::set_ini(&opts, "frame_rate", fps);
    if (512..=16384).contains(&budget) {
        util::set_ini(&opts, "stream_budget", &budget.to_string());
    } else {
        util::remove_ini(&opts, "stream_budget");
    }
    let mut settings_path: Option<String> = None;
    if let Some(si) = settings_ini(runtime) {
        settings_path = Some(si.to_string_lossy().to_string());
        for (ini_key, field) in [
            ("upscaler", "upscaler"),
            ("upscaler_mode", "mode"),
            ("frame_generation", "fg"),
            ("frame_generator", "gen"),
            ("reflex", "reflex"),
            ("texture_detail", "tex"),
        ] {
            if let Some(val) = v[field].as_str() {
                if !val.is_empty() {
                    util::set_ini(&si, ini_key, val);
                }
            }
        }
        util::set_ini(&si, "frame_rate", fps);
        util::set_ini(&si, "desired_fps", fps);
        if let Some(extra) = v["extra"].as_object() {
            for (ik, f) in EXTRA_KEYS {
                if let Some(val) = extra.get(*f).and_then(|x| x.as_str()) {
                    if !val.is_empty() && val != "default" {
                        util::set_ini(&si, ik, val);
                    }
                }
            }
        }
    }
    if settings_path.is_none() && kind_of(runtime) != "larp" {
        let si = pivo_profile_ini(runtime);
        if let Some(parent) = si.parent() {
            let _ = fs::create_dir_all(parent);
        }
        write_settings_block(&si, v, fps);
        settings_path = Some(si.to_string_lossy().to_string());
    }
    let vodka_cfg = if matches!(kind_of(runtime), "vodka" | "pivo") {
        apply_vodka_launch_config(runtime, v)
    } else {
        false
    };
    json!({
        "ok": true,
        "profile": profile,
        "fps": fps,
        "budget": budget,
        "settings": settings_path,
        "vodka_config": vodka_cfg,
        "options": opts.exists()
    })
}

pub fn pivo_upstream_info() -> Value {
    json!({
        "upstream": "VODKA 0.9.2",
        "license": "GPL-3.0-or-later",
        "profile_ini": "data\\PIVOPROF\\settings.ini",
        "launcher": format!("Pivo Launcher {}", crate::state::APP_VERSION)
    })
}

pub fn broken_dirs(runtime: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for sub in ["cache", "data"] {
        let p = Path::new(runtime).join(sub);
        let md = match fs::symlink_metadata(&p) {
            Ok(m) => m,
            Err(_) => continue,
        };
        if md.file_type().is_symlink() {
            match fs::read_link(&p) {
                Ok(t) => {
                    if !t.exists() {
                        out.push((sub.to_string(), t.to_string_lossy().to_string()));
                    }
                }
                Err(_) => out.push((sub.to_string(), String::new())),
            }
        }
    }
    out
}

pub fn repair_dirs(runtime: &str, base: &Path) -> Vec<String> {
    let mut fixed = Vec::new();
    let broken = broken_dirs(runtime);
    if broken.is_empty() {
        return fixed;
    }
    let mut donor: Option<PathBuf> = None;
    for (rp, _, _) in scan_runners(base, false) {
        if rp.eq_ignore_ascii_case(runtime) {
            continue;
        }
        if Path::new(&rp).join("cache").join("images").is_dir() {
            donor = Some(Path::new(&rp).join("cache"));
            break;
        }
    }
    for (sub, _) in broken {
        let p = Path::new(runtime).join(&sub);
        let _ = util::run("cmd.exe", &["/C", "rmdir", p.to_string_lossy().as_ref()]);
        let mut made = false;
        if sub == "cache" {
            if let Some(d) = &donor {
                let out = util::run(
                    "cmd.exe",
                    &["/C", "mklink", "/J", p.to_string_lossy().as_ref(), d.to_string_lossy().as_ref()],
                );
                if out.map(|o| o.status.success()).unwrap_or(false) {
                    fixed.push(format!("cache -> {}", d.display()));
                    made = true;
                }
            }
        }
        if !made && fs::create_dir_all(&p).is_ok() {
            fixed.push(format!("{} ok", sub));
        }
    }
    fixed
}

fn sync_vodka_config(runtime: &str, game_dir: &str) -> bool {
    let cfg = vodka_config_path(runtime);
    if !cfg.exists() {
        return false;
    }
    if let Ok(txt) = fs::read_to_string(&cfg) {
        if let Ok(mut j) = serde_json::from_str::<Value>(&txt) {
            let mut changed = false;
            if let Some(paths) = j.get_mut("paths") {
                let pivo_exe = Path::new(runtime).join("pivo.exe");
                let want_exe = if pivo_exe.exists() {
                    pivo_exe.to_string_lossy().to_string()
                } else {
                    Path::new(runtime).join("vodka.exe").to_string_lossy().to_string()
                };
                if paths["larpExe"].as_str() != Some(want_exe.as_str()) {
                    paths["larpExe"] = json!(want_exe);
                    changed = true;
                }
                if !game_dir.is_empty() && Path::new(game_dir).is_dir() && paths["gameDir"].as_str() != Some(game_dir) {
                    paths["gameDir"] = json!(game_dir);
                    changed = true;
                }
            }
            if changed {
                if let Ok(out) = serde_json::to_string_pretty(&j) {
                    let _ = fs::write(&cfg, out);
                }
            }
            return changed;
        }
    }
    false
}

/// Returns the LARP_OVERLAY_THEME spec for the selected Pivo overlay palette.
/// Honey repeats every token so even older VODKA 0.8.1 runtimes pick it up.
pub fn pivo_overlay_theme(theme: &str) -> String {
    match theme.trim().to_ascii_lowercase().as_str() {
        "honey" | "" => "honey;bg=#0c0913;bg-elevated=#151006;surface=#1e170d;surface-hover=#2b2113;border=#3a2c18;border-strong=#6b4e1e;fg=#fff4dd;fg-muted=#e0d1b2;fg-subtle=#a7926b;accent=#f2b02a;accent-fg=#1a1206;ok=#b8e986;warn=#ffd27a;danger=#ff7a7a".to_string(),
        "ember" => "ember".to_string(),
        "obsidian" => "obsidian".to_string(),
        "vice" => "vice".to_string(),
        "ocean" => "ocean".to_string(),
        "leonida" => "leonida".to_string(),
        "zinc" => "zinc".to_string(),
        _ => "honey;bg=#0c0913;bg-elevated=#151006;surface=#1e170d;surface-hover=#2b2113;border=#3a2c18;border-strong=#6b4e1e;fg=#fff4dd;fg-muted=#e0d1b2;fg-subtle=#a7926b;accent=#f2b02a;accent-fg=#1a1206;ok=#b8e986;warn=#ffd27a;danger=#ff7a7a".to_string(),
    }
}

fn apply_runtime_env(cmd: &mut Command, runtime: &str, fps: &str, overlay_theme: &str) {
    let rt = Path::new(runtime);
    cmd.env("LARP_CACHE_DIR", rt.join("cache"));
    cmd.env("LARP_DATA_DIR", rt.join("data"));
    cmd.env("LARP_FRAME_RATE", fps);
    cmd.env("LARP_OVERLAY_THEME", pivo_overlay_theme(overlay_theme));
    if rt.join("vodka.exe").exists() || rt.join("pivo.exe").exists() {
        cmd.env("LARP_DLSS_PATH", rt.join("dlss"));
        cmd.env("LARP_FSR_PATH", rt.join("fsr"));
        if rt.join("streamline").exists() {
            cmd.env("LARP_STREAMLINE_DIR", rt.join("streamline"));
        }
        if rt.join("mfg").join("MFGUnlocker.dll").exists() {
            cmd.env("LARP_MFG_UNLOCKER", rt.join("mfg").join("MFGUnlocker.dll"));
        }
        let local_cfg = rt.join("launcher-config.json");
        let appdata = std::env::var("APPDATA").unwrap_or_default();
        let cfgp = if local_cfg.exists() {
            local_cfg
        } else {
            Path::new(&appdata).join("app.skuza.vodka").join("launcher-config.json")
        };
        if let Ok(t) = fs::read_to_string(cfgp) {
            if let Ok(j) = serde_json::from_str::<Value>(&t) {
                if let Some(d) = j["paths"]["dataDir"].as_str() {
                    if !d.is_empty() {
                        cmd.env("LARP_DATA_DIR", d);
                    }
                }
                if let Some(d) = j["paths"]["cacheDir"].as_str() {
                    if !d.is_empty() {
                        cmd.env("LARP_CACHE_DIR", d);
                    }
                }
            }
        }
    } else {
        cmd.env("LARP_DLSS_PATH", rt.join("bin").join("dlss"));
        cmd.env("LARP_FSR_PATH", rt.join("bin").join("fsr"));
    }
}

pub fn play_log_path(runtime: &str) -> String {
    let rt = Path::new(runtime);
    if rt.join("vodka.exe").exists() {
        let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
        for dir in [rt.to_path_buf(), rt.join("logs")] {
            if let Ok(rd) = fs::read_dir(&dir) {
                for e in rd.flatten() {
                    let n = e.file_name().to_string_lossy().to_string();
                    if n.starts_with("RTXMFG-vodka-") && n.ends_with(".log") {
                        if let Ok(md) = e.metadata() {
                            if let Ok(t) = md.modified() {
                                if best.as_ref().map(|(bt, _)| t > *bt).unwrap_or(true) {
                                    best = Some((t, e.path()));
                                }
                            }
                        }
                    }
                }
            }
        }
        if let Some((_, p)) = best {
            return p.to_string_lossy().to_string();
        }
    }
    rt.join("logs").join("play.log").to_string_lossy().to_string()
}

pub fn read_play_log(runtime: &str) -> String {
    let p = play_log_path(runtime);
    let t = util::read_text(Path::new(&p));
    let tail = util::tail_lines(&t, 220);
    if tail.len() > 32000 { tail[tail.len() - 32000..].to_string() } else { tail }
}

fn find_last_error(runtime: &str) -> Option<String> {
    let err_log = Path::new(runtime).join("logs").join("play.log.err");
    for path in [PathBuf::from(play_log_path(runtime)), err_log] {
        let t = util::read_text(&path);
        for line in t.lines().rev().take(200) {
            let l = line.trim();
            if l.starts_with("Error") || l.starts_with("Caused by") {
                return Some(l.to_string());
            }
        }
    }
    None
}

pub fn set_priority(pid: u32) -> bool {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, SetPriorityClass, HIGH_PRIORITY_CLASS, PROCESS_SET_INFORMATION,
    };
    unsafe {
        if let Ok(h) = OpenProcess(PROCESS_SET_INFORMATION, false, pid) {
            let ok = SetPriorityClass(h, HIGH_PRIORITY_CLASS).is_ok();
            let _ = CloseHandle(h);
            return ok;
        }
    }
    false
}

pub fn boost_targets(names: &[&str]) -> usize {
    let out = util::run_text("tasklist", &["/FO", "CSV", "/NH"]);
    let mut boosted = 0;
    for line in out.lines() {
        let f: Vec<&str> = line.split("\",\"").collect();
        if f.len() < 2 {
            continue;
        }
        let name = f[0].trim_matches('"').to_lowercase();
        if !names.iter().any(|t| *t == name) {
            continue;
        }
        if let Ok(pid) = f[1].trim_matches('"').parse::<u32>() {
            if set_priority(pid) {
                boosted += 1;
            }
        }
    }
    boosted
}

/// The game process usually starts a few seconds after the runner, so keep watching
/// for up to 90 seconds and raise its priority as soon as it appears.
pub fn spawn_priority_watcher() {
    std::thread::spawn(|| {
        for _ in 0..75 {
            if boost_targets(&["game_scarlett_master.exe"]) > 0 {
                break;
            }
            let _ = boost_targets(&["pivo.exe", "larp.exe", "vodka.exe", "vodka-launcher.exe"]);
            std::thread::sleep(std::time::Duration::from_millis(1200));
        }
    });
}

/// Arguments that make pivo.exe (or a stock vodka.exe) run the game itself.
pub fn pivo_run_args(title: &Path, series_s: bool, budget: i64) -> Vec<String> {
    let mut args = vec![
        "run".to_string(),
        title.to_string_lossy().to_string(),
        "--execute".to_string(),
        "--console".to_string(),
        if series_s { "series-s".to_string() } else { "series-x".to_string() },
    ];
    if (512..=16384).contains(&budget) {
        args.push("--stream-budget".to_string());
        args.push(budget.to_string());
    }
    args.push("--".to_string());
    args.push("-skipToIIS".to_string());
    args
}

const RUNTIME_DIRS: &[&str] = &["D3D12", "dlss", "dlss-int8", "streamline", "xess", "mfg", "fsr"];
const RUNTIME_FILES: &[&str] = &["SDL3.dll", "sdl3-license.txt"];

fn copy_dir_all(src: &Path, dst: &Path) {
    let _ = fs::create_dir_all(dst);
    let Ok(rd) = fs::read_dir(src) else { return };
    for e in rd.flatten() {
        let sp = e.path();
        let dp = dst.join(e.file_name());
        if sp.is_dir() {
            copy_dir_all(&sp, &dp);
        } else {
            let _ = fs::copy(&sp, &dp);
        }
    }
}

/// A complete runtime next to the launcher can fill in a partial configured
/// runtime folder (for example one picked from a temp zip preview).
fn repair_runtime_libs(runtime: &str, base: &Path) -> bool {
    let rt = Path::new(runtime);
    if !pivo_runtime_complete(base) || base.to_string_lossy().to_lowercase() == runtime.trim_end_matches('\\').to_lowercase() {
        return false;
    }
    let mut changed = false;
    for d in RUNTIME_DIRS {
        let src = base.join(d);
        let dst = rt.join(d);
        let needed = !dst.exists() || (*d == "D3D12" && !dst.join("D3D12Core.dll").exists());
        if src.is_dir() && needed {
            copy_dir_all(&src, &dst);
            changed = true;
        }
    }
    for f in RUNTIME_FILES {
        let src = base.join(f);
        let dst = rt.join(f);
        if src.is_file() && !dst.exists() && fs::copy(&src, &dst).is_ok() {
            changed = true;
        }
    }
    let bp = base.join("pivo.exe");
    let rp = rt.join("pivo.exe");
    if bp.is_file() && (!rp.is_file() || fs::metadata(&bp).map(|m| m.len()).ok() != fs::metadata(&rp).map(|m| m.len()).ok()) {
        if fs::copy(&bp, &rp).is_ok() {
            changed = true;
        }
    }
    changed
}

fn launch_impl(state: &AppState, runtime: &str, game_dir: &str, turbo: bool) -> Result<Value, String> {
    if runtime.is_empty() {
        return Ok(json!({ "ok": false, "error": "no_runtime" }));
    }
    {
        let mut ch = state.child.lock().map_err(|e| e.to_string())?;
        if let Some(c) = ch.as_mut() {
            match c.try_wait() {
                Ok(None) => return Ok(json!({ "ok": false, "error": "already_running" })),
                _ => {
                    *ch = None;
                }
            }
        }
    }
    let kind = kind_of(runtime);
    if kind != "pivo" {
        return Ok(json!({ "ok": false, "error": "no_pivo_runtime" }));
    }
    if !pivo_runtime_complete(Path::new(runtime)) {
        let repaired = repair_runtime_libs(runtime, state.base.as_path());
        if repaired {
            state.add_log("runtime libs repaired from launcher folder");
        }
        if !pivo_runtime_complete(Path::new(runtime)) {
            state.add_log(&format!("launch aborted: runtime incomplete at {}", runtime));
            return Ok(json!({ "ok": false, "error": "runtime_incomplete" }));
        }
    }
    let prof = read_profile_value(state, runtime);
    let fps = prof["fps"].as_str().unwrap_or("60").to_string();
    let budget = prof["budget"].as_i64().unwrap_or(0);
    let series_s = prof["profile"].as_str().unwrap_or("s") == "s";
    let overlay_theme = state.cfg.lock().map(|c| c.overlay_theme.clone()).unwrap_or_else(|_| "honey".into());
    let rt = Path::new(runtime);
    let mut gd = game_dir.trim().to_string();
    if gd.is_empty() {
        gd = state.game_dir();
    }
    if gd.is_empty() || !Path::new(&gd).join("game_scarlett_master.exe").exists() {
        gd = find_game_dir_impl(state);
        if !gd.is_empty() {
            state.set_game_dir(&gd);
        }
    }
    if state.cfg.lock().map(|c| c.auto_trim).unwrap_or(false) {
        let trimmed = crate::sys::trim_safe_processes();
        state.add_log(&format!("auto trim before launch: {} processes", trimmed));
    }
    if kind == "pivo" || kind == "vodka" {
        if gd.is_empty() {
            return Ok(json!({ "ok": false, "error": "no_game" }));
        }
        sync_vodka_config(runtime, &gd);
        write_profile_impl(state, runtime, &prof);
        let direct_exe = if rt.join("pivo.exe").exists() {
            Some(rt.join("pivo.exe"))
        } else if rt.join("vodka.exe").exists() {
            Some(rt.join("vodka.exe"))
        } else {
            None
        };
        let child = if let Some(exe) = direct_exe {
            // Pivo runs the game itself: pivo.exe (or vodka.exe) is the recomp runtime CLI.
            let title = Path::new(&gd).join("game_scarlett_master.exe");
            let logs = rt.join("logs");
            let _ = fs::create_dir_all(&logs);
            let mut cmd = Command::new(&exe);
            apply_runtime_env(&mut cmd, runtime, &fps, &overlay_theme);
            cmd.env("LARP_GAME_DIR", &gd);
            let sr = rt.join("shader-replace");
            if sr.is_dir() {
                cmd.env("LARP_SHADER_REPLACE", &sr);
            }
            if let Some(rt_mode) = prof["extra"]["rt"].as_str() {
                if rt_mode == "off" || rt_mode == "hardware" {
                    cmd.env("LARP_RT", rt_mode);
                }
            }
            cmd.current_dir(rt)
                .creation_flags(util::CREATE_NO_WINDOW)
                .stdin(Stdio::null());
            cmd.args(pivo_run_args(&title, series_s, budget));
            if let Ok(f) = fs::File::create(logs.join("play.log")) {
                cmd.stdout(Stdio::from(f));
            }
            if let Ok(f) = fs::File::create(logs.join("play.log.err")) {
                cmd.stderr(Stdio::from(f));
            }
            cmd.spawn().map_err(|e| format!("spawn: {}", e))?
        } else {
            // Legacy folder with only the upstream desktop launcher.
            let exe = rt.join("vodka-launcher.exe");
            if !exe.exists() {
                return Ok(json!({ "ok": false, "error": "no_exe" }));
            }
            Command::new(&exe)
                .current_dir(rt)
                .env("LARP_OVERLAY_THEME", pivo_overlay_theme(&overlay_theme))
                .creation_flags(util::CREATE_NO_WINDOW)
                .stdin(Stdio::null())
                .spawn()
                .map_err(|e| format!("spawn: {}", e))?
        };
        let pid = child.id();
        *state.child.lock().map_err(|e| e.to_string())? = Some(child);
        state.mark_started();
        if let Ok(mut c) = state.cfg.lock() {
            c.launches += 1;
            c.sessions += 1;
        }
        state.save_cfg();
        state.add_log(&format!("launch {} pid={}", kind, pid));
        if turbo {
            spawn_priority_watcher();
        }
        return Ok(json!({ "ok": true, "kind": kind, "pid": pid }));
    }
    if gd.is_empty() {
        return Ok(json!({ "ok": false, "error": "no_game" }));
    }
    let _ = repair_dirs(runtime, state.base.as_path());
    if !broken_dirs(runtime).is_empty() {
        return Ok(json!({ "ok": false, "error": "broken_dirs" }));
    }
    let title = Path::new(&gd).join("game_scarlett_master.exe");
    if kind == "larp" {
        let lp = rt.join("bin").join("launch.ps1");
        let opt = rt.join("options.ini");
        if opt.exists() {
            util::set_ini(&opt, "frame_rate", &fps);
            if (512..=16384).contains(&budget) {
                util::set_ini(&opt, "stream_budget", &budget.to_string());
            } else {
                util::remove_ini(&opt, "stream_budget");
            }
        }
        let mut args: Vec<String> = vec![
            "-NoProfile".into(),
            "-ExecutionPolicy".into(),
            "Bypass".into(),
            "-File".into(),
            lp.to_string_lossy().to_string(),
        ];
        if series_s {
            args.push("-SeriesS".into());
        }
        let child = CommandExtWrap::spawn_hidden("powershell.exe", &args, Some(rt))
            .map_err(|e| format!("spawn: {}", e))?;
        let pid = child.id();
        *state.child.lock().map_err(|e| e.to_string())? = Some(child);
        state.mark_started();
        if let Ok(mut c) = state.cfg.lock() {
            c.launches += 1;
            c.sessions += 1;
        }
        state.save_cfg();
        state.add_log(&format!("launch larp pid={} series_{}", pid, if series_s { "s" } else { "x" }));
        if turbo {
            spawn_priority_watcher();
        }
        return Ok(json!({ "ok": true, "kind": "larp", "pid": pid }));
    }
    let exe = rt.join("bin").join("larp.exe");
    if !exe.exists() {
        return Ok(json!({ "ok": false, "error": "no_exe" }));
    }
    let logs = rt.join("logs");
    let _ = fs::create_dir_all(&logs);
    let out_f = fs::File::create(logs.join("play.log")).ok();
    let err_f = fs::File::create(logs.join("play.log.err")).ok();
    let mut cmd = Command::new(&exe);
    apply_runtime_env(&mut cmd, runtime, &fps, &overlay_theme);
    cmd.current_dir(rt).creation_flags(util::CREATE_NO_WINDOW);
    cmd.arg("run").arg(&title).arg("--execute");
    if series_s {
        cmd.arg("--console").arg("series-s");
    }
    if (512..=16384).contains(&budget) {
        cmd.arg("--stream-budget").arg(budget.to_string());
    }
    cmd.arg("--").arg("-skipToIIS");
    if let Some(f) = out_f {
        cmd.stdout(Stdio::from(f));
    }
    if let Some(f) = err_f {
        cmd.stderr(Stdio::from(f));
    }
    cmd.stdin(Stdio::null());
    let child = cmd.spawn().map_err(|e| format!("spawn: {}", e))?;
    let pid = child.id();
    *state.child.lock().map_err(|e| e.to_string())? = Some(child);
    state.mark_started();
    if let Ok(mut c) = state.cfg.lock() {
        c.launches += 1;
        c.sessions += 1;
    }
    state.save_cfg();
    state.add_log(&format!("launch direct pid={}", pid));
    if turbo {
        spawn_priority_watcher();
    }
    Ok(json!({ "ok": true, "kind": "direct", "pid": pid }))
}

// helper for hidden spawn with cwd
struct CommandExtWrap;
impl CommandExtWrap {
    fn spawn_hidden(program: &str, args: &[String], cwd: Option<&Path>) -> std::io::Result<std::process::Child> {
        let mut c = Command::new(program);
        c.args(args)
            .creation_flags(util::CREATE_NO_WINDOW)
            .stdin(Stdio::null());
        if let Some(d) = cwd {
            c.current_dir(d);
        }
        c.spawn()
    }
}

fn game_status_impl(state: &AppState, runtime: &str) -> Value {
    let mut ch = match state.child.lock() {
        Ok(g) => g,
        Err(e) => return json!({ "running": false, "error": e.to_string() }),
    };
    if let Some(c) = ch.as_mut() {
        match c.try_wait() {
            Ok(None) => {
                let elapsed = state.game_elapsed_secs();
                return json!({ "running": true, "pid": c.id(), "elapsed_secs": elapsed });
            }
            Ok(Some(st)) => {
                *ch = None;
                state.clear_started();
                let err = find_last_error(runtime);
                return json!({ "running": false, "code": st.code(), "error_line": err });
            }
            Err(_) => {
                *ch = None;
                state.clear_started();
            }
        }
    }
    json!({ "running": false })
}

fn stop_impl(state: &AppState) -> Value {
    let mut ch = match state.child.lock() {
        Ok(g) => g,
        Err(e) => return json!({ "ok": false, "error": e.to_string() }),
    };
    if let Some(mut c) = ch.take() {
        let pid = c.id();
        let pid_s = pid.to_string();
        let _ = util::run("taskkill.exe", &["/PID", &pid_s, "/T", "/F"]);
        let _ = c.kill();
        let _ = util::run("taskkill.exe", &["/IM", "game_scarlett_master.exe", "/F"]);
        state.clear_started();
        return json!({ "ok": true, "pid": pid });
    }
    let _ = util::run("taskkill.exe", &["/IM", "game_scarlett_master.exe", "/F"]);
    state.clear_started();
    json!({ "ok": true })
}

fn warm_impl(state: &AppState, runtime: &str, game_dir: &str) -> Value {
    let rt = Path::new(runtime);
    let mut gd = game_dir.to_string();
    if gd.is_empty() {
        gd = find_game_dir_impl(state);
    }
    let title = Path::new(&gd).join("game_scarlett_master.exe");
    if gd.is_empty() || !title.exists() {
        return json!({ "ok": false, "error": "no_game" });
    }
    if let Ok(mut ch) = state.child.lock() {
        if let Some(c) = ch.as_mut() {
            if matches!(c.try_wait(), Ok(None)) {
                return json!({ "ok": false, "error": "running" });
            }
            *ch = None;
            state.clear_started();
        }
    }
    let exe = if rt.join("pivo.exe").exists() {
        rt.join("pivo.exe")
    } else if rt.join("vodka.exe").exists() {
        rt.join("vodka.exe")
    } else {
        rt.join("bin").join("larp.exe")
    };
    if !exe.exists() {
        return json!({ "ok": false, "error": "no_exe" });
    }
    let prof = read_profile_value(state, runtime);
    let fps = prof["fps"].as_str().unwrap_or("60").to_string();
    let budget = prof["budget"].as_i64().unwrap_or(0);
    let series_s = prof["profile"].as_str().unwrap_or("s") == "s";
    let overlay_theme = state.cfg.lock().map(|c| c.overlay_theme.clone()).unwrap_or_else(|_| "honey".into());
    let logs = rt.join("logs");
    let _ = fs::create_dir_all(&logs);
    let mut cmd = Command::new(&exe);
    apply_runtime_env(&mut cmd, runtime, &fps, &overlay_theme);
    cmd.env("LARP_PRELOAD", "1");
    cmd.current_dir(rt).creation_flags(util::CREATE_NO_WINDOW).stdin(Stdio::null());
    cmd.arg("run").arg(&title).arg("--execute");
    if series_s {
        cmd.arg("--console").arg("series-s");
    }
    if (512..=16384).contains(&budget) {
        cmd.arg("--stream-budget").arg(budget.to_string());
    }
    if let Ok(f) = fs::File::create(logs.join("play.log")) {
        cmd.stdout(Stdio::from(f));
    }
    if let Ok(f) = fs::File::create(logs.join("play.log.err")) {
        cmd.stderr(Stdio::from(f));
    }
    match cmd.spawn() {
        Ok(c) => {
            let pid = c.id();
            if let Ok(mut ch) = state.child.lock() {
                *ch = Some(c);
            }
            state.mark_started();
            json!({ "ok": true, "pid": pid })
        }
        Err(e) => json!({ "ok": false, "error": e.to_string() }),
    }
}

// ---------- Tauri commands ----------

#[tauri::command]
pub async fn scan_runners_cmd(state: tauri::State<'_, AppState>, deep: bool) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let list: Vec<Value> = scan_runners(st.base.as_path(), deep)
            .into_iter()
            .map(|(path, name, kind)| json!({ "path": path, "name": name, "kind": kind }))
            .collect();
        let rt = st.runtime();
        let rt_kind = kind_of(&rt).to_string();
        json!({ "runners": list, "runtime": rt, "runtime_kind": rt_kind })
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn find_game_dir_cmd(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let gd = find_game_dir_impl(&st);
        if !gd.is_empty() {
            st.set_game_dir(&gd);
        }
        json!({ "game_dir": gd })
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_profile(state: tauri::State<'_, AppState>) -> Value {
    read_profile_value(&state, &state.runtime())
}

#[tauri::command]
pub fn save_profile(state: tauri::State<'_, AppState>, profile: Value) -> Value {
    let rt = state.runtime();
    if rt.is_empty() || kind_of(&rt) == "none" {
        return save_profile_draft(&state, &profile);
    }
    write_profile_impl(&state, &rt, &profile)
}

#[tauri::command]
pub async fn launch_game_cmd(
    state: tauri::State<'_, AppState>,
    game_dir: String,
    turbo: bool,
) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rt = st.runtime();
        launch_impl(&st, &rt, &game_dir, turbo)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn game_status(state: tauri::State<'_, AppState>) -> Value {
    let rt = state.runtime();
    game_status_impl(&state, &rt)
}

#[tauri::command]
pub fn stop_game(state: tauri::State<'_, AppState>) -> Value {
    stop_impl(&state)
}

#[tauri::command]
pub fn read_play_log_cmd(state: tauri::State<'_, AppState>) -> Value {
    let rt = state.runtime();
    json!({ "text": read_play_log(&rt), "path": play_log_path(&rt) })
}

#[tauri::command]
pub async fn warm_shaders_cmd(state: tauri::State<'_, AppState>, game_dir: String) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rt = st.runtime();
        warm_impl(&st, &rt, &game_dir)
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_runner_folder(state: tauri::State<'_, AppState>, folder: String) -> Value {
    let p = Path::new(&folder);
    if !p.is_dir() {
        return json!({ "ok": false, "error": "not_dir" });
    }
    let kind = kind_of(&folder);
    if kind != "none" {
        state.set_runtime(&folder);
        return json!({ "ok": true, "kind": "runtime", "path": folder, "name": leaf(p), "runner_kind": kind });
    }
    if p.join("game_scarlett_master.exe").exists() {
        state.set_game_dir(&folder);
        return json!({ "ok": true, "kind": "game", "path": folder });
    }
    // maybe parent Game? or inside folder is Game/game_scarlett_master.exe
    if let Ok(rd) = fs::read_dir(p) {
        for e in rd.flatten() {
            let q = e.path();
            if q.is_dir() && q.join("game_scarlett_master.exe").exists() {
                let s = q.to_string_lossy().to_string();
                state.set_game_dir(&s);
                return json!({ "ok": true, "kind": "game", "path": s });
            }
        }
    }
    json!({ "ok": false, "error": "not_runner_or_game" })
}

#[tauri::command]
pub fn set_runtime_cmd(state: tauri::State<'_, AppState>, path: String) -> Value {
    let kind = kind_of(&path);
    if kind == "none" {
        return json!({ "ok": false, "error": "not_runner" });
    }
    state.set_runtime(&path);
    json!({ "ok": true, "kind": kind, "profile": read_profile_value(&state, &path) })
}

#[allow(dead_code)]
pub fn profile_for_ui(state: &AppState) -> Value {
    read_profile_value(state, &state.runtime())
}

#[cfg(test)]
mod tests {
    #[test]
    fn game_elapsed_tracks_session() {
        let (st, dir) = test_state();
        assert_eq!(st.game_elapsed_secs(), 0);
        st.mark_started();
        assert!(st.game_elapsed_secs() <= 1);
        st.clear_started();
        assert_eq!(st.game_elapsed_secs(), 0);
        let _ = fs::remove_dir_all(&dir);
    }

    use super::*;
    use crate::state::UiConfig;
    use std::sync::{Arc, Mutex};

    fn test_state() -> (AppState, PathBuf) {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("pivo-launch-test-{}-{nanos}", std::process::id()));
        let data = dir.join("data");
        let _ = fs::create_dir_all(&data);
        let st = AppState {
            base: Arc::new(dir.clone()),
            data: Arc::new(data),
            cfg: Arc::new(Mutex::new(UiConfig::default())),
            child: Arc::new(Mutex::new(None)),
            log: Arc::new(Mutex::new(Vec::new())),
        };
        (st, dir)
    }

    #[test]
    fn profile_draft_roundtrip_without_runtime() {
        let (st, dir) = test_state();
        let draft = json!({
            "profile": "x",
            "fps": "40",
            "budget": 3000,
            "upscaler": "fsr",
            "mode": "balanced",
            "fg": "3x",
            "gen": "fsr",
            "reflex": "on",
            "tex": "1 level down",
            "res": "1920x1080",
            "extra": { "rt": "hardware", "vsync": "on" }
        });
        let saved = save_profile_draft(&st, &draft);
        assert_eq!(saved["ok"], true);
        assert_eq!(saved["draft"], true);
        let loaded = read_profile_value(&st, "");
        assert_eq!(loaded["profile"], "x");
        assert_eq!(loaded["fps"], "40");
        assert_eq!(loaded["budget"], 3000);
        assert_eq!(loaded["upscaler"], "fsr");
        assert_eq!(loaded["extra"]["rt"], "hardware");
        assert_eq!(loaded["extra"]["vsync"], "on");
        assert_eq!(st.profile_choice(), "x");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn profile_without_draft_uses_fps_first_defaults() {
        let (st, dir) = test_state();
        let loaded = read_profile_value(&st, "");
        assert_eq!(loaded["fps"], "60");
        assert_eq!(loaded["budget"], 0);
        assert_eq!(loaded["extra"], json!({"rt": "off", "vsync": "off"}));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn overlay_theme_specs_cover_honey_and_named_presets() {
        let honey = pivo_overlay_theme("honey");
        assert!(honey.starts_with("honey;"));
        assert!(honey.contains("accent=#f2b02a"));
        assert!(honey.contains("accent-fg=#1a1206"));
        assert_eq!(pivo_overlay_theme("honey"), pivo_overlay_theme(""));
        assert_eq!(pivo_overlay_theme("ember"), "ember");
        assert_eq!(pivo_overlay_theme("vice"), "vice");
        assert_eq!(pivo_overlay_theme("ocean"), "ocean");
        assert_eq!(pivo_overlay_theme("unknown"), honey);
    }

    #[test]
    fn pivo_folder_is_a_runner_and_launcher_folder_is_not() {
        let dir = std::env::temp_dir().join(format!("pivo-kind-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let mut pe = vec![0u8; 0x40 + 0x60];
        pe[0] = b'M'; pe[1] = b'Z';
        pe[0x3c] = 0x40;
        pe[0x40] = b'P'; pe[0x41] = b'E';
        pe[0x40 + 92] = 3; // console subsystem
        fs::write(dir.join("pivo.exe"), &pe).unwrap();
        fs::write(dir.join("Pivo Launcher.exe"), b"").unwrap();
        assert_eq!(kind_of(&dir.to_string_lossy()), "pivo");
        let _ = fs::remove_dir_all(&dir);

        let dir = std::env::temp_dir().join(format!("pivo-launcher-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Pivo Launcher.exe"), b"").unwrap();
        assert_eq!(kind_of(&dir.to_string_lossy()), "none");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn pivo_run_args_launch_the_game_directly() {
        let title = Path::new(r"C:\Games\GTA6\game_scarlett_master.exe");
        let args = pivo_run_args(title, false, 3200);
        assert_eq!(args[0], "run");
        assert_eq!(args[1], r"C:\Games\GTA6\game_scarlett_master.exe");
        assert_eq!(&args[2..6], &["--execute", "--console", "series-x", "--stream-budget"]);
        assert_eq!(&args[6..], &["3200", "--", "-skipToIIS"]);
        let s = pivo_run_args(title, true, 0);
        assert_eq!(s[4], "series-s");
        assert!(!s.contains(&"--stream-budget".to_string()));
        let low = pivo_run_args(title, true, 100);
        assert!(!low.contains(&"--stream-budget".to_string()));
    }

    #[test]
    fn valid_res_checks_dimensions() {
        assert!(valid_res("1920x1080"));
        assert!(valid_res("3840X2160"));
        assert!(!valid_res("default"));
        assert!(!valid_res("100x100"));
        assert!(!valid_res("9999x500"));
    }
}


// ---------- Settings profiles (import / export, VODKA 0.9.2 style) ----------

const MAX_PROFILE_FILE_BYTES: u64 = 256 * 1024;

fn profiles_store_path(state: &AppState) -> PathBuf {
    state.data.join("profiles.json")
}

fn clean_profile_name(name: &str) -> String {
    name.trim().chars().take(40).collect()
}

/// Named settings profiles stored in `<data>\profiles.json`:
/// `{ "active": "Name", "profiles": { "Name": { profile object } } }`.
#[tauri::command]
pub fn profiles_get(state: tauri::State<'_, AppState>) -> Value {
    let text = fs::read_to_string(profiles_store_path(&state)).unwrap_or_default();
    let text = text.trim_start_matches('\u{feff}');
    let v: Value = serde_json::from_str(text).unwrap_or_else(|_| json!({}));
    let active = v["active"].as_str().unwrap_or("Default").trim().to_string();
    let mut profiles = serde_json::Map::new();
    if let Some(map) = v["profiles"].as_object() {
        for (k, val) in map.iter() {
            let name = clean_profile_name(k);
            if !name.is_empty() && name != "Default" && val.is_object() {
                profiles.insert(name, val.clone());
            }
        }
    }
    let active = if active == "Default" || profiles.contains_key(&active) { active } else { "Default".to_string() };
    json!({ "active": active, "profiles": profiles })
}

#[tauri::command]
pub fn profiles_save(state: tauri::State<'_, AppState>, active: String, profiles: Value) -> Value {
    let mut clean = serde_json::Map::new();
    if let Some(map) = profiles.as_object() {
        for (k, val) in map.iter() {
            let name = clean_profile_name(k);
            if !name.is_empty() && name != "Default" && val.is_object() {
                clean.insert(name, val.clone());
            }
        }
    }
    let active = clean_profile_name(&active);
    let active = if active == "Default" || clean.contains_key(&active) { active } else { "Default".to_string() };
    let out = json!({ "active": active, "profiles": clean });
    let ok = serde_json::to_string_pretty(&out)
        .ok()
        .map(|s| fs::create_dir_all(state.data.as_path()).is_ok() && fs::write(profiles_store_path(&state), s).is_ok())
        .unwrap_or(false);
    json!({ "ok": ok, "active": active, "profiles": clean })
}

/// Writes the profile as a shareable JSON file (same idea as VODKA 0.9.2 export).
#[tauri::command]
pub fn profile_export(path: String, name: String, profile: Value) -> Value {
    let mut p = PathBuf::from(path.trim());
    if p.as_os_str().is_empty() {
        return json!({ "ok": false, "error": "empty_path" });
    }
    if p.extension().is_none() {
        p.set_extension("json");
    }
    let name = clean_profile_name(&name);
    let body = json!({
        "app": "Pivo",
        "kind": "pivo-profile",
        "version": 1,
        "name": if name.is_empty() { "Default".to_string() } else { name },
        "profile": profile,
    });
    let Ok(text) = serde_json::to_string_pretty(&body) else {
        return json!({ "ok": false, "error": "serialize" });
    };
    match fs::write(&p, text) {
        Ok(_) => json!({ "ok": true, "path": p.to_string_lossy() }),
        Err(e) => json!({ "ok": false, "error": e.to_string() }),
    }
}

/// Converts an exported VODKA 0.9.2 profile (`{ "name", "launch", "settings" }`)
/// into a Pivo profile object.
fn profile_from_vodka(v: &Value) -> Option<Value> {
    let launch = v.get("launch")?.as_object()?;
    let settings = v.get("settings").and_then(|s| s.as_object());
    let mut p = json!({
        "profile": if launch.get("console").and_then(|x| x.as_str()) == Some("series-x") { "x" } else { "s" },
        "fps": "60", "budget": 0, "upscaler": "dlss", "mode": "quality",
        "fg": "2x", "gen": "dlss", "reflex": "boost", "tex": "full", "res": "default",
        "extra": {}
    });
    if let Some(b) = launch.get("streamBudget").and_then(|x| x.as_i64()) {
        if (512..=16384).contains(&b) {
            p["budget"] = json!(b);
        }
    }
    if let Some(r) = launch.get("resolution").and_then(|x| x.as_str()) {
        if valid_res(r) {
            p["res"] = json!(r);
        }
    }
    let mut extra = serde_json::Map::new();
    if let Some(rt) = launch.get("rt").and_then(|x| x.as_str()) {
        extra.insert("rt".into(), json!(rt));
    }
    if let Some(vs) = launch.get("vsync").and_then(|x| x.as_bool()) {
        extra.insert("vsync".into(), json!(if vs { "on" } else { "off" }));
    }
    if let Some(st) = settings {
        for (ini_key, field) in [
            ("upscaler", "upscaler"),
            ("upscaler_mode", "mode"),
            ("frame_generation", "fg"),
            ("frame_generator", "gen"),
            ("reflex", "reflex"),
            ("texture_detail", "tex"),
        ] {
            if let Some(val) = st.get(ini_key).and_then(|x| x.as_str()) {
                if !val.is_empty() && val != "default" {
                    p[field] = json!(val);
                }
            }
        }
        if let Some(fr) = st.get("frame_rate").and_then(|x| x.as_str()) {
            if ["30", "40", "60"].contains(&fr) {
                p["fps"] = json!(fr);
            }
        }
        for (ini_key, field) in EXTRA_KEYS {
            if let Some(val) = st.get(*ini_key).and_then(|x| x.as_str()) {
                if !val.is_empty() && val != "default" {
                    extra.insert((*field).to_string(), json!(val));
                }
            }
        }
    }
    p["extra"] = Value::Object(extra);
    Some(p)
}

/// Reads a Pivo profile JSON (or a VODKA 0.9.2 exported profile) for import.
#[tauri::command]
pub fn profile_import(path: String) -> Value {
    let p = PathBuf::from(path.trim());
    let Ok(meta) = fs::metadata(&p) else {
        return json!({ "ok": false, "error": "not_found" });
    };
    if !meta.is_file() || meta.len() > MAX_PROFILE_FILE_BYTES {
        return json!({ "ok": false, "error": "too_large" });
    }
    let Ok(bytes) = fs::read(&p) else {
        return json!({ "ok": false, "error": "read" });
    };
    let text = String::from_utf8_lossy(&bytes);
    let text = text.trim_start_matches('\u{feff}').trim();
    let Ok(v) = serde_json::from_str::<Value>(text) else {
        return json!({ "ok": false, "error": "invalid_json" });
    };
    if !v.is_object() {
        return json!({ "ok": false, "error": "invalid_profile" });
    }
    let (name_hint, mut prof) = if v.get("profile").is_some_and(|x| x.is_object()) {
        (v["name"].as_str().unwrap_or("").to_string(), v["profile"].clone())
    } else if v.get("launch").is_some_and(|x| x.is_object()) && v.get("settings").is_some_and(|x| x.is_object()) {
        (v["name"].as_str().unwrap_or("").to_string(), match profile_from_vodka(&v) {
            Some(conv) => conv,
            None => return json!({ "ok": false, "error": "invalid_profile" }),
        })
    } else if v.get("fps").is_some() || v.get("extra").is_some() || v.get("upscaler").is_some() {
        ("".to_string(), v.clone())
    } else {
        return json!({ "ok": false, "error": "invalid_profile" });
    };
    if !prof.is_object() {
        return json!({ "ok": false, "error": "invalid_profile" });
    }
    if let Some(pr) = prof.get("profile").and_then(|x| x.as_str()) {
        if !matches!(pr, "s" | "x" | "pro") {
            prof["profile"] = json!("s");
        }
    }
    let fallback = p.file_stem().and_then(|s| s.to_str()).unwrap_or("Imported").to_string();
    let name = clean_profile_name(if name_hint.trim().is_empty() { &fallback } else { &name_hint });
    let name = if name.is_empty() { "Imported".to_string() } else { name };
    json!({ "ok": true, "name": name, "profile": prof })
}
