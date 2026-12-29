use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Child;
use std::sync::{Arc, Mutex};

pub const APP_VERSION: &str = "1.9.0";
pub const REPO: &str = "sunsetcomp/Pivo";
pub const FLUXER_DEFAULT: &str = "https://fluxer.gg/lwgea7Sl";
pub const DLSS5_URL: &str = "https://www.nvidia.com/en-us/geforce/technologies/dlss";

pub const VALID_LANGS: &[&str] = &["ru", "en", "de", "es"];
pub const VALID_THEMES: &[&str] = &["honey", "vice", "ember", "violet", "ice", "winter", "custom"];
pub const VALID_WALLPAPERS: &[&str] = &["honey", "vice", "violet", "ice", "ember", "winter"];
pub const VALID_WALLPAPER_ROTATE: &[&str] = &["off", "1", "5", "15"];
pub const VALID_SOUND_PACKS: &[&str] = &["honey", "crystal", "vice", "retro"];
pub const VALID_SCREENSAVER: &[&str] = &["off", "1", "5", "10"];
pub const VALID_SKINS: &[&str] = &["pivo", "vodka", "americas"];
pub const VALID_OVERLAY_THEMES: &[&str] = &["honey", "ember", "obsidian", "vice", "ocean", "leonida", "zinc"];
pub const VALID_PROFILES: &[&str] = &["s", "x"];
pub const VALID_AI_PROVIDERS: &[&str] = &[
    "auto",
    "pollinations",
    "anymodel",
    "am/laguna-xs-2.1",
    "am/nemotron-3.5-lightning-30b-a3b",
    "am/nemotron-3-nano-omni-30b-a3b-reasoning",
    "ag/gemini-2.5-flash-lite",
    "ag/gemini-3.5-flash-lite",
    "am/nemotron-3-ultra-550b-a55b",
    "cc/claude-haiku-5-5",
];

pub fn is_valid_option(value: &str, allowed: &[&str]) -> bool {
    allowed.contains(&value)
}

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(default)]
pub struct UiConfig {
    pub lang: String,
    pub lang_migrated: bool,
    pub theme: String,
    pub sound: bool,
    pub video: bool,
    pub notify: bool,
    pub star_prompt: String,
    pub owner: bool,
    pub runtime: String,
    pub launches: i64,
    pub sessions: i64,
    pub profile: String,
    pub fluxer: String,
    pub overlay: bool,
    pub overlay_autostart: bool,
    pub launch_priority: bool,
    pub auto_trim: bool,
    pub ai_provider: String,
    pub telemetry: bool,
    pub skin: String,
    pub overlay_theme: String,
    pub wallpaper: String,
    pub wallpaper_rotate: String,
    pub sound_pack: String,
    pub sound_vol: i64,
    pub screensaver: String,
}
impl Default for UiConfig {
    fn default() -> Self {
        Self {
            lang: "en".into(),
            lang_migrated: false,
            theme: "honey".into(),
            sound: true,
            video: true,
            notify: true,
            star_prompt: String::new(),
            owner: false,
            runtime: String::new(),
            launches: 0,
            sessions: 0,
            profile: "s".into(),
            fluxer: FLUXER_DEFAULT.into(),
            overlay: false,
            overlay_autostart: true,
            launch_priority: false,
            auto_trim: false,
            ai_provider: "auto".into(),
            telemetry: true,
            skin: "pivo".into(),
            overlay_theme: "honey".into(),
            wallpaper: "honey".into(),
            wallpaper_rotate: "off".into(),
            sound_pack: "honey".into(),
            sound_vol: 80,
            screensaver: "off".into(),
        }
    }
}

#[derive(Clone)]
pub struct AppState {
    pub base: Arc<PathBuf>,
    pub data: Arc<PathBuf>,
    pub cfg: Arc<Mutex<UiConfig>>,
    pub child: Arc<Mutex<Option<Child>>>,
    /// When the current game session was started (backend clock for the overlay timer).
    pub started: Arc<Mutex<Option<std::time::Instant>>>,
    #[allow(dead_code)]
    pub log: Arc<Mutex<Vec<String>>>,
}

