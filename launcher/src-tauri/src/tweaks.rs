use crate::state::{AppState, APP_VERSION};
use crate::util;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

pub fn norm_key(path: &str) -> String {
    let p = path.trim();
    if let Some(rest) = p.strip_prefix("HKCU:\\") {
        format!("HKCU\\{}", rest.trim_start_matches('\\'))
    } else if p.starts_with("HKCU\\") {
        p.to_string()
    } else {
        p.replace(":\\", "\\")
    }
}

fn kind_to_reg(kind: &str) -> &'static str {
    let k = kind.to_uppercase();
    if k.contains("QWORD") {
        "REG_QWORD"
    } else if k.contains("DWORD") {
        "REG_DWORD"
    } else if k.contains("BINARY") {
        "REG_BINARY"
    } else if k.contains("EXPAND") {
        "REG_EXPAND_SZ"
    } else if k.contains("MULTI") {
        "REG_MULTI_SZ"
    } else {
        "REG_SZ"
    }
}

pub fn reg_query(full: &str, name: &str) -> Option<(String, String)> {
    let o = util::run("reg.exe", &["query", full, "/v", name]).ok()?;
    if !o.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&o.stdout).to_string();
    for line in s.lines() {
        let t = line.trim();
        if t.len() <= name.len() {
            continue;
        }
        if !t.is_char_boundary(name.len()) || !t[..name.len()].eq_ignore_ascii_case(name) {
            continue;
        }
        if !t.as_bytes()[name.len()].is_ascii_whitespace() {
            continue;
        }
        let rest = t[name.len()..].trim();
        let mut it = rest.splitn(2, char::is_whitespace);
        let kind = it.next().unwrap_or("").trim().to_string();
        let val = it.next().unwrap_or("").trim().to_string();
        if kind.starts_with("REG_") {
            return Some((kind, val));
        }
    }
    None
}

pub fn reg_set(full: &str, name: &str, kind: &str, value: &str) -> bool {
    let rk = kind_to_reg(kind);
    util::run("reg.exe", &["add", full, "/v", name, "/t", rk, "/d", value, "/f"])
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn reg_delete(full: &str, name: &str) {
    let _ = util::run("reg.exe", &["delete", full, "/v", name, "/f"]);
}

#[tauri::command]
pub fn get_tweaks(state: tauri::State<'_, AppState>) -> Value {
    let file = state.data.join("tweaks.json");
    match serde_json::from_str::<Value>(&util::read_text(&file)) {
        Ok(v) => v,
        Err(_) => json!([]),
    }
}

#[tauri::command]
pub async fn apply_tweaks(state: tauri::State<'_, AppState>, ids: Vec<String>) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || apply_impl(&st, &ids))
        .await
        .map_err(|e| e.to_string())
}

fn apply_impl(state: &AppState, ids: &[String]) -> Value {
    let arr: Vec<Value> = serde_json::from_str(&util::read_text(&state.data.join("tweaks.json"))).unwrap_or_default();
    let bk_path = state.backup_dir().join("windows-backup.json");
    let mut backup: Vec<Value> = fs::read_to_string(&bk_path)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|j| j["reg"].as_array().cloned())
        .unwrap_or_default();
    let mut ok = 0i64;
    let mut fail = 0i64;
    let mut log: Vec<String> = Vec::new();
    for t in arr {
        let id = t["id"].as_str().unwrap_or("");
        if !ids.iter().any(|x| x == id) {
            continue;
        }
        let path = t["path"].as_str().unwrap_or("");
        let name = t["name"].as_str().unwrap_or("");
        let kind = t["kind"].as_str().unwrap_or("DWord");
        let val = match &t["value"] {
            Value::String(s) => s.clone(),
            v => v.to_string(),
        };
        let full = norm_key(path);
        let orig = reg_query(&full, name);
        let done = reg_set(&full, name, kind, &val);
        if done {
            ok += 1;
            log.push(format!("OK  {} = {}", name, val));
            // Keep the first original value saved for this key; later applications must not overwrite it.
            let already = backup.iter().any(|r| r["path"].as_str() == Some(path) && r["name"].as_str() == Some(name));
            if !already {
                backup.push(json!({
                    "path": path, "name": name, "kind": kind,
                    "orig_kind": orig.as_ref().map(|o| o.0.clone()),
                    "orig_value": orig.as_ref().map(|o| o.1.clone())
                }));
            }
        } else {
            fail += 1;
            log.push(format!("ERR {} = {}", name, val));
        }
    }
    let bk = json!({ "when": util::ts(), "plan": "catalog", "version": APP_VERSION, "reg": backup });
    let _ = fs::write(&bk_path, serde_json::to_string_pretty(&bk).unwrap_or_default());
    json!({ "ok": ok, "fail": fail, "log": log })
}

