use crate::state::AppState;
use crate::tweaks;
use crate::util;
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use std::fs;
use std::path::Path;

pub const BOOST_SAFE: &[&str] = &[
    "lively", "lively wallpaper", "widgetboard", "steamwebhelper", "steam", "copilotapp", "mpv",
    "happ", "razerappengine", "cefsharp.browsersubprocess", "telegram", "discordptb",
    "msedgewebview2", "msedge",
];

fn tasklist() -> Vec<(String, u32, f64)> {
    let out = util::run_text("tasklist", &["/FO", "CSV", "/NH"]);
    let mut res = Vec::new();
    for line in out.lines() {
        let line = line.trim();
        if !line.starts_with('"') {
            continue;
        }
        let f: Vec<&str> = line.split("\",\"").collect();
        if f.len() < 5 {
            continue;
        }
        let name = f[0].trim_matches('"').to_string();
        let pid = f[1].trim_matches('"').parse::<u32>().unwrap_or(0);
        let memtxt: String = f[4]
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect();
        let kb = memtxt.parse::<f64>().unwrap_or(0.0);
        res.push((name, pid, kb / 1024.0));
    }
    res
}

pub fn list_processes() -> Vec<(String, u32, f64)> {
    let mut v = tasklist();
    v.sort_by(|a, b| b.2.partial_cmp(&a.2).unwrap_or(std::cmp::Ordering::Equal));
    v
}

#[tauri::command]
pub fn processes_cmd() -> Value {
    let v: Vec<Value> = list_processes()
        .into_iter()
        .filter(|(n, _, mb)| *mb >= 8.0 && !n.eq_ignore_ascii_case("system idle process"))
        .take(45)
        .map(|(name, pid, mb)| json!({ "name": name, "pid": pid, "mb": mb.round() as i64 }))
        .collect();
    json!({ "items": v })
}

pub fn gpu_info() -> Value {
    let smi = "C:\\Windows\\System32\\nvidia-smi.exe";
    let out = util::run(
        smi,
        &[
            "--query-gpu=name,memory.total,memory.used,utilization.gpu,utilization.memory,temperature.gpu,power.draw,power.limit,fan.speed,clocks.gr,clocks.mem",
            "--format=csv,noheader,nounits",
        ],
    );
    if let Ok(o) = out {
        let t = String::from_utf8_lossy(&o.stdout).to_string();
        let line = t.lines().next().unwrap_or("").trim().to_string();
        let p: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
        if p.len() >= 5 {
            let total: f64 = p[1].parse().unwrap_or(0.0);
            let used: f64 = p[2].parse().unwrap_or(0.0);
            let num_or = |i: usize| -> f64 { p.get(i).and_then(|s| s.parse::<f64>().ok()).unwrap_or(-1.0) };
            return json!({
                "ok": true, "name": p[0],
                "vram_gb": ((total / 1024.0) * 10.0).round() / 10.0,
                "vram_total_mb": total.round() as i64,
                "vram_used_gb": ((used / 1024.0) * 100.0).round() / 100.0,
                "util": p[3].parse::<f64>().unwrap_or(-1.0),
                "mem_util": num_or(4),
                "temp": num_or(5),
                "power": num_or(6),
                "power_limit": num_or(7),
                "fan": num_or(8),
                "clock_core": num_or(9),
                "clock_mem": num_or(10)
            });
        }
    }
    json!({ "ok": false, "name": "", "vram_gb": 0.0, "vram_used_gb": 0.0, "vram_total_mb": 0, "util": -1.0, "temp": -1.0, "mem_util": -1.0, "power": -1.0, "power_limit": -1.0, "fan": -1.0, "clock_core": -1.0, "clock_mem": -1.0 })
}

/// Версия Windows из реестра: например "Windows 11 (10.0.26100)".
pub fn windows_version() -> String {
    let out = util::run_text("cmd.exe", &["/C", "ver"]);
    let s = out.trim();
    let num = s
        .split_whitespace()
        .find(|w| w.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false))
        .map(|w| w.trim_end_matches(']').to_string())
        .unwrap_or_default();
    let build: i64 = num.split('.').nth(2).and_then(|b| b.parse().ok()).unwrap_or(0);
    let name = if build >= 22000 { "Windows 11" } else if build > 0 { "Windows 10" } else { "Windows" };
    if num.is_empty() { name.to_string() } else { format!("{} ({})", name, num) }
}