impl AppState {
    pub fn new() -> Self {
        let base = std::env::var("PIVO_BASE_DIR")
            .ok()
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                std::env::current_exe()
                    .ok()
                    .and_then(|p| p.parent().map(|p| p.to_path_buf()))
                    .unwrap_or_else(|| PathBuf::from("."))
            });
        let data = if base.join("data").is_dir() {
            base.join("data")
        } else {
            base.clone()
        };
        let mut cfg = fs::read_to_string(data.join("ui.json"))
            .ok()
            .and_then(|s| serde_json::from_str::<UiConfig>(s.trim_start_matches('\u{feff}')).ok())
            .unwrap_or_default();
        if !is_valid_option(&cfg.lang, VALID_LANGS) {
            cfg.lang = "en".into();
        }
        if !cfg.lang_migrated {
            cfg.lang = "en".into();
            cfg.lang_migrated = true;
        }
        if !is_valid_option(&cfg.theme, VALID_THEMES) {
            cfg.theme = "honey".into();
        }
        if !is_valid_option(&cfg.wallpaper, VALID_WALLPAPERS) {
            cfg.wallpaper = "honey".into();
        }
        if !is_valid_option(&cfg.wallpaper_rotate, VALID_WALLPAPER_ROTATE) {
            cfg.wallpaper_rotate = "off".into();
        }
        if !is_valid_option(&cfg.sound_pack, VALID_SOUND_PACKS) {
            cfg.sound_pack = "honey".into();
        }
        cfg.sound_vol = cfg.sound_vol.clamp(0, 100);
        if !is_valid_option(&cfg.screensaver, VALID_SCREENSAVER) {
            cfg.screensaver = "off".into();
        }
        if !is_valid_option(&cfg.profile, VALID_PROFILES) {
            cfg.profile = "s".into();
        }
        if !is_valid_option(&cfg.skin, VALID_SKINS) {
            cfg.skin = "pivo".into();
        }
        if !is_valid_option(&cfg.overlay_theme, VALID_OVERLAY_THEMES) {
            cfg.overlay_theme = "honey".into();
        }
        if !is_valid_option(&cfg.ai_provider, VALID_AI_PROVIDERS) {
            cfg.ai_provider = "auto".into();
        }
        let st = Self {
            base: Arc::new(base),
            data: Arc::new(data),
            cfg: Arc::new(Mutex::new(cfg)),
            child: Arc::new(Mutex::new(None)),
            started: Arc::new(Mutex::new(None)),
            log: Arc::new(Mutex::new(Vec::new())),
        };
        st.save_cfg();
        st
    }

    pub fn mark_started(&self) {
        if let Ok(mut g) = self.started.lock() {
            *g = Some(std::time::Instant::now());
        }
    }

    pub fn clear_started(&self) {
        if let Ok(mut g) = self.started.lock() {
            *g = None;
        }
    }

    pub fn game_elapsed_secs(&self) -> u64 {
        self.started
            .lock()
            .ok()
            .and_then(|g| *g)
            .map(|t| t.elapsed().as_secs())
            .unwrap_or(0)
    }

    pub fn save_cfg(&self) {
        if let Ok(c) = self.cfg.lock() {
            if let Ok(js) = serde_json::to_string_pretty(&*c) {
                let _ = fs::create_dir_all(self.data.as_path());
                let _ = fs::write(self.data.join("ui.json"), js);
            }
        }
    }

    pub fn add_log(&self, line: &str) {
        let dir = self.data.join("logs");
        let _ = fs::create_dir_all(&dir);
        use std::io::Write;
        if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(dir.join("app.log")) {
            let _ = writeln!(f, "{}", line);
        }
    }

    pub fn runtime(&self) -> String {
        self.cfg.lock().map(|c| c.runtime.clone()).unwrap_or_default()
    }

    pub fn set_runtime(&self, rt: &str) {
        if let Ok(mut c) = self.cfg.lock() {
            c.runtime = rt.to_string();
        }
        self.save_cfg();
    }

    pub fn lang(&self) -> String {
        self.cfg.lock().map(|c| c.lang.clone()).unwrap_or_else(|_| "en".into())
    }

    pub fn profile_choice(&self) -> String {
        self.cfg.lock().map(|c| c.profile.clone()).unwrap_or_else(|_| "s".into())
    }

    pub fn game_dir(&self) -> String {
        crate::util::read_text(&self.data.join("game-dir.txt")).trim().to_string()
    }

    pub fn set_game_dir(&self, dir: &str) {
        let _ = fs::write(self.data.join("game-dir.txt"), dir);
    }

    pub fn backup_dir(&self) -> PathBuf {
        let d = self.data.join("backup");
        let _ = fs::create_dir_all(&d);
        d
    }
    pub fn setups_dir(&self) -> PathBuf {
        let d = self.data.join("setups");
        let _ = fs::create_dir_all(&d);
        d
    }
    pub fn reports_dir(&self) -> PathBuf {
        let d = self.data.join("reports");
        let _ = fs::create_dir_all(&d);
        d
    }
    pub fn logs_dir(&self) -> PathBuf {
        let d = self.data.join("logs");
        let _ = fs::create_dir_all(&d);
        d
    }
}

#[cfg(test)]
mod star_prompt_tests {
    use super::UiConfig;

    #[test]
    fn star_prompt_roundtrips_and_old_configs_default_to_empty() {
        let cfg = UiConfig::default();
        assert!(cfg.star_prompt.is_empty());
        let json = serde_json::to_string(&UiConfig { star_prompt: "done".into(), ..cfg }).unwrap();
        let parsed: UiConfig = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.star_prompt, "done");
        let old: UiConfig = serde_json::from_str("{\"lang\":\"en\"}").unwrap();
        assert!(old.star_prompt.is_empty());
    }
}