#[tauri::command]
pub async fn rollback_tweaks(state: tauri::State<'_, AppState>) -> Result<Value, String> {
    let st = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || rollback_impl(&st))
        .await
        .map_err(|e| e.to_string())
}

fn rollback_impl(state: &AppState) -> Value {
    let f = state.backup_dir().join("windows-backup.json");
    if !f.exists() {
        return json!({ "ok": false, "error": "no_backup" });
    }
    let j: Value = serde_json::from_str(&util::read_text(&f)).unwrap_or(Value::Null);
    let arr = j["reg"].as_array().cloned().unwrap_or_default();
    let mut restored = 0i64;
    let mut failed = 0i64;
    let mut log: Vec<String> = Vec::new();
    for r in arr {
        let path = r["path"].as_str().unwrap_or("");
        let name = r["name"].as_str().unwrap_or("");
        let full = norm_key(path);
        match r["orig_value"].as_str() {
            Some(v) => {
                let kind = r["orig_kind"].as_str().unwrap_or(r["kind"].as_str().unwrap_or("String"));
                if reg_set(&full, name, kind, v) {
                    restored += 1;
                    log.push(format!("OK  {} -> {}", name, v));
                } else {
                    failed += 1;
                    log.push(format!("ERR {} -> {}", name, v));
                }
            }
            None => {
                reg_delete(&full, name);
                restored += 1;
                log.push(format!("DEL {}", name));
            }
        }
    }
    if failed == 0 {
        let _ = fs::remove_file(&f);
    }
    json!({ "ok": true, "restored": restored, "failed": failed, "log": log })
}

fn safe_name(name: &str) -> String {
    let s: String = name
        .trim()
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '_' || c == '-' || c == '.' || c == ' ' { c } else { '-' })
        .collect();
    let s = s.replace(' ', "-");
    if s.is_empty() { "setup".to_string() } else { s }
}

#[tauri::command]
pub fn setups_list(state: tauri::State<'_, AppState>) -> Value {
    let mut names: Vec<String> = Vec::new();
    if let Ok(rd) = fs::read_dir(state.setups_dir()) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|s| s.to_str()).map(|x| x.eq_ignore_ascii_case("json")).unwrap_or(false) {
                if let Some(n) = p.file_name().and_then(|s| s.to_str()) {
                    names.push(n.to_string());
                }
            }
        }
    }
    names.sort();
    json!({ "items": names })
}

#[tauri::command]
pub fn setup_save(state: tauri::State<'_, AppState>, name: String, ids: Vec<String>, game: Value) -> Value {
    let fname = safe_name(&name) + ".json";
    let data = json!({
        "name": name, "created": util::ts(), "version": APP_VERSION,
        "tweaks": ids, "game": game
    });
    let p = state.setups_dir().join(&fname);
    match fs::write(&p, serde_json::to_string_pretty(&data).unwrap_or_default()) {
        Ok(_) => json!({ "ok": true, "file": fname }),
        Err(e) => json!({ "ok": false, "error": e.to_string() }),
    }
}

fn valid_setup_file(file: &str) -> bool {
    !file.is_empty()
        && !file.contains('/')
        && !file.contains('\\')
        && !file.contains("..")
        && file.to_ascii_lowercase().ends_with(".json")
}

#[tauri::command]
pub fn setup_apply(state: tauri::State<'_, AppState>, file: String) -> Value {
    if !valid_setup_file(&file) {
        return json!({ "ok": false, "error": "not_found" });
    }
    let p = Path::new(&state.setups_dir()).join(&file);
    if !p.exists() {
        return json!({ "ok": false, "error": "not_found" });
    }
    let j: Value = serde_json::from_str(&util::read_text(&p)).unwrap_or(Value::Null);
    json!({ "ok": true, "tweaks": j["tweaks"], "game": j["game"], "name": j["name"] })
}

#[tauri::command]
pub fn setup_delete(state: tauri::State<'_, AppState>, file: String) -> Value {
    if !valid_setup_file(&file) {
        return json!({ "ok": false, "error": "not_found" });
    }
    let p = Path::new(&state.setups_dir()).join(&file);
    let _ = fs::remove_file(&p);
    json!({ "ok": true })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn setup_file_names_are_sandboxed() {
        assert!(valid_setup_file("my-setup.json"));
        assert!(valid_setup_file("setup-2026.json"));
        assert!(!valid_setup_file("../secrets.json"));
        assert!(!valid_setup_file("..\\secrets.json"));
        assert!(!valid_setup_file("sub/dir.json"));
        assert!(!valid_setup_file(""));
        assert!(!valid_setup_file("notes.txt"));
    }

    #[test]
    fn reg_key_normalization() {
        assert_eq!(norm_key("HKCU:\\System\\GameConfigStore"), "HKCU\\System\\GameConfigStore");
        assert_eq!(norm_key("HKCU\\System\\GameConfigStore"), "HKCU\\System\\GameConfigStore");
    }
}