fn memory_mb() -> (f64, f64) {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    unsafe {
        let mut m = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        if GlobalMemoryStatusEx(&mut m).is_ok() {
            let total = m.ullTotalPhys as f64 / 1_048_576.0;
            let used = (m.ullTotalPhys - m.ullAvailPhys) as f64 / 1_048_576.0;
            return (total, used);
        }
    }
    (0.0, 0.0)
}

fn ft(v: windows::Win32::Foundation::FILETIME) -> u64 {
    ((v.dwHighDateTime as u64) << 32) | (v.dwLowDateTime as u64)
}

fn cpu_pct() -> f64 {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetSystemTimes;
    unsafe {
        let mut i1 = FILETIME::default();
        let mut k1 = FILETIME::default();
        let mut u1 = FILETIME::default();
        if GetSystemTimes(Some(&mut i1), Some(&mut k1), Some(&mut u1)).is_err() {
            return -1.0;
        }
        std::thread::sleep(std::time::Duration::from_millis(160));
        let mut i2 = FILETIME::default();
        let mut k2 = FILETIME::default();
        let mut u2 = FILETIME::default();
        if GetSystemTimes(Some(&mut i2), Some(&mut k2), Some(&mut u2)).is_err() {
            return -1.0;
        }
        let idle = ft(i2).saturating_sub(ft(i1));
        let kern = ft(k2).saturating_sub(ft(k1));
        let user = ft(u2).saturating_sub(ft(u1));
        let total = kern + user;
        if total == 0 {
            return 0.0;
        }
        let busy = total.saturating_sub(idle) as f64 / total as f64 * 100.0;
        (busy * 10.0).round() / 10.0
    }
}

#[tauri::command]
pub fn system_info() -> Value {
    let (ran_total, ram_used) = memory_mb();
    let gpu = gpu_info();
    json!({
        "cpu_pct": cpu_pct(),
        "ram_total_gb": ((ran_total / 1024.0) * 10.0).round() / 10.0,
        "ram_used_gb": ((ram_used / 1024.0) * 10.0).round() / 10.0,
        "gpu": gpu
    })
}

/// Лёгкий срез для оверлея и игрового мониторинга: CPU/RAM без отдельного вызова nvidia-smi.
#[tauri::command]
pub fn quick_metrics() -> Value {
    let (total, used) = memory_mb();
    json!({
        "cpu": cpu_pct(),
        "ram_used": ((used / 1024.0) * 10.0).round() / 10.0,
        "ram_total": ((total / 1024.0) * 10.0).round() / 10.0
    })
}

pub fn overlay_defs() -> Vec<(&'static str, &'static str, Vec<&'static str>)> {
    vec![
        ("discord", "Discord", vec!["discord", "discordptb", "discordcanary"]),
        ("nvidia", "NVIDIA App / GeForce", vec!["nvidia app", "nvidia app helper", "nvidia overlay", "nvidia share", "nvidia web helper", "nvsphelper64", "nvidia geforce experience"]),
        ("gamebar", "Xbox Game Bar", vec!["gamebar", "gamebarftserver", "xboxgamebarwidgets", "gamebarelevatedserver"]),
        ("rtss", "RivaTuner / Afterburner", vec!["rtss", "rtsshlp64", "msiafterburner"]),
        ("obs", "OBS / capture", vec!["obs64", "obs32"]),
    ]
}

#[tauri::command]
pub fn overlays_scan() -> Value {
    let procs = tasklist();
    let mut map: std::collections::HashMap<String, Vec<u32>> = std::collections::HashMap::new();
    for (n, p, _) in procs {
        let key = n.trim_end_matches(".exe").trim_end_matches(".EXE").to_lowercase();
        map.entry(key).or_default().push(p);
    }
    let mut arr = Vec::new();
    for (id, label, names) in overlay_defs() {
        let mut hits: Vec<Value> = Vec::new();
        for n in &names {
            if let Some(pids) = map.get(*n) {
                for p in pids {
                    hits.push(json!({ "name": format!("{}.exe", n), "pid": p }));
                }
            }
        }
        arr.push(json!({ "id": id, "label": label, "hits": hits, "running": !hits.is_empty() }));
    }
    json!({ "items": arr })
}

#[tauri::command]
pub fn overlays_disable(ids: Vec<String>) -> Value {
    let procs = tasklist();
    let mut closed: HashSet<String> = HashSet::new();
    for (id, _, names) in overlay_defs() {
        if !ids.contains(&id.to_string()) {
            continue;
        }
        for (n, pid, _) in &procs {
            let base = n.trim_end_matches(".exe").to_lowercase();
            if names.contains(&base.as_str()) {
                let pid_s = pid.to_string(); let _ = util::run("taskkill.exe", &["/PID", &pid_s, "/F"]);
                closed.insert(n.clone());
            }
        }
    }
    json!({ "closed": closed.into_iter().collect::<Vec<String>>() })
}

#[tauri::command]
pub fn vram_candidates() -> Value {
    let procs = list_processes();
    let mut items = Vec::new();
    let mut sum_mb = 0i64;
    for (n, pid, mb) in procs {
        let base = n.trim_end_matches(".exe").trim_end_matches(".EXE").to_lowercase();
        if BOOST_SAFE.contains(&base.as_str()) && mb >= 30.0 && base != "steam" {
            sum_mb += mb as i64;
            items.push(json!({ "pid": pid, "name": n, "mb": mb.round() as i64 }));
        }
    }
    json!({ "items": items, "total_mb": sum_mb })
}

#[tauri::command]
pub fn close_pids(pids: Vec<i64>) -> Value {
    let procs = tasklist();
    let mut freed = 0i64;
    let mut names: Vec<String> = Vec::new();
    let own = std::process::id();
    for (n, pid, mb) in &procs {
        if *pid == own || pid == &0 {
            continue;
        }
        if pids.contains(&(*pid as i64)) {
            let pid_s = pid.to_string();
            let killed = util::run("taskkill.exe", &["/PID", &pid_s, "/F"])
                .map(|o| o.status.success())
                .unwrap_or(false);
            if killed {
                freed += *mb as i64;
                names.push(n.clone());
            }
        }
    }
    json!({ "closed": names.len(), "freed_mb": freed, "names": names })
}

pub fn set_vodka_rt_off() -> Value {
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let cfg = Path::new(&appdata).join("app.skuza.vodka").join("launcher-config.json");
    if !cfg.exists() {
        return json!({ "ok": false, "error": "no_config" });
    }
    if let Ok(txt) = fs::read_to_string(&cfg) {
        let bak = cfg.with_extension("json.bak-pivo");
        if !bak.exists() {
            let _ = fs::copy(&cfg, &bak);
        }
        if let Ok(mut j) = serde_json::from_str::<Value>(&txt) {
            let old = j["launch"]["rt"].as_str().unwrap_or("").to_string();
            if old == "off" {
                return json!({ "ok": true, "already": true, "old": old });
            }
            j["launch"]["rt"] = json!("off");
            if let Ok(out) = serde_json::to_string_pretty(&j) {
                let _ = fs::write(&cfg, out);
                return json!({ "ok": true, "already": false, "old": old });
            }
        }
    }
    json!({ "ok": false, "error": "parse" })
}

#[tauri::command]
pub fn vodka_rt_off_cmd() -> Value {
    set_vodka_rt_off()
}

#[tauri::command]
pub async fn turbo_cmd(state: tauri::State<'_, AppState>, game_dir: String, close_apps: bool) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rt = st.runtime();
        let mut actions: Vec<String> = Vec::new();
        let new_prof = json!({
            "profile": "s", "fps": "60", "budget": 2200,
            "upscaler": "dlss", "mode": "performance", "fg": "2x", "gen": "dlss",
            "reflex": "boost", "tex": "2 levels down", "res": "default",
            "extra": {
                "draw_scale": "75%", "crowd_density": "60%", "traffic_density": "60%",
                "gfx_preset": "0", "dir_shadow": "low", "gi": "low", "lighting": "low",
                "local_shadow": "low", "reflection": "low", "particle": "low",
                "volumetrics": "low", "water": "low", "mirror": "low", "bvh": "low",
                "texture_q": "medium", "hair": "low", "lod_bias": "0", "hd_count": "4",
                "motion_blur": "off", "dof": "off", "vignette": "off", "heat_haze": "off",
                "rt": "off", "vsync": "off"
            }
        });
        if !rt.is_empty() {
            crate::launch::write_profile_impl(&st, &rt, &new_prof);
        }
        actions.push("preset".into());

        let pairs: [(&str, &str, &str, i64); 10] = [
            ("HKCU:\\Software\\Microsoft\\GameBar", "AllowAutoGameMode", "DWORD", 1),
            ("HKCU:\\Software\\Microsoft\\GameBar", "AutoGameModeEnabled", "DWORD", 1),
            ("HKCU:\\Software\\Microsoft\\GameBar", "ShowStartupPanel", "DWORD", 0),
            ("HKCU:\\Software\\Microsoft\\GameBar", "UseNexusForGameBarEnabled", "DWORD", 0),
            ("HKCU:\\System\\GameConfigStore", "GameDVR_Enabled", "DWORD", 0),
            ("HKCU:\\System\\GameConfigStore", "GameDVR_FSEBehaviorMode", "DWORD", 2),
            ("HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR", "AppCaptureEnabled", "DWORD", 0),
            ("HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR", "GameDVR_Enabled", "DWORD", 0),
            ("HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR", "AllowGameDVR", "DWORD", 0),
            ("HKCU:\\Control Panel\\Desktop", "Win32PrioritySeparation", "DWORD", 38),
        ];
        let bk = st.backup_dir().join("turbo-backup.json");
        let mut saved: Map<String, Value> = fs::read_to_string(&bk)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();
        let mut applied = 0;
        for (path, name, kind, val) in pairs {
            let full = tweaks::norm_key(path);
            let key = format!("{}\\{}", full, name);
            if !saved.contains_key(&key) {
                match tweaks::reg_query(&full, name) {
                    Some((k, v)) => {
                        saved.insert(key.clone(), json!({ "kind": k, "value": v }));
                    }
                    None => {
                        saved.insert(key.clone(), Value::Null);
                    }
                }
            }
            if tweaks::reg_set(&full, name, kind, &val.to_string()) {
                applied += 1;
            }
        }
        let _ = fs::write(&bk, serde_json::to_string_pretty(&Value::Object(saved)).unwrap_or_default());
        actions.push(format!("tweaks:{}/{}", applied, 10));

        if matches!(crate::launch::kind_of(&rt), "vodka" | "pivo") {
            let cfgp = crate::launch::vodka_config_path(&rt);
            if let Ok(t) = fs::read_to_string(&cfgp) {
                if let Ok(j) = serde_json::from_str::<Value>(&t) {
                    let old_rt = j["launch"]["rt"].as_str().unwrap_or("hardware").to_string();
                    let rtb = st.backup_dir().join("vodka-rt-backup.txt");
                    if !rtb.exists() {
                        let _ = fs::write(&rtb, old_rt);
                    }
                }
            }
            let r = set_vodka_rt_off();
            if r["ok"].as_bool().unwrap_or(false) {
                actions.push("vodka_rt".into());
            }
        }
        let pp = power_plan_set_impl(&st, "high");
        if pp["ok"].as_bool().unwrap_or(false) {
            actions.push("power".into());
        }
        let mut closed = 0;
        if close_apps {
            let procs = list_processes();
            for (n, pid, mb) in procs {
                let base = n.trim_end_matches(".exe").trim_end_matches(".EXE").to_lowercase();
                if BOOST_SAFE.contains(&base.as_str()) && mb >= 30.0 {
                    let pid_s = pid.to_string(); let _ = util::run("taskkill.exe", &["/PID", &pid_s, "/F"]);
                    closed += 1;
                }
            }
            actions.push(format!("apps:{}", closed));
        }
        let trimmed = trim_safe_processes();
        actions.push(format!("trim:{}", trimmed));
        crate::launch::spawn_priority_watcher();
        actions.push("priority".into());
        json!({ "ok": true, "actions": actions, "profile": new_prof, "game_dir": game_dir })
    })
    .await
    .map_err(|e| e.to_string())
}

// ---------- Optimization helpers ----------

fn trim_process(pid: u32) -> bool {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
    use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_INFORMATION, PROCESS_SET_QUOTA};
    unsafe {
        if let Ok(h) = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_SET_QUOTA, false, pid) {
            let ok = EmptyWorkingSet(h).is_ok();
            let _ = CloseHandle(h);
            return ok;
        }
    }
    false
}

/// Trim working sets of safe background apps and the launcher itself.
pub fn trim_safe_processes() -> usize {
    let own = std::process::id();
    let procs = tasklist();
    let mut trimmed = 0usize;
    for (name, pid, mb) in procs {
        let base = name.trim_end_matches(".exe").trim_end_matches(".EXE").to_lowercase();
        let eligible = pid == own || (BOOST_SAFE.contains(&base.as_str()) && mb >= 20.0);
        if eligible && pid > 0 && trim_process(pid) {
            trimmed += 1;
        }
    }
    trimmed
}

#[tauri::command]
pub fn free_memory_cmd() -> Value {
    let (total, before) = memory_mb();
    let trimmed = trim_safe_processes();
    std::thread::sleep(std::time::Duration::from_millis(180));
    let (_, after) = memory_mb();
    let freed = (before - after).max(0.0);
    json!({
        "ok": true,
        "trimmed": trimmed,
        "freed_mb": freed.round() as i64,
        "used_before_mb": before.round() as i64,
        "used_after_mb": after.round() as i64,
        "ram_total_gb": ((total / 1024.0) * 10.0).round() / 10.0,
        "ram_used_gb": ((after / 1024.0) * 10.0).round() / 10.0
    })
}

#[tauri::command]
pub fn boost_priority_cmd() -> Value {
    let targets = ["game_scarlett_master.exe", "larp.exe", "vodka.exe", "vodka-launcher.exe"];
    let procs = tasklist();
    let mut items = Vec::new();
    for (name, pid, _) in procs {
        if !targets.iter().any(|t| name.eq_ignore_ascii_case(t)) {
            continue;
        }
        let ok = crate::launch::set_priority(pid);
        items.push(json!({ "name": name, "pid": pid, "ok": ok }));
    }
    let count = items.iter().filter(|v| v["ok"].as_bool().unwrap_or(false)).count();
    json!({ "ok": true, "count": count, "items": items })
}

fn current_power_plan() -> String {
    util::run_text("powercfg.exe", &["/getactivescheme"]).trim().to_string()
}

fn extract_guid(text: &str) -> String {
    text.split(|c: char| c.is_whitespace() || c == '(' || c == ')')
        .find(|part| part.len() == 36 && part.chars().filter(|&c| c == '-').count() == 4)
        .unwrap_or("")
        .to_string()
}

#[tauri::command]
pub fn power_plan_status() -> Value {
    let raw = current_power_plan();
    let guid = extract_guid(&raw);
    let lower = raw.to_lowercase();
    let mode = if guid.eq_ignore_ascii_case("8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c") || lower.contains("high performance") || lower.contains("высокая производительность") {
        "high"
    } else if guid.eq_ignore_ascii_case("381b4222-f694-41f0-9685-ff5bb260df2e") || lower.contains("balanced") || lower.contains("сбалансированная") {
        "balanced"
    } else if lower.contains("ultimate") || lower.contains("максимальная") {
        "ultimate"
    } else if lower.contains("power saver") || lower.contains("энергосбережение") {
        "saver"
    } else {
        "other"
    };
    json!({ "ok": true, "plan": raw, "guid": guid, "mode": mode })
}

pub fn power_plan_set_impl(state: &AppState, mode: &str) -> Value {
    let current = current_power_plan();
    let cur_guid = extract_guid(&current);
    let backup = state.data.join("power-plan-backup.txt");
    if !backup.exists() && !cur_guid.is_empty() && cur_guid != "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" {
        let _ = fs::write(&backup, &cur_guid);
    }
    let scheme = match mode {
        "balanced" => "SCHEME_BALANCED",
        _ => "SCHEME_MIN",
    };
    let res = util::run("powercfg.exe", &["/setactive", scheme]);
    let ok = res.map(|o| o.status.success()).unwrap_or(false);
    let after = current_power_plan();
    json!({ "ok": ok, "plan": after, "guid": extract_guid(&after), "mode": if mode == "balanced" { "balanced" } else { "high" } })
}

#[tauri::command]
pub fn power_plan_set(state: tauri::State<'_, AppState>, mode: String) -> Value {
    power_plan_set_impl(&state, &mode)
}

pub fn power_plan_restore_impl(state: &AppState) -> Value {
    let backup = state.data.join("power-plan-backup.txt");
    let guid = util::read_text(&backup).trim().to_string();
    if guid.is_empty() {
        return json!({ "ok": false, "error": "no_backup", "plan": current_power_plan() });
    }
    let res = util::run("powercfg.exe", &["/setactive", &guid]);
    let ok = res.map(|o| o.status.success()).unwrap_or(false);
    if ok {
        let _ = fs::remove_file(&backup);
    }
    let after = current_power_plan();
    json!({ "ok": ok, "plan": after, "guid": extract_guid(&after) })
}

#[tauri::command]
pub fn power_plan_restore(state: tauri::State<'_, AppState>) -> Value {
    power_plan_restore_impl(&state)
}

#[tauri::command]
pub fn flush_dns_cmd() -> Value {
    let res = util::run("ipconfig.exe", &["/flushdns"]);
    let ok = res.map(|o| o.status.success()).unwrap_or(false);
    json!({ "ok": ok })
}

#[tauri::command]
pub fn turbo_restore_cmd(state: tauri::State<'_, AppState>) -> Value {
    let bk = state.backup_dir().join("turbo-backup.json");
    let saved: Map<String, Value> = fs::read_to_string(&bk)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default();
    if saved.is_empty() {
        return json!({ "ok": false, "error": "no_backup", "restored": 0 });
    }
    let mut restored = 0usize;
    let mut failed = 0usize;
    for (key, val) in &saved {
        let Some(pos) = key.rfind('\\') else { continue };
        let full = &key[..pos];
        let name = &key[pos + 1..];
        if val.is_null() {
            crate::tweaks::reg_delete(full, name);
            restored += 1;
            continue;
        }
        let kind = val["kind"].as_str().unwrap_or("REG_DWORD");
        let value = val["value"].as_str().unwrap_or("");
        if crate::tweaks::reg_set(full, name, kind, value) {
            restored += 1;
        } else {
            failed += 1;
        }
    }
    if failed == 0 {
        let _ = fs::remove_file(&bk);
    }
    let rtb = state.backup_dir().join("vodka-rt-backup.txt");
    let mut rt_restored = false;
    if let Ok(old) = fs::read_to_string(&rtb) {
        let old = old.trim().to_string();
        if !old.is_empty() {
            let rt = state.runtime();
            let cfgp = crate::launch::vodka_config_path(&rt);
            if let Ok(t) = fs::read_to_string(&cfgp) {
                if let Ok(mut j) = serde_json::from_str::<Value>(&t) {
                    if j["launch"].is_object() {
                        j["launch"]["rt"] = json!(old);
                        if let Ok(out) = serde_json::to_string_pretty(&j) {
                            if fs::write(&cfgp, out).is_ok() {
                                rt_restored = true;
                                let _ = fs::remove_file(&rtb);
                            }
                        }
                    }
                }
            }
        }
    }
    let pp = power_plan_restore_impl(&state);
    let power_restored = pp["ok"].as_bool().unwrap_or(false);
    json!({
        "ok": true,
        "restored": restored,
        "failed": failed,
        "kept_backup": failed > 0,
        "rt_restored": rt_restored,
        "power_restored": power_restored
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_guid_finds_power_scheme_id() {
        let line = "Power Scheme GUID: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c  (High performance)";
        assert_eq!(extract_guid(line), "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c");
        assert_eq!(extract_guid("Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e (Balanced)"), "381b4222-f694-41f0-9685-ff5bb260df2e");
        assert_eq!(extract_guid("no guid here"), "");
    }
}
