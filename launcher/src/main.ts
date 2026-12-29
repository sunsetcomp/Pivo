import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { t, setLang, getLang, LANG_ORDER, LANG_SHORT, LANG_NAMES, type Lang } from "./i18n";
import "./style.css";
import "./vodka.css";
import "./americas.css";
import "./studio.css";
import "./vodka8.css";
import "./pivo.css";
import "./pivo-dark.css";
import "./pivo-look.css";
import { PAID_MODELS, DAILY_PAID_LIMIT, MODEL_LABELS, AUTO_ANY_MODELS, resolveAiProvider, paidDailyKey } from "./aiConfig";
import { PRESET_ORDER, PRESET_MATCH_KEYS, V8_DEFAULTS, PRO_CONSOLE_EXTRA, matchPreset, presetProfile, type PresetKey } from "./presets";
import { dedupRunners, esc, fmtBytes, hexRgba, mdLite, portInfo, sameRunnerPath, sleep } from "./helpers";

type Any = Record<string, any>;

const VERSION_FALLBACK = "1.9.0";
const URL_DLSS5 = "https://www.nvidia.com/en-us/geforce/technologies/dlss";
const URL_Pivo = "https://github.com/sunsetcomp/Pivo";
const URL_STAR = "https://github.com/sunsetcomp/Pivo/stargazers";
const STAR_REMIND_MS = 7 * 24 * 60 * 60 * 1000;
const URL_BUILDWATCH = "https://buildwatch.online/";
const URL_MODS = "https://gtavimods.org/ru/u/sunsetcomp";
const OWNER_ALIASES = ["sunset", "sunsetcomp"];
function isOwnerNick(n: string): boolean { return OWNER_ALIASES.includes(String(n || "").toLowerCase()); }
function L(ru: string, en: string, de: string, es: string): string {
  const l = getLang();
  return l === "en" ? en : l === "de" ? de : l === "es" ? es : ru;
}
const FPS_DEFAULT_EXTRA: Any = { rt: "off", vsync: "off" };
function pivoBudgetLabel(value: unknown): string {
  const n = Number(value ?? 0);
  return n >= 512 ? `${n} ${L("МБ", "MB", "MB", "MB")}` : L("Авто", "Auto", "Auto", "Auto");
}

const FLUXER_URL = "https://fluxer.gg/lwgea7Sl";
let cfg: Any = { lang: "en", theme: "honey", skin: "pivo", overlay_theme: "honey", sound: true, video: true, notify: true, overlay: false, overlay_autostart: true, launch_priority: false, auto_trim: false, ai_provider: "auto", runtime: "", launches: 0, sessions: 0, star_prompt: "", profile: "s", fluxer: FLUXER_URL, telemetry: true, wallpaper: "honey", wallpaper_rotate: "off", sound_pack: "honey", sound_vol: 80, screensaver: "off" };
function isVodkaSkin(): boolean { return false; }
function isAmericasSkin(): boolean { return false; }
function currentSkin(): string { return "pivo"; }
function applySkin() {
  const sk = currentSkin();
  document.documentElement.dataset.design = sk;
  try { localStorage.setItem("pivo.skin", sk); } catch { /* ignore */ }
}
let amFamily: "larp" | "darner" = "larp";
let amRunnerSel = "";
let version = VERSION_FALLBACK;
let runners: Any[] = [];
let runtime = "";
let runtimeKind = "none";
let gameDir = "";
let profile: Any = { profile: "s", fps: "60", budget: 0, upscaler: "dlss", mode: "quality", fg: "2x", gen: "dlss", reflex: "boost", tex: "full", res: "default", extra: { rt: "off", vsync: "off" } };
// Named settings profiles (VODKA 0.9.2 style): stored in <data>\profiles.json.
let savedProfiles: Record<string, Any> = {};
let activeProfileName = "Default";
let gameState = "ready";
let running = false;
let page = "home";
let booted = false;
let overlayVisible = false;
let ovSelected = new Set<string>();
let chatMsgs: ChatMsg[] = loadChat();
let chatBusy = false;
let chatWait = 0;
let aiProvider = "auto";
let chatSettingsOpen = false;
let customPalette: { accent: string; accent2: string; bg: string } = loadPalette();

function loadPalette(): { accent: string; accent2: string; bg: string } {
  try {
    const p = JSON.parse(localStorage.getItem("pivo.palette") || "");
    if (p && p.accent) return { accent: String(p.accent), accent2: String(p.accent2 || p.accent), bg: String(p.bg || "#0b0910") };
  } catch { /* ignore */ }
  return { accent: "#ff7a1a", accent2: "#ff4d2e", bg: "#0b0910" };
}
function savePalette() { try { localStorage.setItem("pivo.palette", JSON.stringify(customPalette)); } catch { /* ignore */ } }
const CHAT_EMOJI = ["👍", "❤️", "🔥", "😂", "😮", "👎"];

let tweaks: Any[] = [];
let tweakMap = new Map<string, Any>();
let selectedTweaks = new Set<string>();
let tweakQuery = "";
let tweakRisk = "all";
let tweakGroup = "all";
let tweakFpsOnly = false;
let setups: Any[] = [];

let shaderData: Any[] = [];
let integrity: Any[] = [];
let diskData: Any | null = null;
let procItems: Any[] = [];
let procSelected = new Set<number>();
let overlayItems: Any[] = [];
let vaultFiles: string[] = [];
let vaultDir = "";
let crashData: Any | null = null;
let crashLog: string[] = [];
let statsData: Any | null = null;
let ownerPc = false;
let uniqueUsers: Any | null = null;
let uniqueLoading = false;
let statsLoading = false;
let teleSummary: Any | null = null;
let teleLoading = false;
let teleError = "";
let diagData: Any | null = null;
let extraData: Any | null = null;
let extraOutput = "";
let powerInfo: Any | null = null;
let optLog = "";
let onlineNow = 0;
let lastAutoTuneHint = "";
let logText = "";
let logPath = "";
let appLogText = "";
let updateInfo: Any = { kind: "idle", latest: "", url: "", has: false };
let shaderLog = "";
let busy = false;

const GROUP: Record<string, string[]> = {
  "Безопасность": ["Безопасность", "Security", "Sicherheit", "Seguridad"],
  "Ввод": ["Ввод", "Input", "Eingabe", "Entrada"],
  "Графика": ["Графика", "Graphics", "Grafik", "Gráficos"],
  "Диск": ["Диск", "Disk", "Datenträger", "Disco"],
  "Звук": ["Звук", "Sound", "Sound", "Sonido"],
  "Игры": ["Игры", "Gaming", "Spiele", "Juegos"],
  "Магазин": ["Магазин", "Store", "Store", "Tienda"],
  "Питание": ["Питание", "Power", "Energie", "Energía"],
  "Поиск": ["Поиск", "Search", "Suche", "Búsqueda"],
  "Приватность": ["Приватность", "Privacy", "Datenschutz", "Privacidad"],
  "Проводник": ["Проводник", "Explorer", "Explorer", "Explorador"],
  "Сеть": ["Сеть", "Network", "Netzwerk", "Red"],
  "Система": ["Система", "System", "System", "Sistema"],
};
const LANG_I: Record<Lang, number> = { ru: 0, en: 1, de: 2, es: 3 };

function groupName(g: string): string {
  const row = GROUP[g];
  return row ? row[LANG_I[getLang()]] : g;
}
function kindText(kind: string): string {
  if (kind === "pivo") return "pivo.exe · запуск игры";
  if (kind === "vodka") return "vodka.exe · запуск игры";
  if (kind === "larp") return "launch.ps1 · series-s/x";
  if (kind === "direct") return "bin\\larp.exe";
  return "—";
}
function runnerKindLabel(kind: string): string {
  return kindText(kind);
}

const $ = <T extends Element = HTMLElement>(sel: string): T | null => document.querySelector(sel) as T | null;

function flagSvg(lang: Lang): string {
  const open = `<svg viewBox="0 0 22 15" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  let inner = "";
  if (lang === "ru") {
    inner = `<rect width="22" height="5" fill="#ffffff"/><rect y="5" width="22" height="5" fill="#0039a6"/><rect y="10" width="22" height="5" fill="#d52b1e"/>`;
  } else if (lang === "en") {
    inner = `<rect width="22" height="15" fill="#012169"/><path d="M0 0 22 15M22 0 0 15" stroke="#ffffff" stroke-width="3"/><path d="M0 0 22 15M22 0 0 15" stroke="#c8102e" stroke-width="1.3"/><path d="M11 0V15M0 7.5H22" stroke="#ffffff" stroke-width="5"/><path d="M11 0V15M0 7.5H22" stroke="#c8102e" stroke-width="3"/>`;
  } else if (lang === "de") {
    inner = `<rect width="22" height="5" fill="#141414"/><rect y="5" width="22" height="5" fill="#dd0000"/><rect y="10" width="22" height="5" fill="#ffce00"/>`;
  } else {
    inner = `<rect width="22" height="15" fill="#aa151b"/><rect y="3.75" width="22" height="7.5" fill="#f1bf00"/><rect x="7.4" y="5" width="3.6" height="5" rx=".7" fill="#aa151b"/><rect x="8.2" y="5.9" width="2" height="3.2" rx=".4" fill="#f1bf00"/>`;
  }
  return `${open}${inner}</svg>`;
}

// ---------- sound ----------
let audioCtx: AudioContext | null = null;
type CueKind = "ok" | "start" | "error" | "warn" | "click" | "toggle" | "back";
function playCue(kind: CueKind) {
  if (!cfg.sound) return;
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    const ctx = audioCtx;
    if (ctx.state === "suspended") { ctx.resume().catch(() => {}); }
    const now = ctx.currentTime;
    const pack = String(cfg.sound_pack || "honey");
    const master = Math.max(0, Math.min(100, Number(cfg.sound_vol ?? 80))) / 100;
    if (master <= 0) return;
    const tone = (freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.06, glide = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = pack === "retro" ? freq * 0.5 : pack === "crystal" ? freq * 1.35 : pack === "vice" ? freq * 1.18 : freq;
      o.type = pack === "retro" ? "square" : type;
      o.frequency.setValueAtTime(f, now + start);
      if (glide) o.frequency.linearRampToValueAtTime(f * glide, now + start + dur);
      const amp = vol * master * (pack === "crystal" ? 0.85 : pack === "retro" ? 0.65 : pack === "vice" ? 0.8 : 1);
      g.gain.setValueAtTime(0, now + start);
      g.gain.linearRampToValueAtTime(amp, now + start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      o.connect(g).connect(ctx.destination);
      o.start(now + start);
      o.stop(now + start + dur + 0.02);
    };
    if (kind === "ok") { tone(660, 0, 0.12); tone(990, 0.08, 0.16); }
    else if (kind === "start") { tone(440, 0, 0.12, "triangle"); tone(660, 0.09, 0.16, "triangle"); tone(880, 0.18, 0.22, "triangle"); }
    else if (kind === "error") { tone(220, 0, 0.18, "sawtooth", 0.05); tone(160, 0.14, 0.24, "sawtooth", 0.05); }
    else if (kind === "warn") { tone(420, 0, 0.14, "square", 0.04); tone(330, 0.12, 0.18, "square", 0.04); }
    else if (kind === "toggle") { tone(520, 0, 0.06, "triangle", 0.05, 1.25); }
    else if (kind === "back") { tone(480, 0, 0.08, "sine", 0.045, 0.78); }
    else { tone(720, 0, 0.05, "sine", 0.035); }
  } catch { /* ignore */ }
}

function toast(text: string, kind: "info" | "ok" | "warn" | "error" = "info") {
  const box = $("#toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.innerHTML = `<span class="toast-dot"></span><span>${esc(text)}</span>`;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 300);
  }, 4200);
}

function confirmModal(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = $("#modal") as HTMLElement;
    const box = $("#modalBox") as HTMLElement;
    box.innerHTML = `<div class="modal-text">${esc(message)}</div>
      <div class="modal-actions">
        <button class="btn ghost" id="mCancel">${esc(cancelLabel())}</button>
        <button class="btn primary" id="mOk">${esc(okLabel())}</button>
      </div>`;
    modal.classList.add("open");
    let settled = false;
    let onKey = (_e: KeyboardEvent) => {};
    const done = (v: boolean) => {
      if (settled) return;
      settled = true;
      modal.classList.remove("open");
      modal.onclick = null;
      document.removeEventListener("keydown", onKey);
      resolve(v);
    };
    onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { playCue("click"); done(false); } };
    document.addEventListener("keydown", onKey);
    $("#mOk")?.addEventListener("click", () => { playCue("click"); done(true); });
    $("#mCancel")?.addEventListener("click", () => { done(false); });
    modal.onclick = (e: MouseEvent) => { if (e.target === modal) done(false); };
  });
}
function cancelLabel(): string {
  return getLang() === "ru" ? "Отмена" : getLang() === "de" ? "Abbrechen" : getLang() === "es" ? "Cancelar" : "Cancel";
}
function okLabel(): string {
  return getLang() === "ru" ? "Продолжить" : getLang() === "de" ? "Fortfahren" : getLang() === "es" ? "Continuar" : "Continue";
}

// ---------- backend calls ----------
async function invite<T = Any>(cmd: string, args?: Any): Promise<T> {
  return invoke<T>(cmd, args);
}

type ChatMsg = { role: "user" | "assistant"; text: string; time: number; reactions: Record<string, { n: number; mine: boolean }>; model?: string; provider?: string; rating?: number };

function loadChat(): ChatMsg[] {
  try {
    const raw = localStorage.getItem("pivo.chat.v1");
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((m: Any) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string").slice(-80).map((m: Any) => ({
      role: m.role, text: String(m.text), time: Number(m.time) || Date.now(), model: m.model ? String(m.model) : undefined,
      provider: m.provider ? String(m.provider) : undefined, rating: m.rating ? Number(m.rating) : undefined,
      reactions: (m.reactions && typeof m.reactions === "object") ? m.reactions : {},
    }));
  } catch { return []; }
}
function saveChat() {
  try { localStorage.setItem("pivo.chat.v1", JSON.stringify(chatMsgs.slice(-80))); } catch { /* ignore */ }
}

async function persist(patch: Any) {
  Object.assign(cfg, patch);
  try { await invite("save_settings", { patch }); } catch { /* ignore */ }
}

async function openUrl(url: string) {
  try { await invite("open_url", { url }); } catch { /* ignore */ }
}

function hexRgbTriplet(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "242, 176, 42";
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function shadeHex(hex: string, delta: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + 255 * delta)));
  return "#" + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function applyTheme() {
  const th = cfg.theme || "honey";
  document.documentElement.dataset.theme = th;
  const r = document.documentElement.style;
  const keys = ["--accent", "--accent2", "--accent-soft", "--accent2-soft", "--bg", "--pv-amber", "--pv-amber-2", "--pv-amber-ink", "--pv-amber-rgb"];
  if (th === "custom") {
    r.setProperty("--accent", customPalette.accent, "important");
    r.setProperty("--accent2", customPalette.accent2, "important");
    r.setProperty("--accent-soft", hexRgba(customPalette.accent, 0.18), "important");
    r.setProperty("--accent2-soft", hexRgba(customPalette.accent2, 0.16), "important");
    r.setProperty("--bg", customPalette.bg, "important");
    r.setProperty("--pv-amber", customPalette.accent, "important");
    r.setProperty("--pv-amber-2", customPalette.accent2, "important");
    r.setProperty("--pv-amber-ink", "#120c04", "important");
    r.setProperty("--pv-amber-rgb", hexRgbTriplet(customPalette.accent), "important");
  } else {
    keys.forEach((k) => r.removeProperty(k));
  }
  try { localStorage.setItem("pivo.theme", th); localStorage.setItem("pivo.palette", JSON.stringify(customPalette)); } catch { /* ignore */ }
  applySkin();
}

// ---------- look (1.9): темы, обои, звуки ----------
const LOOK_THEMES: [string, string, string, string, string, string, string, string][] = [
  ["honey", "Медовая", "Honey", "Honig", "Miel", "#f2b02a", "#ffd36b", "#0c0e12"],
  ["vice", "Vice City", "Vice City", "Vice City", "Vice City", "#ff4d8d", "#c43cff", "#0f0a17"],
  ["ember", "Ember", "Ember", "Glut", "Brasa", "#ff7a2f", "#ffb36b", "#140d0a"],
  ["violet", "Violet", "Violet", "Violett", "Violeta", "#b497e8", "#8a6fd6", "#0e0c1a"],
  ["ice", "Ice", "Ice", "Eis", "Hielo", "#7ecfe3", "#b5e9f6", "#0a1318"],
  ["winter", "Зима", "Winter", "Winter", "Invierno", "#8fd3ff", "#ffd36b", "#0a1220"],
  ["custom", "Своя", "Custom", "Eigene", "Propia", "#cfd3ff", "#6f7bff", "#0c0e12"],
];
const PALETTE_SWATCHES: string[] = ["#f2b02a", "#ff4d8d", "#ff7a2f", "#b497e8", "#7ecfe3", "#8fd3ff", "#ffd166", "#7be0a3", "#ff5c6c", "#c084fc"];
const WALLPAPERS: [string, string, string, string, string][] = [
  ["honey", "Медовый закат", "Honey sunset", "Honig-Sonnenuntergang", "Atardecer de miel"],
  ["vice", "Неон-Сити", "Neon City", "Neonstadt", "Ciudad neón"],
  ["violet", "Сумерки", "Dusk", "Dämmerung", "Crepúsculo"],
  ["ice", "Ледяной город", "Ice city", "Eisstadt", "Ciudad de hielo"],
  ["ember", "Тёплый трафик", "Warm traffic", "Warmverkehr", "Tráfico cálido"],
  ["winter", "Праздник", "Holiday", "Feiertage", "Fiestas"],
];
const SOUND_PACKS: [string, string, string, string, string][] = [
  ["honey", "Honey", "Honey", "Honig", "Miel"],
  ["crystal", "Crystal", "Crystal", "Kristall", "Cristal"],
  ["vice", "Vice", "Vice", "Vice", "Vice"],
  ["retro", "Retro", "Retro", "Retro", "Retro"],
];
const WALL_ROTATE_OPTS: [string, string, string, string, string][] = [
  ["off", "Выкл", "Off", "Aus", "Apagado"],
  ["1", "1 мин", "1 min", "1 Min", "1 min"],
  ["5", "5 мин", "5 min", "5 Min", "5 min"],
  ["15", "15 мин", "15 min", "15 Min", "15 min"],
];
const SAVER_OPTS: [string, string, string, string, string][] = [
  ["off", "Выкл", "Off", "Aus", "Apagado"],
  ["1", "1 мин", "1 min", "1 Min", "1 min"],
  ["5", "5 мин", "5 min", "5 Min", "5 min"],
  ["10", "10 мин", "10 min", "10 Min", "10 min"],
];
function lookL(row: [string, string, string, string, string]): string { return esc(L(row[1], row[2], row[3], row[4])); }

let wallTimer: number | null = null;

function currentWallpaperId(): string {
  const ids = WALLPAPERS.map((w) => w[0]);
  const cur = String(cfg.wallpaper || "honey");
  return ids.includes(cur) ? cur : "honey";
}
function currentSoundPack(): string {
  const ids = SOUND_PACKS.map((sp) => sp[0]);
  const cur = String(cfg.sound_pack || "honey");
  return ids.includes(cur) ? cur : "honey";
}
function applyWallpaper() {
  const el = $("#bgWall") as HTMLElement | null;
  if (!el) return;
  const id = currentWallpaperId();
  el.style.backgroundImage = `url('/media/walls/${id}.jpg')`;
  el.dataset.wall = id;
}
function startWallpaperRotation() {
  if (wallTimer) { clearInterval(wallTimer); wallTimer = null; }
  const mins = parseInt(String(cfg.wallpaper_rotate || "off"), 10);
  if (!mins || mins <= 0) return;
  wallTimer = window.setInterval(async () => {
    const ids = WALLPAPERS.map((w) => w[0]);
    const cur = ids.indexOf(currentWallpaperId());
    const next = ids[(cur + 1) % ids.length];
    await persist({ wallpaper: next });
    applyWallpaper();
    if (page === "settings") paint(false);
  }, mins * 60 * 1000);
}
function applyLook() {
  applyTheme();
  applyWallpaper();
  startWallpaperRotation();
}

// ---------- screensaver (idle clock) ----------
let saverTimer: number | null = null;
let saverBgTimer: number | null = null;
let saverClockTimer: number | null = null;
let saverBgIdx = 0;
let lastActivity = Date.now();
let saverBound = false;

function saverActive(): boolean {
  const el = $("#pvSaver");
  return !!(el && el.classList.contains("on"));
}
function saverMinutes(): number {
  const m = parseInt(String(cfg.screensaver || "off"), 10);
  return m > 0 ? m : 0;
}
function setSaverBg() {
  const bg = $("#pvSaverBg");
  if (!bg) return;
  const id = WALLPAPERS[saverBgIdx % WALLPAPERS.length][0];
  bg.style.backgroundImage = `url('/media/walls/${id}.jpg')`;
}
function updateSaverClock() {
  const now = new Date();
  const c = $("#pvSaverClock");
  if (c) c.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const d = $("#pvSaverDate");
  if (d) {
    const loc = getLang() === "ru" ? "ru-RU" : getLang() === "de" ? "de-DE" : getLang() === "es" ? "es-ES" : "en-GB";
    try { d.textContent = now.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" }); } catch { d.textContent = now.toDateString(); }
  }
  const h = $("#pvSaverHint");
  if (h) h.textContent = L("Двигай мышью или нажми клавишу", "Move the mouse or press any key", "Maus bewegen oder Taste drücken", "Mueve el ratón o pulsa una tecla");
}
function showSaver() {
  const el = $("#pvSaver");
  if (!el || saverActive()) return;
  saverBgIdx = Math.max(0, WALLPAPERS.map((w) => w[0]).indexOf(currentWallpaperId()));
  setSaverBg();
  el.hidden = false;
  el.classList.add("on");
  updateSaverClock();
  if (saverClockTimer) clearInterval(saverClockTimer);
  saverClockTimer = window.setInterval(updateSaverClock, 1000);
  if (saverBgTimer) clearInterval(saverBgTimer);
  saverBgTimer = window.setInterval(() => { saverBgIdx = (saverBgIdx + 1) % WALLPAPERS.length; setSaverBg(); }, 12000);
}
function hideSaver() {
  const el = $("#pvSaver");
  if (el) { el.classList.remove("on"); el.hidden = true; }
  if (saverBgTimer) { clearInterval(saverBgTimer); saverBgTimer = null; }
  if (saverClockTimer) { clearInterval(saverClockTimer); saverClockTimer = null; }
}
function markActivity() {
  lastActivity = Date.now();
  if (saverActive()) hideSaver();
}
function startSaverWatcher() {
  if (!saverBound) {
    saverBound = true;
    for (const ev of ["pointermove", "pointerdown", "keydown", "wheel"]) {
      window.addEventListener(ev, markActivity, { passive: true });
    }
  }
  if (saverTimer) clearInterval(saverTimer);
  saverTimer = window.setInterval(() => {
    const mins = saverMinutes();
    if (mins <= 0) { if (saverActive()) hideSaver(); return; }
    if (document.hidden) return;
    if (Date.now() - lastActivity >= mins * 60 * 1000) showSaver();
  }, 3000);
  lastActivity = Date.now();
}

function updateVideo() {
  const v = $("#bgVideo") as HTMLVideoElement | null;
  if (!v) return;
  if (isAmericasSkin()) { try { v.pause(); } catch { /* ignore */ } v.classList.add("hidden"); return; }
  const app = $("#appRoot");
  const on = !!cfg.video;
  v.classList.toggle("hidden", !on);
  app?.classList.toggle("video-on", on);
  if (!on) { v.pause(); app?.classList.remove("no-video"); return; }
  app?.classList.remove("no-video");
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  const tryPlay = () => {
    const pr = v.play();
    if (pr && typeof pr.catch === "function") pr.catch(() => {});
  };
  if (v.readyState >= 2) tryPlay();
  else {
    v.addEventListener("loadeddata", tryPlay, { once: true });
    v.addEventListener("canplay", tryPlay, { once: true });
    tryPlay();
  }
}

async function toggleOverlay(force?: boolean) {
  const show = typeof force === "boolean" ? force : !overlayVisible;
  try {
    const res = await invite<Any>("overlay_toggle", { show });
    overlayVisible = !!res.visible;
    $("#btnOverlayTop")?.classList.toggle("on", overlayVisible);
    document.querySelectorAll<HTMLElement>("[data-overlay-btn]").forEach((b) => {
      b.textContent = t(overlayVisible ? "ov.hide" : "ov.show");
      if (b.classList.contains("primary") || b.classList.contains("ghost")) {
        b.classList.toggle("primary", overlayVisible);
        b.classList.toggle("ghost", !overlayVisible);
      }
    });
    if (typeof force !== "boolean") {
      toast(t(overlayVisible ? "t.overlay_on" : "t.overlay_off"), "info");
      playCue("click");
    }
  } catch (e) {
    toast(String(e), "error");
  }
}

// ---------- state UI ----------
function updateV8Chrome() {
  const root = $("#appRoot");
  if (root && root.classList.contains("v8-app")) root.dataset.page = page;
  const pvCrumb = $("#pvCrumb");
  if (pvCrumb) pvCrumb.textContent = pvPageTitle();
  const grp = v8GroupFor(page);
  const sub = $("#v8Subnav");
  if (sub && sub.dataset.group !== grp) {
    sub.dataset.group = grp;
    sub.innerHTML = v8SubNavHtml(grp);
  }
  document.querySelectorAll<HTMLElement>(".v8-tab").forEach((b) => b.classList.toggle("active", b.dataset.navGroup === grp));
  document.querySelectorAll<HTMLElement>(".v8-subtab[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === page));
}

function updateStateUI() {
  const st = $("#statePill");
  const txt = $("#stateText");
  if (st && txt) {
    st.dataset.state = gameState;
    const key = gameState === "running" ? "state.running" : gameState === "stopped" ? "state.stopped" : gameState === "closed" ? "state.closed" : "state.ready";
    txt.textContent = t(key);
  }
  const top = $("#btnLaunchTop");
  if (top) top.textContent = running ? t("stop") : ((runtimeKind === "vodka" || runtimeKind === "pivo") ? t("btn.start_game") : t("btn.start_game"));
  const big = $("#btnLaunchBig");
  if (big) big.textContent = running ? t("stop") : t("btn.start_game");
  const vkp = $("#vkPlay .vk-play-txt");
  if (vkp) vkp.textContent = running ? t("stop") : L("Играть", "Play", "Spielen", "Jugar");
  const vkc = $("#vkTopCard .vk-title");
  if (vkc) vkc.textContent = "PIVO";
  const ft = $("#v8FootTitle");
  if (ft) ft.textContent = running ? L("Игра запущена", "Game is running", "Spiel läuft", "Juego en ejecución") : gameState === "closed" ? L("Игра закрыта", "Game closed", "Spiel beendet", "Juego cerrado") : L("Всё готово к игре", "All set to play", "Alles bereit", "Todo listo");
  const fs = $("#v8FootSub");
  if (fs) fs.textContent = v8SummaryText();
}

function trackPlayStart() {
  try {
    const now = Date.now();
    localStorage.setItem("pivo.playStart", String(now));
    localStorage.setItem("pivo.lastLaunch", String(now));
    localStorage.setItem("pivo.lastRunner", runtime);
  } catch { /* ignore */ }
}
function trackPlayEnd() {
  try {
    const s = Number(localStorage.getItem("pivo.playStart") || 0);
    if (s > 0) {
      const cur = Number(localStorage.getItem("pivo.playMs") || 0) + Math.max(0, Date.now() - s);
      localStorage.setItem("pivo.playMs", String(cur));
      localStorage.removeItem("pivo.playStart");
    }
  } catch { /* ignore */ }
}
function amPlayStats(): { totalMin: number; last: number; runner: string } {
  try {
    return { totalMin: Math.round(Number(localStorage.getItem("pivo.playMs") || 0) / 60000), last: Number(localStorage.getItem("pivo.lastLaunch") || 0), runner: localStorage.getItem("pivo.lastRunner") || "" };
  } catch { return { totalMin: 0, last: 0, runner: "" }; }
}

async function handleGameStatus(gs: Any) {
  if (!gs) return;
  if (gs.running && !running) {
    running = true;
    gameState = "running";
    if (!localStorage.getItem("pivo.playStart")) trackPlayStart();
    updateStateUI();
  } else if (!gs.running && running) {
    running = false;
    gameState = gs.error_line ? "closed" : "stopped";
    trackPlayEnd();
    updateStateUI();
    if (gs.error_line) {
      toast(t("t.game_exited_err", { e: gs.error_line }), "error");
      playCue("error");
    } else {
      toast(t("t.game_exited"), "warn");
      playCue("warn");
      maybeStarReminder();
    }
    if (page === "home" || page === "logs") refreshLog();
  } else if (!gs.running) {
    // Launcher was closed while a session was active: close the stale timer so play time is not inflated.
    try { if (localStorage.getItem("pivo.playStart")) trackPlayEnd(); } catch { /* ignore */ }
  }
}

async function startOrStop() {
  if (running) {
    try { await invite("stop_game"); } catch { /* ignore */ }
    trackPlayEnd();
    running = false;
    gameState = "stopped";
    updateStateUI();
    toast(t("t.stopped"), "warn");
    playCue("click");
    return;
  }
  if (!runtime || runtimeKind !== "pivo") {
    toast(L("Pivo Runtime не найден. Нажмите «Выбрать папку» и укажите папку, где лежит Pivo.exe.", "Pivo Runtime not found. Click Choose folder and point to the folder with Pivo.exe.", "Pivo-Runtime nicht gefunden. Klicke Ordner wählen und wähle den Ordner mit Pivo.exe.", "Runtime de Pivo no encontrado. Pulsa Elegir carpeta e indica la carpeta con Pivo.exe."), "warn");
    playCue("warn");
    return;
  }
  try {
    const res = await invite("launch_game_cmd", { gameDir, turbo: !!cfg.launch_priority });
    if (res.ok) {
      cfg.launches = Number(cfg.launches || 0) + 1;
      running = true;
      gameState = "running";
      updateStateUI();
      if (res.kind === "vodka") {
        toast(t("t.vodka_opened"), "ok");
      } else {
        toast(t("t.game_started"), "ok");
      }
      playCue("start");
      trackPlayStart();
      telemetryEvent("launch", runtimeKind || "none", String(res.kind || ""));
      if (cfg.overlay_autostart && !overlayVisible) await toggleOverlay(true);
      if (page === "home" || page === "logs") refreshLog();
    } else {
      const map: Record<string, string> = {
        no_game: "t.no_game", not_runner: "t.no_runner", no_runtime: "t.no_runner", broken_dirs: "int.j_broken", no_exe: "int.bin_noexe", runtime_incomplete: "t.runtime_incomplete",
      };
      const key = map[res.error] || "";
      const msg = res.error === "no_pivo_runtime"
        ? L("Pivo Runtime не найден. Укажите папку с Pivo.exe.", "Pivo Runtime not found. Choose the folder with Pivo.exe.", "Pivo-Runtime nicht gefunden. Wähle den Ordner mit Pivo.exe.", "Runtime de Pivo no encontrado. Elige la carpeta con Pivo.exe.")
        : (key ? t(key) : String(res.error || "error"));
      toast(msg, "error");
      telemetryEvent("error", runtimeKind || "none", String(res.error || "launch"));
      playCue("error");
    }
  } catch (e) {
    toast(String(e), "error");
    playCue("error");
  }
}

// ---------- data loaders ----------
async function refreshRunners(deep = false) {
  try {
    const res = await invite("scan_runners_cmd", { deep });
    runners = res.runners || [];
    runtime = res.runtime || "";
    runtimeKind = res.runtime_kind || "none";
    if (runtime && !runners.find((r) => r.path === runtime)) {
      runners = [{ path: runtime, name: runtime.split(/[\\/]/).pop() || runtime, kind: runtimeKind === "none" ? "direct" : runtimeKind }, ...runners];
    }
  } catch { /* ignore */ }
}

async function refreshGameDir() {
  try {
    const res = await invite("find_game_dir_cmd");
    gameDir = res.game_dir || gameDir;
  } catch { /* ignore */ }
}

async function refreshLog() {
  try {
    const res = await invite("read_play_log_cmd");
    logText = res.text || "";
    logPath = res.path || "";
    const boxes = document.querySelectorAll<HTMLElement>(".logbox");
    boxes.forEach((b) => {
      b.textContent = logText || t("log.empty");
      b.scrollTop = b.scrollHeight;
    });
  } catch { /* ignore */ }
}

function renderLogBox(id: string): string {
  return `<pre class="logbox" id="${id}">${esc(logText || t("log.empty"))}</pre>`;
}

// ---------- shell ----------
function refreshOwnerNav() {
  document.querySelectorAll<HTMLElement>('.nav-item[data-page="stats"]').forEach((b) => { b.classList.remove("owner-only"); b.style.display = "flex"; });
}
function v8GroupFor(p: string): string {
  if (p === "settings") return "settings";
  if (p === "runners" || p === "play") return "home";
  if (p === "tools" || p === "tweaks") return "tools";
  if (["chat", "uchat", "news", "stats", "logs"].includes(p)) return "community";
  return "home";
}

function v8MainTabs(): { id: string; page: string; label: string }[] {
  return [
    { id: "home", page: "home", label: L("ГЛАВНАЯ", "HOME", "START", "INICIO") },
    { id: "settings", page: "settings", label: L("НАСТРОЙКИ", "SETTINGS", "EINSTELLUNGEN", "AJUSTES") },
      { id: "tools", page: "tools", label: L("ИНСТРУМЕНТЫ", "TOOLS", "WERKZEUGE", "HERRAMIENTAS") },
    { id: "community", page: "uchat", label: L("СООБЩЕСТВО", "COMMUNITY", "COMMUNITY", "COMUNIDAD") },
  ];
}

function v8SubNavHtml(grp: string): string {
  if (grp === "home") {
    return [
      ["v8SecGraphics", L("Графика", "Graphics", "Grafik", "Gráficos")],
      ["v8SecPerf", L("Производительность", "Performance", "Leistung", "Rendimiento")],
      ["v8SecLaunch", L("Запуск и раннер", "Launch & runner", "Start & Runner", "Inicio y runner")],
    ].map(([id, label], i) => `<button type="button" class="v8-subtab${i === 0 ? " active" : ""}" data-v8-scroll="${id}">${esc(label)}</button>`).join("");
  }
  if (grp === "tools") {
    return [
      ["tools", L("Инструменты", "Tools", "Werkzeuge", "Herramientas")],
      ["tweaks", L("Твики", "Tweaks", "Tweaks", "Ajustes")],
    ].map(([pid, label]) => `<button type="button" class="nav-item v8-subtab${page === pid ? " active" : ""}" data-page="${pid}">${esc(label)}</button>`).join("");
  }
  if (grp === "community") {
    return [
      ["chat", L("Чат с ИИ", "AI chat", "KI-Chat", "Chat con IA")],
      ["uchat", L("Общий чат", "General chat", "Allgemeiner Chat", "Chat general")],
      ["news", L("Новости", "News", "Neuigkeiten", "Noticias")],
      ["stats", L("Статистика", "Statistics", "Statistik", "Estadísticas")],
      ["logs", L("Логи", "Logs", "Protokolle", "Registros")],
    ].map(([pid, label]) => `<button type="button" class="nav-item v8-subtab${page === pid ? " active" : ""}" data-page="${pid}">${esc(label)}</button>`).join("");
  }
  return "";
}

function v8SummaryText(): string {
  const pr = profile || {};
  const preset = presetDisplayLabel(matchPreset(pr, PRESET_MATCH_KEYS));
  const consoleName = pr.profile === "pro" ? "PS5 Pro" : pr.profile === "x" ? "Series X" : "Series S";
  const fps = String(pr.fps || "60");
  const up = String(pr.upscaler || "dlss") === "off" ? "Native" : String(pr.upscaler || "dlss").toUpperCase();
  const modeRaw = String(pr.mode || "quality");
  const mode = modeRaw === "native" ? "Native" : modeRaw === "performance" ? L("Производительность", "Performance", "Leistung", "Rendimiento") : modeRaw === "balanced" ? L("Баланс", "Balanced", "Ausgewogen", "Equilibrado") : L("Качество", "Quality", "Qualität", "Calidad");
  const res = !pr.res || pr.res === "default" ? L("По умолчанию", "Default", "Standard", "Predeterminado") : String(pr.res).replace("x", "×");
  return `${preset}, ${consoleName}, ${fps} FPS, ${up} ${mode}, ${res}`;
}

// ---------- Зимний фон: гирлянды и падающие снежинки ----------
let snowFxStarted = false;
function buildGarlandSvg(): string {
  const W = 1600, H = 128;
  const cols = ["#ffd166", "#ff5c6c", "#7be0a3", "#8fd3ff", "#f2b02a", "#c084fc", "#ffffff"];
  const colors = (i: number) => cols[i % cols.length];
  let out = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">`;
  // three sagging strings across the top: light catenaries with warm glow bulbs
  const swags = 3;
  for (let s = 0; s < swags; s++) {
    const x0 = (W / swags) * s, x1 = x0 + W / swags;
    const midX = (x0 + x1) / 2;
    const sag = 40 + (s % 2) * 10;
    const y0 = 4, yc = y0 + sag * 2;
    out += `<path d="M ${x0} ${y0} Q ${midX} ${yc} ${x1} ${y0}" fill="none" stroke="rgba(18,22,30,0.9)" stroke-width="3"/>`;
    const bulbs = 11;
    for (let b = 0; b < bulbs; b++) {
      const u = (b + 0.5) / bulbs;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * midX + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * yc + u * u * y0;
      const col = colors(s * 11 + b);
      const delay = ((s * 7 + b * 3) % 9) * 0.28;
      out += `<circle class="pv-garland-glow" cx="${x.toFixed(1)}" cy="${(y + 7).toFixed(1)}" r="12" fill="${col}" opacity="0.35" style="animation-delay:${delay.toFixed(2)}s"/>`;
      out += `<g class="pv-garland-bulb" style="animation-delay:${((s + b) % 5 * 0.35).toFixed(2)}s">`;
      out += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(y + 6).toFixed(1)}" stroke="#1b2029" stroke-width="2"/>`;
      out += `<circle cx="${x.toFixed(1)}" cy="${(y + 9).toFixed(1)}" r="5.2" fill="${col}"/>`;
      out += `<circle cx="${x.toFixed(1)}" cy="${(y + 8).toFixed(1)}" r="2" fill="#ffffff" opacity="0.85"/>`;
      out += `</g>`;
    }
  }
  out += `</svg>`;
  return out;
}
function initWinterFx() {
  // garlands
  const gEl = document.getElementById("pvGarlands");
  if (gEl && !gEl.dataset.ready) { gEl.innerHTML = buildGarlandSvg(); gEl.dataset.ready = "1"; }
  // snow
  const cv = document.getElementById("pvSnowFx") as HTMLCanvasElement | null;
  if (!cv || snowFxStarted) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  snowFxStarted = true;
  type Flake = { x: number; y: number; r: number; vy: number; vx: number; drift: number; phase: number; alpha: number };
  let W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
  let flakes: Flake[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  function makeFlake(anywhere: boolean): Flake {
    const r = rand(0.9, 2.7);
    return {
      x: rand(0, W), y: anywhere ? rand(0, H) : rand(-40, -6), r,
      vy: rand(22, 58) * (0.6 + r * 0.25),
      vx: rand(-8, 8), drift: rand(6, 22), phase: rand(0, Math.PI * 2), alpha: rand(0.35, 0.9),
    };
  }
  function resize() {
    W = cv!.clientWidth || window.innerWidth; H = cv!.clientHeight || window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv!.width = Math.round(W * dpr); cv!.height = Math.round(H * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.max(46, Math.round((W * H) / 15000));
    if (flakes.length === 0) { for (let i = 0; i < want; i++) flakes.push(makeFlake(true)); }
    else { flakes.length = Math.min(flakes.length, want); }
  }
  resize();
  window.addEventListener("resize", resize);
  let last = performance.now();
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    ctx!.clearRect(0, 0, W, H);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      if (!reduce) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(now / 1000 * 0.9 + f.phase) * f.drift) * dt;
        if (f.y - f.r > H + 10) { flakes[i] = makeFlake(false); continue; }
        if (f.x < -12) f.x = W + 10; else if (f.x > W + 12) f.x = -10;
      } else if (i === 0) {
        // static snowflakes for reduced-motion
        for (let k = 0; k < flakes.length; k++) {
          const q = flakes[k];
          ctx!.beginPath(); ctx!.arc(q.x, q.y, q.r, 0, Math.PI * 2);
          ctx!.fillStyle = `rgba(235, 242, 255, ${q.alpha * 0.75})`; ctx!.fill();
        }
        return;
      }
      ctx!.beginPath();
      ctx!.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx!.fillStyle = `rgba(235, 242, 255, ${f.alpha})`;
      ctx!.fill();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function buildShell() {
  const app = $("#app") as HTMLElement;
  if (currentSkin() === "pivo") {
    app.innerHTML = pivoShellHtml();
    applyLook();
    updateVideo();
    updateStateUI();
    $("#btnOverlayTop")?.classList.toggle("on", overlayVisible);
    bindShell();
    refreshOwnerNav();
    renderSideUpdate();
    updateV8Chrome();
    return;
  }
  if (isAmericasSkin()) {
    app.innerHTML = americasShellHtml();
    applyTheme();
    updateVideo();
    updateStateUI();
    bindShell();
    refreshOwnerNav();
    renderSideUpdate();
    updateAmericasChrome();
    return;
  }
  const grp = v8GroupFor(page);
  const mainTabs = v8MainTabs();
  app.innerHTML = `
  <div class="app v8-app" id="appRoot" data-page="${esc(page)}">
    <video id="bgVideo" class="bg-video hidden" src="/media/trailer.mp4" autoplay muted loop playsinline preload="auto"></video>
    <header class="v8-head" id="v8Head" data-tauri-drag-region>
      <div class="v8-head-top" data-tauri-drag-region>
        <button class="v8-brand" id="vkHome" title="Pivo" data-tauri-drag-region>
          <img src="/media/logo-pivo.svg" alt="Pivo" draggable="false" />
        </button>
        <nav class="v8-mainnav" id="nav" role="tablist" aria-label="Pivo">
          ${mainTabs.map((tb) => `<button type="button" class="nav-item v8-tab${tb.id === grp ? " active" : ""}" data-page="${tb.page}" data-nav-group="${tb.id}">${esc(tb.label)}</button>`).join("")}
        </nav>
        <div class="v8-head-right">
          <button class="v8-badge fluxer" id="sideFluxer" title="Fluxer">
            <img src="/media/fluxer.png" alt="" />
            <span><b>${esc(L("PIVO В FLUXER", "PIVO ON FLUXER", "PIVO AUF FLUXER", "PIVO EN FLUXER"))}</b><small>${esc(L("Сообщество Pivo", "Pivo community", "Pivo-Community", "Comunidad Pivo"))}</small></span>
          </button>
          <button class="v8-badge git" id="sideGithub" title="GitHub">
            <img src="/media/github.png" alt="" />
            <span><b>${esc(L("ПОДДЕРЖАТЬ", "SUPPORT", "UNTERSTÜTZEN", "APOYAR"))}</b><small>GitHub</small></span>
          </button>
          <div class="v8-win">
            <button class="v8-wbtn" id="btnMin" title="Minimize">${tbIcon("min")}</button>
            <button class="v8-wbtn" id="btnMax" title="Maximize">${tbIcon("max")}</button>
            <button class="v8-wbtn close" id="btnClose" title="Close">${tbIcon("close")}</button>
          </div>
        </div>
      </div>
      <div class="v8-head-sub">
        <div class="v8-subnav" id="v8Subnav" data-group="${grp}">${v8SubNavHtml(grp)}</div>
        <div class="v8-sub-tools">
          <div class="state-pill" id="statePill" data-state="${gameState}"><span class="dot"></span><span id="stateText"></span></div>
          <button class="v8-util lang" id="btnLang" title="${esc(t("hint.lang"))}"><span class="flag">${flagSvg(getLang())}</span><span>${LANG_SHORT[getLang()]}</span></button>
          <button class="v8-util" id="btnTheme" title="${esc(t("hint.theme"))}">${tbIcon("theme")}</button>
          <button class="v8-util" id="btnSound" title="${esc(t("hint.sound"))}">${tbIcon("sound")}</button>
          <button class="v8-util" id="btnVideo" title="${esc(t("hint.video"))}">${tbIcon("video")}</button>
          <button class="v8-util" id="btnOverlayTop" title="${esc(t("ov.show"))}">${tbIcon("overlay")}</button>
        </div>
      </div>
    </header>
    <div class="body v8-body">
      <main class="content v8-content" id="view"></main>
    </div>
    <footer class="vk-bottom v8-footer" id="vktBottom">
      <div class="v8-foot-left">
        <button class="v8-vercard" id="sideUpdate" title="${esc(t("check_update"))}">
          <b class="v8-ver-num" id="v8VerNum">v${esc(version)}</b>
          <span class="v8-ver-sub" id="v8VerSub">${esc(t("check_update"))}</span>
        </button>
        <div class="v8-foot-status">
          <b id="v8FootTitle">${esc(L("Всё готово к игре", "All set to play", "Alles bereit", "Todo listo"))}</b>
          <span id="v8FootSub">${esc(v8SummaryText())}</span>
        </div>
      </div>
      <div class="v8-foot-right">
        <div class="vk-menu" id="vkMenu">
          <button type="button" data-vk-act="turbo">${esc(t("btn.turbo"))}</button>
          <button type="button" data-vk-act="folder">${esc(L("Папка игры", "Game folder", "Spielordner", "Carpeta del juego"))}</button>
          <button type="button" data-vk-act="overlay">${esc(L("Оверлей", "Overlay", "Overlay", "Superposición"))}</button>
          <button type="button" data-vk-act="update">${esc(L("Обновление", "Update", "Update", "Actualización"))}</button>
        </div>
        <div class="vk-home">
          <button class="vk-play-lg" id="vkPlay"><span class="vk-play-txt">${esc(L("Играть", "Play", "Spielen", "Jugar"))}</span></button>
          <button class="vk-play-more" id="vkPlayMore" title="${esc(L("Дополнительно", "More", "Mehr", "Más"))}">&#8963;</button>
        </div>
      </div>
    </footer>
    <div class="toasts" id="toasts"></div>
    <div class="modal" id="modal"><div class="modal-box" id="modalBox"></div></div>
  </div>`;
  applyTheme();
  updateVideo();
  updateStateUI();
  $("#btnOverlayTop")?.classList.toggle("on", overlayVisible);
  bindShell();
  refreshOwnerNav();
  renderSideUpdate();
  updateV8Chrome();
}

function tbIcon(name: string): string {
  const p: Record<string, string> = {
    theme: `<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>`,
    sound: `<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/>`,
    video: `<rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" stroke="none"/>`,
    overlay: `<rect x="3.5" y="5" width="17" height="12" rx="2.2"/><path d="M8 20h8"/><circle cx="12" cy="11" r="2" fill="currentColor" stroke="none"/>`,
    min: `<path d="M6 12h12"/>`,
    max: `<rect x="6" y="6" width="12" height="12" rx="1.6"/>`,
    close: `<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,
    refresh: `<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/>`,
    send: `<path d="M4 12l16-8-5 16-4-6z"/><path d="M11 14l9-10"/>`,
    trash: `<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6.5 7l1 12h9l1-12"/><path d="M10 11v5M14 11v5"/>`,
    ban: `<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>`,
    reply: `<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/>`,
    shield: `<path d="M12 3l7 3v5c0 4.4-3 7.9-7 10-4-2.1-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>`,
    bolt: `<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>`,
    star: `<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>`,
    check: `<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
    arrowUp: `<path d="M12 19V5"/><path d="M6.5 10.5L12 5l5.5 5.5"/>`,
    arrowRight: `<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>`,
    external: `<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M11 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>`,
    copy: `<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>`,
    download: `<path d="M12 4v11"/><path d="M7.5 11l4.5 4.5 4.5-4.5"/><path d="M5 19h14"/>`,
  };
  return `<svg class="tbi" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p[name] || ""}</svg>`;
}

function stIcon(pid: string): string {
  const p: Record<string, string> = {
    game: `<rect x="4" y="7" width="16" height="10" rx="4"/><path d="M8 11v2M7 12h2"/><circle cx="15.5" cy="11.5" r=".8" fill="currentColor" stroke="none"/><circle cx="17" cy="13" r=".8" fill="currentColor" stroke="none"/>`,
    quick: `<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>`,
    look: `<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-2 0-.6-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.1A4 4 0 0 0 21 10.3C21 6.2 17 3 12 3z"/><circle cx="8" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="9.5" r="1" fill="currentColor" stroke="none"/>`,
    folders: `<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>`,
    extra: `<line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="8" cy="17" r="2" fill="currentColor" stroke="none"/>`,
    home: `<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>`,
    runners: `<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>`,
    settings: `<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="8" cy="17" r="2" fill="currentColor" stroke="none"/>`,
    tools: `<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>`,
    tweaks: `<path d="M12 3l7 3v5c0 4.4-3 7.9-7 10-4-2.1-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>`,
    chat: `<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l3 2.5L8 15"/><line x1="13" y1="15" x2="17" y2="15"/>`,
    uchat: `<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14c2.8 0 5 2.2 5 5"/>`,
    news: `<rect x="4" y="5" width="16" height="14" rx="2.4"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>`,
    stats: `<line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="6"/><line x1="18" y1="20" x2="18" y2="10"/>`,
    logs: `<line x1="5" y1="7" x2="19" y2="7"/><line x1="5" y1="12" x2="19" y2="12"/><line x1="5" y1="17" x2="14" y2="17"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p[pid] || p.home}</svg>`;
}

function amIcon(name: string): string {
  const p: Record<string, string> = {
    home: `<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>`,
    play: `<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>`,
    save: `<path d="M5 5h11l3 3v11H5z"/><path d="M8 5v5h8V5"/><rect x="8" y="13" width="8" height="4"/>`,
    mods: `<path d="M10 4h4v3a2 2 0 1 0 4 2v4h-3a2 2 0 1 0-4 2v3H7v-3a2 2 0 1 0-4-2v-4h3a2 2 0 1 0 4-2z"/>`,
    runtime: `<path d="M4 20l5-1 9-9-4-4-9 9z"/><path d="M13 5l3-2 4 4-2 3"/>`,
    game: `<path d="M12 4v11"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/>`,
    notes: `<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 12h6M9 16h6"/>`,
    status: `<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 14l2-2 2 2 3-4"/>`,
    settings: `<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="17" r="2" fill="currentColor"/>`,
    coffee: `<path d="M4 9h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2"/><path d="M7 3v2M11 3v2"/>`,
    tools: `<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>`,
    tweaks: `<path d="M12 3l7 3v5c0 4.4-3 7.9-7 10-4-2.1-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>`,
    chat: `<rect x="3" y="4" width="18" height="16" rx="2.2"/><path d="M7 9l3 3-3 3"/><line x1="12" y1="15" x2="17" y2="15"/>`,
    uchat: `<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.2"/><path d="M16 14c2.8 0 5 2.2 5 5"/>`,
    stats: `<line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="6"/><line x1="18" y1="20" x2="18" y2="10"/>`,
    logs: `<line x1="5" y1="7" x2="19" y2="7"/><line x1="5" y1="12" x2="19" y2="12"/><line x1="5" y1="17" x2="14" y2="17"/>`,
    github: `<path d="M9 19c-4 1.5-4-2-6-2m12 4v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 4.8 5.4 5.1 5.4 5.1a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 11.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>`,
    headset: `<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="2"/><rect x="17" y="13" width="4" height="6" rx="2"/><path d="M19 19a3 3 0 0 1-3 3h-3"/>`,
    power: `<path d="M12 3v9"/><path d="M7 6a7 7 0 1 0 10 0"/>`,
    folder: `<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>`,
    gear: `<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>`,
    down: `<path d="M12 5v14"/><path d="M7 14l5 5 5-5"/>`,
    wifi: `<path d="M4 9a12 12 0 0 1 16 0"/><path d="M7 12.5a8 8 0 0 1 10 0"/><circle cx="12" cy="17" r="1.5" fill="currentColor"/>`,
    info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p[name] || p.home}</svg>`;
}

function pvPageTitle(): string {
  const map: Record<string, [string, string, string, string]> = {
    home: ["Главная", "Home", "Start", "Inicio"],
    settings: ["Настройки", "Settings", "Einstellungen", "Ajustes"],
    tools: ["Инструменты", "Tools", "Werkzeuge", "Herramientas"],
    tweaks: ["Твики", "Tweaks", "Tweaks", "Ajustes"],
    stats: ["Статистика", "Statistics", "Statistik", "Estadísticas"],
    logs: ["Логи", "Logs", "Protokolle", "Registros"],
  };
  const x = map[page] || map.home;
  return L(x[0], x[1], x[2], x[3]);
}

function pivoShellHtml(): string {
  const item = (pid: string, icon: string, label: string, extra = "") =>
    `<button type="button" class="nav-item pv-item${page === pid ? " active" : ""}" data-page="${pid}">${stIcon(icon)}<span>${esc(label)}</span>${extra}</button>`;
  const sPlay = L("ИГРА", "PLAY", "SPIEL", "JUEGO");
  const sTools = L("ИНСТРУМЕНТЫ", "TOOLS", "WERKZEUGE", "HERRAMIENTAS");
  const sCommunity = L("СИСТЕМА", "SYSTEM", "SYSTEM", "SISTEMA");
  return `
<div class="app pv-app v8-app" id="appRoot" data-page="${esc(page)}">
<video id="bgVideo" class="bg-video hidden" src="/media/trailer.mp4" autoplay muted loop playsinline preload="auto"></video>
<div id="bgWall" class="bg-wall" aria-hidden="true"></div>
<canvas id="pvSnowFx" aria-hidden="true"></canvas>
<div id="pvGarlands" aria-hidden="true"></div>
<div class="pv-shell">
<aside class="pv-side">
<div class="pv-brand" data-tauri-drag-region>
<img src="/media/avatar.png" alt="Pivo" draggable="false" />
<div class="pv-brand-txt"><b>PIVO</b><small>GTA VI LAUNCHER</small></div>
</div>
<div class="pv-by" data-tauri-drag-region>by sunsetcomp</div>
<div class="pv-scroll" id="nav">
<div class="pv-sec">${esc(sPlay)}</div>
${item("home", "home", L("Главная", "Home", "Start", "Inicio"))}
${item("settings", "settings", L("Настройки", "Settings", "Einstellungen", "Ajustes"))}
<div class="pv-sec">${esc(sTools)}</div>
${item("tools", "tools", L("Инструменты", "Tools", "Werkzeuge", "Herramientas"))}
${item("tweaks", "tweaks", L("Твики", "Tweaks", "Tweaks", "Ajustes"))}
<div class="pv-sec">${esc(sCommunity)}</div>
${item("stats", "stats", L("Статистика", "Statistics", "Statistik", "Estadísticas"))}
${item("logs", "logs", L("Логи", "Logs", "Protokolle", "Registros"))}
</div>
<div class="pv-side-foot">
<button class="v8-vercard pv-ver" id="sideUpdate" title="${esc(t("check_update"))}">
<b class="v8-ver-num" id="v8VerNum">v${esc(version)}</b>
<span class="v8-ver-sub" id="v8VerSub">${esc(t("check_update"))}</span>
</button>
<div class="pv-social">
<button type="button" id="sideFluxer" title="Fluxer"><img src="/media/fluxer.png" alt="Fluxer" /></button>
<button type="button" id="sideGithub" title="GitHub"><img src="/media/github.png" alt="GitHub" /></button>
</div>
</div>
</aside>
<div class="pv-main">
<header class="pv-top" id="v8Head" data-tauri-drag-region>
<div class="pv-crumb" data-tauri-drag-region><span>Pivo</span><i>/</i><b id="pvCrumb">${esc(pvPageTitle())}</b></div>
<div class="pv-top-tools">
<div class="state-pill" id="statePill" data-state="${gameState}"><span class="dot"></span><span id="stateText"></span></div>
<button class="pv-util" id="btnLang" title="${esc(t("hint.lang"))}"><span class="flag">${flagSvg(getLang())}</span><span>${LANG_SHORT[getLang()]}</span></button>
<button class="pv-util" id="btnTheme" title="${esc(t("hint.theme"))}">${tbIcon("theme")}</button>
<button class="pv-util" id="btnSound" title="${esc(t("hint.sound"))}">${tbIcon("sound")}</button>
<button class="pv-util" id="btnVideo" title="${esc(t("hint.video"))}">${tbIcon("video")}</button>
<button class="pv-util" id="btnOverlayTop" title="${esc(t("ov.show"))}">${tbIcon("overlay")}</button>
<div class="pv-win">
<button class="pv-wbtn" id="btnMin" title="Minimize">${tbIcon("min")}</button>
<button class="pv-wbtn" id="btnMax" title="Maximize">${tbIcon("max")}</button>
<button class="pv-wbtn close" id="btnClose" title="Close">${tbIcon("close")}</button>
</div>
</div>
</header>
<main class="content pv-content" id="view"></main>
<footer class="pv-dock" id="vktBottom">
<div class="pv-dock-info">
<b id="v8FootTitle">${esc(L("Всё готово к игре", "All set to play", "Alles bereit", "Todo listo"))}</b>
<span id="v8FootSub">${esc(v8SummaryText())}</span>
</div>
<div class="pv-dock-actions">
<div class="vk-menu" id="vkMenu">
<button type="button" data-vk-act="turbo">${esc(t("btn.turbo"))}</button>
<button type="button" data-vk-act="folder">${esc(L("Папка игры", "Game folder", "Spielordner", "Carpeta del juego"))}</button>
<button type="button" data-vk-act="overlay">${esc(L("Оверлей", "Overlay", "Overlay", "Superposición"))}</button>
<button type="button" data-vk-act="update">${esc(L("Обновление", "Update", "Update", "Actualización"))}</button>
</div>
<div class="vk-home">
<button class="vk-play-lg" id="vkPlay"><span class="vk-play-txt">${esc(L("Играть", "Play", "Spielen", "Jugar"))}</span></button>
<button class="vk-play-more" id="vkPlayMore" title="${esc(L("Дополнительно", "More", "Mehr", "Más"))}">&#8963;</button>
</div>
</div>
</footer>
</div>
</div>
<div class="pv-saver" id="pvSaver" hidden><div class="pv-saver-bg" id="pvSaverBg"></div><div class="pv-saver-in"><div class="pv-saver-brand"><img src="/media/avatar.png" alt=""/><span>PIVO</span></div><div class="pv-saver-clock" id="pvSaverClock">00:00</div><div class="pv-saver-date" id="pvSaverDate"></div><div class="pv-saver-hint" id="pvSaverHint"></div></div></div>
<div class="toasts" id="toasts"></div>
<div class="modal" id="modal"><div class="modal-box" id="modalBox"></div></div>
</div>`;
}

function americasShellHtml(): string {
  const item = (pid: string, icon: string, label: string) => `<button class="nav-item am-item ${page === pid ? "active" : ""}" data-page="${pid}">${amIcon(icon)}<span>${esc(label)}</span></button>`;
  return `
  <div class="app am-app" id="appRoot">
    <video id="bgVideo" class="bg-video hidden" src="/media/trailer.mp4" autoplay muted loop playsinline preload="auto"></video>
    <div class="am-shell">
      <aside class="am-side" id="amNav">
        <div class="am-brand">
          <div class="am-logo">AL</div>
          <div class="am-brand-txt"><b>Pivo Launcher</b><small>v${esc(version)}</small></div>
          <button class="am-burger" id="amBurger" title="Menu">&#9776;</button>
        </div>
        <div class="am-scroll">
          ${item("home", "home", "Home")}
          <div class="am-sec">Play</div>
          <button class="am-item am-launch-toggle ${page === "play" ? "active" : ""}" id="amLaunchToggle">${amIcon("play")}<span>Launch</span><i class="am-chev">&#8963;</i></button>
          <div class="am-sub ${page === "play" ? "open" : ""}" id="amSub">
            <button class="am-sub-item" data-am-play="larp">Larp Based</button>
            <button class="am-sub-item" data-am-play="darner">Darner</button>
          </div>
          <div class="am-sec">Library</div>
          <button class="am-item" data-am-act="saves">${amIcon("save")}<span>Save</span></button>
          <button class="am-item" data-am-act="mods">${amIcon("mods")}<span>Mods</span></button>
          ${item("runners", "runtime", "Runtime")}
          <button class="am-item" data-am-act="game">${amIcon("game")}<span>Game</span></button>
          <div class="am-sec">More</div>
          ${item("news", "notes", "Release Notes")}
          ${item("tools", "status", "Port Status")}
          ${item("settings", "settings", "Settings")}
          <button class="am-item am-coffee" data-am-act="support">${amIcon("coffee")}<span>Support the project</span></button>
          <div class="am-sec">Extra</div>
          ${item("tweaks", "tweaks", "Tweaks")}
          ${item("chat", "chat", "AI Chat")}
          ${item("uchat", "uchat", "General Chat")}
          ${item("stats", "stats", "Statistics")}
          ${item("logs", "logs", "Logs")}
        </div>
        <div class="am-side-foot">
          <button class="am-icbtn" data-am-act="github" title="GitHub">${amIcon("github")}</button>
          <button class="am-icbtn" data-am-act="fluxer" title="Fluxer">${amIcon("headset")}</button>
          <button class="am-support" data-am-act="fluxer"><i>&#9679;</i><span>Fluxer</span></button>
          <button class="am-icbtn" data-am-act="quit" title="Close">${amIcon("power")}</button>
        </div>
      </aside>
      <div class="am-body">
        <header class="am-titlebar" id="amTitlebar" data-tauri-drag-region>
          <div class="am-tb-title" data-tauri-drag-region><span class="am-tb-logo">AL</span><span>Pivo Launcher - <b id="amTbPage">Home</b></span></div>
          <div class="am-win">
            <button class="am-wbtn" id="amMin" title="Minimize">&#8212;</button>
            <button class="am-wbtn" id="amMax" title="Maximize">&#9633;</button>
            <button class="am-wbtn close" id="amClose" title="Close">&#10005;</button>
          </div>
        </header>
        <main class="am-content" id="view"></main>
      </div>
    </div>
    <div class="toasts" id="toasts"></div>
    <div class="modal" id="modal"><div class="modal-box" id="modalBox"></div></div>
  </div>`;
}

function amPageTitle(): string {
  if (page === "play") return amFamily === "darner" ? "Darner" : "Larp Based";
  const map: Record<string, string> = { home: "Home", runners: "Runtime", settings: "Settings", tools: "Port Status", tweaks: "Tweaks", chat: "AI Chat", uchat: "General Chat", news: "Release Notes", stats: "Statistics", logs: "Logs" };
  return map[page] || "Home";
}

function updateAmericasChrome() {
  if (!isAmericasSkin()) return;
  const tb = $("#amTbPage");
  if (tb) tb.textContent = amPageTitle();
  document.querySelectorAll<HTMLElement>("#amSub .am-sub-item").forEach((b) => {
    const fam = b.dataset.amPlay || "";
    b.classList.toggle("active", page === "play" && fam === amFamily);
  });
  document.querySelector("#amSub")?.classList.toggle("open", page === "play");
  document.querySelector("#amLaunchToggle")?.classList.toggle("active", page === "play");
}

function bindShell() {
  // window controls
  const win = getCurrentWindow();
  $("#btnMin")?.addEventListener("click", () => { win.minimize().catch(() => {}); });
  $("#btnMax")?.addEventListener("click", () => { win.toggleMaximize().catch(() => {}); });
  $("#btnClose")?.addEventListener("click", () => { win.close().catch(() => {}); });
  $("#vkMin")?.addEventListener("click", () => { win.minimize().catch(() => {}); });
  $("#vkMax")?.addEventListener("click", () => { win.toggleMaximize().catch(() => {}); });
  $("#vkClose")?.addEventListener("click", () => { win.close().catch(() => {}); });
  $("#amMin")?.addEventListener("click", () => { win.minimize().catch(() => {}); });
  $("#amMax")?.addEventListener("click", () => { win.toggleMaximize().catch(() => {}); });
  $("#amClose")?.addEventListener("click", () => { win.close().catch(() => {}); });
  const amTb = $("#amTitlebar");
  amTb?.addEventListener("mousedown", (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.button === 0) win.startDragging().catch(() => {});
  });
  $("#amBurger")?.addEventListener("click", () => { $("#appRoot")?.classList.toggle("am-side-mini"); });
  $("#amNav")?.addEventListener("click", async (e: MouseEvent) => {
    const tgt = e.target as HTMLElement;
    const playBtn = tgt.closest("[data-am-play]") as HTMLElement | null;
    if (playBtn) {
      amFamily = playBtn.dataset.amPlay === "darner" ? "darner" : "larp";
      amRunnerSel = "";
      playCue("click");
      await navigate("play");
      return;
    }
    if (tgt.closest("#amLaunchToggle")) {
      $("#amSub")?.classList.toggle("open");
      playCue("click");
      return;
    }
    const actBtn = tgt.closest("[data-am-act]") as HTMLElement | null;
    if (actBtn) {
      const act = actBtn.dataset.amAct || "";
      playCue("click");
      if (act === "saves") savesFlow();
      else if (act === "mods") openUrl(URL_MODS);
      else if (act === "game") await pickGameFolder();
      else if (act === "support" || act === "fluxer") openUrl(FLUXER_URL);
      else if (act === "github") openUrl("https://github.com/sunsetcomp/Pivo");
      else if (act === "quit") { const ok = await confirmModal(L("Закрыть Pivo?", "Close Pivo?", "Pivo schließen?", "¿Cerrar Pivo?")); if (ok) win.close().catch(() => {}); }
    }
  });
  $("#vkHome")?.addEventListener("click", () => { if (booted) { playCue("click"); navigate("home"); } });
  $("#vkPlay")?.addEventListener("click", () => { if (booted) startOrStop(); });
  $("#vkPlayMore")?.addEventListener("click", () => { if (booted) { $("#vktBottom")?.classList.toggle("open"); playCue("click"); } });
  $("#vkMenu")?.addEventListener("click", async (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest("[data-vk-act]") as HTMLElement | null;
    if (!b) return;
    $("#vktBottom")?.classList.remove("open");
    const act = b.dataset.vkAct || "";
    if (act === "turbo") turboFlow();
    else if (act === "folder") pickGameFolder();
    else if (act === "overlay") toggleOverlay();
    else if (act === "update") { if (updateInfo.has) showUpdateModal(); else await checkUpdates(true); if (updateInfo.has) showUpdateModal(); }
  });
  const vkTop = $("#appRoot .vk-top");
  vkTop?.addEventListener("mousedown", (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.button === 0) win.startDragging().catch(() => {});
  });
  const v8Head = $("#v8Head");
  v8Head?.addEventListener("mousedown", (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.button === 0) win.startDragging().catch(() => {});
  });
  const tb = $("#titlebar");
  tb?.addEventListener("mousedown", (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.button === 0) win.startDragging().catch(() => {});
  });
  $("#btnLang")?.addEventListener("click", async () => {
    const i = LANG_ORDER.indexOf(getLang());
    const next = LANG_ORDER[(i + 1) % LANG_ORDER.length];
    await persist({ lang: next } as Any);
    setLang(next);
    playCue("click");
    booted && await remount();
  });
  $("#btnTheme")?.addEventListener("click", async () => {
    const order = ["honey", "vice", "ember", "violet", "ice", "winter", "custom"];
    const next = order[(order.indexOf(cfg.theme || "vice") + 1) % order.length];
    await persist({ theme: next });
    applyTheme();
    if (page === "settings") paint(false);
    playCue("click");
  });
  $("#btnSound")?.addEventListener("click", async () => {
    await persist({ sound: !cfg.sound });
    const b = $("#btnSound") as HTMLElement;
    b.classList.toggle("off", !cfg.sound);
    if (cfg.sound) playCue("ok");
  });
  $("#btnVideo")?.addEventListener("click", async () => {
    await persist({ video: !cfg.video });
    updateVideo();
    ($("#btnVideo") as HTMLElement).classList.toggle("off", !cfg.video);
    playCue("click");
  });
  $("#btnOverlayTop")?.addEventListener("click", () => toggleOverlay());
  const vid = $("#bgVideo") as HTMLVideoElement | null;
  if (vid) {
    vid.addEventListener("error", () => {
      vid.classList.add("hidden");
      $("#appRoot")?.classList.add("no-video");
    });
  }
  ($("#btnSound") as HTMLElement)?.classList.toggle("off", !cfg.sound);
  ($("#btnVideo") as HTMLElement)?.classList.toggle("off", !cfg.video);

  // nav
  const onNavClick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest(".nav-item") as HTMLElement | null;
    if (!b) return;
    const p = b.dataset.page || "home";
    playCue("click");
    navigate(p);
  };
  $("#nav")?.addEventListener("click", onNavClick);
  $("#v8Subnav")?.addEventListener("click", onNavClick);
  $("#v8Subnav")?.addEventListener("click", (e: MouseEvent) => {
    const sc = (e.target as HTMLElement).closest("[data-v8-scroll]") as HTMLElement | null;
    if (!sc) return;
    playCue("click");
    const id = sc.dataset.v8Scroll || "";
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelectorAll<HTMLElement>("#v8Subnav [data-v8-scroll]").forEach((b) => b.classList.toggle("active", b === sc));
  });
  $("#vkNav")?.addEventListener("click", onNavClick);
  $("#amNav")?.addEventListener("click", onNavClick);
  $("#vkMore")?.addEventListener("click", (e: MouseEvent) => {
    e.stopPropagation();
    playCue("click");
    $("#vkMoreMenu")?.classList.toggle("open");
  });
  $("#sideFluxer")?.addEventListener("click", () => openUrl(FLUXER_URL));
  $("#sideGithub")?.addEventListener("click", () => openUrl("https://github.com/sunsetcomp/Pivo"));
  $("#vkFluxer")?.addEventListener("click", () => openUrl(FLUXER_URL));
  $("#vkGithub")?.addEventListener("click", () => openUrl("https://github.com/sunsetcomp/Pivo"));
  $("#sideUpdate")?.addEventListener("click", async () => {
    if (updateInfo.has) { showUpdateModal(); return; }
    await checkUpdates(true);
    if (updateInfo.has) showUpdateModal();
  });
}

function renderSideUpdate() {
  const el = $("#sideUpdate");
  if (!el) return;
  if (el.classList.contains("v8-vercard")) {
    el.classList.remove("has-update", "err");
    const num = $("#v8VerNum");
    if (num) num.textContent = "v" + version;
    const sub = $("#v8VerSub");
    if (updateInfo.kind === "checking") {
      if (sub) sub.textContent = t("st.loading");
    } else if (updateInfo.kind === "done") {
      if (updateInfo.has) {
        if (sub) sub.textContent = L("Доступно обновление", "Update available", "Update verfügbar", "Actualización disponible");
        el.classList.add("has-update");
      } else if (sub) sub.textContent = t("check_update");
    } else if (updateInfo.kind === "error") {
      if (sub) sub.textContent = t("check_update");
      el.classList.add("err");
    } else if (sub) sub.textContent = t("check_update");
    return;
  }
  if (el.classList.contains("vk-tile")) {
    el.classList.remove("has-update", "err");
    el.classList.toggle("has-update", updateInfo.kind === "done" && !!updateInfo.has);
    el.title = updateInfo.has ? t("update_available", { v: updateInfo.latest }) : t("up_to_date");
    const vkVer = $("#vkVer");
    if (vkVer) vkVer.textContent = "v" + version;
    return;
  }
  el.classList.remove("has-update", "err");
  if (updateInfo.kind === "checking") {
    el.textContent = t("st.loading");
  } else if (updateInfo.kind === "done") {
    if (updateInfo.has) {
      el.textContent = t("update_available", { v: updateInfo.latest });
      el.classList.add("has-update");
    } else {
      el.textContent = t("up_to_date");
    }
  } else if (updateInfo.kind === "error") {
    el.textContent = t("t.check_update_err") || t("check_update");
    el.classList.add("err");
  } else {
    el.textContent = t("check_update");
  }
  const ver = $("#sideVer");
  if (ver) ver.textContent = t("version", { v: version });
  const vkVer = $("#vkVer");
  if (vkVer) vkVer.textContent = "v" + version;
  const vkUpd = $("#vkUpdate");
  if (vkUpd) {
    vkUpd.classList.toggle("has", !!updateInfo.has);
    vkUpd.textContent = updateInfo.has ? "v" + version : "v" + version;
  }
}

async function checkUpdates(showToast = false) {
  const keep = updateInfo || {};
  updateInfo = { kind: "checking", has: !!keep.has, latest: keep.latest || "", url: keep.url || "", asset: keep.asset || "", body: keep.body || "" };
  renderSideUpdate();
  try {
    const r = await invite("check_update");
    if (r && r.ok) {
      updateInfo = { kind: "done", has: !!r.has_update, latest: r.latest || "", url: r.url || "", asset: r.asset || "", body: r.body || "" };
      if (showToast) {
        if (r.has_update) toast(t("update_available", { v: r.latest }), "ok");
        else toast(t("up_to_date"), "info");
      }
    } else {
      updateInfo = { kind: "error" };
      if (showToast) toast(t("st.error", { c: r && r.code ? r.code : "?" }), "warn");
    }
  } catch (e) {
    updateInfo = { kind: "error" };
    if (showToast) toast(String(e), "warn");
  }
  renderSideUpdate();
}

function isNvidiaGpuName(): boolean {
  const gpu = `${sysGpuName || ""} ${sysChipCache || ""}`.toLowerCase();
  return /nvidia|geforce|rtx|gtx/.test(gpu);
}

// Console profile from VODKA 0.9.2: Series S / Series X / PS5 Pro.
// PS5 Pro = Series X + the Pro detail overrides; leaving Pro removes the
// overrides it still owns at the Pro values.
function applyConsoleProfile(id: string) {
  const want = id === "pro" ? "pro" : id === "x" ? "x" : "s";
  profile.profile = want;
  if (!profile.extra || typeof profile.extra !== "object") profile.extra = {};
  for (const [k, v] of Object.entries(PRO_CONSOLE_EXTRA)) {
    if (want === "pro") profile.extra[k] = v;
    else if (profile.extra[k] === v) delete profile.extra[k];
  }
  if (want === "pro") {
    profile.extra.ray_reconstruction = isNvidiaGpuName() ? "on" : "off";
    if (isNvidiaGpuName()) profile.reflex = "boost";
  } else if (profile.extra.ray_reconstruction === "on" || profile.extra.ray_reconstruction === "off") {
    delete profile.extra.ray_reconstruction;
  }
}

function presetDisplayLabel(key: string): string {
  if (key === "max") return L("Макс. FPS", "Max FPS", "Max. FPS", "Máx. FPS");
  if (key === "speed") return L("Производительность", "Performance", "Leistung", "Rendimiento");
  if (key === "balance") return L("Баланс", "Balanced", "Ausgewogen", "Equilibrado");
  if (key === "quality") return L("Качество", "Quality", "Qualität", "Calidad");
  return L("Свой вариант", "Custom", "Benutzerdefiniert", "Personalizado");
}

function profileChangeLabel(key: string): string {
  const labels: Record<string, string> = {
    profile: L("Профиль консоли", "Console profile", "Konsolenprofil", "Perfil de consola"),
    fps: L("Ограничение кадров", "Frame rate limit", "Bildratenlimit", "Límite de fotogramas"),
    budget: L("Бюджет VRAM", "VRAM budget", "VRAM-Budget", "Presupuesto de VRAM"),
    upscaler: L("Апскейлер", "Upscaler", "Upscaler", "Escalador"),
    mode: L("Режим масштабирования", "Upscaling mode", "Skalierungsmodus", "Modo de escalado"),
    fg: L("Генерация кадров", "Frame generation", "Frame Generation", "Generación de fotogramas"),
    gen: L("Генератор кадров", "Frame generator", "Frame-Generator", "Generador de fotogramas"),
    reflex: "NVIDIA Reflex",
    tex: L("Детализация текстур", "Texture detail", "Texturdetails", "Detalle de texturas"),
    res: L("Разрешение", "Resolution", "Auflösung", "Resolución"),
  };
  return labels[key] || key;
}

// ---------- navigation & painting ----------

async function navigate(p: string, section?: string) {
  if (p === "runners" || p === "play" || p === "chat" || p === "uchat" || p === "news") p = "home";
  page = p;
  const content = document.querySelector<HTMLElement>(".content");
  if (content) content.scrollTop = 0;
  if (p === "settings" && section) settingsSection = section;
  document.querySelectorAll<HTMLElement>(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.page === p));
  document.querySelector("#vkMore")?.classList.toggle("active", ["news", "stats", "logs"].includes(p));
  document.querySelector("#vkMoreMenu")?.classList.remove("open");
  updateAmericasChrome();
  updateV8Chrome();
  await preload(p);
  paint();
}

async function preload(p: string) {
  try {
    if (p === "home") {
      await refreshLog();
    } else if (p === "runners") {
      await refreshRunners(false);
    } else if (p === "settings") {
      await loadProfileFromBackend();
    } else if (p === "tools") {
      await Promise.all([loadShaders(), loadVault(), loadDisk(), loadOverlays(), loadVramProcs(), loadDiag(), loadExtra(), loadPowerStatus()]);
    } else if (p === "tweaks") {
      if (tweaks.length === 0) await loadTweaks();
      await loadSetups();
    } else if (p === "play") {
      await refreshRunners(false);
    } else if (p === "stats") {
      const jobs: Promise<any>[] = [];
      if (!statsData || !statsData.ok) jobs.push(loadStats());
      if (!teleSummary || !teleSummary.ok) jobs.push(loadTelemetry());
      if (jobs.length) {
        teleLoading = !teleSummary || !teleSummary.ok;
        statsLoading = !statsData || !statsData.ok;
        Promise.allSettled(jobs).then(() => { if (page === "stats") paint(false); });
      }
    } else if (p === "logs") {
      await refreshLog();
      try { appLogText = (await invite("app_log")).text || ""; } catch { /* ignore */ }
    }
  } catch (e) {
    toast(String(e), "error");
  }
}

async function loadProfilesStore() {
  try {
    const r = await invite<Any>("profiles_get");
    if (r && typeof r === "object") {
      savedProfiles = (r.profiles && typeof r.profiles === "object" && !Array.isArray(r.profiles)) ? r.profiles : {};
      activeProfileName = (typeof r.active === "string" && r.active) ? r.active : "Default";
      if (activeProfileName !== "Default" && !savedProfiles[activeProfileName]) activeProfileName = "Default";
    }
  } catch { /* ignore */ }
}

async function persistProfilesStore() {
  try {
    const r = await invite<Any>("profiles_save", { active: activeProfileName, profiles: savedProfiles });
    if (r && r.ok) {
      savedProfiles = (r.profiles && typeof r.profiles === "object") ? r.profiles : savedProfiles;
      activeProfileName = typeof r.active === "string" ? r.active : activeProfileName;
    }
  } catch { /* ignore */ }
}

function snapshotProfile(): Any {
  try { return JSON.parse(JSON.stringify(profile || {})); } catch { return { ...profile }; }
}

function loadProfileSnapshot(p: Any) {
  if (!p || typeof p !== "object") return;
  let copy: Any = {};
  try { copy = JSON.parse(JSON.stringify(p)); } catch { copy = { ...p }; }
  for (const k of Object.keys(profile)) delete profile[k];
  Object.assign(profile, { profile: "s", fps: "60", budget: 0, upscaler: "dlss", mode: "quality", fg: "2x", gen: "dlss", reflex: "boost", tex: "full", res: "default", extra: {} }, copy);
  if (!profile.extra || typeof profile.extra !== "object") profile.extra = {};
}

async function loadProfileFromBackend() {
  try {
    const p = await invite<any>("get_profile");
    if (p) profile = { ...profile, ...p };
    if (!profile.extra || typeof profile.extra !== "object") profile.extra = {};
    await loadProfilesStore();
  } catch { /* ignore */ }
}

async function loadTweaks() {
  try {
    const arr = await invite<Any[]>("get_tweaks");
    tweaks = Array.isArray(arr) ? arr : [];
    tweakMap = new Map(tweaks.map((x) => [x.id, x]));
  } catch { /* ignore */ }
}

async function loadSetups() {
  try { setups = (await invite("setups_list")).items || []; } catch { setups = []; }
}
async function loadShaders() {
  try { shaderData = (await invite("shaders_scan")).items || []; } catch { shaderData = []; }
}
async function loadVault() {
  try { const r = await invite("vault_list"); vaultFiles = r.items || []; vaultDir = r.dir || ""; } catch { vaultFiles = []; }
}
async function loadDisk() {
  try { diskData = await invite("disk_report"); } catch { diskData = null; }
}
async function loadOverlays() {
  try { overlayItems = (await invite("overlays_scan")).items || []; } catch { overlayItems = []; }
}
async function loadVramProcs() {
  try { procItems = (await invite("vram_candidates")).items || []; } catch { procItems = []; }
}
async function loadExtra() {
  try { extraData = await invite("extra_status"); } catch { extraData = null; }
}
async function loadPowerStatus() {
  try { powerInfo = await invite("power_plan_status"); } catch { powerInfo = null; }
}
function powerModeLabel(mode: string): string {
  if (mode === "high") return L("Высокая производительность", "High performance", "Höchstleistung", "Alto rendimiento");
  if (mode === "balanced") return L("Сбалансированная", "Balanced", "Ausbalanciert", "Equilibrado");
  if (mode === "ultimate") return L("Максимальная производительность", "Ultimate performance", "Ultimative Leistung", "Rendimiento máximo");
  if (mode === "saver") return L("Энергосбережение", "Power saver", "Energiesparen", "Ahorro de energía");
  return L("Другой план", "Custom plan", "Benutzerdefinierter Plan", "Plan personalizado");
}
function extraHtml(): string {
  if (!extraData) return `<div class="hint">${esc(L("Нажми «Проверить», чтобы найти дополнительные модули.", "Click Check to detect extra modules.", "Klicke Prüfen, um Extra-Module zu finden.", "Pulsa Comprobar para detectar módulos extra."))}</div>`;
  const comps: Any[] = Array.isArray(extraData.components) ? extraData.components : [];
  const rows = comps.map((c: Any) => `<div class="row ${c.available ? "ok" : "bad"}">
    <span class="row-mark">${c.available ? "●" : "○"}</span>
    <span class="row-name">${esc(c.name || c.id)} <small style="opacity:.65">${esc(c.language || "")}</small></span>
    <span class="row-val">${esc(c.purpose || "")}</span>
    <button class="btn small" data-extra="${esc(c.id)}" ${c.available ? "" : "disabled"}>${esc(L("Запустить", "Run", "Starten", "Ejecutar"))}</button>
  </div>`).join("");
  const plugins: Any[] = Array.isArray(extraData.plugins) ? extraData.plugins : [];
  const pluginRows = plugins.map((p: Any) => `<div class="row"><span class="row-mark">◆</span><span class="row-name">${esc(p.name)}.lua</span><span class="row-val">${fmtBytes(Number(p.size) || 0)}</span><button class="btn small" data-extra-plugin="${esc(p.name)}">${esc(L("Запустить", "Run", "Starten", "Ejecutar"))}</button></div>`).join("");
  return `${rows}${pluginRows}`;
}
function deviceId(): string {
  try {
    let id = localStorage.getItem("pivo.uid");
    if (!id || id.length < 8) {
      id = "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem("pivo.uid", id);
    }
    return id;
  } catch {
    return "u" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
}
async function loadStats() {
  statsLoading = true;
  uniqueLoading = true;
  const liveUsers = uchatUsers.size;
  const [sRes, uRes]: any[] = await Promise.allSettled([
    invite("stats_cmd"),
    liveUsers > 0 ? Promise.resolve({ ok: true, count: liveUsers }) : invite("register_user", { userId: deviceId() }),
  ]);
  statsData = sRes && sRes.status === "fulfilled" ? sRes.value : { ok: false, code: 0, error: String(sRes && sRes.reason) };
  const reg = uRes && uRes.status === "fulfilled" ? uRes.value : null;
  const regCount = reg && reg.ok ? Number(reg.count || 0) : 0;
  const teleCount = teleSummary && teleSummary.ok ? Number(teleSummary.total_unique || 0) : 0;
  const liveCount = Math.max(uchatUsers.size, regCount, teleCount);
  uniqueUsers = liveCount > 0 ? { ok: true, count: liveCount } : (reg || { ok: false, error: String(uRes && uRes.reason) });
  statsLoading = false;
  uniqueLoading = false;
}

function paint(animate = true) {
  const view = $("#view");
  if (!view) return;
  refreshOwnerNav();
  if (page !== "uchat" && uchatTimer) { clearInterval(uchatTimer); uchatTimer = null; }
  let html = "";
  switch (page) {
    case "home": html = renderHome(); break;
    case "play": html = renderPlayAmericas(); break;
    case "runners": html = renderRunners(); break;
    case "settings": html = renderSettings(); break;
    case "tools": html = renderTools(); break;
    case "tweaks": html = renderTweaks(); break;
    case "chat": html = renderChat(); break;
    case "uchat": html = renderUchat(); break;
    case "news": html = renderNews(); break;
    case "stats": html = renderStats(); break;
    case "logs": html = renderLogs(); break;
    default: html = renderHome();
  }
  view.innerHTML = html;
  view.classList.remove("in");
  void view.offsetWidth;
  if (animate) view.classList.add("in");
  bindPage();
  updateStateUI();
  updateAmericasChrome();
  updateV8Chrome();
}

function bindPage() {
  if (page === "home") bindHome();
  else if (page === "play") bindPlayAmericas();
  else if (page === "runners") bindRunners();
  else if (page === "settings") bindSettings();
  else if (page === "tools") bindTools();
  else if (page === "tweaks") bindTweaks();
  else if (page === "chat") bindChat();
  else if (page === "uchat") bindUchat();
  else if (page === "news") bindNews();
  else if (page === "stats") bindStats();
  else if (page === "logs") bindLogs();
}

async function remount() {
  buildShell();
  await navigate(page);
}

// ---------- HOME ----------
function portAvatar(r: Any): string {
  const hay = (String(r && r.path || "") + " " + String(r && r.name || "")).toLowerCase();
  if (hay.includes("pivo")) return "/media/ports/pivo.svg";
  if (hay.includes("vodka")) return "/media/ports/vodka.png";
  if (hay.includes("cnf")) return "/media/ports/cnf.svg";
  if (hay.includes("larp")) return "/media/ports/larpcity.svg";
  return "/media/ports/generic.svg";
}

type AmRunner = { id: string; path: string; name: string; sub: string; gpu: string; installed: boolean; family: string; desc: string; kind: string };
const AM_PLACEHOLDER_DESC = "Black: Runner is not built yet. You can follow the current status of building the emulator at the links below.";

function amRunnerDisplayName(s: string): string {
  const l = s.toLowerCase();
  if (l.includes("vodka")) return "Vodka";
  if (l.includes("cnf")) return "Original CNF";
  if (l.includes("larpcity") || /(^|[\\/])larp([\\/]|$)/i.test(s)) return "Larpcity (Community)";
  return s;
}

function amRunnerList(family: string = "larp"): AmRunner[] {
  const cards = dedupRunners(runners.filter((r) => r && r.kind !== "none"));
  const hasVodka = cards.some((r) => /vodka/i.test(String(r.path)) && !/pivo/i.test(String(r.path)));
  const real: AmRunner[] = cards.filter((r) => !(hasVodka && /pivo/i.test(String(r.path)))).map((r) => {
    const path = String(r.path || "");
    const title = amRunnerDisplayName(portInfo(r).title || String(r.name || ""));
    const lower = (title + " " + path).toLowerCase();
    const fam = lower.includes("darner") ? "darner" : "larp";
    return {
      id: path,
      path,
      name: title,
      sub: title.startsWith("Larpcity") ? "" : "",
      gpu: lower.includes("vodka") ? "nvidia" : lower.includes("darner") ? "amd" : "any",
      installed: true,
      family: fam,
      desc: `${runnerKindLabel(r.kind || "larp")} · ${path}`,
      kind: String(r.kind || "larp"),
    };
  });
  const hasReal = (re: RegExp) => real.some((r) => re.test(r.name) || re.test(r.path));
  const placeholders: AmRunner[] = family === "darner"
    ? [
        { id: "ph:darner", path: "", name: "Darner", sub: "AMD Only", gpu: "amd", installed: false, family: "darner", desc: AM_PLACEHOLDER_DESC, kind: "" },
        { id: "ph:darner-old", path: "", name: "Darner (Old Nvidia-VIctory)", sub: "AMD Only", gpu: "amd", installed: false, family: "darner", desc: AM_PLACEHOLDER_DESC, kind: "" },
        { id: "ph:sandbar", path: "", name: "VIctory - SandBar", sub: "", gpu: "any", installed: false, family: "darner", desc: AM_PLACEHOLDER_DESC, kind: "" },
      ]
    : [
        ...(hasReal(/larpcity/i) ? [] : [{ id: "ph:larpcity", path: "", name: "Larpcity (Community)", sub: "", gpu: "any", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" } as AmRunner]),
        ...(hasReal(/vodka/i) ? [] : [{ id: "ph:vodka", path: "", name: "Vodka", sub: "", gpu: "nvidia", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" } as AmRunner]),
        ...(hasReal(/larp-amd/i) ? [] : [{ id: "ph:larp-amd", path: "", name: "Larp-AMD", sub: "", gpu: "amd", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" } as AmRunner]),
        ...(hasReal(/gimzzy/i) ? [] : [{ id: "ph:gimzzy", path: "", name: "Gimzzy", sub: "", gpu: "nvidia", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" } as AmRunner]),
        ...(hasReal(/original cnf|cnf/i) ? [] : [{ id: "ph:cnf", path: "", name: "Original CNF", sub: "", gpu: "any", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" } as AmRunner]),
        { id: "ph:minixs", path: "", name: "MiniXS", sub: "", gpu: "any", installed: false, family: "larp", desc: AM_PLACEHOLDER_DESC, kind: "" },
      ];
  const orderedReal = [...real].sort((a, b) => (/vodka/i.test(b.name) ? 1 : 0) - (/vodka/i.test(a.name) ? 1 : 0));
  return [...orderedReal.filter((r) => r.family === family), ...placeholders];
}

function renderHomeAmericas(): string {
  const list = amRunnerList("larp");
  const real = list.filter((r) => r.installed);
  const active = real.find((r) => sameRunnerPath(r.path, runtime)) || null;
  const ps = amPlayStats();
  const gpu = sysGpuName || (sysChipCache ? sysChipCache.split(" · ")[0] : "");
  const chip = (name: string, match: string) => `<button type="button" class="am-chip" data-am-chip="${esc(name)}" data-am-match="${esc(match)}">${esc(name)}</button>`;
  const nvChips = [
    chip("Vodka in Larp Based", "vodka"),
    chip("Larpcity in Larp Based", "larpcity|larp"),
    chip("Original CNF in Larp Based", "cnf"),
    chip("Gimzzy in Larp Based", "gimzzy"),
    chip("MiniXS", "minixs"),
  ].join("");
  const amdChips = [
    chip("Larpcity in Larp Based", "larpcity|larp"),
    chip("Larp-AMD in Larp Based", "larp-amd"),
    chip("MiniXS", "minixs"),
  ].join("");
  const lastTxt = ps.last ? new Date(ps.last).toLocaleDateString(getLang() === "ru" ? "ru-RU" : getLang() === "de" ? "de-DE" : getLang() === "es" ? "es-ES" : "en-US") : "—";
  const lastRunnerName = ps.runner ? amRunnerDisplayName(ps.runner.split(/[\\/]/).filter(Boolean).pop() || "") : (active ? active.name : "—");
  return `<section class="page am-page am-home-page" id="amHomePage">
    <div class="am-home-grid">
      <div class="am-home-main">
        <div class="am-hero">
          <video class="am-hero-vid" src="/media/trailer.mp4" autoplay muted loop playsinline preload="auto"></video>
          <div class="am-hero-shade"></div>
          <button class="am-hero-gear" id="amHeroGear" title="${esc(L("Настройки", "Settings", "Einstellungen", "Ajustes"))}">${amIcon("gear")}</button>
          <div class="am-hero-body">
            <span class="am-chip-gray">${esc(L("Ваш прогресс", "Your progress", "Dein Fortschritt", "Tu progreso"))}</span>
            <h1 class="am-hero-title">${esc(L("Quick Play", "Quick Play", "Quick Play", "Quick Play"))}</h1>
            <div class="am-hero-sub">${esc(L("Настройтесь один раз: выберите раннер и его настройки. После этого — только Проверить обновления, Собрать и Играть.", "Set up once: pick a runner and its settings. After that it is just Check Update, Build and Play.", "Einmal einrichten: Runner und Einstellungen wählen. Danach nur noch Update prüfen, bauen und spielen.", "Configura una vez: elige un runner y sus ajustes. Después solo actualizar, compilar y jugar."))}</div>
            <div class="am-hero-hint">${esc(L("Картинка игры появится здесь после быстрой настройки.", "The game picture will show here after the Quick Play setup.", "Das Spielbild erscheint hier nach dem Quick-Play-Setup.", "La imagen del juego aparecerá aquí después de la configuración rápida."))}</div>
            <button class="am-blue" id="amStartSetup">${esc(L("Начать настройку", "Start setup", "Setup starten", "Iniciar configuración"))}</button>
          </div>
        </div>
        <div class="am-rec">
          <div class="am-rec-head">${esc(L("Рекомендуемые раннеры", "Recommended Runners for now", "Empfohlene Runner", "Runners recomendados"))}</div>
          <div class="am-rec-row"><span class="am-dot green"></span><b>NVIDIA</b><div class="am-chips">${nvChips}</div></div>
          <div class="am-rec-row"><span class="am-dot red"></span><b>AMD</b><div class="am-chips">${amdChips}</div></div>
        </div>
        <div class="am-footer-note">${esc(L("Установите раннер, выберите настройки и запустите свою копию игры. Лаунчер бесплатный и всегда останется бесплатным.", "Install a runner, choose your settings and launch your own copy of the game. The Launcher is free and will always remain free.", "Installiere einen Runner, wähle deine Einstellungen und starte deine eigene Spielkopie. Der Launcher ist kostenlos und bleibt es immer.", "Instala un runner, elige tus ajustes y lanza tu propia copia del juego. El lanzador es gratis y siempre lo seguirá siendo."))}</div>
      </div>
      <aside class="am-home-side">
        <div class="am-card am-playtime">
          <div class="am-playtime-head"><h3>${esc(L("Время в игре", "Play time", "Spielzeit", "Tiempo de juego"))}</h3><span ${gpu ? `title="${esc(gpu)}"` : ""}>${esc(L("Всего", "In all", "Gesamt", "Total"))}: ${ps.totalMin} ${esc(L("мин", "min", "Min.", "min"))}</span></div>
          <div class="am-playtime-body">
            ${running ? `<div class="am-playtime-live"><i></i>${esc(t("state.running"))}</div>` : ""}
            <div class="am-pt-runner"><b>${esc(lastRunnerName)}</b><span>${ps.totalMin} ${esc(L("мин", "min", "Min.", "min"))} · ${esc(L("последний запуск", "Last played", "Zuletzt gespielt", "Última partida"))} ${esc(lastTxt)}</span></div>
          </div>
          <button class="am-darkbtn" id="amMeasurePerf">${esc(L("Замерить производительность", "Measure performance", "Leistung messen", "Medir rendimiento"))}</button>
        </div>
        <div class="am-card am-planned">
          <h3>${esc(L("Планы / будущие обновления", "Planned / Future Updates", "Geplante Updates", "Planes / próximas actualizaciones"))}</h3>
          <div class="am-plan"><span class="am-plan-ic">${amIcon("mods")}</span><p>${esc(L("В будущем будет добавлено больше раннеров.", "More runners will be added in the future.", "In Zukunft werden weitere Runner hinzugefügt.", "Se añadirán más runners en el futuro."))}</p></div>
          <div class="am-plan"><span class="am-plan-ic">${amIcon("info")}</span><p>${esc(L("Хотите новый язык в лаунчере? Напишите об этом в нашей Fluxer-команде — ссылка внизу слева.", "Want a new language in the launcher? Send your language request to our Fluxer community — link in the bottom left.", "Neue Sprache im Launcher? Schick uns deinen Wunsch über Fluxer — Link unten links.", "¿Quieres un nuevo idioma? Envía tu solicitud a nuestra comunidad de Fluxer — enlace abajo a la izquierda."))}</p></div>
          <div class="am-plan"><span class="am-plan-ic">${amIcon("logs")}</span><p>${esc(L("Раздел модов будет доработан, список модов — расширен.", "The Mods section will be improved and its mod list expanded.", "Der Mods-Bereich wird verbessert und die Mod-Liste erweitert.", "La sección de mods se mejorará y su lista se ampliará."))}</p></div>
        </div>
      </aside>
    </div>
  </section>`;
}

function bindAmericasHome() {
  const page = $("#amHomePage");
  if (!page) return;
  page.addEventListener("click", async (e: MouseEvent) => {
    const tgt = e.target as HTMLElement;
    if (tgt.closest("#amHeroGear") || tgt.closest("#amStartSetup")) { playCue("click"); await navigate("play"); return; }
    if (tgt.closest("#amMeasurePerf")) { playCue("click"); turboFlow(); return; }
    const chipBtn = tgt.closest("[data-am-chip]") as HTMLElement | null;
    if (chipBtn) {
      const label = chipBtn.dataset.amChip || "";
      const re = new RegExp(chipBtn.dataset.amMatch || "", "i");
      const found = dedupRunners(runners.filter((r) => r && r.kind !== "none")).find((r) => re.test(String(r.path || "")) || re.test(String(r.name || "")));
      if (found) { playCue("click"); await setRuntimeFromCard(String(found.path)); }
      else { playCue("warn"); toast(`${label} · ${L("не установлен на этом ПК", "is not installed on this PC", "ist auf diesem PC nicht installiert", "no está instalado en este PC")}`, "warn"); }
    }
  });
}

function renderPlayAmericas(): string {
  const entries = amRunnerList(amFamily);
  let sel = entries.find((r) => r.id === amRunnerSel);
  if (!sel) sel = entries.find((r) => r.installed && sameRunnerPath(r.path, runtime));
  if (!sel) sel = entries.find((r) => r.installed);
  if (!sel) sel = entries[0];
  if (!sel) sel = { id: "ph:none", path: "", name: "Runner", sub: "", gpu: "any", installed: false, family: amFamily, desc: AM_PLACEHOLDER_DESC, kind: "" };
  const gpuLabel = sel.gpu === "nvidia" ? "NVIDIA Only" : sel.gpu === "amd" ? "AMD Only" : "All GPUs";
  const subText = amFamily === "darner" ? L("AMD Based", "AMD Based", "AMD-basiert", "Basado en AMD") : L("Larp Based", "Larp Based", "Larp-basiert", "Basado en Larp");
  const cardsHtml = entries.map((r) => `<button type="button" class="am-runner-card ${sel && sel.id === r.id ? "active" : ""}" data-am-runner="${esc(r.id)}">
      <span class="am-rc-logo">${esc((r.name[0] || "?").toUpperCase())}</span>
      <span class="am-rc-txt"><b>${esc(r.name)}</b>${r.sub ? `<em>${esc(r.sub)}</em>` : ""}</span>
      <span class="am-pill ${r.installed ? "in" : "out"}">${r.installed ? esc(L("Установлен", "Installed", "Installiert", "Instalado")) : esc(L("Не установлен", "Not installed", "Nicht installiert", "No instalado"))}</span>
    </button>`).join("");
  const desc = sel.installed
    ? `${sel.desc}`
    : sel.desc;
  const cmdHint = L("Введите команду (help, launch, settings, update, runtime)…", "Type a command (help, launch, settings, update, runtime)…", "Befehl eingeben (help, launch, settings, update, runtime)…", "Escribe un comando (help, launch, settings, update, runtime)…");
  return `<section class="page am-page am-play-page" id="amPlayPage">
    <div class="am-play-grid">
      <aside class="am-runner-list" id="amRunnerList">
        ${cardsHtml || `<div class="am-empty">${esc(L("Раннеры не найдены", "No runners found", "Keine Runner gefunden", "No se encontraron runners"))}</div>`}
      </aside>
      <div class="am-detail">
        <div class="am-detail-top">
          <div class="am-detail-title"><span class="am-detail-logo">${esc((sel.name[0] || "?").toUpperCase())}</span><h1>${esc(sel.name)}</h1></div>
          <div class="am-detail-badges"><span class="am-pill ghost">${esc(gpuLabel)}</span><span class="am-pill ${sel.installed ? "in" : "out"}">${sel.installed ? esc(L("Установлен", "Installed", "Installiert", "Instalado")) : esc(L("Не установлен", "Not installed", "Nicht installiert", "No instalado"))}</span></div>
        </div>
        <p class="am-detail-desc">${esc(desc)}</p>
        <div class="am-console-line">
          <span class="am-lbl">Console</span>
          <div class="am-seg"><button type="button" class="${profile.profile === "s" ? "on" : ""}" data-am-console="s">Series S</button><button type="button" class="${profile.profile === "x" ? "on" : ""}" data-am-console="x">Series X</button><button type="button" class="${profile.profile === "pro" ? "on" : ""}" data-am-console="pro">PS5 Pro</button></div>
          <button type="button" class="am-link" data-am-goto="settings">Game Settings</button>
        </div>
        <button type="button" class="am-launch-game ${sel.installed ? "" : "disabled"}" id="amLaunchGame" ${sel.installed ? "" : "disabled"}>${running ? esc(L("Остановить игру", "Stop Game", "Spiel stoppen", "Detener juego")) : esc(L("Запустить игру", "Launch Game", "Spiel starten", "Iniciar juego"))}</button>
        <div class="am-block">
          <div class="am-block-h">Runtime</div>
          <div class="am-row"><button type="button" class="am-darkbtn" id="amRuntimeBtn">Runtime</button><span class="am-mut">${esc(subText)}</span></div>
        </div>
        <div class="am-block">
          <div class="am-block-h">${esc(L("Источник установки", "Install Source", "Installationsquelle", "Fuente de instalación"))}</div>
          <div class="am-row">
            <span class="am-gh">${amIcon("github")} GitHub</span>
            <button type="button" class="am-link" data-am-url="repo">${esc(L("Репозиторий", "Repository", "Repository", "Repositorio"))}</button>
            <button type="button" class="am-darkbtn" id="amCheckUpd">${esc(L("Проверить обновления", "Check for updates", "Nach Updates suchen", "Buscar actualizaciones"))}</button>
          </div>
        </div>
        <div class="am-row am-version-row">
          <span class="am-lbl">${esc(L("Версия эмулятора:", "Emulator version:", "Emulator-Version:", "Versión del emulador:"))}</span>
          <b>${sel.installed ? esc(L("установлен", "installed", "installiert", "instalado")) : esc(L("не установлен", "not installed", "nicht installiert", "no instalado"))}</b>
          <button type="button" class="am-link" data-am-url="repo">GitHub</button>
        </div>
        <div class="am-have">
          <div class="am-block-h">${esc(L("Уже есть?", "Already have it?", "Schon vorhanden?", "¿Ya lo tienes?"))}</div>
          <p class="am-mut">${esc(L("Если раннер уже есть на ПК, лаунчер может найти его сам или указать путь вручную.", "If you already have a runner, you can let the launcher find it or specify the path to it yourself.", "Wenn du bereits einen Runner hast, kann der Launcher ihn finden oder du gibst den Pfad selbst an.", "Si ya tienes un runner, el lanzador puede encontrarlo o puedes indicar la ruta manualmente."))}</p>
          <div class="am-have-btns">
            <button type="button" class="am-darkbtn" id="amFind">${esc(L("Найти за меня", "Find it for me", "Für mich finden", "Encontrar por mí"))}</button>
            <button type="button" class="am-darkbtn" id="amChoose">${esc(L("Выбрать папку", "Choose folder", "Ordner wählen", "Elegir carpeta"))}</button>
            <button type="button" class="am-darkbtn" id="amManage">${esc(L("Управление", "Manage", "Verwalten", "Gestionar"))}</button>
          </div>
        </div>
        <div class="am-warn">${esc(L("Перед использованием консоли скачайте игровой конфиг и необходимую прошивку для вашего поколения консоли.", "Before using console download the Game Config and the required firmware for your console generation.", "Lade vor der Konsolennutzung die Spielkonfiguration und die nötige Firmware für deine Konsolengeneration herunter.", "Antes de usar la consola descarga la configuración del juego y el firmware necesario para tu generación."))}</div>
        <div class="am-cmd">
          <span class="am-prompt">&#8250;</span>
          <input id="amCmdInput" autocomplete="off" spellcheck="false" placeholder="${esc(cmdHint)}" />
          <button type="button" class="am-blue am-cmd-send" id="amCmdSend">${esc(L("Отправить", "Send", "Senden", "Enviar"))}</button>
        </div>
      </div>
    </div>
  </section>`;
}

function bindPlayAmericas() {
  const root = $("#amPlayPage");
  if (!root) return;
  const entries = amRunnerList(amFamily);
  const real = dedupRunners(runners.filter((r) => r && r.kind !== "none"));
  root.addEventListener("click", async (e: MouseEvent) => {
    const tgt = e.target as HTMLElement;
    const card = tgt.closest("[data-am-runner]") as HTMLElement | null;
    if (card) { amRunnerSel = card.dataset.amRunner || ""; playCue("click"); paint(false); return; }
    const cons = tgt.closest("[data-am-console]") as HTMLElement | null;
    if (cons) { applyConsoleProfile(cons.dataset.amConsole || "s"); playCue("click"); await saveProfileFlow(true); paint(false); return; }
    const goto = tgt.closest("[data-am-goto]") as HTMLElement | null;
    if (goto) { playCue("click"); await navigate(goto.dataset.amGoto || "settings"); return; }
    if (tgt.closest("[data-am-url='repo']")) { playCue("click"); openUrl("https://github.com/sunsetcomp/Pivo"); return; }
    if (tgt.closest("#amRuntimeBtn") || tgt.closest("#amManage")) { playCue("click"); await navigate("runners"); return; }
    if (tgt.closest("#amCheckUpd")) { playCue("click"); await checkUpdates(true); return; }
    if (tgt.closest("#amChoose")) { playCue("click"); addPortFlow(); return; }
    if (tgt.closest("#amFind")) {
      playCue("click");
      await refreshRunners(true);
      const n = dedupRunners(runners.filter((r) => r && r.kind !== "none")).length;
      toast(n ? L(`Найдено раннеров: ${n}`, `Runners found: ${n}`, `Runner gefunden: ${n}`, `Runners encontrados: ${n}`) : L("Раннеры не найдены", "No runners found", "Keine Runner gefunden", "No se encontraron runners"), n ? "ok" : "warn");
      paint(false);
      return;
    }
    if (tgt.closest("#amLaunchGame")) {
      const selId = root.querySelector(".am-runner-card.active")?.getAttribute("data-am-runner") || "";
      const sel = entries.find((r) => r.id === selId);
      if (!sel || !sel.installed) { playCue("warn"); toast(L("Этот раннер не установлен", "This runner is not installed", "Dieser Runner ist nicht installiert", "Este runner no está instalado"), "warn"); return; }
      playCue("click");
      if (sel.path && !sameRunnerPath(sel.path, runtime)) await setRuntimeFromCard(sel.path);
      await startOrStop();
      paint(false);
      return;
    }
  });
  const selId = root.querySelector(".am-runner-card.active")?.getAttribute("data-am-runner") || entries[0]?.id || "";
  const sel = entries.find((r) => r.id === selId) || entries[0];
  const runCmd = async () => {
    const inp = $("#amCmdInput") as HTMLInputElement | null;
    const raw = (inp?.value || "").trim();
    if (!raw) return;
    if (inp) inp.value = "";
    const cmd = raw.toLowerCase().split(/\s+/)[0];
    playCue("click");
    if (["launch", "play", "start", "играть"].includes(cmd)) {
      if (!sel || !sel.installed) { toast(L("Раннер не установлен", "Runner is not installed", "Runner ist nicht installiert", "Runner no instalado"), "warn"); return; }
      if (sel.path && !sameRunnerPath(sel.path, runtime)) await setRuntimeFromCard(sel.path);
      await startOrStop();
    } else if (cmd === "settings") { await navigate("settings"); }
    else if (cmd === "update") { await checkUpdates(true); }
    else if (["runtime", "runners"].includes(cmd)) { await navigate("runners"); }
    else if (cmd === "home") { await navigate("home"); }
    else if (cmd === "clear" && inp) { inp.value = ""; }
    else if (cmd === "help") { toast(L("Команды: help, launch, settings, update, runtime, home, clear", "Commands: help, launch, settings, update, runtime, home, clear", "Befehle: help, launch, settings, update, runtime, home, clear", "Comandos: help, launch, settings, update, runtime, home, clear"), "info"); }
    else { toast(L("Неизвестная команда. Введите help", "Unknown command. Type help", "Unbekannter Befehl. Gib help ein", "Comando desconocido. Escribe help"), "warn"); }
  };
  $("#amCmdSend")?.addEventListener("click", runCmd);
  $("#amCmdInput")?.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); runCmd(); } });
  void real;
}

function renderHomeVodka8(): string {
  const allCards = dedupRunners(runners.filter((r) => r && r.kind !== "none"));
  const hasVodka = allCards.some((r) => /vodka/i.test(String(r.path)) && !/pivo/i.test(String(r.path)));
  const cards = allCards.filter((r) => !(hasVodka && /pivo/i.test(String(r.path))));
  const pr = profile;
  const gpuName = sysGpuName || (sysChipCache ? sysChipCache.split(" · ")[0] : "GPU");
  const vramGb = sysVramGb;
  const decimalSep = getLang() === "en" || getLang() === "de" ? "." : ",";
  const vramText = vramGb > 0 ? `${vramGb.toFixed(1).replace(".", decimalSep)} ${L("ГБ", "GB", "GB", "GB")}` : "—";
  const curPreset = matchPreset(pr, PRESET_MATCH_KEYS) || "custom";
  const presetLabel = presetDisplayLabel(curPreset);
  const upOpts: [string, string][] = [["dlss", "DLSS"], ["fsr", "FSR"], ["xess", "XeSS"], ["taau", "TAAU"], ["off", L("Выкл", "Off", "Aus", "Apagado")]];
  const modeOpts: [string, string][] = [["native", "Native"], ["quality", "Quality"], ["balanced", "Balanced"], ["performance", "Performance"]];
  const texOpts: [string, string][] = [["full", L("Полные", "Full", "Voll", "Completas")], ["1 level down", L("−1 уровень", "−1 level", "−1 Stufe", "−1 nivel")], ["2 levels down", L("−2 уровня", "−2 levels", "−2 Stufen", "−2 niveles")]];
  const fgOpts: [string, string][] = [["off", L("Выкл", "Off", "Aus", "Apagado")], ["2x", "2×"], ["3x", "3×"], ["4x", "4×"]];
  const refOpts: [string, string][] = [["off", L("Выкл", "Off", "Aus", "Apagado")], ["on", L("Вкл", "On", "Ein", "Activado")], ["boost", "Boost"]];
  const fpsOpts: [string, string][] = [["30", "30"], ["40", "40"], ["60", "60"]];
  const ovThemes: [string, string][] = [["honey", "Honey"], ["ember", "Ember"], ["vice", "Vice"], ["ocean", "Ocean"], ["leonida", "Leonida"], ["obsidian", "Obsidian"], ["zinc", "Zinc"]];
  const curOvTheme = String(cfg.overlay_theme || "honey");
  const resBase: [string, string][] = [["default", L("По умолчанию", "Default", "Standard", "Predeterminado")], ["1280x720", "1280×720"], ["1920x1080", "1920×1080"], ["2560x1440", "2560×1440"], ["3840x2160", "3840×2160"]];
  const curRes = String(pr.res || "default");
  const resOpts: [string, string][] = resBase.some(([v]) => v === curRes) ? resBase : [...resBase, [curRes, curRes.replace("x", "×")]];

  const stepper = (field: string, opts: [string, string][]) => {
    const cur = String(pr[field] ?? opts[0][0]);
    const idx = Math.max(0, opts.findIndex(([v]) => v === cur));
    const label = opts[idx] ? opts[idx][1] : cur;
    return `<div class="v8-stepper" data-v8-step="${esc(field)}">
      <button type="button" data-v8-dir="-1" aria-label="Prev">‹</button>
      <div class="v8-step-val"><b>${esc(label)}</b><span class="v8-dots">${opts.map((_, i) => `<i class="${i === idx ? "on" : ""}"></i>`).join("")}</span></div>
      <button type="button" data-v8-dir="1" aria-label="Next">›</button>
    </div>`;
  };
  const row = (title: string, ctrl: string, opts?: { desc?: string; dot?: boolean }) => `<div class="v8-row">
    <div class="v8-row-l"><span class="v8-row-t">${esc(title)}${opts && opts.dot ? '<i class="v8-dot"></i>' : ""}</span>${opts && opts.desc ? `<span class="v8-row-d">${esc(opts.desc)}</span>` : ""}</div>
    <div class="v8-row-r">${ctrl}</div>
  </div>`;

  const changeCount = Object.keys(V8_DEFAULTS).filter((k) => String(pr[k] ?? V8_DEFAULTS[k]) !== String(V8_DEFAULTS[k])).length;
  const changes = Object.keys(V8_DEFAULTS).filter((k) => String(pr[k] ?? V8_DEFAULTS[k]) !== String(V8_DEFAULTS[k]));
  const changeLabels = changes.map(profileChangeLabel).join(", ");
  const changeText = changes.length
    ? L(`Изменено: ${changes.length}. ${changeLabels}`, `Changed: ${changes.length}. ${changeLabels}`, `Geändert: ${changes.length}. ${changeLabels}`, `Cambiado: ${changes.length}. ${changeLabels}`)
    : L("Настройки совпадают со стандартными.", "Settings match the defaults.", "Einstellungen entsprechen den Standardwerten.", "Los ajustes coinciden con los predeterminados.");

  const pivoFound = runtimeKind === "pivo" && !!runtime;
  const pivoRuntimeHtml = `<div class="v8-pivo-runtime${pivoFound ? " on" : ""}">
    <span class="v8-pivo-mark">P</span>
    <div class="v8-pivo-info">
      <b>Pivo Runtime</b>
      <small>${pivoFound ? esc(runtime) : esc(L("Pivo.exe не найден — укажите папку Pivo или игры", "Pivo.exe not found — choose the Pivo or game folder", "Pivo.exe nicht gefunden — wähle den Pivo- oder Spielordner", "Pivo.exe no encontrado — elige la carpeta de Pivo o del juego"))}</small>
    </div>
    <span class="v8-pivo-state">${pivoFound ? esc(L("Готов", "Ready", "Bereit", "Listo")) : esc(L("Не найден", "Not found", "Nicht gefunden", "No encontrado"))}</span>
  </div>`;
  void cards;

  const budgetMb = Number(pr.budget ?? 0);
  const budgetText = pivoBudgetLabel(pr.budget);
  const vramPct = budgetMb >= 512 ? Math.max(6, Math.min(100, Math.round((budgetMb / ((vramGb > 0 ? vramGb : 8) * 1024)) * 100))) : 0;
  const modeLabel = modeOpts.find(([v]) => v === String(pr.mode || "quality"))?.[1] || String(pr.mode || "quality");
  const upLabel = upOpts.find(([v]) => v === String(pr.upscaler || "dlss"))?.[1] || String(pr.upscaler || "dlss");

  return `<section class="page v8-page v8-home" id="v8Home">
    <div class="v8-home-head">
      <h1 class="v8-h1">${esc(L(`Ваши настройки для ${gpuName}`, `Your settings for ${gpuName}`, `Ihre Einstellungen für ${gpuName}`, `Tus ajustes para ${gpuName}`))}</h1>
      <p class="v8-lede">${esc(L("Подберите профиль и параметры — Pivo запишет их в свои файлы настроек автоматически.", "Pick a profile and options — Pivo writes them into its own settings files automatically.", "Profil und Optionen wählen — Pivo schreibt sie automatisch in die eigenen Einstellungsdateien.", "Elige perfil y opciones — Pivo los escribe en sus propios archivos de configuración automáticamente."))}</p>
    </div>

    <div class="v8-presets" role="tablist" aria-label="${esc(L("Профили", "Presets", "Profile", "Perfiles"))}">
      ${PRESET_ORDER.map((key) => `<button type="button" class="v8-preset${curPreset === key ? " on" : ""}" data-v8-preset="${key}"><span>${esc(presetDisplayLabel(key))}</span></button>`).join("")}
      <button type="button" class="v8-preset${curPreset === "custom" ? " on" : ""}" data-v8-preset="custom"><span>${esc(presetDisplayLabel("custom"))}</span></button>
      <button type="button" class="v8-preset v8-auto" id="v8AutoOpt" title="${esc(L("Подобрать профиль по видеокарте и объёму VRAM", "Pick a profile from your GPU and VRAM", "Profil anhand GPU und VRAM wählen", "Elegir perfil según GPU y VRAM"))}"><span>✨ ${esc(L("Авто-оптимизация", "Auto-optimize", "Auto-optimieren", "Auto-optimizar"))}</span></button>
    </div>

    <div class="v8-grid">
      <div class="v8-main">
        <div class="v8-console-row">
          <span class="v8-console-label">${esc(L("Профиль консоли", "Console profile", "Konsolenprofil", "Perfil de consola"))}</span>
          <div class="v8-seg" role="group">
            <button type="button" class="${String(pr.profile || "s") === "s" ? "on" : ""}" data-v8-opt="profile" data-v8-val="s">Series S</button>
            <button type="button" class="${String(pr.profile || "s") === "x" ? "on" : ""}" data-v8-opt="profile" data-v8-val="x">Series X</button>
            <button type="button" class="${String(pr.profile || "s") === "pro" ? "on" : ""}" data-v8-opt="profile" data-v8-val="pro">PS5 Pro</button>
          </div>
        </div>

        <div class="v8-sec" id="v8SecGraphics">
          <div class="v8-sec-title">${esc(L("Качество изображения", "Image quality", "Bildqualität", "Calidad de imagen"))}</div>
          ${row(L("Апскейлер", "Upscaler", "Upscaler", "Escalador"), stepper("upscaler", upOpts), { dot: String(pr.upscaler) !== V8_DEFAULTS.upscaler })}
          ${row(L("Режим масштабирования", "Upscaling mode", "Skalierungsmodus", "Modo de escalado"), stepper("mode", modeOpts), { dot: String(pr.mode) !== V8_DEFAULTS.mode })}
          ${row(L("Детализация текстур", "Texture detail", "Texturdetails", "Detalle de texturas"), stepper("tex", texOpts), { dot: String(pr.tex) !== V8_DEFAULTS.tex })}
          ${row(L("Генерация кадров", "Frame generation", "Frame Generation", "Generación de fotogramas"), stepper("fg", fgOpts), { dot: String(pr.fg) !== V8_DEFAULTS.fg })}
          ${row("NVIDIA Reflex", stepper("reflex", refOpts), { dot: String(pr.reflex) !== V8_DEFAULTS.reflex })}
        </div>

        <div class="v8-sec" id="v8SecPerf">
          <div class="v8-sec-title">${esc(L("Производительность", "Performance", "Leistung", "Rendimiento"))}</div>
          ${row(L("Ограничение кадров", "Frame rate limit", "Bildratenlimit", "Límite de fotogramas"), stepper("fps", fpsOpts), { dot: String(pr.fps) !== V8_DEFAULTS.fps })}
          ${row(L("Бюджет видеопамяти", "VRAM budget", "VRAM-Budget", "Presupuesto de VRAM"), `<div class="v8-slider-row"><input type="range" class="v8-range" id="v8Budget" min="0" max="8000" step="100" value="${esc(budgetMb)}" /><span class="v8-range-val" id="v8BudgetVal">${esc(budgetText)}</span></div>`, { desc: L("Авто (0) — рекомендуется: замеры Pivo показали, что принудительный бюджет увеличивает VRAM и снижает загрузку GPU.", "Auto (0) is recommended: Pivo profiling showed forced budgets raised VRAM and lowered GPU utilization.", "Auto (0) wird empfohlen: Pivo-Messungen zeigten, dass erzwungene Budgets den VRAM erhöhen und die GPU-Auslastung senken.", "Auto (0) es recomendado: las mediciones mostraron que los presupuestos forzados aumentan la VRAM y bajan el uso de la GPU."), dot: budgetMb !== Number(V8_DEFAULTS.budget) })}
          ${row(L("Разрешение", "Resolution", "Auflösung", "Resolución"), stepper("res", resOpts), { dot: String(pr.res || "default") !== V8_DEFAULTS.res })}
        </div>

        <div class="v8-sec" id="v8SecOverlay">
          <div class="v8-sec-title">${esc(L("Меню в игре", "In-game menus", "Menüs im Spiel", "Menús del juego"))}</div>
          ${row(L("Тема оверлея", "Overlay theme", "Overlay-Design", "Tema del overlay"), `<div class="v8-seg v8-ovthemes" role="group" aria-label="${esc(L("Тема оверлея", "Overlay theme", "Overlay-Design", "Tema del overlay"))}">${ovThemes.map(([v, l]) => `<button type="button" class="${curOvTheme === v ? "on" : ""}" data-v8-ovtheme="${v}">${esc(l)}</button>`).join("")}</div>`, { desc: L("F10-меню, HUD производительности и уведомления. Применяется при следующем запуске игры.", "F10 menu, performance HUD and notices. Applies on the next game launch.", "F10-Menü, Leistungs-HUD und Hinweise. Gilt beim nächsten Spielstart.", "Menú F10, HUD de rendimiento y avisos. Se aplica en el próximo inicio del juego.") })}
        </div>

        <div class="v8-sec" id="v8SecLaunch">
          <div class="v8-sec-title">${esc(L("Запуск", "Launch", "Start", "Inicio"))}</div>
          ${row(L("Папка игры", "Game folder", "Spielordner", "Carpeta del juego"), `<button type="button" class="v8-pill-btn" id="btnGameFolder">${esc(t("btn.game_folder"))}</button>`, { desc: gameDir || L("Папка игры не найдена", "Game folder not found", "Spielordner nicht gefunden", "Carpeta del juego no encontrada") })}
          <div class="v8-runner-block">
            <div class="v8-runner-head"><span class="v8-row-t">${esc(L("Рантайм Pivo", "Pivo runtime", "Pivo-Runtime", "Runtime de Pivo"))}</span><button type="button" class="v8-pill-btn" id="btnAddPort">＋ ${esc(L("Выбрать папку", "Choose folder", "Ordner wählen", "Elegir carpeta"))}</button></div>
            <div class="v8-runner-list">${pivoRuntimeHtml}</div>
          </div>
        </div>
      </div>

      <aside class="v8-side">
        <section class="v8-vram-card">
          <div class="v8-vram-head"><span>VRAM</span><b>${esc(budgetText)} ${vramText !== "—" ? `<em>${esc(L("из", "of", "von", "de"))} ${esc(vramText)}</em>` : ""}</b></div>
          <div class="v8-vram-bar"><i style="width:${vramPct}%"></i></div>
        </section>
        <section class="v8-info-card">
          <h3>${esc(L("Профиль консоли", "Console profile", "Konsolenprofil", "Perfil de consola"))}</h3>
          <p>${esc(String(pr.profile || "s") !== "s" ? L("Series X повышает детализацию и качество графики — видеокарта нагружается сильнее.", "Series X raises detail and graphics quality — the GPU works harder.", "Series X erhöht Detail und Grafikqualität — die GPU wird stärker belastet.", "Series X aumenta el detalle y la calidad gráfica — la GPU trabaja más.") : L("Series S экономит видеопамять и щадяще относится к видеокарте. Series X повышает детализацию.", "Series S saves VRAM and is lighter on the GPU. Series X raises detail.", "Series S spart VRAM und ist leichter für die GPU. Series X erhöht die Details.", "Series S ahorra VRAM y es más ligero para la GPU. Series X aumenta el detalle."))}</p>
          <div class="v8-info-rows">
            <div class="v8-info-row"><span>${esc(L("Апскейлер", "Upscaler", "Upscaler", "Escalador"))}</span><b>${esc(upLabel)} ${esc(modeLabel)}</b></div>
            <div class="v8-info-row"><span>${esc(L("Нагрузка на GPU", "GPU load", "GPU-Last", "Carga de GPU"))}</span><b>${esc(String(pr.profile || "s") !== "s" ? L("Выше", "Higher", "Höher", "Mayor") : L("Умеренная", "Moderate", "Mäßig", "Moderada"))}</b></div>
            <div class="v8-info-row"><span>${esc(L("Бюджет VRAM", "VRAM budget", "VRAM-Budget", "Presupuesto VRAM"))}</span><b>${esc(budgetText)}</b></div>
            <div class="v8-info-row"><span>${esc(L("Профиль", "Preset", "Profil", "Perfil"))}</span><b>${esc(presetLabel)}</b></div>
          </div>
        </section>
        <div class="v8-side-actions">
          <button type="button" class="v8-btn-dark" id="btnWhatsNew">${esc(L("Что нового в " + version, "What's new in " + version, "Was ist neu in " + version, "Novedades de " + version))}</button>
          <button type="button" class="v8-btn-dark" id="v8Changes">${esc(L(`Показать изменения (${changeCount})`, `Show changes (${changeCount})`, `Änderungen anzeigen (${changeCount})`, `Mostrar cambios (${changeCount})`))}</button>
          <button type="button" class="v8-btn-text" id="v8Reset">${esc(L("Сбросить настройки", "Reset settings", "Einstellungen zurücksetzen", "Restablecer ajustes"))}</button>
          <div class="v8-changes-note" id="v8ChangesNote" hidden>${esc(changeText)}</div>
        </div>
        <section class="v8-quick-card">
          <div class="v8-quick-title">${esc(L("Быстрые действия", "Quick actions", "Schnellaktionen", "Acciones rápidas"))}</div>
          <div class="v8-quick-grid">
            <button type="button" class="v8-quick-btn" id="btnDlss5">DLSS 5</button>
            <button type="button" class="v8-quick-btn" id="btnSaves">${esc(L("Сейвы 100%", "Saves 100%", "Saves 100%", "Guardado 100%"))}</button>
            <button type="button" class="v8-quick-btn" id="btnMods">${esc(L("Моды", "Mods", "Mods", "Mods"))}</button>
            <button type="button" class="v8-quick-btn" id="btnOpenLog">${esc(t("log.title"))}</button>
            <button type="button" class="v8-quick-btn" id="btnOverlayHome" data-overlay-btn>${esc(t(overlayVisible ? "ov.hide" : "ov.show"))}</button>
            <button type="button" class="v8-quick-btn" id="btnTurbo">${esc(t("btn.turbo"))}</button>
            <button type="button" class="v8-quick-btn" id="homeOptGuide">${esc(L("Гид по оптимизации", "Optimization guide", "Optimierungsleitfaden", "Guía de optimización"))}</button>
          </div>
        </section>
      </aside>
    </div>
  </section>`;
}

function pickPivoAutoPreset(): PresetKey {
  const gb = sysVramGb > 0 ? sysVramGb : 8;
  const gpu = String(sysGpuName || "").toLowerCase();
  if (gb >= 15 || /rtx\s*40(80|90)|rtx\s*50|rx\s*79/.test(gpu)) return "quality";
  if (gb >= 10) return "balance";
  return "speed";
}

function showWhatsNew() {
  const modal = $("#modal") as HTMLElement | null;
  const box = $("#modalBox") as HTMLElement | null;
  if (!modal || !box) return;
  const items = [
    L("FPS-профиль по замерам: бюджет VRAM теперь «Авто» — без принудительного streamBudget; RT и VSync выключены по умолчанию, чтобы снизить давление на 8 ГБ VRAM.", "Measured FPS profile: VRAM budget is now Auto — no forced streamBudget; RT and VSync are off by default to ease 8 GB VRAM pressure.", "Gemessenes FPS-Profil: VRAM-Budget ist jetzt Auto — kein erzwungenes streamBudget; RT und VSync standardmäßig aus, um 8 GB VRAM zu entlasten.", "Perfil FPS medido: el presupuesto de VRAM ahora es Auto, sin streamBudget forzado; RT y VSync desactivados por defecto para aliviar 8 GB de VRAM."),
    L("Выбор темы игрового меню: Honey, Ember, Vice, Ocean, Leonida, Obsidian, Zinc — прямо в лаунчере.", "Pick your in-game menu theme: Honey, Ember, Vice, Ocean, Leonida, Obsidian or Zinc right in the launcher.", "Menü-Design im Spiel wählen: Honey, Ember, Vice, Ocean, Leonida, Obsidian oder Zinc direkt im Launcher.", "Elige el tema del menú del juego: Honey, Ember, Vice, Ocean, Leonida, Obsidian o Zinc desde el launcher."),
    L("Авто-оптимизация: Pivo подбирает профиль по вашей видеокарте и объёму VRAM, отключает RT и VSync для стабильного FPS.", "Auto-optimize: Pivo picks a profile from your GPU and VRAM, turns RT and VSync off for steadier FPS.", "Auto-Optimierung: Pivo wählt ein Profil anhand GPU und VRAM und deaktiviert RT sowie VSync.", "Auto-optimización: Pivo elige un perfil según tu GPU y VRAM y desactiva RT y VSync."),
    L("Экран «Что нового» после каждого обновления и кнопка в боковой панели.", "A What's new screen after each update and a button in the side panel.", "Ein Was-ist-neu-Fenster nach jedem Update und eine Schaltfläche in der Seitenleiste.", "Una pantalla de novedades tras cada actualización y un botón en el panel lateral."),
  ];
  box.innerHTML = `<div class="st-modal st-modal-update pivo-whatsnew">
    <div class="st-modal-glow warm" aria-hidden="true"></div>
    <button class="st-modal-x" id="wnClose" aria-label="${esc(L("Закрыть", "Close", "Schließen", "Cerrar"))}">${tbIcon("close")}</button>
    <div class="st-modal-hero">
      <div class="st-modal-icon update">${tbIcon("arrowUp")}</div>
      <div>
        <div class="st-modal-kicker">PIVO · ${esc(L("ЧТО НОВОГО", "WHAT'S NEW", "WAS IST NEU", "NOVEDADES"))}</div>
        <div class="st-modal-brand">v${esc(version)}</div>
      </div>
    </div>
    <h2 class="st-modal-title">${esc(L(`Pivo ${version} уже здесь`, `Pivo ${version} is here`, `Pivo ${version} ist da`, `Pivo ${version} ya está aquí`))}</h2>
    <ul class="st-upd-list pivo-wn-list">${items.map((x) => `<li><span class="st-dot"></span><span>${esc(x)}</span></li>`).join("")}</ul>
    <div class="st-modal-actions">
      <button class="btn ghost" id="wnGithub">${tbIcon("external")} GitHub</button>
      <button class="btn primary" id="wnOk">${esc(L("Начать", "Let's go", "Los geht's", "Empezar"))}</button>
    </div>
  </div>`;
  modal.classList.add("open");
  const seenKey = "pivo.seenVersion";
  const close = () => {
    modal.classList.remove("open");
    try { localStorage.setItem(seenKey, version); } catch { /* ignore */ }
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  $("#wnClose")?.addEventListener("click", close);
  $("#wnOk")?.addEventListener("click", close);
  $("#wnGithub")?.addEventListener("click", () => { void openUrl(`https://github.com/sunsetcomp/Pivo/releases/tag/v${version}`); });
}

function bindVodka8Home() {
  const root = $("#v8Home");
  if (!root) return;
  const upOpts: [string, string][] = [["dlss", "DLSS"], ["fsr", "FSR"], ["xess", "XeSS"], ["taau", "TAAU"], ["off", "Off"]];
  const modeOpts: [string, string][] = [["native", "Native"], ["quality", "Quality"], ["balanced", "Balanced"], ["performance", "Performance"]];
  const texOpts: [string, string][] = [["full", "full"], ["1 level down", "1"], ["2 levels down", "2"]];
  const fgOpts: [string, string][] = [["off", "off"], ["2x", "2x"], ["3x", "3x"], ["4x", "4x"]];
  const refOpts: [string, string][] = [["off", "off"], ["on", "on"], ["boost", "boost"]];
  const fpsOpts: [string, string][] = [["30", "30"], ["40", "40"], ["60", "60"]];
  const resBase = ["default", "1280x720", "1920x1080", "2560x1440", "3840x2160"];
  const optValues = (field: string): string[] => {
    if (field === "upscaler") return upOpts.map((x) => x[0]);
    if (field === "mode") return modeOpts.map((x) => x[0]);
    if (field === "tex") return texOpts.map((x) => x[0]);
    if (field === "fg") return fgOpts.map((x) => x[0]);
    if (field === "reflex") return refOpts.map((x) => x[0]);
    if (field === "fps") return fpsOpts.map((x) => x[0]);
    if (field === "res") { const cur = String(profile.res || "default"); return resBase.includes(cur) ? resBase : [...resBase, cur]; }
    return [];
  };
  const apply = async (field: string, val: string | number) => {
    if (field === "profile") applyConsoleProfile(String(val));
    else profile[field] = val;
    playCue("click");
    await saveProfileFlow(true);
    paint(false);
  };
  root.addEventListener("click", async (e: MouseEvent) => {
    const tgt = e.target as HTMLElement;
    const preset = tgt.closest("[data-v8-preset]") as HTMLElement | null;
    if (preset) {
      const key = preset.dataset.v8Preset || "custom";
      if (key === "custom") {
        Object.assign(profile, V8_DEFAULTS);
        profile.extra = { ...FPS_DEFAULT_EXTRA };
      } else if ((PRESET_ORDER as string[]).includes(key)) {
        Object.assign(profile, presetProfile(key as PresetKey));
      }
      playCue("ok");
      await saveProfileFlow(true);
      paint(false);
      return;
    }
    const opt = tgt.closest("[data-v8-opt]") as HTMLElement | null;
    if (opt) { await apply(opt.dataset.v8Opt || "", opt.dataset.v8Val || ""); return; }
    const dir = tgt.closest("[data-v8-dir]") as HTMLElement | null;
    if (dir) {
      const box = dir.closest(".v8-stepper") as HTMLElement | null;
      const field = box?.dataset.v8Step || "";
      const vals = optValues(field);
      if (vals.length) {
        const cur = String(profile[field] ?? vals[0]);
        let idx = vals.indexOf(cur);
        if (idx < 0) idx = 0;
        const next = (idx + Number(dir.dataset.v8Dir || 1) + vals.length) % vals.length;
        await apply(field, vals[next]);
      }
      return;
    }
    const runner = tgt.closest("[data-v8-runner]") as HTMLElement | null;
    if (runner && runner.dataset.v8Runner) { await setRuntimeFromCard(runner.dataset.v8Runner); return; }
    if (tgt.closest("#v8Reset")) {
      Object.assign(profile, V8_DEFAULTS);
      profile.extra = { ...FPS_DEFAULT_EXTRA };
      playCue("ok");
      await saveProfileFlow(true);
      toast(L("Настройки сброшены к стандартным", "Settings reset to defaults", "Einstellungen zurückgesetzt", "Ajustes restablecidos"), "ok");
      paint(false);
      return;
    }
    const ovBtn = tgt.closest("[data-v8-ovtheme]") as HTMLElement | null;
    if (ovBtn) {
      const theme = ovBtn.dataset.v8Ovtheme || "honey";
      await persist({ overlay_theme: theme });
      playCue("ok");
      toast(L(`Тема меню в игре: ${theme}`, `In-game menu theme: ${theme}`, `Menü-Design im Spiel: ${theme}`, `Tema del menú en el juego: ${theme}`), "ok");
      paint(false);
      return;
    }
    if (tgt.closest("#v8AutoOpt")) {
      const key = pickPivoAutoPreset();
      Object.assign(profile, presetProfile(key));
      profile.extra = { ...(profile.extra || {}), rt: "off", vsync: "off" };
      playCue("ok");
      await saveProfileFlow(true);
      toast(L(`Авто-профиль: ${presetDisplayLabel(key)} (${sysVramGb > 0 ? sysVramGb.toFixed(1) + " ГБ VRAM" : "VRAM неизвестен"})`, `Auto profile: ${presetDisplayLabel(key)} (${sysVramGb > 0 ? sysVramGb.toFixed(1) + " GB VRAM" : "VRAM unknown"})`, `Auto-Profil: ${presetDisplayLabel(key)}`, `Perfil automático: ${presetDisplayLabel(key)}`), "ok");
      paint(false);
      return;
    }
    if (tgt.closest("#btnWhatsNew")) {
      showWhatsNew();
      return;
    }
    if (tgt.closest("#v8Changes")) {
      const note = $("#v8ChangesNote");
      if (note) note.toggleAttribute("hidden");
      return;
    }
  });
  const budget = root.querySelector<HTMLInputElement>("#v8Budget");
  budget?.addEventListener("input", () => {
    const out = $("#v8BudgetVal");
    if (out) out.textContent = pivoBudgetLabel(budget.value);
  });
  budget?.addEventListener("change", async () => {
    profile.budget = Number(budget.value);
    playCue("click");
    await saveProfileFlow(true);
    paint(false);
  });
}

function renderHome(): string {
  if (isAmericasSkin()) return renderHomeAmericas();
  return renderHomeVodka8();
}

let sysChipCache = "";
let sysGpuName = "";
let sysVramGb = 0;

function bindHome() {
  $("#btnLaunchTop")?.addEventListener("click", startOrStop);
  $("#studioAllSettings")?.addEventListener("click", () => { playCue("click"); navigate("settings"); });
  const studioRoot = document.querySelector<HTMLElement>(".studio-home");
  studioRoot?.addEventListener("click", async (e: Event) => {
    const b = (e.target as HTMLElement).closest("[data-home-set]") as HTMLElement | null;
    if (!b) return;
    const f = b.dataset.homeSet || "";
    if (!f) return;
    profile[f] = b.dataset.homeVal || "";
    playCue("click");
    await saveProfileFlow(true);
    paint(false);
  });
  studioRoot?.querySelectorAll<HTMLSelectElement>("select[data-home-field]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      profile[sel.dataset.homeField || ""] = sel.value;
      playCue("click");
      await saveProfileFlow(true);
      paint(false);
    });
  });
  $("#runnerCards")?.addEventListener("click", async (e: MouseEvent) => {
    const card = (e.target as HTMLElement).closest(".runner-card") as HTMLElement | null;
    if (!card || !card.dataset.path) return;
    setRuntimeFromCard(card.dataset.path);
  });
  $("#btnAddPort")?.addEventListener("click", addPortFlow);
  $("#btnGameFolder")?.addEventListener("click", pickGameFolder);
  $("#btnOverlayHome")?.addEventListener("click", () => toggleOverlay());
  $("#btnOpenLog")?.addEventListener("click", () => openFolder(runtime ? runtime + "\\logs" : ""));
  $("#btnTurbo")?.addEventListener("click", turboFlow);
  $("#homeOptGuide")?.addEventListener("click", () => navigate("tweaks"));
  $("#btnDlss5")?.addEventListener("click", () => openUrl(URL_DLSS5));
  $("#btnDlVodka")?.addEventListener("click", () => openUrl(URL_Pivo));
  $("#btnDlLarp")?.addEventListener("click", () => openUrl(URL_Pivo));
  $("#btnPorts")?.addEventListener("click", () => openUrl(URL_BUILDWATCH));
  $("#btnMods")?.addEventListener("click", () => openUrl(URL_MODS));
  $("#btnSaves")?.addEventListener("click", savesFlow);
  if (isAmericasSkin()) bindAmericasHome();
  if (!isAmericasSkin()) bindVodka8Home();
}

async function setRuntimeFromCard(path: string) {
  try {
    const res = await invite("set_runtime_cmd", { path });
    if (res.ok) {
      runtime = path;
      runtimeKind = res.kind;
      if (res.profile) profile = { ...profile, ...res.profile };
      playCue("click");
      if (page === "home") paint(false); else paint(false);
      toast(L("Активный раннер: ", "Active runner: ", "Aktiver Runner: ", "Runner activo: ") + (path.split(/[\\/]/).pop() || path), "ok");
    } else {
      toast(t("t.not_runner"), "warn");
    }
  } catch (e) { toast(String(e), "error"); }
}

async function addPortFlow() {
  try {
    const sel = await openDialog({ directory: true, multiple: false, title: L("Выберите папку Pivo Runtime или папку игры", "Choose the Pivo Runtime folder or the game folder", "Wähle den Pivo-Runtime- oder den Spielordner", "Elige la carpeta de Pivo Runtime o la carpeta del juego") });
    if (!sel || Array.isArray(sel)) return;
    const res = await invite("add_runner_folder", { folder: sel });
    if (res.ok) {
      if (res.kind === "runtime") {
        runtime = res.path;
        runtimeKind = res.kind;
        await refreshRunners(false);
        toast(L("Pivo Runtime: ", "Pivo Runtime: ", "Pivo-Runtime: ", "Runtime de Pivo: ") + (res.path || ""), "ok");
      } else {
        gameDir = res.path;
        toast(L("Папка игры: ", "Game folder: ", "Spielordner: ", "Carpeta del juego: ") + (res.path || ""), "ok");
      }
      playCue("ok");
      if (page === "home") paint(false);
    } else {
      toast(L("Это не папка Pivo Runtime и не папка игры.", "This is neither a Pivo Runtime folder nor a game folder.", "Das ist weder ein Pivo-Runtime- noch ein Spielordner.", "Esta no es una carpeta de Pivo Runtime ni del juego."), "warn");
      playCue("warn");
    }
  } catch (e) { toast(String(e), "error"); }
}

async function pickGameFolder() {
  try {
    const sel = await openDialog({ directory: true, multiple: false, title: t("btn.game_folder") });
    if (!sel || Array.isArray(sel)) return;
    const res = await invite("add_runner_folder", { folder: sel });
    if (res.ok && res.kind === "game") {
      gameDir = res.path;
      toast(t("t.game_dir_set", { p: res.path }), "ok");
      playCue("ok");
      if (page === "home") paint(false);
    } else if (res.ok && res.kind === "runtime") {
      // picked a runner folder: treat its parent Game if exists
      const maybeGame = String(res.path).replace(/[\\/][^\\/]+$/, "\\Game");
      const res2 = await invite("add_runner_folder", { folder: maybeGame });
      if (res2.ok && res2.kind === "game") {
        gameDir = res2.path;
        toast(t("t.game_dir_set", { p: res2.path }), "ok");
        if (page === "home") paint(false);
      } else {
        toast(t("t.not_runner"), "warn");
      }
    } else {
      toast(t("no_game"), "warn");
    }
  } catch (e) { toast(String(e), "error"); }
}

async function turboFlow() {
  if (busy) return;
  busy = true;
  try {
    let cands: Any[] = [];
    try { cands = (await invite("vram_candidates")).items || []; } catch { /* ignore */ }
    let closeApps = false;
    if (cands.length > 0) {
      const list = cands.slice(0, 6).map((c) => `${c.name} (${c.mb} MB)`).join(", ");
      const ok = await confirmModal(t("t.turbo_confirm", { l: list }));
      if (!ok) { busy = false; return; }
      closeApps = true;
    }
    const res = await invite("turbo_cmd", { gameDir, closeApps });
    if (res && res.ok) {
      if (res.profile) { profile = { ...profile, ...res.profile }; profile.profile = "s"; }
      const labels: string[] = [];
      for (const a of res.actions || []) {
        if (a === "preset") labels.push(t("t.turbo_preset"));
        else if (a.startsWith("tweaks:")) labels.push(t("t.turbo_tweaks", { t: a.slice(7) }));
        else if (a === "vodka_rt") labels.push(t("t.turbo_vodka"));
        else if (a.startsWith("apps:")) labels.push(t("t.turbo_apps", { n: a.slice(5) }));
        else if (a === "priority") labels.push(t("t.turbo_prio"));
        else if (a === "power") labels.push(L("план питания: высокая производительность", "power plan: high performance", "Energieplan: Höchstleistung", "plan de energía: alto rendimiento"));
        else if (a.startsWith("trim:")) labels.push(L(`память очищена (${a.slice(5)})`, `memory trimmed (${a.slice(5)})`, `Speicher bereinigt (${a.slice(5)})`, `memoria liberada (${a.slice(5)})`));
      }
      toast(t("t.turbo_done", { a: labels.join("; ") }), "ok");
      playCue("ok");
      if (page === "home") paint(false);
    }
  } catch (e) {
    toast(String(e), "error");
    playCue("error");
  }
  busy = false;
}

async function savesFlow() {
  if (busy) return;
  busy = true;
  toast(t("t.saves_wait"), "info");
  try {
    const res = await invite("saves_install");
    if (res.ok) { toast(t("t.saves_done"), "ok"); playCue("ok"); }
    else {
      const err = res.error === "no_data" ? t("int.folder") : res.error;
      toast(t("t.saves_err", { e: err }), "error");
      playCue("error");
    }
  } catch (e) { toast(t("t.saves_err", { e: String(e) }), "error"); }
  busy = false;
}

async function openFolder(path: string) {
  try { await invite("open_folder", { path: path || "" }); } catch { /* ignore */ }
}

// ---------- RUNNERS ----------
function renderRunners(): string {
  const list = dedupRunners(runners.filter((r) => r && r.kind !== "none"));
  return `<section class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(t("nav.runners"))}</h1>
        <div class="page-sub">${esc(t("runners.hint"))}</div>
      </div>
      <div class="head-actions">
        <button class="btn ghost" id="btnDeepScan">${esc(t("deep_scan"))}</button>
        <button class="btn ghost" id="btnRescan">${esc(t("refresh"))}</button>
      </div>
    </div>
    <div class="chips">
      <span class="chip ${runtime ? "ok" : "warn"}">${esc(runtime ? runtime + " · " + kindText(runtimeKind) : t("runtime.none"))}</span>
    </div>
    ${list.length === 0 ? `<div class="card empty">${esc(t("nothing_found"))}</div>` : `<div class="runners-list">${list.map((r) => {
      const active = sameRunnerPath(r.path, runtime);
      return `<div class="runner-row ${active ? "active" : ""}">
        <img class="rr-avatar" src="${esc(portAvatar(r))}" alt="" draggable="false" />
        <div class="rr-main">
          <div class="rr-name">${esc(r.name)} ${active ? `<span class="rc-badge">${esc(t("active_badge"))}</span>` : ""}</div>
          <div class="rr-kind">${esc(runnerKindLabel(r.kind))}</div>
          <div class="rr-path">${esc(r.path)}</div>
        </div>
        <button class="btn ${active ? "ghost" : "primary"}" data-use="${esc(r.path)}" ${active ? "disabled" : ""}>${esc(t("set_active"))}</button>
      </div>`;
    }).join("")}</div>`}
  </section>`;
}

function bindRunners() {
  $("#btnDeepScan")?.addEventListener("click", async () => {
    $("#btnDeepScan")!.setAttribute("disabled", "1");
    toast(t("st.loading"), "info");
    await refreshRunners(true);
    paint(false);
  });
  $("#btnRescan")?.addEventListener("click", async () => {
    await refreshRunners(false);
    paint(false);
  });
  document.querySelectorAll<HTMLElement>("[data-use]").forEach((b) => {
    b.addEventListener("click", async () => {
      if (b.dataset.use) await setRuntimeFromCard(b.dataset.use);
      paint(false);
    });
  });
}

// ---------- SETTINGS ----------
function seg(field: string, value: string, opts: [string, string][]): string {
  return `<div class="seg" data-field="${field}">${opts.map(([v, label]) =>
    `<button type="button" data-val="${esc(v)}" class="${value === v ? "on" : ""}">${esc(label)}</button>`).join("")}</div>`;
}

function extraDefs(): { field: string; label: string; opts: [string, string][] }[] {
  const q: [string, string][] = [["low", t("opt.low")], ["medium", t("opt.medium")], ["high", t("opt.high")], ["ultra", t("opt.ultra")]];
  const q3: [string, string][] = q.slice(0, 3);
  const onoff: [string, string][] = [["on", t("opt.on")], ["off", t("opt.off")]];
  const defs: { field: string; label: string; opts: [string, string][] }[] = [
    { field: "draw_scale", label: "set.x.draw_scale", opts: [["100%", "100%"], ["85%", "85%"], ["75%", "75%"], ["65%", "65%"], ["50%", "50%"]] },
    { field: "crowd_density", label: "set.x.crowd", opts: [["100%", "100%"], ["85%", "85%"], ["70%", "70%"], ["60%", "60%"], ["50%", "50%"]] },
    { field: "traffic_density", label: "set.x.traffic", opts: [["100%", "100%"], ["85%", "85%"], ["70%", "70%"], ["60%", "60%"], ["50%", "50%"]] },
    { field: "gfx_preset", label: "set.x.gfx", opts: [["0", t("opt.low")], ["1", t("opt.medium")], ["2", t("opt.high")], ["3", t("opt.ultra")]] },
    { field: "dir_shadow", label: "set.x.dir", opts: q },
    { field: "gi", label: "set.x.gi", opts: q },
    { field: "lighting", label: "set.x.lighting", opts: q },
    { field: "local_shadow", label: "set.x.local_shadow", opts: q },
    { field: "reflection", label: "set.x.reflection", opts: q },
    { field: "particle", label: "set.x.particle", opts: q },
    { field: "volumetrics", label: "set.x.volumetrics", opts: q },
    { field: "water", label: "set.x.water", opts: q },
    { field: "mirror", label: "set.x.mirror", opts: q },
    { field: "bvh", label: "set.x.bvh", opts: q },
    { field: "texture_q", label: "set.x.tex", opts: q },
    { field: "hair", label: "set.x.hair", opts: q3 },
    { field: "lod_bias", label: "set.x.lod", opts: [["0", "0"], ["1", "1"]] },
    { field: "hd_count", label: "set.x.hd", opts: [["0", "0"], ["4", "4"], ["8", "8"]] },
    { field: "motion_blur", label: "set.x.mblur", opts: onoff },
    { field: "dof", label: "set.x.dof", opts: onoff },
    { field: "vignette", label: "set.x.vignette", opts: onoff },
    { field: "heat_haze", label: "set.x.heathaze", opts: onoff },
    { field: "dark_edges", label: "set.x.darkedges", opts: onoff },
    { field: "aim_vignette", label: "set.x.aimvig", opts: onoff },
    { field: "first_person", label: "set.x.fpv", opts: [["off", t("opt.off")], ["on", t("opt.on")]] },
    { field: "sharpening", label: "set.x.sharp", opts: [["0", "0"], ["1", "1"], ["2", "2"], ["3", "3"]] },
    { field: "frame_pacing", label: L("Плавный пейсинг кадров", "Smooth frame pacing", "Sanftes Frame-Pacing", "Ritmo de fotogramas suave"), opts: onoff },
    { field: "ray_reconstruction", label: "Ray Reconstruction", opts: onoff },
    { field: "raw_reflections", label: L("Сырые отражения", "Raw reflections", "Rohe Reflexionen", "Reflejos sin filtrar"), opts: onoff },
    { field: "full_reflections", label: L("Полные отражения", "Full-detail reflections", "Volle Reflexionen", "Reflejos completos"), opts: onoff },
    { field: "texture_sharpness", label: L("Чёткость текстур", "Texture sharpness", "Texturschärfe", "Nitidez de texturas"), opts: [["sharp", L("Чётко", "Sharp", "Scharf", "Nítido")], ["soft", L("Мягко", "Soft", "Weich", "Suave")], ["off", L("Выкл", "Off", "Aus", "Apagado")]] },
    { field: "anisotropic_filtering", label: "16x AF", opts: onoff },
    { field: "neural_rendering", label: "Neural Rendering (DLSS 5)", opts: onoff },
    { field: "neural_rendering_preset", label: "NR preset", opts: [["auto", "Auto"], ["A", "A"], ["B", "B"]] },
    { field: "neural_rendering_style", label: "NR style", opts: [["natural", "Natural"], ["standard", "Standard"], ["cinematic", "Cinematic"]] },
    { field: "neural_rendering_scale", label: "NR resolution", opts: [["100%", "100%"], ["75%", "75%"], ["50%", "50%"], ["25%", "25%"]] },
    { field: "neural_rendering_passes", label: "NR passes", opts: [["1x", "1x"], ["2x", "2x"], ["3x", "3x"]] },
    { field: "neural_rendering_strength", label: "NR strength", opts: [["100%", "100%"], ["80%", "80%"], ["60%", "60%"], ["40%", "40%"], ["20%", "20%"]] },
    { field: "neural_rendering_detail", label: "NR detail", opts: [["100%", "100%"], ["75%", "75%"], ["50%", "50%"], ["25%", "25%"], ["0%", "0%"]] },
    { field: "neural_rendering_local_tone", label: "NR local tone", opts: [["0%", "0%"], ["25%", "25%"], ["50%", "50%"], ["75%", "75%"], ["100%", "100%"]] },
    { field: "neural_rendering_skin_detail", label: "NR skin detail", opts: [["auto", "Auto"], ["0%", "0%"], ["25%", "25%"], ["50%", "50%"], ["75%", "75%"], ["100%", "100%"]] },
    { field: "neural_rendering_auto_mask", label: "NR auto mask", opts: onoff },
    { field: "frame_warp", label: "Reflex 2 Frame Warp", opts: onoff },
    { field: "frame_warp_reach", label: "Frame Warp reach", opts: [["1.0", "1.0"], ["1.5", "1.5"], ["1.9", "1.9"], ["2.5", "2.5"], ["3.0", "3.0"], ["4.0", "4.0"]] },
    { field: "texture_streaming_quality", label: "set.x.tex_stream", opts: q },
    { field: "map_msaa", label: "Map MSAA", opts: onoff },
    { field: "vrs_enabled", label: "VRS", opts: onoff },
    { field: "timecycle_quality", label: "Timecycle", opts: q3 },
  ];
  if (runtimeKind === "vodka") {
    defs.unshift(
      { field: "rt", label: "set.x.rt", opts: [["off", t("opt.off")], ["hardware", t("opt.on")]] },
      { field: "vsync", label: "set.x.vsync", opts: [["off", t("opt.off")], ["on", t("opt.on")]] },
    );
  }
  return defs;
}

function folderEntries(): { label: string; path: string }[] {
  return [
    { label: L("Папка игры", "Game folder", "Spielordner", "Carpeta del juego"), path: gameDir || "" },
    { label: L("Папка Pivo Runtime", "Pivo Runtime folder", "Pivo-Runtime-Ordner", "Carpeta de Pivo Runtime"), path: runtime || "" },
  ];
}

function folderRowsHtml(): string {
  const rows = folderEntries().map((e) => {
    const has = !!e.path;
    return `<div class="folder-row ${has ? "" : "miss"}">
      <div class="folder-info">
        <div class="folder-name">${esc(e.label)}</div>
        <div class="folder-path" title="${esc(e.path)}">${esc(has ? e.path : t("folder.missing"))}</div>
      </div>
      <button class="btn small ${has ? "primary" : "ghost"}" data-open-folder="${esc(e.path)}" ${has ? "" : "disabled"}>${esc(t("btn.open_folder"))}</button>
    </div>`;
  }).join("");
  const dataRow = `<div class="folder-row">
      <div class="folder-info">
        <div class="folder-name">${esc(t("folder.data"))}</div>
        <div class="folder-path">ui.json · tweaks.json · logs</div>
      </div>
      <button class="btn small ghost" id="btnOpenDataFolder">${esc(t("btn.open_folder"))}</button>
    </div>`;
  return rows + dataRow;
}

let settingsSection = "game";
function renderSettings(): string {
  const pr = profile;
  const ex = (pr.extra && typeof pr.extra === "object") ? pr.extra : {};
  const fpsOpts: [string, string][] = [["30", "30"], ["40", "40"], ["60", "60"]];
  const upOpts: [string, string][] = [["dlss", "DLSS"], ["fsr", "FSR"], ["off", "Off"]];
  const modeOpts: [string, string][] = [["native", "Native"], ["quality", "Quality"], ["balanced", "Balanced"], ["performance", "Performance"]];
  const fgOpts: [string, string][] = [["off", "Off"], ["2x", "2x"], ["3x", "3x"], ["4x", "4x"]];
  const refOpts: [string, string][] = [["off", "Off"], ["on", "On"], ["boost", "Boost"]];
  const texOpts: [string, string][] = [["full", t("tex.full")], ["1 level down", t("tex.1")], ["2 levels down", t("tex.2")]];
  const curTheme = cfg.theme || "vice";
  const curLang = getLang();
  const vkTabs: [string, string][] = [
    ["game", L("Профиль игры", "Game profile", "Spielprofil", "Perfil de juego")],
    ["quick", L("Быстрые пресеты", "Quick presets", "Schnellprofile", "Ajustes rápidos")],
    ["look", L("Оформление", "Appearance", "Darstellung", "Apariencia")],
    ["folders", L("Папки", "Folders", "Ordner", "Carpetas")],
    ["extra", L("Дополнительно", "Extra settings", "Erweiterte Einstellungen", "Ajustes extra")],
  ];
  const tabsHtml = isVodkaSkin()
    ? vkTabs.map(([id, label]) => `<button type="button" class="settings-tab ${settingsSection === id ? "active" : ""}" data-settings-tab="${id}"><span>${esc(label)}</span></button>`).join("")
    : `<button type="button" class="settings-tab ${settingsSection === "game" ? "active" : ""}" data-settings-tab="game"><span class="settings-tab-ic">${stIcon("game")}</span><span>${esc(L("Профиль игры", "Game profile", "Spielprofil", "Perfil de juego"))}</span></button>
       <button type="button" class="settings-tab ${settingsSection === "quick" ? "active" : ""}" data-settings-tab="quick"><span class="settings-tab-ic">${stIcon("quick")}</span><span>${esc(L("Быстрые пресеты", "Quick presets", "Schnellprofile", "Ajustes rápidos"))}</span></button>
       <button type="button" class="settings-tab ${settingsSection === "look" ? "active" : ""}" data-settings-tab="look"><span class="settings-tab-ic">${stIcon("look")}</span><span>${esc(L("Интерфейс", "Interface", "Oberfläche", "Interfaz"))}</span></button>
       <button type="button" class="settings-tab ${settingsSection === "folders" ? "active" : ""}" data-settings-tab="folders"><span class="settings-tab-ic">${stIcon("folders")}</span><span>${esc(L("Папки", "Folders", "Ordner", "Carpetas"))}</span></button>
       <button type="button" class="settings-tab ${settingsSection === "extra" ? "active" : ""}" data-settings-tab="extra"><span class="settings-tab-ic">${stIcon("extra")}</span><span>${esc(L("Дополнительно", "Extra settings", "Erweiterte Einstellungen", "Ajustes extra"))}</span></button>`;
  const profileNames = Object.keys(savedProfiles).filter((n) => n !== "Default").sort((a, b) => a.localeCompare(b));
  const profileBar = `<div class="pivo-profiles" style="margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--line,#2a2a2a)">
        <label style="display:block;font-weight:600;margin-bottom:6px">${esc(L("Профиль настроек", "Settings profile", "Einstellungsprofil", "Perfil de ajustes"))}</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select id="pivoProfileSel" class="input select" style="max-width:240px" aria-label="${esc(L("Профиль настроек", "Settings profile", "Einstellungsprofil", "Perfil de ajustes"))}">
            <option value="Default"${activeProfileName === "Default" ? " selected" : ""}>${esc(L("Стандартный", "Default", "Standard", "Predeterminado"))}</option>
            ${profileNames.map((n) => `<option value="${esc(n)}"${activeProfileName === n ? " selected" : ""}>${esc(n)}</option>`).join("")}
            <option value="">${esc(L("Новый профиль…", "New profile…", "Neues Profil…", "Nuevo perfil…"))}</option>
          </select>
          <button type="button" class="btn small ghost" id="pivoProfileImport" title="${esc(L("Импортировать профиль из JSON (Pivo или VODKA 0.9.2)", "Import profile from JSON (Pivo or VODKA 0.9.2)", "Profil aus JSON importieren (Pivo oder VODKA 0.9.2)", "Importar perfil desde JSON (Pivo o VODKA 0.9.2)"))}">${esc(L("Импорт", "Import", "Importieren", "Importar"))}</button>
          <button type="button" class="btn small ghost" id="pivoProfileExport" title="${esc(L("Экспортировать профиль в JSON", "Export profile to JSON", "Profil als JSON exportieren", "Exportar perfil a JSON"))}">${esc(L("Экспорт", "Export", "Exportieren", "Exportar"))}</button>
          <button type="button" class="btn small ghost" id="pivoProfileRename" ${activeProfileName === "Default" ? "disabled" : ""}>${esc(L("Переименовать", "Rename", "Umbenennen", "Renombrar"))}</button>
          <button type="button" class="btn small ghost" id="pivoProfileDelete" ${activeProfileName === "Default" ? "disabled" : ""}>${esc(L("Удалить", "Delete", "Löschen", "Eliminar"))}</button>
        </div>
        <form id="pivoProfileNew" style="display:none;gap:8px;margin-top:8px;align-items:center">
          <input class="input" id="pivoProfileName" maxlength="40" autocomplete="off" placeholder="${esc(L("Имя профиля", "Profile name", "Profilname", "Nombre del perfil"))}" />
          <button type="submit" class="btn small primary">OK</button>
          <button type="button" class="btn small ghost" id="pivoProfileCancel">${esc(L("Отмена", "Cancel", "Abbrechen", "Cancelar"))}</button>
        </form>
        <div class="hint" style="margin-top:6px">${esc(L("Настройки сохраняются в выбранный профиль. Профиль экспортируется в JSON и импортируется на другом ПК; поддерживается и формат профилей VODKA 0.9.2.", "Settings save into the selected profile. A profile can be exported to JSON and imported on another PC; the VODKA 0.9.2 profile format is supported too.", "Einstellungen werden im gewählten Profil gespeichert. Ein Profil wird als JSON exportiert und auf einem anderen PC importiert; das VODKA-0.9.2-Profilformat wird ebenfalls unterstützt.", "Los ajustes se guardan en el perfil seleccionado. El perfil se exporta a JSON y se importa en otro PC; también se admite el formato de perfiles de VODKA 0.9.2."))}</div>
      </div>`;
  const gameCard = `<div class="card">
        <div class="card-head"><h3>${esc(t("set.profile"))}</h3></div>
        ${profileBar}
        ${seg("profile", pr.profile, [["s", "Series S"], ["x", "Series X"], ["pro", "PS5 Pro"]])}
        <div class="field"><label>${esc(t("set.fps"))}</label>${seg("fps", pr.fps, fpsOpts)}</div>
        <div class="field"><label>${esc(t("set.budget"))}</label>
          <div class="range-row"><input type="range" id="budgetRange" min="0" max="8000" step="100" value="${esc(Number(pr.budget ?? 0))}" /><span class="range-val" id="budgetVal">${esc(pivoBudgetLabel(pr.budget))}</span></div>
          <div class="hint">${esc(t("set.budget_hint"))}</div>
        </div>
        <div class="field"><label>${esc(t("set.upscaler"))}</label>${seg("upscaler", pr.upscaler, upOpts)}</div>
        <div class="field"><label>${esc(t("set.mode"))}</label>${seg("mode", pr.mode, modeOpts)}</div>
        <div class="field"><label>${esc(t("set.fg"))}</label>${seg("fg", pr.fg, fgOpts)}</div>
        <div class="field"><label>${esc(t("set.reflex"))}</label>${seg("reflex", pr.reflex, refOpts)}</div>
        <div class="field"><label>${esc(t("set.tex"))}</label>${seg("tex", pr.tex, texOpts)}</div>
        <div class="field"><label>${esc(t("set.res"))}</label><input class="input" id="resInput" value="${esc(pr.res)}" placeholder="default" />
          <div class="hint">${esc(L("Разрешение применяется в Pivo (launcher-config).", "Resolution applies in Pivo (launcher-config).", "Die Auflösung wird in Pivo angewendet (Launcher-Konfiguration).", "La resolución se aplica en Pivo (launcher-config)."))}</div>
        </div>
        <div class="hint">${esc(L("Все параметры записываются в файлы настроек Pivo: settings.ini (upscaler, режим, FG, Reflex, текстуры, качество, frame_rate), options.ini и launcher-config.json.", "Every option is written into Pivo settings files: settings.ini (upscaler, mode, FG, Reflex, textures, quality, frame_rate), options.ini and launcher-config.json.", "Alle Optionen werden in die Pivo-Einstellungsdateien geschrieben: settings.ini (Upscaler, Modus, FG, Reflex, Texturen, Qualität, frame_rate), options.ini und launcher-config.json.", "Todas las opciones se escriben en los archivos de configuración de Pivo: settings.ini (upscaler, modo, FG, Reflex, texturas, calidad, frame_rate), options.ini y launcher-config.json."))}</div>
        <div class="row-end"><button class="btn primary glow" id="btnSaveProfile">${esc(t("btn.apply_profile"))}</button></div>
      </div>`;
  const quickDesc: Record<string, string> = {
    max: "60 fps · Auto VRAM · DLSS performance · 4x FG · −2",
    speed: "60 fps · Auto VRAM · DLSS performance · 2x FG · −2",
    balance: "40 fps · Auto VRAM · DLSS quality · 2x FG · −1",
    quality: "60 fps · Auto VRAM · DLSS quality · 2x FG · full",
    custom: L("Вернуть стандартные значения", "Reset to defaults", "Auf Standardwerte zurücksetzen", "Restablecer valores predeterminados"),
  };
  const quickBtn = (key: string) => `<button class="qbtn" data-q="${key}"><b>${esc(presetDisplayLabel(key))}</b><span>${esc(quickDesc[key] || "")}</span></button>`;
  const quickCard = `<div class="card">
          <div class="card-head"><h3>${esc(t("quick.title"))}</h3></div>
          <div class="quick-list">
            ${PRESET_ORDER.map(quickBtn).join("")}
            ${quickBtn("custom")}
          </div>
          <div class="hint" style="margin-top:8px">${esc(L("Не знаете, что выбрать? Нажмите «Автопилот настроек» — лаунчер сам подберёт Performance, Balance или Quality по вашей видеокарте и ОЗУ.", "Not sure what to pick? Press Auto-tune settings — it chooses Performance, Balance or Quality from your GPU and RAM.", "Unsicher, was wählen? Drücke Auto-Tuning — es wählt Performance, Balance oder Quality anhand von GPU und RAM.", "¿No sabes qué elegir? Pulsa Ajuste automático: elige Performance, Balance o Quality según tu GPU y RAM."))}</div>
          <div class="row-btns" style="margin-top:12px">
            <button class="btn primary glow" id="btnAutoTune" title="${esc(L("Подберёт пресет по видеокарте и оперативной памяти", "Picks a preset from your GPU and RAM", "Wählt ein Preset anhand von GPU und RAM", "Elige un preset según tu GPU y RAM"))}">${tbIcon("bolt")} ${esc(L("Автопилот настроек", "Auto-tune settings", "Auto-Tuning", "Ajuste automático"))}</button>
          </div>
          <div class="hint" id="autoTuneHint" style="margin-top:8px">${esc(lastAutoTuneHint || "")}</div>
          <div class="hint" style="margin-top:6px">${esc(t("profile.note"))}</div>
        </div>`;
  const curWall = currentWallpaperId();
  const curPack = currentSoundPack();
  const curVolS = Number(cfg.sound_vol ?? 80);
  const curWallRot = String(cfg.wallpaper_rotate || "off");
  const curSaver = String(cfg.screensaver || "off");
  const lookCard = `<div class="card behavior-card look-card">
          <div class="card-head"><h3>${esc(L("Оформление", "Appearance", "Darstellung", "Apariencia"))}</h3><span class="look-ver">v${esc(version)}</span></div>
          <div class="look-sec">
            <div class="look-sec-head"><b>${esc(L("Цветовая тема", "Color theme", "Farbthema", "Tema de color"))}</b></div>
            <div class="look-themes" id="lookThemes">${LOOK_THEMES.map((th) => {
              const [id, ru, en, de, es, c1, c2, bg] = th;
              return `<button type="button" class="look-theme${curTheme === id ? " on" : ""}" data-theme-val="${id}"><span class="look-theme-prev" style="background:linear-gradient(135deg, ${bg} 0%, ${bg} 50%, ${c1} 50%, ${c1} 76%, ${c2} 76%, ${c2} 100%)"></span><span class="look-theme-name">${esc(L(ru, en, de, es))}</span></button>`;
            }).join("")}</div>
            <div class="look-swatches" id="lookSwatches">${PALETTE_SWATCHES.map((c) => `<button type="button" class="look-swatch${curTheme === "custom" && String(customPalette.accent).toLowerCase() === c.toLowerCase() ? " on" : ""}" data-swatch="${c}" style="background:${c}" title="${c}"></button>`).join("")}</div>
            <div class="palette-row">
              <label class="pal-item"><input type="color" id="palAccent" value="${esc(customPalette.accent)}"/><span>${esc(t("set.pal_acc"))}</span></label>
              <label class="pal-item"><input type="color" id="palAccent2" value="${esc(customPalette.accent2)}"/><span>${esc(t("set.pal_acc2"))}</span></label>
              <label class="pal-item"><input type="color" id="palBg" value="${esc(customPalette.bg)}"/><span>${esc(t("set.pal_bg"))}</span></label>
              <button type="button" class="btn small ghost" id="btnThemeReset">${esc(L("Сбросить к Honey", "Reset to Honey", "Auf Honig zurücksetzen", "Restablecer a Miel"))}</button>
            </div>
          </div>
          <div class="look-sec">
            <div class="look-sec-head"><b>${esc(L("Обои", "Wallpapers", "Hintergrundbilder", "Fondos"))}</b></div>
            <div class="look-walls" id="lookWalls">${WALLPAPERS.map((w) => `<button type="button" class="look-wall${curWall === w[0] ? " on" : ""}" data-wall="${w[0]}" style="background-image:url('/media/walls/${w[0]}.jpg')"><span>${lookL(w)}</span></button>`).join("")}</div>
            <div class="look-line"><span class="look-line-l">${esc(L("Смена обоев", "Wallpaper rotation", "Hintergrundwechsel", "Rotación de fondos"))}</span><div class="seg" id="segWallRot">${WALL_ROTATE_OPTS.map((o) => `<button type="button" data-wallrot-val="${o[0]}" class="${curWallRot === o[0] ? "on" : ""}">${lookL(o)}</button>`).join("")}</div></div>
          </div>
          <div class="look-sec">
            <div class="look-sec-head"><b>${esc(L("Звуки интерфейса", "Interface sounds", "Oberflächen-Sounds", "Sonidos de la interfaz"))}</b></div>
            <div class="look-packs" id="lookPacks">${SOUND_PACKS.map((sp) => `<button type="button" class="look-pack${curPack === sp[0] ? " on" : ""}" data-soundpack="${sp[0]}">${lookL(sp)}</button>`).join("")}</div>
            <div class="look-line"><span class="look-line-l">${esc(L("Громкость звуков", "Sound volume", "Lautstärke", "Volumen de sonidos"))}</span><input type="range" min="0" max="100" id="soundVol" value="${curVolS}"/></div>
            <label class="checkline"><input type="checkbox" id="chkSound" ${cfg.sound ? "checked" : ""}/> <span>${esc(t("set.sound_on"))}</span></label>
          </div>
          <div class="look-sec">
            <div class="look-sec-head"><b>${esc(L("Заставка", "Screensaver", "Bildschirmschoner", "Salvapantallas"))}</b></div>
            <div class="look-line"><span class="look-line-l">${esc(L("Включать через", "Show after", "Anzeigen nach", "Mostrar tras"))}</span><div class="seg" id="segSaver">${SAVER_OPTS.map((o) => `<button type="button" data-saver-val="${o[0]}" class="${curSaver === o[0] ? "on" : ""}">${lookL(o)}</button>`).join("")}</div></div>
          </div>
          <div class="look-sec">
            <div class="look-sec-head"><b>${esc(L("Язык и поведение", "Language & behavior", "Sprache & Verhalten", "Idioma y comportamiento"))}</b></div>
            <div class="field"><div class="lang-grid" id="langGrid">${LANG_ORDER.map((l) => `<button type="button" class="lang-btn ${curLang === l ? "on" : ""}" data-lang-val="${l}"><span class="flag">${flagSvg(l)}</span><span>${esc(LANG_NAMES[l])}</span></button>`).join("")}</div></div>
            <label class="checkline"><input type="checkbox" id="chkVideo" ${cfg.video ? "checked" : ""}/> <span>${esc(t("set.video_on"))}</span></label>
            <label class="checkline"><input type="checkbox" id="chkOvAuto" ${cfg.overlay_autostart ? "checked" : ""}/> <span>${esc(t("set.overlay_auto"))}</span></label>
            <label class="checkline"><input type="checkbox" id="chkPriority" ${cfg.launch_priority ? "checked" : ""}/> <span>${esc(t("set.priority"))}</span></label>
            <label class="checkline"><input type="checkbox" id="chkAutoTrim" ${cfg.auto_trim ? "checked" : ""}/> <span>${esc(L("Освобождать память перед запуском игры", "Free memory before launch", "Speicher vor dem Start freigeben", "Liberar memoria antes del lanzamiento"))}</span></label>
            <label class="checkline"><input type="checkbox" id="chkNotify" ${cfg.notify !== false ? "checked" : ""}/> <span>${esc(t("hint.notify"))}</span></label>
            <label class="checkline"><input type="checkbox" id="chkTelemetry" ${cfg.telemetry !== false ? "checked" : ""}/> <span>${esc(L("Отправлять анонимную статистику (версия, ОС, раннер)", "Send anonymous statistics (version, OS, runner)", "Anonyme Statistik senden (Version, OS, Runner)", "Enviar estadísticas anónimas (versión, SO, runner)"))}</span></label>
            <div class="row-btns" style="justify-content:flex-start;margin-top:12px">
              <button class="btn ${overlayVisible ? "primary" : "ghost"}" id="btnOverlaySettings" data-overlay-btn>${esc(t(overlayVisible ? "ov.hide" : "ov.show"))}</button>
            </div>
            <div class="hint" style="margin-top:8px">${esc(t("set.overlay_hint"))}</div>
          </div>
        </div>`;
  const foldersCard = `<div class="card folders-card">
      <div class="card-head"><h3>${esc(t("set.folders"))}</h3><button class="btn small ghost" id="btnRescanAll">${esc(t("btn.rescan_all"))}</button></div>
      <div class="hint">${esc(t("set.folders_hint"))}</div>
      <div class="folder-grid">${folderRowsHtml()}</div>
    </div>`;
  const extraCard = `<div class="card">
      <div class="card-head"><h3>${esc(t("set.extra"))}</h3><button class="btn small primary" id="btnSaveProfile2">${esc(t("set.extra_save"))}</button></div>
      <div class="hint">${esc(t("set.extra_hint"))}</div>
      <div class="extra-grid">${extraDefs().map((d) => `<div class="field compact"><label>${esc(t(d.label))}</label><select class="input select wide" data-xfield="${d.field}">${d.opts.map(([v, l]) => `<option value="${esc(v)}" ${String(ex[d.field] ?? "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`).join("")}</div>
    </div>`;
  const panel = settingsSection === "quick" ? quickCard : settingsSection === "look" ? lookCard : settingsSection === "folders" ? foldersCard : settingsSection === "extra" ? extraCard : gameCard;
  return `<section class="page settings-page">
    <div class="page-head"><div><h1 class="page-title">${esc(t("nav.settings"))}</h1><div class="page-sub">${esc(t("profile.note"))}</div></div></div>
    <div class="settings-layout">
      <aside class="settings-nav">
        ${tabsHtml}
      </aside>
      <div class="settings-panel">${panel}</div>
    </div>
  </section>`;
}

function syncSegUI() {
  document.querySelectorAll<HTMLElement>(".seg[data-field]").forEach((s) => {
    const f = s.dataset.field || "";
    const v = String((profile as Any)[f] ?? "");
    s.querySelectorAll<HTMLElement>("button").forEach((b) => b.classList.toggle("on", b.dataset.val === v));
  });
}

async function saveProfileFlow(silent = false) {
  try {
    const copy: Any = { ...profile };
    const rangeEl = $("#budgetRange") as HTMLInputElement | null;
    if (rangeEl) {
      const r = parseInt(rangeEl.value || String(profile.budget ?? 0), 10);
      profile.budget = r;
      copy.budget = r;
    }
    const res = await invite("save_profile", { profile: copy });
    if (res && res.ok) {
      await persist({ profile: copy.profile, runtime } as Any);
      if (activeProfileName !== "Default" && savedProfiles[activeProfileName]) {
        savedProfiles[activeProfileName] = snapshotProfile();
        await persistProfilesStore();
      }
      if (!silent) {
        const files: string[] = [];
        if (res.settings) files.push("settings.ini");
        if (res.options) files.push("options.ini");
        if (res.vodka_config) files.push("launcher-config.json");
        toast(t("profile.saved") + (files.length ? ` · ${files.join(", ")}` : ""), "ok");
        playCue("ok");
      }
    } else if (!silent) {
      toast(L("Не удалось сохранить настройки. Проверьте, что папка Pivo Runtime найдена.", "Could not save settings. Make sure the Pivo Runtime folder is found.", "Einstellungen konnten nicht gespeichert werden. Prüfe, ob der Pivo-Runtime-Ordner gefunden wurde.", "No se pudieron guardar los ajustes. Comprueba que se encontró la carpeta de Pivo Runtime."), "warn");
    }
  } catch (e) { toast(String(e), "error"); }
}

function bindSettings() {
  document.querySelectorAll<HTMLElement>("[data-settings-tab]").forEach((b) => {
    b.addEventListener("click", () => {
      settingsSection = b.dataset.settingsTab || "game";
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>(".seg[data-field] button").forEach((b) => {
    b.addEventListener("click", () => {
      const segEl = b.closest(".seg") as HTMLElement;
      const f = segEl.dataset.field || "";
      if (f === "profile") applyConsoleProfile(b.dataset.val || "");
      else profile[f] = b.dataset.val || "";
      syncSegUI();
      playCue("click");
    });
  });
  const range = $("#budgetRange") as HTMLInputElement | null;
  range?.addEventListener("input", () => {
    profile.budget = parseInt(range.value, 10);
    const lab = $("#budgetVal");
    if (lab) lab.textContent = pivoBudgetLabel(profile.budget);
  });
  $("#resInput")?.addEventListener("input", (e: Event) => { profile.res = (e.target as HTMLInputElement).value.trim(); });
  $("#btnSaveProfile")?.addEventListener("click", () => saveProfileFlow(false));
  $("#btnSaveProfile2")?.addEventListener("click", () => saveProfileFlow(false));
  document.querySelectorAll<HTMLElement>("#segTheme button").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ theme: b.dataset.themeVal || "vice" });
      applyTheme();
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>("#segSkin button").forEach((b) => {
    b.addEventListener("click", async () => {
      const val = b.dataset.skinVal || "pivo";
      if (val === (cfg.skin || "pivo")) return;
      await persist({ skin: val });
      applySkin();
      playCue("ok");
      await remount();
    });
  });
  document.querySelectorAll<HTMLElement>(".lang-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const l = b.dataset.langVal as Lang;
      if (!l || l === getLang()) return;
      await persist({ lang: l });
      setLang(l);
      playCue("click");
      await remount();
    });
  });
  const bindChk = (id: string, key: string, after?: (v: boolean) => void) => {
    const el = $(id) as HTMLInputElement | null;
    el?.addEventListener("change", async () => {
      await persist({ [key]: el.checked });
      if (after) after(el.checked);
      playCue("click");
    });
  };
  bindChk("#chkSound", "sound", (v) => { $("#btnSound")?.classList.toggle("off", !v); });
  bindChk("#chkVideo", "video", (v) => { updateVideo(); $("#btnVideo")?.classList.toggle("off", !v); });
  bindChk("#chkOvAuto", "overlay_autostart");
  bindChk("#chkPriority", "launch_priority");
  bindChk("#chkAutoTrim", "auto_trim");
  bindChk("#chkNotify", "notify");
  bindChk("#chkTelemetry", "telemetry", (v) => { if (v) { teleBooted = false; telemetryBoot(); telemetryHeartbeat(); } else { telemetryStop(); } });
  const bindPal = (id: string, key: "accent" | "accent2" | "bg") => {
    const el = $(id) as HTMLInputElement | null;
    el?.addEventListener("input", async () => {
      customPalette[key] = el.value;
      savePalette();
      if (cfg.theme !== "custom") { await persist({ theme: "custom" }); }
      applyTheme();
    });
  };
  bindPal("#palAccent", "accent");
  bindPal("#palAccent2", "accent2");
  bindPal("#palBg", "bg");
  document.querySelectorAll<HTMLElement>("[data-open-folder]").forEach((b) => {
    b.addEventListener("click", () => {
      const p = b.dataset.openFolder || "";
      if (p) { openFolder(p); playCue("click"); }
    });
  });
  $("#btnOpenDataFolder")?.addEventListener("click", async () => { try { await invite("open_data_folder"); } catch { /* ignore */ } });
  $("#btnRescanAll")?.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    const b = $("#btnRescanAll") as HTMLButtonElement | null;
    if (b) { b.disabled = true; b.textContent = t("st.loading"); }
    toast(t("splash.runners"), "info");
    await refreshRunners(true);
    await refreshGameDir();
    busy = false;
    playCue("ok");
    const found = runners.filter((r) => r && r.kind !== "none").length;
    toast(t("notify.runners_found", { l: found ? runners.filter((r) => r && r.kind !== "none").map((r) => portInfo(r).title).join(", ") : "—" }), found ? "ok" : "warn");
    if (gameDir) toast(t("notify.game_found", { p: gameDir }), "ok");
    paint(false);
  });
  $("#btnOverlaySettings")?.addEventListener("click", async () => { await toggleOverlay(); });
  $("#btnAutoTune")?.addEventListener("click", async () => {
    try {
      const info = await invite("system_info");
      const g = info.gpu || {};
      const vram = g.ok ? Number(g.vram_gb || 0) : 0;
      const ram = Number(info.ram_total_gb || 0);
      const sets: Record<string, Any> = {
        speed: presetProfile("speed"),
        balance: presetProfile("balance"),
        quality: presetProfile("quality"),
      };
      let key: "speed" | "balance" | "quality" = "balance";
      if (vram >= 11 && ram >= 30) key = "quality";
      else if (vram >= 7 && ram >= 14) key = "balance";
      else if (vram > 0 || ram > 0) key = "speed";
      else key = "balance";
      Object.assign(profile, sets[key]);
      await saveProfileFlow(true);
      telemetryEvent("autotune", runtimeKind || "none", key);
      const label = presetDisplayLabel(key);
      const hint = `${L("Видеокарта", "GPU", "Grafikkarte", "GPU")}: ${g.ok ? g.name : "—"} · VRAM ${vram ? vram + " GB" : "—"} · RAM ${ram ? ram + " GB" : "—"} → ${label}`;
      lastAutoTuneHint = hint;
      toast(L("Автопилот: применён пресет ", "Auto-tune: preset applied ", "Auto-Tuning: Preset angewendet ", "Ajuste automático: preset aplicado ") + label, "ok");
      playCue("ok");
      paint(false);
      const h = $("#autoTuneHint"); if (h) h.textContent = hint;
    } catch (e) { toast(String(e), "error"); }
  });
  document.querySelectorAll<HTMLSelectElement>("select[data-xfield]").forEach((sel) => {
    sel.addEventListener("change", () => {
      if (!profile.extra || typeof profile.extra !== "object") profile.extra = {};
      profile.extra[sel.dataset.xfield || ""] = sel.value;
      playCue("click");
    });
  });
  const profSel = $("#pivoProfileSel") as HTMLSelectElement | null;
  const profForm = $("#pivoProfileNew") as HTMLFormElement | null;
  const profNameInput = $("#pivoProfileName") as HTMLInputElement | null;
  let profileFormMode: "create" | "rename" = "create";
  const hideProfileForm = () => { if (profForm) profForm.style.display = "none"; };
  const showProfileForm = (mode: "create" | "rename") => {
    if (!profForm || !profNameInput) return;
    profileFormMode = mode;
    profForm.style.display = "flex";
    profNameInput.value = mode === "rename" ? activeProfileName : "";
    profNameInput.focus();
    profNameInput.select();
  };
  profSel?.addEventListener("change", async () => {
    const val = profSel.value;
    if (val === "") {
      if (profSel) profSel.value = activeProfileName;
      showProfileForm("create");
      return;
    }
    if (val === activeProfileName) return;
    if (val !== "Default" && savedProfiles[val]) {
      activeProfileName = val;
      loadProfileSnapshot(savedProfiles[val]);
      await saveProfileFlow(true);
    } else {
      activeProfileName = "Default";
    }
    await persistProfilesStore();
    playCue("ok");
    paint(false);
  });
  $("#pivoProfileRename")?.addEventListener("click", () => { if (activeProfileName !== "Default") showProfileForm("rename"); });
  $("#pivoProfileCancel")?.addEventListener("click", hideProfileForm);
  profForm?.addEventListener("submit", async (e: Event) => {
    e.preventDefault();
    const raw = (profNameInput?.value || "").trim().slice(0, 40);
    if (!raw) { toast(L("Введите имя профиля", "Enter a profile name", "Gib einen Profilnamen ein", "Escribe un nombre de perfil"), "warn"); return; }
    const renaming = profileFormMode === "rename" && activeProfileName !== "Default";
    if (savedProfiles[raw] && !(renaming && raw === activeProfileName)) {
      toast(L("Профиль с таким именем уже есть", "A profile with that name already exists", "Ein Profil mit diesem Namen existiert bereits", "Ya existe un perfil con ese nombre"), "warn");
      return;
    }
    if (renaming) delete savedProfiles[activeProfileName];
    activeProfileName = raw;
    savedProfiles[raw] = snapshotProfile();
    await persistProfilesStore();
    hideProfileForm();
    toast(L("Профиль сохранён: ", "Profile saved: ", "Profil gespeichert: ", "Perfil guardado: ") + raw, "ok");
    playCue("ok");
    paint(false);
  });
  $("#pivoProfileExport")?.addEventListener("click", async () => {
    try {
      const target = await saveDialog({ defaultPath: `${activeProfileName || "Default"}.json`, filters: [{ name: "Pivo profile", extensions: ["json"] }] });
      if (!target || Array.isArray(target)) return;
      const res = await invite<Any>("profile_export", { path: target, name: activeProfileName, profile: snapshotProfile() });
      if (res && res.ok) toast(L("Профиль экспортирован: ", "Profile exported: ", "Profil exportiert: ", "Perfil exportado: ") + res.path, "ok");
      else toast(L("Не удалось экспортировать профиль", "Could not export the profile", "Profil konnte nicht exportiert werden", "No se pudo exportar el perfil"), "error");
      playCue("ok");
    } catch (err) { toast(String(err), "error"); }
  });
  $("#pivoProfileImport")?.addEventListener("click", async () => {
    try {
      const sel = await openDialog({ multiple: false, filters: [{ name: "Pivo profile", extensions: ["json"] }] });
      if (!sel || Array.isArray(sel)) return;
      const res = await invite<Any>("profile_import", { path: sel });
      if (!res || !res.ok) {
        toast(L("Не удалось импортировать профиль: неподходящий файл", "Could not import the profile: unsuitable file", "Profil konnte nicht importiert werden: ungeeignete Datei", "No se pudo importar el perfil: archivo no válido"), "error");
        return;
      }
      let name = String(res.name || "Imported").trim().slice(0, 40) || "Imported";
      let n = 2;
      const base = name;
      while (savedProfiles[name]) { name = `${base} (${n})`; n++; }
      savedProfiles[name] = JSON.parse(JSON.stringify(res.profile));
      activeProfileName = name;
      loadProfileSnapshot(res.profile);
      await saveProfileFlow(true);
      await persistProfilesStore();
      toast(L("Профиль импортирован: ", "Profile imported: ", "Profil importiert: ", "Perfil importado: ") + name, "ok");
      playCue("ok");
      paint(false);
    } catch (err) { toast(String(err), "error"); }
  });
  $("#pivoProfileDelete")?.addEventListener("click", async () => {
    if (activeProfileName === "Default") return;
    const gone = activeProfileName;
    delete savedProfiles[gone];
    activeProfileName = "Default";
    await persistProfilesStore();
    toast(L("Профиль удалён: ", "Profile deleted: ", "Profil gelöscht: ", "Perfil eliminado: ") + gone, "ok");
    playCue("ok");
    paint(false);
  });
  document.querySelectorAll<HTMLElement>(".qbtn").forEach((b) => {
    b.addEventListener("click", async () => {
      const q = b.dataset.q || "";
      if (q === "custom") {
        Object.assign(profile, V8_DEFAULTS);
        profile.extra = {};
      } else if ((PRESET_ORDER as string[]).includes(q)) {
        Object.assign(profile, presetProfile(q as PresetKey));
      } else {
        return;
      }
      await saveProfileFlow(true);
      toast(t("profile.saved") + " · " + presetDisplayLabel(q), "ok");
      playCue("ok");
      paint(false);
    });
  });
  bindLook();
}

// ---------- LOOK (1.9): темы, обои, звуки ----------
function bindLook() {
  document.querySelectorAll<HTMLElement>("#lookThemes [data-theme-val]").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ theme: b.dataset.themeVal || "honey" });
      applyTheme();
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>("#lookSwatches [data-swatch]").forEach((b) => {
    b.addEventListener("click", async () => {
      const c = b.dataset.swatch || "#f2b02a";
      customPalette.accent = c;
      customPalette.accent2 = shadeHex(c, -0.25);
      customPalette.bg = "#0c0e12";
      savePalette();
      await persist({ theme: "custom" });
      applyTheme();
      playCue("click");
      paint(false);
    });
  });
  $("#btnThemeReset")?.addEventListener("click", async () => {
    customPalette = { accent: "#f2b02a", accent2: "#d59218", bg: "#0c0e12" };
    savePalette();
    await persist({ theme: "honey" });
    applyTheme();
    playCue("ok");
    paint(false);
  });
  document.querySelectorAll<HTMLElement>("#lookWalls [data-wall]").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ wallpaper: b.dataset.wall || "honey" });
      applyWallpaper();
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>("#segWallRot button").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ wallpaper_rotate: b.dataset.wallrotVal || "off" });
      startWallpaperRotation();
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>("#segSaver button").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ screensaver: b.dataset.saverVal || "off" });
      lastActivity = Date.now();
      playCue("click");
      paint(false);
    });
  });
  document.querySelectorAll<HTMLElement>("#lookPacks [data-soundpack]").forEach((b) => {
    b.addEventListener("click", async () => {
      await persist({ sound_pack: b.dataset.soundpack || "honey" });
      playCue("ok");
      paint(false);
    });
  });
  const sv = $("#soundVol") as HTMLInputElement | null;
  sv?.addEventListener("input", () => { cfg.sound_vol = parseInt(sv.value || "80", 10); });
  sv?.addEventListener("change", async () => {
    cfg.sound_vol = parseInt(sv.value || "80", 10);
    await persist({ sound_vol: cfg.sound_vol });
    playCue("ok");
  });
}

// ---------- TOOLS ----------
function shaderLine(s: Any): string {
  const name = s.key === "current" ? "Pivo" : s.label;
  if (!s.ok) return `${name} — ${t("sh.nofolder")}`;
  return `${name} — ${t("sh.files", { n: s.files, sz: fmtBytes(s.bytes || 0) })} · ${t("sh.detail", { a: s.shaders, b: s.pipelines })}`;
}

function integrityLabel(it: Any): [string, string] {
  const k = it.k;
  const sub = it.sub;
  const d = it.d || "";
  if (k === "game") return [t("int.game"), sub === "present" ? t("int.present") : t("int.missing")];
  if (k === "runner") return [t("int.runner"), sub === "ok" ? d : t("int.runner_broken")];
  if (k === "bin") {
    if (sub === "no_exe") return [t("int.bin"), t("int.bin_noexe")];
    if (sub === "ok_dlss") return [t("int.bin"), t("int.bin_ok", { n: d })];
    if (sub === "no_dlss") return [t("int.bin"), t("int.bin_nodlss")];
    return [t("int.bin"), t("int.bin_unused")];
  }
  if (k === "junction") return [t("int.junction"), sub === "ok" ? t("int.j_ok") : t("int.j_broken", { d })];
  return [t("int.folder"), sub === "ok" ? d : t("int.f_notset")];
}

function renderTools(): string {
  const diskKeys: Record<string, string> = { logs: "disk.logs", reports: "disk.reports", setups: "disk.setups", backup: "disk.backup", cache: "disk.cache" };
  const clearKey: Record<string, string> = { logs: "disk.clear_logs", reports: "disk.clear_reports", cache: "disk.clear_cache" };
  const disks: Any[] = (diskData && Array.isArray(diskData.drives)) ? diskData.drives : [];
  const drivesHtml = disks.length > 0
    ? disks.map((d: Any) => {
        const used = Number(d.used_gb) || 0;
        const total = Number(d.total_gb) || 0;
        const free = Number(d.free_gb) || 0;
        const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
        return `<div class="drive-row ${d.active ? "active" : ""}">
          <div class="drive-head">
            <span class="drive-letter">${esc(d.drive || "")}${d.active ? ` <em>${esc(t("disk.active"))}</em>` : ""}</span>
            <span class="drive-free">${esc(t("disk.free_full", { f: free, t: total }))}</span>
          </div>
          <div class="drive-bar"><span style="width:${pct.toFixed(1)}%"></span></div>
          <div class="drive-used">${esc(t("disk.used", { u: used }))}</div>
        </div>`;
      }).join("")
    : `<div class="hint">${diskData ? esc(t("disk.free_full", { f: diskData.free_gb ?? 0, t: diskData.total_gb ?? 0 })) : "…"}</div>`;
  const diskHtml = !diskData ? `<div class="hint">…</div>` : `
    <div class="drive-list">${drivesHtml}</div>
    ${(diskData.items || []).map((d: Any) => `<div class="row">
      <span class="row-name">${esc(t(diskKeys[d.key] || d.key))}</span>
      <span class="row-val">${d.files} · ${fmtBytes(d.bytes || 0)}</span>
      ${clearKey[d.key] ? `<button class="btn small" data-clear="${d.key}">${esc(t(clearKey[d.key]))}</button>` : ""}
    </div>`).join("")}`;
  const intHtml = integrity.length === 0 ? `<div class="hint">${esc(t("int.check"))}</div>` : integrity.map((it) => {
    const [name, detail] = integrityLabel(it);
    return `<div class="row ${it.ok ? "ok" : "bad"}"><span class="row-mark">${it.ok ? "✔" : "✖"}</span><span class="row-name">${esc(name)}</span><span class="row-val">${esc(detail)}</span></div>`;
  }).join("");
  const procHtml = procItems.length === 0 ? `<div class="hint">${esc(t("proc.hint"))}</div>` : procItems.map((p: Any) =>
    `<label class="row proc-row"><input type="checkbox" data-pid="${p.pid}" ${procSelected.has(p.pid) ? "checked" : ""}/><span class="row-name">${esc(p.name)}</span><span class="row-val">${p.mb} MB</span><span class="row-pid">#${p.pid}</span></label>`).join("");
  const ovHtml = overlayItems.length === 0 ? `<div class="hint">${esc(t("ov.none"))}</div>` : overlayItems.map((o: Any) => {
    const noteKey = o.id === "discord" ? "ov.discord" : o.id === "nvidia" ? "ov.nvidia" : o.id === "gamebar" ? "ov.gamebar" : o.id === "rtss" ? "ov.rtss" : "ov.obs";
    const hits = (o.hits || []).map((h: Any) => h.name).join(", ");
    const sel = ovSelected.has(o.id);
    return `<label class="row ov-row ${o.running ? "bad" : "ok"} ${sel ? "sel" : ""}">
      <input type="checkbox" data-ov="${esc(o.id)}" ${sel ? "checked" : ""} />
      <span class="row-name">${esc(o.label)}</span>
      <span class="row-val">${o.running ? esc(hits) : "—"} · ${esc(t(noteKey))}</span>
    </label>`;
  }).join("");
  const vaultHtml = vaultFiles.length === 0 ? `<div class="hint">${esc(t("vault.none"))}</div>` : vaultFiles.map((f) => `
    <div class="row"><span class="row-name">${esc(f)}</span><button class="btn small primary" data-vault="${esc(f)}">${esc(t("set_active"))}</button></div>`).join("");
  const crashHtml = crashData ? `
    ${(crashData.errors && crashData.errors.length ? `<div class="err-list">${crashData.errors.map((e: string) => `<div>• ${esc(e)}</div>`).join("")}</div>` : `<div class="row ok"><span class="row-mark">✔</span><span>${esc(t("crash.ok"))}</span></div>`)}
    ${(crashData.hotspots && crashData.hotspots.length ? `<div class="warn-block"><b>${esc(t("crash.hot"))}</b>${crashData.hotspots.map((h: string) => `<div>• ${esc(h)}</div>`).join("")}</div>` : "")}
    ${(crashData.empty_dlls && crashData.empty_dlls.length ? `<div class="warn-block"><b>${esc(t("crash.dlls"))}</b> ${esc(crashData.empty_dlls.join(", "))}</div>` : "")}` : "";
  const crashLogHtml = crashLog.length ? `<pre class="logbox small-box">${esc(crashLog.join("\r\n"))}</pre>` : "";
  return `<section class="page">
    <div class="page-head"><div><h1 class="page-title">${esc(t("tools.title"))}</h1></div></div>
    ${renderDiagCard()}
    <div class="card" id="optCard">
      <div class="card-head"><h3>${esc(L("Оптимизация", "Optimization", "Optimierung", "Optimización"))}</h3><div class="row-btns">
        <button class="btn small primary" id="btnFreeMem">${esc(L("Освободить память", "Free memory", "Speicher freigeben", "Liberar memoria"))}</button>
        <button class="btn small" id="btnBoostPrio">${esc(L("Повысить приоритет", "Boost priority", "Priorität erhöhen", "Subir prioridad"))}</button>
      </div></div>
      <div class="hint">${esc(L("Безопасные действия без перезагрузки: очистка рабочих наборов фоновых приложений, высокий приоритет для игры и Pivo, план питания и сброс DNS.", "Safe no-reboot actions: trim background working sets, boost game and Pivo priority, switch power plan and flush DNS.", "Sichere Aktionen ohne Neustart: Working Sets von Hintergrund-Apps leeren, Spiel- und Pivo-Priorität erhöhen, Energieplan wechseln und DNS leeren.", "Acciones seguras sin reiniciar: liberar memoria de apps en segundo plano, subir prioridad del juego y Pivo, cambiar plan de energía y limpiar DNS."))}</div>
      <div class="opt-steps">
        <div class="opt-step"><span class="opt-num">1</span><div><b>${esc(L("Пресет игры", "Game profile", "Spielprofil", "Perfil de juego"))}</b><p>${esc(L("Задаёт разрешение, FPS, апскейлер и бюджет памяти. Не уверены — нажмите «Автопилот настроек» в разделе «Быстрые пресеты».", "Sets resolution, FPS, upscaler and memory budget. Unsure — press Auto-tune in Quick presets.", "Setzt Auflösung, FPS, Upscaler und Speicherbudget. Unsicher — Auto-Tuning in Schnellprofile drücken.", "Define resolución, FPS, escalador y presupuesto de memoria. Si dudas, pulsa Ajuste automático en Ajustes rápidos."))}</p><div class="row-btns"><button class="btn small" id="optToPresets">${esc(L("Открыть пресеты", "Open presets", "Profile öffnen", "Abrir ajustes"))}</button><button class="btn small" id="optToTweaks">${esc(L("Открыть твики", "Open tweaks", "Tweaks öffnen", "Abrir tweaks"))}</button></div></div></div>
        <div class="opt-step"><span class="opt-num">2</span><div><b>${esc(L("TURBO перед запуском", "TURBO before launch", "TURBO vor dem Start", "TURBO antes de lanzar"))}</b><p>${esc(L("Кнопка TURBO на главной применяет пресет, закрывает лишние фоновые приложения, освобождает память и включает высокий приоритет для игры и Pivo.", "The TURBO button on Home applies the preset, closes extra background apps, frees memory and enables high priority for the game and Pivo.", "TURBO auf Home setzt das Profil, schließt überflüssige Hintergrund-Apps, gibt Speicher frei und aktiviert hohe Priorität für Spiel und Pivo.", "El botón TURBO en Inicio aplica el perfil, cierra apps de fondo innecesarias, libera memoria y activa alta prioridad para el juego y Pivo."))}</p></div></div>
        <div class="opt-step"><span class="opt-num">3</span><div><b>${esc(L("Питание, память и приоритет", "Power, memory and priority", "Energie, Speicher und Priorität", "Energía, memoria y prioridad"))}</b><p>${esc(L("«Высокая производительность» включает план питания, «Освободить память» и «Повысить приоритет» можно нажимать прямо во время игры. Всё откатывается кнопкой «Вернуть исходный план» / «Откатить TURBO-твики».", "High performance switches the power plan; Free memory and Boost priority are safe to use while playing. Undo with Restore original plan / Undo TURBO tweaks.", "Höchstleistung wechselt den Energieplan; Speicher freigeben und Priorität erhöhen sind auch im Spiel sicher. Rückgängig mit Ursprünglichen Plan wiederherstellen / TURBO-Tweaks zurücksetzen.", "Alto rendimiento cambia el plan de energía; Liberar memoria y Subir prioridad se pueden usar mientras juegas. Deshaz con Restaurar plan original / Revertir ajustes TURBO."))}</p></div></div>
        <div class="opt-step"><span class="opt-num">4</span><div><b>${esc(L("Твики", "Tweaks", "Tweaks", "Tweaks"))}</b><p>${esc(L("В разделе «Твики» нажмите «Выбрать рекомендуемые» — это только безопасные игровые настройки, которые можно откатить в один клик.", "In Tweaks press Select recommended — only safe gaming settings that can be rolled back in one click.", "In Tweaks Empfohlene wählen drücken — nur sichere Gaming-Einstellungen, mit einem Klick umkehrbar.", "En Tweaks pulsa Seleccionar recomendados: solo ajustes seguros de juegos, reversibles con un clic."))}</p></div></div>
      </div>
      <div class="row"><span class="row-name">${esc(L("Текущий план питания", "Current power plan", "Aktueller Energieplan", "Plan de energía actual"))}</span><span class="row-val">${esc(powerInfo ? powerModeLabel(powerInfo.mode) : "…")}</span></div>
      <div class="row-btns wrap" style="margin-top:10px">
        <button class="btn small" id="btnPowerHigh">${esc(L("Высокая производительность", "High performance", "Höchstleistung", "Alto rendimiento"))}</button>
        <button class="btn small" id="btnPowerBalanced">${esc(L("Сбалансированный", "Balanced", "Ausbalanciert", "Equilibrado"))}</button>
        <button class="btn small" id="btnPowerRestore">${esc(L("Вернуть исходный план", "Restore original plan", "Ursprünglichen Plan wiederherstellen", "Restaurar plan original"))}</button>
        <button class="btn small" id="btnFlushDns">${esc(L("Сбросить DNS", "Flush DNS", "DNS leeren", "Vaciar DNS"))}</button>
        <button class="btn small danger" id="btnTurboRestore">${esc(L("Откатить TURBO-твики", "Undo TURBO tweaks", "TURBO-Tweaks zurücksetzen", "Revertir ajustes TURBO"))}</button>
      </div>
      ${optLog ? `<pre class="logbox small-box">${esc(optLog)}</pre>` : ""}
    </div>
    <div class="grid-2 tools-grid">
      <div class="card">
        <div class="card-head"><h3>${esc(t("sh.title"))}</h3><div class="row-btns">
          <button class="btn small" id="btnShRescan">${esc(t("sh.rescan"))}</button>
        </div></div>
        <div class="hint">${esc(t("sh.intro"))}</div>
        ${shaderData.map((s) => `<div class="row"><span class="row-name">${esc(shaderLine(s))}</span></div>`).join("")}
        <label class="checkline"><input type="checkbox" id="chkDstorage" checked/> <span>${esc(t("sh.dstorage"))}</span></label>
        ${shaderLog ? `<pre class="logbox small-box" id="shaderLog">${esc(shaderLog)}</pre>` : ""}
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("int.title"))}</h3><div class="row-btns">
          <button class="btn small primary" id="btnIntCheck">${esc(t("int.check"))}</button>
          <button class="btn small" id="btnIntFix">${esc(t("int.fix"))}</button>
        </div></div>
        <div id="intList">${intHtml}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("disk.title"))}</h3><button class="btn small" id="btnDiskRefresh">${esc(t("refresh"))}</button></div>
        ${diskHtml}
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("proc.title"))}</h3><div class="row-btns">
          <button class="btn small" id="btnProcRefresh">${esc(t("proc.refresh"))}</button>
          <button class="btn small danger" id="btnProcClose">${esc(t("proc.close"))}</button>
        </div></div>
        <div class="hint">${esc(t("proc.hint"))}</div>
        <div class="proc-list">${procHtml}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("ov.title"))}</h3><div class="row-btns">
          <button class="btn small" id="btnOvScan">${esc(t("sh.rescan"))}</button>
          <button class="btn small danger" id="btnOvDisable">${esc(t("ov.disable"))}</button>
        </div></div>
        <div class="proc-list">${ovHtml}</div>
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("vault.title"))}</h3><button class="btn small" id="btnVaultOpen">${esc(t("vault.open"))}</button></div>
        ${vaultHtml}
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("crash.title"))}</h3><div class="row-btns">
          <button class="btn small primary" id="btnCrashRun">${esc(t("crash.run"))}</button>
          <button class="btn small" id="btnCrashFix">${esc(t("crash.fix"))}</button>
        </div></div>
        ${crashHtml}${crashLogHtml}
      </div>
      <div class="card">
        <div class="card-head"><h3>${esc(t("report.title"))}</h3></div>
        <div class="hint">${esc(t("report.desc"))}</div>
        <div class="row-btns wrap">
          <button class="btn small primary" id="btnReport">${esc(t("report.make"))}</button>
          <button class="btn small" id="btnWarm" title="${esc(t("warm.hint"))}">${esc(t("warm.btn"))}</button>
          <button class="btn small" id="btnDataFolder">${esc(t("data_folder"))}</button>
        </div>
      </div>
      <div class="card" id="extraCard">
        <div class="card-head"><h3>${esc(L("Дополнительные модули", "Extra modules", "Extra-Module", "Módulos extra"))}</h3><div class="row-btns">
          <button class="btn small" id="btnExtraCheck">${esc(L("Проверить", "Check", "Prüfen", "Comprobar"))}</button>
          <button class="btn small primary" id="btnExtraRunAll">${esc(L("Запустить все", "Run all", "Alle starten", "Ejecutar todo"))}</button>
        </div></div>
        <div class="hint">${esc(L("Модули Pivo: Rust, C++, C#, Go, Python и Lua.", "Pivo modules: Rust, C++, C#, Go, Python and Lua.", "Pivo Module: Rust, C++, C#, Go, Python und Lua.", "Módulos de Pivo: Rust, C++, C#, Go, Python y Lua."))}</div>
        <div id="extraList">${extraHtml()}</div>
        ${extraOutput ? `<pre class="logbox small-box" id="extraOut">${esc(extraOutput)}</pre>` : ""}
      </div>
    </div>
  </section>`;
}

function bindTools() {
  const rerender = () => paint(false);
  bindDiag();
  $("#btnShRescan")?.addEventListener("click", async () => { await loadShaders(); rerender(); });
  const importShaders = async (which: string) => {
    const ds = ($("#chkDstorage") as HTMLInputElement | null)?.checked ?? true;
    shaderLog = t("sh.copying", { src: which === "cnf" ? "CNF-Larp" : "Larp" });
    rerender();
    try {
      const res = await invite("shaders_import", { which, dstorage: ds });
      if (res.ok) {
        shaderLog = t("sh.done") + "\r\n" + (res.log || "");
        toast(t("sh.done"), "ok");
        playCue("ok");
      } else {
        shaderLog = t("sh.error", { e: res.error || res.code || "?" });
        toast(shaderLog, "error");
        playCue("error");
      }
    } catch (e) { shaderLog = t("sh.error", { e: String(e) }); toast(shaderLog, "error"); }
    await loadShaders();
    await rerender();
  };
  void importShaders;

  $("#btnIntCheck")?.addEventListener("click", async () => {
    try { integrity = (await invite("integrity_cmd", { gameDir })).items || []; } catch { integrity = []; }
    rerender();
  });
  $("#btnIntFix")?.addEventListener("click", async () => {
    try {
      const res = await invite("integrity_fix");
      const n = (res.fixed || []).length;
      toast(n ? res.fixed.join("; ") : t("int.j_ok"), n ? "ok" : "info");
      integrity = (await invite("integrity_cmd", { gameDir })).items || [];
      rerender();
    } catch (e) { toast(String(e), "error"); }
  });

  $("#btnDiskRefresh")?.addEventListener("click", async () => { await loadDisk(); rerender(); });
  document.querySelectorAll<HTMLElement>("[data-clear]").forEach((b) => {
    b.addEventListener("click", async () => {
      const what = b.dataset.clear || "";
      if (what === "cache") {
        const ok = await confirmModal(t("confirm.clear_cache"));
        if (!ok) return;
      }
      try {
        const res = await invite("disk_clear", { kind: what });
        toast(t("disk.cleared", { n: res.removed || 0, sz: fmtBytes(res.bytes || 0) }), "ok");
        await loadDisk();
        rerender();
      } catch (e) { toast(String(e), "error"); }
    });
  });

  document.querySelectorAll<HTMLInputElement>("input[data-ov]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.dataset.ov || "";
      if (cb.checked) ovSelected.add(id); else ovSelected.delete(id);
      cb.closest(".ov-row")?.classList.toggle("sel", cb.checked);
    });
  });
  document.querySelectorAll<HTMLInputElement>(".proc-row input[type=checkbox]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const pid = parseInt(cb.dataset.pid || "0", 10);
      if (cb.checked) procSelected.add(pid); else procSelected.delete(pid);
    });
  });
  $("#btnProcRefresh")?.addEventListener("click", async () => { await loadVramProcs(); rerender(); });
  $("#btnProcClose")?.addEventListener("click", async () => {
    const pids = Array.from(procSelected);
    if (pids.length === 0) { toast(t("tw.nothing"), "warn"); return; }
    try {
      const res = await invite("close_pids", { pids });
      toast(t("proc.closed", { n: res.closed || 0, mb: res.freed_mb || 0 }), "ok");
      procSelected.clear();
      await loadVramProcs();
      rerender();
    } catch (e) { toast(String(e), "error"); }
  });

  $("#btnOvScan")?.addEventListener("click", async () => { await loadOverlays(); rerender(); });
  $("#btnOvDisable")?.addEventListener("click", async () => {
    const ids = overlayItems.map((o: Any) => o.id as string).filter((id) => ovSelected.has(id));
    if (ids.length === 0) { toast(t("t.ov_none"), "warn"); return; }
    try {
      const res = await invite<any>("overlays_disable", { ids });
      toast(t("ov.closed", { n: (res.closed || []).length }), "ok");
      playCue("ok");
      ovSelected.clear();
      await loadOverlays();
      rerender();
    } catch (e) { toast(String(e), "error"); }
  });

  $("#btnVaultOpen")?.addEventListener("click", () => openFolder(vaultDir));
  document.querySelectorAll<HTMLElement>("[data-vault]").forEach((b) => {
    b.addEventListener("click", async () => {
      const f = b.dataset.vault || "";
      try {
        const res = await invite("vault_apply", { file: f });
        if (res.ok) { toast(t("vault.done", { f, n: res.applied || 0 }), "ok"); playCue("ok"); }
        else {
          const key = res.error === "no_settings" ? "vault.no_settings" : res.error === "not_found" ? "vault.none" : "";
          toast(key ? t(key) : String(res.error || "error"), "warn");
        }
      } catch (e) { toast(String(e), "error"); }
    });
  });

  $("#btnCrashRun")?.addEventListener("click", async () => {
    try {
      crashData = await invite("crash_diag", { gameDir });
      crashLog = [];
      rerender();
    } catch (e) { toast(String(e), "error"); }
  });
  $("#btnCrashFix")?.addEventListener("click", async () => {
    try {
      const res = await invite("crash_fix");
      crashLog = res.log || [];
      toast(crashLog.join("\n") || t("sh.done"), "ok");
      rerender();
    } catch (e) { toast(String(e), "error"); }
  });
  $("#btnReport")?.addEventListener("click", async () => {
    try {
      const res = await invite("report_cmd", { gameDir });
      if (res.ok) { toast(t("report.done", { p: res.path }), "ok"); playCue("ok"); }
      else toast(String(res.error), "error");
    } catch (e) { toast(String(e), "error"); }
  });
  $("#btnWarm")?.addEventListener("click", async () => {
    try {
      const res = await invite("warm_shaders_cmd", { gameDir });
      if (res.ok) { toast(t("warm.started"), "ok"); playCue("start"); running = true; gameState = "running"; updateStateUI(); }
      else toast(t("t.no_game"), "warn");
    } catch (e) { toast(String(e), "error"); }
  });
  $("#btnDataFolder")?.addEventListener("click", async () => { try { await invite("open_data_folder"); } catch { /* ignore */ } });
  const runOpt = async (job: () => Promise<Any>, describe: (r: Any) => string) => {
    if (busy) return;
    busy = true;
    try {
      const res = await job();
      optLog = describe(res || {});
      toast(optLog, res && res.ok ? "ok" : "warn");
      playCue(res && res.ok ? "ok" : "warn");
      await loadPowerStatus();
    } catch (e) {
      optLog = String(e);
      toast(optLog, "error");
      playCue("error");
    }
    busy = false;
    rerender();
  };
  $("#btnFreeMem")?.addEventListener("click", () => runOpt(() => invite("free_memory_cmd"), (r) =>
    L(`Очищено процессов: ${r.trimmed ?? 0}, освобождено ~${r.freed_mb ?? 0} МБ`, `Trimmed ${r.trimmed ?? 0} processes, freed ~${r.freed_mb ?? 0} MB`, `${r.trimmed ?? 0} Prozesse bereinigt, ~${r.freed_mb ?? 0} MB freigegeben`, `Limpiados ${r.trimmed ?? 0} procesos, liberados ~${r.freed_mb ?? 0} MB`)));
  $("#btnBoostPrio")?.addEventListener("click", () => runOpt(() => invite("boost_priority_cmd"), (r) =>
    (r.count || 0) > 0
      ? L(`Приоритет повышен: ${r.count} процесс(ов)`, `Priority boosted for ${r.count} process(es)`, `Priorität für ${r.count} Prozess(e) erhöht`, `Prioridad aumentada para ${r.count} proceso(s)`)
      : L("Игра или раннер сейчас не запущены", "Game or runner is not running right now", "Spiel oder Runner läuft gerade nicht", "El juego o runner no está en ejecución")));
  $("#btnPowerHigh")?.addEventListener("click", () => runOpt(() => invite("power_plan_set", { mode: "high" }), (r) =>
    r.ok ? L(`План питания: высокая производительность`, `Power plan: high performance`, `Energieplan: Höchstleistung`, `Plan de energía: alto rendimiento`) : L("Не удалось сменить план питания", "Could not switch the power plan", "Energieplan konnte nicht gewechselt werden", "No se pudo cambiar el plan de energía")));
  $("#btnPowerBalanced")?.addEventListener("click", () => runOpt(() => invite("power_plan_set", { mode: "balanced" }), (r) =>
    r.ok ? L(`План питания: сбалансированный`, `Power plan: balanced`, `Energieplan: ausbalanciert`, `Plan de energía: equilibrado`) : L("Не удалось сменить план питания", "Could not switch the power plan", "Energieplan konnte nicht gewechselt werden", "No se pudo cambiar el plan de energía")));
  $("#btnPowerRestore")?.addEventListener("click", () => runOpt(() => invite("power_plan_restore"), (r) =>
    r.ok ? L("Исходный план питания восстановлен", "Original power plan restored", "Ursprünglicher Energieplan wiederhergestellt", "Plan de energía original restaurado")
      : (r.error === "no_backup" ? L("Сохранённого плана питания нет", "No saved power plan backup", "Keine gespeicherte Sicherung vorhanden", "No hay copia guardada del plan") : L("Не удалось восстановить план", "Could not restore the plan", "Plan konnte nicht wiederhergestellt werden", "No se pudo restaurar el plan"))));
  $("#btnFlushDns")?.addEventListener("click", () => runOpt(() => invite("flush_dns_cmd"), (r) =>
    r.ok ? L("Кэш DNS очищен", "DNS cache flushed", "DNS-Cache geleert", "Caché DNS vaciada") : L("Не удалось очистить DNS", "Could not flush DNS", "DNS konnte nicht geleert werden", "No se pudo vaciar el DNS")));
  $("#btnTurboRestore")?.addEventListener("click", () => runOpt(() => invite("turbo_restore_cmd"), (r) =>
    r.ok ? L(`Откат TURBO: восстановлено ${r.restored ?? 0}, ошибок ${r.failed ?? 0}`, `TURBO rollback: restored ${r.restored ?? 0}, failed ${r.failed ?? 0}`, `TURBO-Rollback: ${r.restored ?? 0} wiederhergestellt, ${r.failed ?? 0} Fehler`, `Reversión TURBO: restaurados ${r.restored ?? 0}, errores ${r.failed ?? 0}`)
      : (r.error === "no_backup" ? L("Бэкап TURBO не найден", "No TURBO backup found", "Keine TURBO-Sicherung gefunden", "No se encontró copia de TURBO") : L("Не удалось откатить TURBO", "Could not roll back TURBO", "TURBO konnte nicht zurückgesetzt werden", "No se pudo revertir TURBO"))));
  $("#optToPresets")?.addEventListener("click", () => navigate("settings", "quick"));
  $("#optToTweaks")?.addEventListener("click", () => navigate("tweaks"));
  bindExtraTools();
}

function bindExtraTools() {
  const rerender = () => paint(false);
  const runExtra = async (component: string) => {
    extraOutput = (L("Запуск", "Running", "Starte", "Ejecutando")) + ": " + component + "…";
    rerender();
    try {
      const res = await invite("extra_run", { component });
      extraOutput = JSON.stringify(res, null, 2);
      playCue(res && res.ok ? "ok" : "warn");
    } catch (e) { extraOutput = String(e); playCue("error"); toast(String(e), "error"); }
    rerender();
  };
  $("#btnExtraCheck")?.addEventListener("click", async () => { await loadExtra(); rerender(); });
  $("#btnExtraRunAll")?.addEventListener("click", async () => {
    if (!extraData) await loadExtra();
    const comps: Any[] = (extraData && extraData.components) || [];
    const results: Any[] = [];
    let failed = 0;
    for (const c of comps) {
      if (!c.available) { results.push({ component: c.id, skipped: true, reason: "not available" }); continue; }
      try { results.push(await invite("extra_run", { component: c.id })); }
      catch (e) { failed++; results.push({ component: c.id, ok: false, error: String(e) }); }
    }
    extraOutput = JSON.stringify(results, null, 2);
    playCue(failed ? "warn" : "ok");
    if (failed) toast(L(`${failed} модул(ей) завершились с ошибкой`, `${failed} module(s) failed`, `${failed} Modul(e) mit Fehler`, `${failed} módulo(s) con error`), "warn");
    rerender();
  });
  document.querySelectorAll<HTMLElement>("[data-extra]").forEach((b) => {
    b.addEventListener("click", () => runExtra(b.dataset.extra || ""));
  });
  document.querySelectorAll<HTMLElement>("[data-extra-plugin]").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        const res = await invite("extra_run_plugin", { name: b.dataset.extraPlugin || "" });
        extraOutput = JSON.stringify(res, null, 2);
        playCue("ok");
      } catch (e) { extraOutput = String(e); playCue("error"); toast(String(e), "error"); }
      rerender();
    });
  });
}

// ---------- TWEAKS ----------
function tweakName(tw: Any): string {
  return getLang() === "ru" ? (tw.ru || tw.en || "") : (tw.en || tw.ru || "");
}

function tweakImpact(tw: Any): string {
  const i = String(tw.impact || "none");
  return ["high", "medium", "low"].includes(i) ? i : "none";
}
function isRecommendedTweak(tw: Any): boolean {
  const imp = tweakImpact(tw);
  return (tw.risk || "safe") === "safe" && (imp === "high" || imp === "medium");
}
function impactLabel(imp: string): string {
  if (imp === "high") return L("FPS ↑↑ высокое", "FPS ↑↑ high", "FPS ↑↑ hoch", "FPS ↑↑ alto");
  if (imp === "medium") return L("FPS ↑ среднее", "FPS ↑ medium", "FPS ↑ mittel", "FPS ↑ medio");
  if (imp === "low") return L("FPS ↑ низкое", "FPS ↑ low", "FPS ↑ gering", "FPS ↑ bajo");
  return L("на FPS не влияет", "no FPS effect", "kein FPS-Effekt", "sin efecto en FPS");
}
function recommendedTweaks(): Any[] {
  return tweaks.filter(isRecommendedTweak);
}

function filteredTweaks(): Any[] {
  const q = tweakQuery.trim().toLowerCase();
  return tweaks.filter((tw) => {
    if (tweakRisk !== "all" && tw.risk !== tweakRisk) return false;
    if (tweakGroup !== "all" && (tw.group || "") !== tweakGroup) return false;
    if (tweakFpsOnly && tweakImpact(tw) === "none") return false;
    if (!q) return true;
    const hay = [tw.ru, tw.en, tw.group, groupName(tw.group), tw.path, tw.name].join(" ").toLowerCase();
    return hay.includes(q);
  });
}

function updateTweakStatus() {
  const cnt = $("#twCount");
  if (cnt) {
    const selected = selectedTweaks.size;
    cnt.textContent = t("tw.count", { a: tweaks.length, b: filteredTweaks().length }) +
      " · " + L(`выбрано: ${selected}`, `selected: ${selected}`, `ausgewählt: ${selected}`, `seleccionados: ${selected}`);
  }
  const applyBtn = $("#twApply");
  if (applyBtn) {
    const selected = selectedTweaks.size;
    applyBtn.textContent = selected
      ? L(`Применить выбранные (${selected})`, `Apply selected (${selected})`, `Ausgewählte anwenden (${selected})`, `Aplicar seleccionados (${selected})`)
      : t("tw.apply");
  }
}

function tweaksListHtml(): string {
  const list = filteredTweaks();
  if (list.length === 0) return `<div class="hint">${esc(t("nothing_found"))}</div>`;
  return list.map((tw) => {
    const risk = tw.risk || "safe";
    const reco = isRecommendedTweak(tw);
    const imp = tweakImpact(tw);
    const impBadge = imp === "none" ? "" : `<span class="tw-impact imp-${imp}" title="${esc(impactLabel(imp))}">${esc(imp === "high" ? "FPS ↑↑" : "FPS ↑")}</span>`;
    return `<label class="tw-row risk-${esc(risk)} ${selectedTweaks.has(tw.id) ? "sel" : ""} ${reco ? "reco" : ""}" title="${esc(tw.path + "\\" + tw.name + " = " + tw.value)}">
      <input type="checkbox" data-tw="${esc(tw.id)}" ${selectedTweaks.has(tw.id) ? "checked" : ""}/>
      <span class="tw-name">${reco ? `<span class="tw-star" title="${esc(L("Рекомендуется для FPS", "Recommended for FPS", "Für FPS empfohlen", "Recomendado para FPS"))}">${tbIcon("star")}</span> ` : ""}${esc(tweakName(tw))}</span>
      ${impBadge}
      <span class="tw-group">${esc(groupName(tw.group || ""))}</span>
      <span class="tw-risk">${esc(t("tw.risk." + risk))}</span>
    </label>`;
  }).join("");
}

function renderTweaks(): string {
  const list = filteredTweaks();
  const reco = recommendedTweaks();
  const riskOpts: [string, string][] = [["all", t("tw.risk.all")], ["safe", t("tw.risk.safe")], ["warn", t("tw.risk.warn")], ["danger", t("tw.risk.danger")]];
  const groups = Array.from(new Set(tweaks.map((tw) => tw.group || "").filter(Boolean))).sort((a, b) => groupName(a).localeCompare(groupName(b)));
  const groupOpts: [string, string][] = [["all", L("Все категории", "All categories", "Alle Kategorien", "Todas las categorías")], ...groups.map((g) => [g, groupName(g)] as [string, string])];
  const setupsHtml = setups.length === 0 ? `<div class="hint">${esc(t("tw.setup_none"))}</div>` : setups.map((s: Any) => {
    const name = typeof s === "string" ? s : s.file || s.name;
    return `<div class="row"><span class="row-name">${esc(name)}</span>
      <span class="row-btns"><button class="btn small primary" data-setup-apply="${esc(name)}">${esc(t("tw.setup_apply"))}</button>
      <button class="btn small" data-setup-del="${esc(name)}">${esc(t("tw.setup_del"))}</button></span></div>`;
  }).join("");
  return `<section class="page">
    <div class="page-head"><div><h1 class="page-title">${esc(t("tw.title"))}</h1></div></div>
    <div class="card tw-guide">
      <div class="card-head"><h3>${esc(L("Как оптимизировать игру: 3 шага", "How to optimize your game: 3 steps", "So optimierst du dein Spiel: 3 Schritte", "Cómo optimizar tu juego: 3 pasos"))}</h3>
        <div class="row-btns">
          <button class="btn small primary" id="twReco">${tbIcon("star")} ${esc(L(`Выбрать рекомендуемые (${reco.length})`, `Select recommended (${reco.length})`, `Empfohlene wählen (${reco.length})`, `Seleccionar recomendados (${reco.length})`))}</button>
          <button class="btn small" id="twClear">${esc(L("Снять выделение", "Clear selection", "Auswahl aufheben", "Limpiar selección"))}</button>
          <button class="btn small" id="twToTools">${esc(L("Гид по оптимизации", "Optimization guide", "Optimierungsleitfaden", "Guía de optimización"))}</button>
        </div>
      </div>
      <div class="opt-steps">
        <div class="opt-step"><span class="opt-num">1</span><div><b>${esc(L("Выберите пресет настроек", "Pick a game profile", "Spielprofil wählen", "Elige un perfil de juego"))}</b><p>${esc(L("Не знаете, что выбрать? Откройте быстрые пресеты и нажмите «Автопилот настроек» — лаунчер сам подберёт Speed, Balance или Quality по видеокарте и ОЗУ.", "Not sure what to choose? Open Quick presets and press Auto-tune — it picks Speed, Balance or Quality from your GPU and RAM.", "Unsicher? Öffne Schnellprofile und drücke Auto-Tuning — es wählt Speed, Balance oder Quality anhand von GPU und RAM.", "¿No sabes qué elegir? Abre Ajustes rápidos y pulsa Ajuste automático: elige Speed, Balance o Quality según tu GPU y RAM."))}</p><button class="btn small" id="twToPresets">${esc(L("Открыть пресеты", "Open presets", "Profile öffnen", "Abrir ajustes"))}</button></div></div>
        <div class="opt-step"><span class="opt-num">2</span><div><b>${esc(L("Примените безопасные игровые твики", "Apply safe gaming tweaks", "Sichere Gaming-Tweaks anwenden", "Aplica tweaks seguros para juegos"))}</b><p>${esc(L("Кнопка «Выбрать рекомендуемые» отмечает только безопасные твики с реальным влиянием на FPS (метка FPS ↑): Game DVR выключен, Game Mode включён, приоритет GPU и планирование игр повышены. Затем нажмите «Применить выбранные» — при необходимости всё откатывается кнопкой «Откатить».", "Select recommended picks only safe tweaks with real FPS impact (FPS ↑ badge): Game DVR off, Game Mode on, higher GPU priority and game scheduling. Then press Apply selected — Roll back restores everything if needed.", "Empfohlene wählen markiert nur sichere Tweaks mit echtem FPS-Effekt (FPS ↑-Marke): Game DVR aus, Game Mode an, höhere GPU-Priorität und Spielplanung. Danach Ausgewählte anwenden — Zurückrollen stellt alles wieder her.", "Seleccionar recomendados marca solo tweaks seguros con efecto real en FPS (marca FPS ↑): Game DVR apagado, Game Mode activado y mayor prioridad GPU y planificación de juegos. Después pulsa Aplicar seleccionados; Revertir restaura todo."))}</p></div></div>
        <div class="opt-step"><span class="opt-num">3</span><div><b>${esc(L("Запустите игру и проверьте результат", "Launch the game and check the result", "Spiel starten und Ergebnis prüfen", "Inicia el juego y comprueba el resultado"))}</b><p>${esc(L("На главной нажмите ▶ или TURBO. TURBO применяет пресет, закрывает фоновые приложения, очищает память и поднимает приоритет игры. Если FPS всё ещё низкий — снизьте качество текстур или апскейлер.", "On Home press ▶ or TURBO. TURBO applies the preset, closes background apps, trims memory and boosts game priority. If FPS is still low — lower texture quality or the upscaler.", "Auf Home ▶ oder TURBO drücken. TURBO setzt das Profil, schließt Hintergrund-Apps, leert den Speicher und erhöht die Spielpriorität. Bei niedrigem FPS Texturen oder Upscaler senken.", "En Inicio pulsa ▶ o TURBO. TURBO aplica el perfil, cierra apps de fondo, libera memoria y sube la prioridad del juego. Si los FPS siguen bajos, baja texturas o el escalador."))}</p></div></div>
      </div>
      <div class="tw-legend">
        <span><i class="lg-safe"></i>${esc(L("безопасно — можно откатить", "safe — reversible", "sicher — umkehrbar", "seguro — reversible"))}</span>
        <span><i class="lg-warn"></i>${esc(L("с осторожностью — меняет поведение системы", "caution — changes system behavior", "vorsichtig — ändert Systemverhalten", "con cuidado — cambia el comportamiento"))}</span>
        <span><i class="lg-danger"></i>${esc(L("опасно — отключает функции Windows, не включайте без необходимости", "dangerous — disables Windows features, avoid unless needed", "gefährlich — deaktiviert Windows-Funktionen, nur wenn nötig", "peligroso — desactiva funciones de Windows, evítalo salvo necesidad"))}</span>
      </div>
      <div class="tw-legend">
        <span><span class="tw-impact imp-high">FPS ↑↑</span>${esc(L("реально влияет на FPS (высокое)", "real FPS impact (high)", "echter FPS-Effekt (hoch)", "impacto real en FPS (alto)"))}</span>
        <span><span class="tw-impact imp-medium">FPS ↑</span>${esc(L("влияет на FPS (среднее)", "affects FPS (medium)", "beeinflusst FPS (mittel)", "afecta a los FPS (medio)"))}</span>
        <span><span class="tw-impact imp-low">FPS ↑</span>${esc(L("небольшой эффект", "minor effect", "geringer Effekt", "efecto menor"))}</span>
        <span>${esc(L("без метки — приватность, интерфейс и сеть, на FPS не влияют", "no badge — privacy, UI and network, no FPS effect", "ohne Markierung — Datenschutz, UI und Netzwerk, kein FPS-Effekt", "sin etiqueta — privacidad, interfaz y red, sin efecto en FPS"))}</span>
      </div>
    </div>
    <div class="card">
      <div class="tw-toolbar">
        <input class="input grow" id="twSearch" placeholder="${esc(t("tw.search"))}" value="${esc(tweakQuery)}"/>
        <select class="input select" id="twRisk" title="${esc(L("Фильтр по риску", "Risk filter", "Risikofilter", "Filtro de riesgo"))}">${riskOpts.map(([v, l]) => `<option value="${v}" ${tweakRisk === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <select class="input select" id="twGroup" title="${esc(L("Категория", "Category", "Kategorie", "Categoría"))}">${groupOpts.map(([v, l]) => `<option value="${esc(v)}" ${tweakGroup === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <label class="checkline tw-fps-only"><input type="checkbox" id="twFpsOnly" ${tweakFpsOnly ? "checked" : ""}/> <span>${esc(L("Только влияющие на FPS", "FPS-affecting only", "Nur FPS-relevante", "Solo los que afectan a FPS"))}</span></label>
        <button class="btn primary" id="twApply">${esc(t("tw.apply"))}</button>
        <button class="btn ghost" id="twRollback">${esc(t("tw.rollback"))}</button>
        <span class="hint" id="twCount">${esc(t("tw.count", { a: tweaks.length, b: list.length }))}</span>
      </div>
      <div class="tw-list" id="twList">${tweaksListHtml()}</div>
    </div>
    <div class="card">
      <div class="card-head"><h3>${esc(t("tw.setups"))}</h3></div>
      <div class="tw-toolbar">
        <input class="input" id="setupName" placeholder="${esc(t("tw.setup_name"))}"/>
        <button class="btn primary" id="setupSave">${esc(t("tw.setup_save"))}</button>
      </div>
      <div id="setupList">${setupsHtml}</div>
    </div>
  </section>`;
}

function bindTweakList() {
  const listEl = $("#twList");
  if (!listEl) return;
  listEl.querySelectorAll<HTMLInputElement>("input[data-tw]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.dataset.tw || "";
      if (cb.checked) selectedTweaks.add(id); else selectedTweaks.delete(id);
      const row = cb.closest(".tw-row");
      row?.classList.toggle("sel", cb.checked);
      updateTweakStatus();
    });
  });
  updateTweakStatus();
}

async function applySelectedTweaks(silent = false): Promise<boolean> {
  const ids = Array.from(selectedTweaks);
  if (ids.length === 0) { toast(t("tw.nothing"), "warn"); return false; }
  const danger = ids.filter((id) => tweakMap.get(id)?.risk === "danger").length;
  const warn = ids.filter((id) => tweakMap.get(id)?.risk === "warn").length;
  if (danger > 0) {
    const ok = await confirmModal(t("tw.danger_confirm", { n: danger }));
    if (!ok) return false;
  } else if (warn > 0) {
    const ok = await confirmModal(L(
      `Выбрано ${warn} твик(ов) с пометкой «с осторожностью»: они меняют поведение системы. Продолжить? Всё можно откатить кнопкой «Откатить».`,
      `${warn} selected tweak(s) are marked "caution": they change system behavior. Continue? Everything can be restored with Roll back.`,
      `${warn} ausgewählte Tweaks sind mit „Vorsicht" markiert und ändern das Systemverhalten. Fortfahren? Alles lässt sich mit Zurückrollen wiederherstellen.`,
      `${warn} tweak(s) seleccionados están marcados como "con cuidado" y cambian el comportamiento del sistema. ¿Continuar? Todo se puede revertir con Revertir.`));
    if (!ok) return false;
  }
  try {
    const res = await invite("apply_tweaks", { ids });
    if (!silent) toast(t("tw.applied", { ok: res.ok, fail: res.fail }), res.fail ? "warn" : "ok");
    playCue(res.fail ? "warn" : "ok");
    return true;
  } catch (e) { toast(String(e), "error"); return false; }
}

function bindSetups() {
  $("#setupList")?.querySelectorAll<HTMLElement>("[data-setup-apply]").forEach((b) => {
    b.addEventListener("click", async () => {
      const file = b.dataset.setupApply || "";
      try {
        const res = await invite("setup_apply", { file });
        if (!res.ok) { toast(t("nothing_found"), "warn"); return; }
        const ids: string[] = Array.isArray(res.tweaks) ? res.tweaks : [];
        selectedTweaks = new Set(ids);
        if (res.game && runtime) {
          profile = { ...profile, ...res.game, profile: profile.profile };
          try { await invite("save_profile", { profile }); } catch { /* ignore */ }
        }
        await applySelectedTweaks(false);
        paint(false);
      } catch (e) { toast(String(e), "error"); }
    });
  });
  $("#setupList")?.querySelectorAll<HTMLElement>("[data-setup-del]").forEach((b) => {
    b.addEventListener("click", async () => {
      const file = b.dataset.setupDel || "";
      const ok = await confirmModal(t("tw.setup_confirm", { n: file }));
      if (!ok) return;
      try { await invite("setup_delete", { file }); await loadSetups(); paint(false); } catch { /* ignore */ }
    });
  });
}

function bindTweaks() {
  bindTweakList();
  $("#twSearch")?.addEventListener("input", (e: Event) => {
    tweakQuery = (e.target as HTMLInputElement).value;
    const l = $("#twList");
    if (l) l.innerHTML = tweaksListHtml();
    bindTweakList();
  });
  $("#twRisk")?.addEventListener("change", (e: Event) => {
    tweakRisk = (e.target as HTMLSelectElement).value;
    const l = $("#twList");
    if (l) l.innerHTML = tweaksListHtml();
    bindTweakList();
  });
  $("#twGroup")?.addEventListener("change", (e: Event) => {
    tweakGroup = (e.target as HTMLSelectElement).value;
    const l = $("#twList");
    if (l) l.innerHTML = tweaksListHtml();
    bindTweakList();
  });
  $("#twFpsOnly")?.addEventListener("change", (e: Event) => {
    tweakFpsOnly = (e.target as HTMLInputElement).checked;
    const l = $("#twList");
    if (l) l.innerHTML = tweaksListHtml();
    bindTweakList();
  });
  $("#twReco")?.addEventListener("click", () => {
    const rec = recommendedTweaks();
    rec.forEach((tw) => selectedTweaks.add(tw.id));
    paint(false);
    toast(L(`Отмечено рекомендуемых: ${rec.length}. Нажмите «Применить выбранные».`, `Selected recommended: ${rec.length}. Now press Apply selected.`, `Empfohlene markiert: ${rec.length}. Jetzt Ausgewählte anwenden drücken.`, `Recomendados marcados: ${rec.length}. Pulsa Aplicar seleccionados.`), "ok");
  });
  $("#twClear")?.addEventListener("click", () => { selectedTweaks.clear(); paint(false); });
  $("#twToPresets")?.addEventListener("click", () => navigate("settings", "quick"));
  $("#twToTools")?.addEventListener("click", () => navigate("tools"));
  $("#twApply")?.addEventListener("click", async () => { await applySelectedTweaks(false); });
  $("#twRollback")?.addEventListener("click", async () => {
    try {
      const res = await invite("rollback_tweaks");
      if (res.ok) { toast(t("tw.restored", { n: res.restored || 0 }), "ok"); playCue("ok"); }
      else toast(t("tw.no_backup"), "warn");
    } catch (e) { toast(String(e), "error"); }
  });
  $("#setupSave")?.addEventListener("click", async () => {
    const nameEl = $("#setupName") as HTMLInputElement | null;
    const name = (nameEl?.value || "").trim() || ("setup-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ""));
    try {
      const res = await invite("setup_save", { name, ids: Array.from(selectedTweaks), game: { ...profile } });
      if (res.ok) {
        toast(t("tw.setup_saved", { n: name }), "ok");
        if (nameEl) nameEl.value = "";
        await loadSetups();
        paint(false);
      }
    } catch (e) { toast(String(e), "error"); }
  });
  bindSetups();
}

// ---------- TELEMETRY (продуктовая статистика) ----------
function teleNum(n: any): string { const v = Number(n || 0); try { return v.toLocaleString(getLang()); } catch { return String(v); } }

function teleBar(rows: { k: string; n: number }[]): string {
  if (!rows || !rows.length) return `<div class="hint">${esc(L("Пока нет данных — появятся по мере запусков.", "No data yet — it appears as users run the launcher.", "Noch keine Daten — sie erscheinen mit den Starts.", "Aún no hay datos — aparecen con los inicios."))}</div>`;
  const top = rows.slice(0, 8);
  const max = Math.max(1, ...top.map((r) => r.n));
  return top.map((r) => `<div class="tele-bar"><span class="tele-k">${esc(String(r.k).split("|")[0])}</span><span class="tele-track"><i style="width:${Math.max(3, Math.round((r.n / max) * 100))}%"></i></span><b>${esc(teleNum(r.n))}</b></div>`).join("");
}

function renderTelemetryCard(): string {
  onlineNow = uchatOnlineCount();
  if (teleLoading && !teleSummary) return `<div class="card tele-card"><div class="hint">${esc(t("st.loading"))}</div></div>`;
  if (!teleSummary || !teleSummary.ok) {
    return `<div class="card tele-card"><div class="card-head"><h3>${esc(L("Продуктовая статистика", "Product telemetry", "Produkt-Telemetrie", "Telemetría de producto"))}</h3></div>
      <div class="warn-block">${esc(teleError || L("Сводка временно недоступна.", "Summary is temporarily unavailable.", "Zusammenfassung vorübergehend nicht verfügbar.", "Resumen no disponible temporalmente."))}</div></div>`;
  }
  const T = teleSummary;
  const kpi = (label: string, val: any, sub = "") => `<div class="tele-kpi"><div class="tele-kpi-v">${esc(teleNum(val))}</div><div class="tele-kpi-k">${esc(label)}</div>${sub ? `<div class="tele-kpi-s">${esc(sub)}</div>` : ""}</div>`;
  const kpis = [
    kpi(L("Уникальных устройств", "Unique devices", "Geräte insgesamt", "Dispositivos únicos"), T.total_unique, L("за всё время", "all time", "gesamt", "histórico")),
    kpi("DAU", T.dau, L("активных сегодня", "active today", "heute aktiv", "activos hoy")),
    kpi("WAU", T.wau, L("за 7 дней", "last 7 days", "7 Tage", "7 días")),
    kpi("MAU", T.mau, L("за 30 дней", "last 30 days", "30 Tage", "30 días")),
    kpi(L("Установок", "Installs", "Installationen", "Instalaciones"), T.total_installs, L("устройств с установкой", "devices installed", "Geräte", "dispositivos")),
    kpi(L("Запусков лаунчера", "Launcher opens", "Starts des Launchers", "Aperturas"), T.opens, L("за период", "in period", "im Zeitraum", "en el período")),
    kpi(L("Пик онлайн/час", "Peak online/hour", "Spitzen online/Std.", "Pico en línea/h"), T.peak_hour, L("по heartbeat", "by heartbeat", "per Heartbeat", "por heartbeat")),
    kpi(L("Онлайн сейчас", "Online now", "Jetzt online", "En línea ahora"), onlineNow, L("присутствие в чате", "chat presence", "Chat-Präsenz", "presencia en chat")),
  ].join("");
  const days: Any[] = T.per_day || [];
  const maxD = Math.max(1, ...days.map((d) => Number(d.users || 0)));
  const dayBars = days.map((d, i) => {
    const showLabel = days.length <= 14 || i % 5 === 0 || i === days.length - 1;
    return `<div class="tele-day" title="${esc(d.date)} · ${esc(teleNum(d.users))} · ${esc(teleNum(d.opens))}">
      <div class="tele-day-bar" style="height:${Math.max(4, Math.round((Number(d.users || 0) / maxD) * 100))}%"></div>
      <span>${showLabel ? esc(String(d.date || "").slice(8, 10)) : ""}</span></div>`;
  }).join("");
  const series: Any[] = (T.online_series || []).slice(-24);
  const maxS = Math.max(1, ...series.map((x) => Number(x.n || 0)));
  const spark = series.length > 0
    ? `<svg class="tele-spark" viewBox="0 0 240 48" preserveAspectRatio="none">${(() => {
        const n = series.length;
        const y1 = 46 - (Number(series[0].n || 0) / maxS) * 42;
        const pts = n === 1
          ? `0,${y1} 240,${y1}`
          : series.map((x, i) => `${(i / (n - 1)) * 240},${46 - (Number(x.n || 0) / maxS) * 42}`).join(" ");
        return `<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" /><polygon points="0,48 ${pts} 240,48" fill="currentColor" opacity="0.12" />`;
      })()}</svg>`
    : `<div class="hint">${esc(L("График появится после первого heartbeat.", "The chart appears after the first heartbeat.", "Das Diagramm erscheint nach dem ersten Heartbeat.", "El gráfico aparece tras el primer heartbeat."))}</div>`;
  return `<div class="card tele-card">
    <div class="card-head"><h3>${esc(L("Продуктовая статистика", "Product telemetry", "Produkt-Telemetrie", "Telemetría de producto"))}</h3>
      <span class="tele-chip">${esc(L("анонимно", "anonymous", "anonym", "anónimo"))}</span></div>
    <div class="tele-kpis">${kpis}</div>
    <div class="tele-grid">
      <div class="tele-panel"><div class="tele-title">${esc(L("Активные устройства по дням", "Active devices per day", "Aktive Geräte pro Tag", "Dispositivos activos por día"))}</div><div class="tele-days">${dayBars || `<div class="hint">—</div>`}</div></div>
      <div class="tele-panel"><div class="tele-title">${esc(L("Heartbeat по часам (последние 24 ч)", "Hourly heartbeats (last 24 h)", "Heartbeats pro Stunde (24 h)", "Heartbeats por hora (24 h)"))}</div>${spark}
        <div class="tele-broker">${esc("MQTT")}: <b class="${T.broker && T.broker.connected ? "ok" : "bad"}">${T.broker && T.broker.connected ? L("подключён", "connected", "verbunden", "conectado") : L("офлайн", "offline", "offline", "sin conexión")}</b> · ${esc(L("отправлено", "sent", "gesendet", "enviados"))}: ${esc(teleNum(T.broker && T.broker.sent))}</div></div>
      <div class="tele-panel"><div class="tele-title">${esc(L("Версии", "Versions", "Versionen", "Versiones"))}</div>${teleBar(T.versions || [])}</div>
      <div class="tele-panel"><div class="tele-title">${esc(L("Платформы", "Platforms", "Plattformen", "Plataformas"))}</div>${teleBar(T.platforms || [])}</div>
      <div class="tele-panel"><div class="tele-title">${esc(L("События", "Events", "Ereignisse", "Eventos"))}</div>${teleBar((T.events || []).slice(0, 12))}</div>
      <div class="tele-panel"><div class="tele-title">${esc(L("Раннеры (запуски)", "Runners (launches)", "Runner (Starts)", "Runners (inicios)"))}</div>${teleBar(T.runners || [])}</div>
    </div>
    <div class="hint">${esc(L("Собирается только случайный equipment-tag и агрегаты (версия, ОС, раннер, события). Отправку можно выключить в Настройках → Телеметрия.", "Only a random equipment tag and aggregates are collected (version, OS, runner, events). You can disable sending in Settings → Telemetry.", "Erfasst werden nur ein zufälliges Geräte-Tag und Aggregate (Version, OS, Runner, Ereignisse). Abschalten unter Einstellungen → Telemetrie.", "Solo se recogen un tag aleatorio del equipo y agregados (versión, SO, runner, eventos). Se puede desactivar en Ajustes → Telemetría."))}</div>
  </div>`;
}

// ---------- STATS ----------
function renderStats(): string {
  let body = "";
  if (statsLoading || !statsData) {
    body = `<div class="hint">${esc(t("st.loading"))}</div>`;
  } else if (!statsData.ok) {
    body = `<div class="warn-block">${esc(t("st.error", { c: statsData.code || statsData.error || "?" }))}</div>`;
  } else {
    const rows = (statsData.rows || []).map((r: Any) => {
      const when = r.when ? String(r.when).replace("T", " ").slice(0, 16) : "";
      const assets = (r.assets || []).map((a: Any) => `<div class="stat-asset">└ ${esc(a.name)} · ${a.mb} MB · ${a.count}</div>`).join("");
      return `<div class="stat-row"><div class="stat-head"><span class="stat-tag">${esc(r.tag)}</span><span class="stat-count">${r.count} ${esc(t("st.downloads"))}</span><span class="stat-when">${esc(when)}</span></div>${assets}</div>`;
    }).join("");
    body = `<div class="stat-total">${esc(t("st.total", { n: statsData.total || 0 }))}</div>
      <div class="hint">${esc(t("st.repo", { s: statsData.stars, f: statsData.forks, i: statsData.issues }))}</div>
      <div class="stats-list">${rows}</div>`;
  }
  const uniq = uniqueLoading ? "…" : (uniqueUsers && uniqueUsers.ok ? String(uniqueUsers.count) : (teleSummary && teleSummary.ok ? teleNum(teleSummary.total_unique) : "—"));
  body = `<div class="stat-total stat-users">${esc(t("st.unique", { n: uniq }))}</div><div class="hint">${esc(t("st.unique_hint"))}</div>` + body;
  return `<section class="page">
    <div class="page-head"><div><h1 class="page-title">${esc(t("st.title"))}</h1><div class="page-sub">${esc(t("st.hint"))}</div></div>
      <div class="head-actions"><button class="btn primary" id="btnStatsRefresh">${esc(t("st.refresh"))}</button></div></div>
    ${renderTelemetryCard()}
    <div class="card">${body}
      <div class="hint">${esc(t("st.local", { l: cfg.launches || 0, s: cfg.sessions || 0 }))}</div>
    </div>
  </section>`;
}

async function loadTelemetry(force = false) {
  if (cfg.telemetry === false) { teleSummary = { ok: false }; teleError = L("Телеметрия выключена в настройках.", "Telemetry is disabled in settings.", "Telemetrie ist deaktiviert.", "La telemetría está desactivada."); return; }
  teleLoading = true;
  try {
    teleSummary = await invite("telemetry_summary", { days: 30, force });
    teleError = "";
  } catch (e) {
    teleError = String(e);
    if (!teleSummary || !teleSummary.ok) teleSummary = { ok: false };
  }
  teleLoading = false;
}

function bindStats() {
  $("#btnStatsRefresh")?.addEventListener("click", async () => {
    paint(false);
    await Promise.all([loadStats(), loadTelemetry(true)]);
    paint(false);
  });
}

// ---------- ТЕЛЕМЕТРИЯ: отправка ----------
let teleBooted = false;
let teleHeartbeatTimer: any = null;
async function telemetrySend(cmd: string, args: Any): Promise<Any> {
  if (!cfg || cfg.telemetry === false) return {};
  try { return await invite(cmd, args); } catch { return {}; }
}
async function telemetryBoot() {
  if (teleBooted) return;
  teleBooted = true;
  if (cfg.telemetry === false) return;
  const tag = deviceId();
  const first = (() => { try { const f = localStorage.getItem("pivo.tele.installed") === "1"; if (!f) localStorage.setItem("pivo.tele.installed", "1"); return !f; } catch { return false; } })();
  const r = await telemetrySend("telemetry_register", { tag, appVersion: version, os: platformOs(), arch: "x64", first });
  if (r && r.ok) {
    try { localStorage.setItem("pivo.tele.installed", "1"); } catch { /* ignore */ }
    uniqueUsers = { ok: true, count: Number(r.total || 0) };
  }
  if (teleHeartbeatTimer) clearInterval(teleHeartbeatTimer);
  teleHeartbeatTimer = setInterval(() => { if (!document.hidden && cfg.telemetry !== false) telemetryHeartbeat(); }, 10 * 60 * 1000);
}
function telemetryHeartbeat() {
  if (!cfg || cfg.telemetry === false) return;
  telemetrySend("telemetry_heartbeat", { tag: deviceId(), appVersion: version, os: "", arch: "x64" });
}
function telemetryStop() { if (teleHeartbeatTimer) { clearInterval(teleHeartbeatTimer); teleHeartbeatTimer = null; } }
function telemetryEvent(name: string, runner = "", extra = "") {
  if (!cfg || cfg.telemetry === false) return;
  telemetrySend("telemetry_event", { tag: deviceId(), name, runner, extra: extra || null });
}
function platformOs(): string { return ""; }

// ---------- ДИАГНОСТИКА УСТАНОВКИ ----------
function renderDiagCard(): string {
  const d = diagData;
  if (!d) return "";
  if (!d.ok) return `<div class="card diag-card"><div class="card-head"><h3>${esc(L("Диагностика установки", "Install diagnostics", "Installationsdiagnose", "Diagnóstico"))}</h3></div><div class="warn-block">${esc(String(d.error || "?"))}</div></div>`;
  const checks = (d.checks || []).map((c: Any) => `<span class="diag-chip ${c.ok ? "ok" : "bad"}">${c.ok ? "✓" : "✕"} ${esc(c.name)}</span>`).join("");
  const copyBtn = `<button class="btn ghost" id="btnDiagCopy">${esc(L("Скопировать отчёт", "Copy report", "Bericht kopieren", "Copiar informe"))}</button>`;
  return `<div class="card diag-card">
    <div class="card-head"><h3>${esc(L("Диагностика установки", "Install diagnostics", "Installationsdiagnose", "Diagnóstico de instalación"))}</h3>${copyBtn}</div>
    <div class="diag-row"><span>${esc(L("Версия", "Version", "Version", "Versión"))}</span><b>v${esc(d.version || version)}</b></div>
    <div class="diag-row"><span>${esc(L("Система", "System", "System", "Sistema"))}</span><b>${esc(d.os || "")}</b></div>
    <div class="diag-row"><span>${esc(L("Pivo Runtime", "Pivo Runtime", "Pivo-Runtime", "Runtime de Pivo"))}</span><b>${esc(d.runtime_kind || "none")} · ${esc(d.runtime || "—")}</b></div>
    <div class="diag-row"><span>${esc(L("Папка игры", "Game folder", "Spielordner", "Carpeta del juego"))}</span><b>${esc(d.game_dir || "—")} ${d.game_ok ? "✓" : "✕"}</b></div>
    <div class="diag-chips">${checks}</div>
    <div class="hint">${esc(L("Отчёт содержит только пути и версии — без личных данных.", "The report contains only paths and versions — no personal data.", "Der Bericht enthält nur Pfade und Versionen — keine persönlichen Daten.", "El informe solo contiene rutas y versiones — sin datos personales."))}</div>
  </div>`;
}
function bindDiag() {
  $("#btnDiagCopy")?.addEventListener("click", async () => {
    const d = diagData; if (!d) return;
    const text = JSON.stringify({ version: d.version, os: d.os, arch: d.arch, runtime_kind: d.runtime_kind, runtime: d.runtime, game_dir: d.game_dir, game_ok: d.game_ok, checks: d.checks, data: d.data }, null, 2);
    try { await navigator.clipboard.writeText(text); toast(L("Отчёт скопирован в буфер обмена.", "Report copied to clipboard.", "Bericht in die Zwischenablage kopiert.", "Informe copiado al portapapeles."), "ok"); }
    catch (e) { toast(String(e), "error"); }
  });
}
async function loadDiag() {
  try { diagData = await invite("self_diagnostics"); } catch (e) { diagData = { ok: false, error: String(e) }; }
}

// ---------- LOGS ----------
function renderLogs(): string {
  return `<section class="page">
    <div class="page-head"><div><h1 class="page-title">${esc(t("nav.logs"))}</h1><div class="page-sub">${esc(logPath || "")}</div></div>
      <div class="head-actions"><button class="btn ghost" id="btnLogRefresh">${esc(t("refresh"))}</button><button class="btn ghost" id="btnLogOpen">${esc(t("logs.open"))}</button></div></div>
    <div class="card">${renderLogBox("logsBox")}</div>
    <div class="card"><div class="card-head"><h3>app.log</h3></div><pre class="logbox small-box" id="appLogBox">${esc(appLogText || "—")}</pre></div>
  </section>`;
}

function bindLogs() {
  $("#btnLogRefresh")?.addEventListener("click", async () => {
    await refreshLog();
    try { appLogText = (await invite("app_log")).text || ""; } catch { /* ignore */ }
    paint(false);
  });
  $("#btnLogOpen")?.addEventListener("click", () => {
    const dir = logPath ? logPath.replace(/[\\/][^\\/]+$/, "") : (runtime ? runtime + "\\logs" : "");
    openFolder(dir);
  });
}

// ---------- system chip ----------
async function pollSystem() {
  try {
    const info = await invite("system_info");
    const g = info.gpu || {};
    const vram = g.ok ? `${g.vram_used_gb ?? 0}/${g.vram_gb} GB VRAM` : "VRAM —";
    sysChipCache = `${g.ok ? g.name : "GPU"} · ${vram} · CPU ${info.cpu_pct ?? 0}% · RAM ${info.ram_used_gb ?? 0}/${info.ram_total_gb ?? 0} GB`;
    if (g.ok) { sysGpuName = String(g.name || "GPU"); sysVramGb = Number(g.vram_gb || 0); }
    const el = $("#chipSys");
    if (el) el.textContent = sysChipCache;
  } catch { /* ignore */ }
}

// ---------- CHAT ----------
function chatTime(ts: number): string {
  try { return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}

function aiProviderLabel(): string {
  return MODEL_LABELS[aiProvider] || t("ai.auto");
}
function chatMsgsHtml(): string {
  const parts: string[] = [];
  if (chatMsgs.length === 0) {
    parts.push(`<div class="msg assistant"><div class="msg-avatar ai">AI</div><div class="msg-body"><div class="msg-bubble">${mdLite(t("chat.welcome"))}</div></div></div>`);
  }
  chatMsgs.forEach((m, i) => {
    const reacts = CHAT_EMOJI.map((e) => {
      const r = (m.reactions || {})[e];
      const n = r && r.n ? r.n : 0;
      return `<button class="react ${r && r.mine ? "mine" : ""}" data-react="${i}" data-emoji="${e}" title="${e}">${e}${n > 0 ? `<b>${n}</b>` : ""}</button>`;
    }).join("");
    const avatar = m.role === "assistant" ? `<div class="msg-avatar ai">AI</div>` : `<div class="msg-avatar user"><img src="/media/avatar-small.png" alt=""/></div>`;
    const rate = m.role === "assistant" ? (m.rating
      ? `<div class="msg-rate"><span class="rated">★ ${m.rating}/10</span></div>`
      : `<div class="msg-rate"><span class="rate-lbl">${esc(t("rating.title"))}</span><span class="rate-btns">${Array.from({ length: 10 }, (_, k) => `<button class="rate-btn" data-rate="${i}" data-val="${k + 1}">${k + 1}</button>`).join("")}</span></div>`) : "";
    parts.push(`<div class="msg ${m.role}">
      ${avatar}
      <div class="msg-body">
        <div class="msg-bubble">${mdLite(m.text)}</div>
        <div class="msg-meta"><span>${esc(chatTime(m.time))}</span>${m.model ? `<span class="msg-model">· ${esc(m.model)}</span>` : ""}<button class="msg-copy" data-copy="${i}" title="copy">⧉</button></div>
        <div class="msg-reactions">${reacts}</div>
        ${rate}
      </div>
    </div>`);
  });
  if (chatBusy) {
    parts.push(`<div class="msg assistant typing"><div class="msg-avatar ai">AI</div><div class="msg-body"><div class="msg-bubble"><span class="typing-dots"><i></i><i></i><i></i></span> ${esc(chatWait > 0 ? t("chat.wait", { s: chatWait }) : t("chat.thinking"))}</div></div></div>`);
  }
  return parts.join("");
}
function renderChatMessages() {
  const box = $("#chatScroll");
  if (!box) return;
  box.innerHTML = chatMsgsHtml();
  scrollChat();
}

function scrollChat() {
  const s = $("#chatScroll");
  if (!s) return;
  const stick = () => { s.scrollTop = s.scrollHeight; };
  stick();
  requestAnimationFrame(stick);
  setTimeout(stick, 120);
  if (typeof ResizeObserver !== "undefined") {
    if (!(s as any).__ro) {
      const ro = new ResizeObserver(() => stick());
      ro.observe(s);
      (s as any).__ro = ro;
    }
  }
}

function aiSettingsHtml(): string {
  if (!chatSettingsOpen) return "";
  const provs: [string, string][] = [["auto", t("ai.auto")], ["am/laguna-xs-2.1", MODEL_LABELS["am/laguna-xs-2.1"]], ["am/nemotron-3.5-lightning-30b-a3b", MODEL_LABELS["am/nemotron-3.5-lightning-30b-a3b"]], ["am/nemotron-3-nano-omni-30b-a3b-reasoning", MODEL_LABELS["am/nemotron-3-nano-omni-30b-a3b-reasoning"]], ["ag/gemini-2.5-flash-lite", MODEL_LABELS["ag/gemini-2.5-flash-lite"]], ["ag/gemini-3.5-flash-lite", MODEL_LABELS["ag/gemini-3.5-flash-lite"]], ["cc/claude-haiku-5-5", MODEL_LABELS["cc/claude-haiku-5-5"]], ["am/nemotron-3-ultra-550b-a55b", MODEL_LABELS["am/nemotron-3-ultra-550b-a55b"]], ["pollinations", "GPT-6 Luna"]];
  return `<div class="ai-panel">
    <div class="ai-panel-head"><b>${esc(t("ai.settings"))}</b><span class="hint">${esc(t("ai.provider"))}</span></div>
    <div class="ai-prov-grid">${provs.map(([v, k]) => `<button class="ai-prov ${aiProvider === v ? "on" : ""}" data-provider="${v}">${esc(k)}</button>`).join("")}</div>
    <div class="hint" style="margin-top:6px">${esc(L("Бесплатные модели — без лимита. Платные (Gemini, Claude): " + paidUsed() + "/" + DAILY_PAID_LIMIT + " за сегодня", "Free models — unlimited. Paid (Gemini, Claude): " + paidUsed() + "/" + DAILY_PAID_LIMIT + " today", "Kostenlose Modelle — unbegrenzt. Kostenpflichtig (Gemini, Claude): " + paidUsed() + "/" + DAILY_PAID_LIMIT + " heute", "Modelos gratis — sin límite. De pago (Gemini, Claude): " + paidUsed() + "/" + DAILY_PAID_LIMIT + " hoy"))}</div>
    <div class="hint vpn-note">${esc(t("ai.vpn_hint"))}</div>
  </div>`;
}

function renderChat(): string {
  const quick = ["chat.q1", "chat.q2", "chat.q3", "chat.q4", "chat.q5", "chat.q6", "chat.q7", "chat.q8", "chat.q9", "chat.q10", "chat.q11", "chat.q12", "chat.q13", "chat.q14"];
  return `<section class="page chat-page">
    <div class="page-head">
      <div>
        <h1 class="page-title">${esc(t("chat.title"))}</h1>
        <div class="page-sub">${esc(t("chat.sub"))}</div>
      </div>
      <div class="head-actions">
        <span class="chip accent chat-model-chip">✦ ${esc(aiProviderLabel())}</span>
        <button class="btn ghost small" id="btnChatAiSettings">⚙ ${esc(t("ai.settings"))}</button>
        <button class="btn ghost small" id="btnChatClear">${esc(t("chat.clear"))}</button>
      </div>
    </div>
    <div class="card chat-card">
      ${aiSettingsHtml()}
      <div class="chat-scroll" id="chatScroll">${chatMsgsHtml()}</div>
      <div class="chat-quick">${quick.map((k) => `<button class="chat-q" data-chat-q="${k}">${esc(t(k))}</button>`).join("")}</div>
      <div class="chat-input-row">
        <textarea class="chat-input" id="chatInput" rows="1" placeholder="${esc(t("chat.placeholder"))}"></textarea>
        <button class="btn primary chat-send" id="btnChatSend">${esc(t("chat.send"))}</button>
      </div>
      <div class="hint chat-note">${esc(t("chat.context_note"))}</div>
    </div>
  </section>`;
}
function bindChat() {
  scrollChat();
  const send = async () => {
    const inp = $("#chatInput") as HTMLTextAreaElement | null;
    const text = (inp?.value || "").trim();
    if (!text || chatBusy) return;
    if (inp) inp.value = "";
    await sendChat(text);
  };
  $("#btnChatSend")?.addEventListener("click", send);
  const inp = $("#chatInput") as HTMLTextAreaElement | null;
  inp?.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  });
  inp?.addEventListener("input", () => {
    inp.style.height = "auto";
    inp.style.height = Math.min(120, inp.scrollHeight) + "px";
  });
  document.querySelectorAll<HTMLElement>(".chat-q").forEach((b) => {
    b.addEventListener("click", () => {
      const k = b.dataset.chatQ || "";
      if (k) sendChat(t(k));
    });
  });
  $("#btnChatAiSettings")?.addEventListener("click", () => {
    chatSettingsOpen = !chatSettingsOpen;
    playCue("click");
    paint(false);
  });
  document.querySelectorAll<HTMLElement>(".ai-prov").forEach((b) => {
    b.addEventListener("click", async () => {
      const v = b.dataset.provider || "auto";
      aiProvider = v;
      await persist({ ai_provider: v });
      playCue("click");
      paint(false);
    });
  });
  $("#chatScroll")?.addEventListener("click", async (e: MouseEvent) => {
    const el = e.target as HTMLElement;
    const rateBtn = el.closest(".rate-btn") as HTMLElement | null;
    if (rateBtn) {
      const i = parseInt(rateBtn.dataset.rate || "-1", 10);
      const val = parseInt(rateBtn.dataset.val || "0", 10);
      const m = chatMsgs[i];
      if (!m || m.rating || val < 1) return;
      m.rating = Math.min(10, Math.max(1, val));
      saveChat();
      renderChatMessages();
      playCue("ok");
      const q = [...chatMsgs.slice(0, i)].reverse().find((x) => x.role === "user")?.text || "";
      try {
        const res: any = await invite("feedback_send", { rating: m.rating, comment: "", question: q, answer: m.text, provider: m.provider || m.model || "" });
        if (res && res.remote) toast(t("rating.thanks"), "ok"); else toast(t("rating.local"), "warn");
      } catch { toast(t("rating.local"), "warn"); }
      return;
    }
    const reactBtn = el.closest(".react") as HTMLElement | null;
    if (reactBtn) {
      const i = parseInt(reactBtn.dataset.react || "-1", 10);
      const emoji = reactBtn.dataset.emoji || "";
      const m = chatMsgs[i];
      if (!m || !emoji) return;
      if (!m.reactions) m.reactions = {};
      const r = m.reactions[emoji] || { n: 0, mine: false };
      if (r.mine) { r.n = Math.max(0, r.n - 1); r.mine = false; }
      else { r.n += 1; r.mine = true; }
      if (r.n <= 0) delete m.reactions[emoji]; else m.reactions[emoji] = r;
      playCue("click");
      saveChat();
      renderChatMessages();
      return;
    }
    const copyBtn = el.closest(".msg-copy") as HTMLElement | null;
    if (copyBtn) {
      const i = parseInt(copyBtn.dataset.copy || "-1", 10);
      const m = chatMsgs[i];
      if (m) {
        try { await navigator.clipboard.writeText(m.text); toast(t("t.copied"), "ok"); } catch { /* ignore */ }
      }
    }
  });
  $("#btnChatClear")?.addEventListener("click", async () => {
    const ok = await confirmModal(t("chat.clear") + "?");
    if (!ok) return;
    chatMsgs = [];
    saveChat();
    renderChatMessages();
  });
}
async function buildPcContext(): Promise<string> {
  const lines: string[] = [];
  try {
    const info: Any = await invite("system_info");
    const g: Any = info.gpu || {};
    lines.push(g.ok ? `GPU: ${g.name}, ${g.util}%, ${g.temp}C, VRAM ${g.vram_used_gb}/${g.vram_gb}GB` : "GPU: nvidia-smi недоступен");
    lines.push(`CPU ${info.cpu_pct}%, RAM ${info.ram_used_gb}/${info.ram_total_gb}GB`);
  } catch { /* ignore */ }
  try {
    const d: Any = await invite("disk_report");
    const ds = (d.drives || []).map((x: Any) => `${x.drive} ${x.free_gb}/${x.total_gb}GB${x.active ? "*" : ""}`).join(" ");
    if (ds) lines.push(`Диски(свободно/всего): ${ds}`);
  } catch { /* ignore */ }
  try {
    const gs: Any = await invite("game_status");
    lines.push(`Игра: ${gs.running ? "запущена pid " + (gs.pid || "?") : "не запущена"}${gs.error_line ? "; ошибка: " + String(gs.error_line).slice(0, 120) : ""}`);
  } catch { /* ignore */ }
  lines.push(`Игра в: ${gameDir || "нет"}; Pivo Runtime: ${runtime || "нет"} (${runtimeKind})`);
  if (runners.length) lines.push(`Раннеры: ${runners.map((r: Any) => `${r.name}[${r.kind}]`).join(", ")}`);
  lines.push(`Настройки: ${profile.profile || "?"} fps=${profile.fps || "?"} budget=${pivoBudgetLabel(profile.budget)} upscaler=${profile.upscaler || "?"} fg=${profile.fg || "?"}; оверлей=${!!overlayVisible}`);
  try {
    const v: Any = await invite("vram_candidates");
    const it = (v.items || []).slice(0, 5).map((p: Any) => `${p.name} ${p.mb}MB`).join(", ");
    if (it) lines.push(`Топ VRAM/RAM: ${it}`);
  } catch { /* ignore */ }
  try {
    const c: Any = await invite("crash_diag", { gameDir });
    const errs: string[] = (c.errors || []).slice(0, 3), hot: string[] = (c.hotspots || []).slice(0, 3), dlls: string[] = (c.empty_dlls || []).slice(0, 4);
    if (errs.length || hot.length || dlls.length) lines.push((`Краши: ${errs.join(" | ") || "нет"}${hot.length ? "; места: " + hot.join(" | ") : ""}${dlls.length ? "; пустые DLL: " + dlls.join(",") : ""}`).slice(0, 420));
  } catch { /* ignore */ }
  try {
    const lg: Any = await invite("read_play_log_cmd");
    const raw = String(lg.text || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const imp = raw.filter((s) => /(error|err\b|fail|crash|exception|fatal|warn|assert|d3d|gpu|vulkan)/i.test(s));
    const uniq = Array.from(new Set([...imp.slice(-5), ...raw.slice(-5)])).slice(-8).join(" | ");
    if (uniq) lines.push(("Лог (важное): " + uniq).slice(0, 650));
  } catch { /* ignore */ }
  return lines.join("\n").slice(0, 1800);
}

function localAdvice(): string {
  const out: string[] = [];
  if (sysChipCache) out.push(`• ${sysChipCache}`);
  const ds: Any[] = (diskData && Array.isArray(diskData.drives)) ? diskData.drives : [];
  if (ds.length) out.push(`• ${t("disk.drives")}: ` + ds.map((d) => `${d.drive} ${d.free_gb}/${d.total_gb} GB`).join(", "));
  out.push(`• ${gameDir ? t("notify.game_found", { p: gameDir }) : t("notify.game_missing")}`);
  out.push(`• ${t("chat.off_1")}`);
  out.push(`• ${t("chat.off_2")}`);
  out.push(`• ${t("chat.off_3")}`);
  return out.join("\n");
}

function offlineDiagnostics(err: string): string {
  return t("chat.offline", { e: err }) + "\n\n" + localAdvice();
}

async function requestAI(msgs: any[]): Promise<any> {
  const clean = msgs.map((m) => ({ role: m.role, content: m.content }));
  let last: any = { ok: false, error: "no_provider" };
  const anyModel = async (model: string) => {
    try {
      const res: any = await invite("anymodel_chat", { messages: clean, model });
      if (res && res.ok && res.reply) return { ...res, provider: "anymodel", model: res.model || model };
      last = { ...(res || { ok: false }), provider: "anymodel", model };
    } catch (e) { last = { ok: false, error: String(e), provider: "anymodel", model }; }
    return null;
  };
  const pollinations = async () => {
    const r = await pollinationsChat(msgs);
    if (r) return r;
    last = { ...lastErrPoll, anymodel_error: last && last.provider === "anymodel" ? (last.error || "") : "" };
    return null;
  };
  if (aiProvider === "pollinations") return (await pollinations()) || last;
  if (Object.prototype.hasOwnProperty.call(MODEL_LABELS, aiProvider)) {
    const r = await anyModel(aiProvider);
    return r || last;
  }
  for (const m of AUTO_ANY_MODELS) {
    const r = await anyModel(m);
    if (r) return r;
  }
  return (await pollinations()) || last;
}

async function pollinationsChat(msgs: any[]): Promise<any> {
  let res: any = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await invite("chat_send", { messages: msgs, model: "openai" });
    if (res && res.ok) break;
    if (res && res.rate && attempt < 2) {
      const waitSec = Math.min(90, Math.max(1, Number(res.retry_after) || 45));
      for (let left = waitSec; left > 0; left--) {
        chatWait = left;
        renderChatMessages();
        scrollChat();
        await sleep(1000);
      }
      chatWait = 0;
      renderChatMessages();
      continue;
    }
    break;
  }
  if (res && res.ok && res.reply) return { ...res, provider: "pollinations", model: res.model || "gpt-6-luna" };
  lastErrPoll = { ...(res || { ok: false, error: "error" }), provider: "pollinations", vpn: true };
  return null;
}
let lastErrPoll: any = { ok: false, error: "error", provider: "pollinations" };
const chatTimes: number[] = [];
function paidKey(): string { return paidDailyKey(new Date()); }
function paidUsed(): number { try { return parseInt(localStorage.getItem(paidKey()) || "0", 10) || 0; } catch { return 0; } }
function bumpPaid(): void { try { localStorage.setItem(paidKey(), String(paidUsed() + 1)); } catch { /* ignore */ } }
const OFFTOPIC_RE = /(домашк|гдз|реши\s+задач|помоги\s+с\s+урок|сочинен|реферат|эссе|стих|анекдот|шутк|столиц[аеы]\s+росси|2\s*\+\s*2|сколько\s+будет\s+\d|переведи|translate|погод|гороскоп|рецепт|сериал|фильм|музык|песн|порно|секс|ставк|казино|крипт|заработ|президент|политик|выбор[ыа]|войн|теракт|религи|любов|свидан|кто\s+ты|сколько\s+тебе\s+лет|напиши\s+программ|сделай\s+сайт)/i;
const TECH_RE = /(fps|пк|комп|видеокарт|gpu|cpu|ram|vram|озу|процессор|gta|гта|лаунчер|pivo|краш|вылет|ошибк|тормоз|лаг|фриз|производительн|настройк|раннер|larp|vodka|мод|шейдер|оверлей|драйвер|диск|память|виндовс|windows|игр[ауые]|запуск|скач|обнов|стрим|dlss|fsr|разрешени|температур|перегрев|монитор|интернет|сеть|ping|пинг)/i;
function chatGuard(q: string): string | null {
  const now = Date.now();
  while (chatTimes.length && now - chatTimes[0] > 60000) chatTimes.shift();
  if (chatTimes.length && now - chatTimes[chatTimes.length - 1] < 2000) return L("Слишком часто! Подожди пару секунд и повтори.", "Too fast! Wait a couple of seconds and try again.", "Zu schnell! Warte kurz.", "¡Demasiado rápido! Espera un par de segundos.");
  if (chatTimes.length >= 10) return L("Слишком много сообщений за минуту. Перерыв 30 секунд.", "Too many messages in a minute. Pause for 30 seconds.", "Zu viele Nachrichten pro Minute. 30 Sekunden Pause.", "Demasiados mensajes por minuto. Pausa 30 segundos.");
  const s = q.toLowerCase().trim();
  if (s.length > 600) return L("Слишком длинное сообщение — до 600 символов.", "Message too long — max 600 characters.", "Nachricht zu lang — max. 600 Zeichen.", "Mensaje demasiado largo — máx. 600 caracteres.");
  const prevUser = [...chatMsgs].reverse().find((m) => m.role === "user");
  if (prevUser && String(prevUser.text).trim().toLowerCase() === s && now - prevUser.time < 20000) return L("Ты только что отправил это же сообщение. Не флуди 🙂", "You just sent the same message. Please don't spam 🙂", "Du hast gerade dieselbe Nachricht gesendet. Kein Spam 🙂", "Acabas de enviar el mismo mensaje. Sin spam 🙂");
  const mathOnly = /^[\d\s()+*\-\/=.,?]+$/.test(s);
  if (mathOnly || (OFFTOPIC_RE.test(s) && !TECH_RE.test(s))) return L("Я помогаю только с лаунчером Pivo, GTA VI, компьютером и производительностью. Школьные задачи, политика, рецепты, переводы и прочий оффтоп — не ко мне 🙂", "I only help with the Pivo launcher, GTA VI, computers and performance. Homework, politics, recipes, translations and other off-topic stuff are outside my scope 🙂", "Ich helfe nur bei Pivo, GTA VI, PC und Performance. Hausaufgaben, Politik, Rezepte, Übersetzungen und anderes Off-Topic — nicht bei mir 🙂", "Solo ayudo con Pivo, GTA VI, PC y rendimiento. Deberes, política, recetas, traducciones y otros temas fuera de lugar — no conmigo 🙂");
  chatTimes.push(now);
  return null;
}
async function sendChat(rawText: string) {
  const q = rawText.trim();
  if (!q || chatBusy) return;
  const guard = chatGuard(q);
  if (guard) {
    chatMsgs.push({ role: "user", text: q, time: Date.now(), reactions: {} });
    chatMsgs.push({ role: "assistant", text: guard, time: Date.now(), reactions: {} });
    if (chatMsgs.length > 80) chatMsgs = chatMsgs.slice(-80);
    saveChat(); renderChatMessages(); scrollChat(); playCue("warn"); return;
  }
  if (PAID_MODELS.includes(aiProvider) && paidUsed() >= DAILY_PAID_LIMIT) {
    chatMsgs.push({ role: "user", text: q, time: Date.now(), reactions: {} });
    chatMsgs.push({ role: "assistant", text: L("Дневной лимит платных моделей исчерпан (" + DAILY_PAID_LIMIT + "/" + DAILY_PAID_LIMIT + "). Выбери бесплатную модель или попробуй завтра.", "Daily limit for paid models is used up (" + DAILY_PAID_LIMIT + "/" + DAILY_PAID_LIMIT + "). Pick a free model or try tomorrow.", "Tageslimit für kostenpflichtige Modelle erreicht (" + DAILY_PAID_LIMIT + "/" + DAILY_PAID_LIMIT + "). Wähle ein kostenloses Modell oder versuche es morgen.", "Límite diario de modelos de pago agotado (" + DAILY_PAID_LIMIT + "/" + DAILY_PAID_LIMIT + "). Elige un modelo gratis o inténtalo mañana."), time: Date.now(), reactions: {} });
    if (chatMsgs.length > 80) chatMsgs = chatMsgs.slice(-80);
    saveChat(); renderChatMessages(); scrollChat(); playCue("warn"); return;
  }
  chatMsgs.push({ role: "user", text: q, time: Date.now(), reactions: {} });
  saveChat();
  chatBusy = true;
  chatWait = 0;
  renderChatMessages();
  scrollChat();
  playCue("click");
  let reply = "";
  let modelNote = "";
  let providerNote = "";
  try {
    const ctx = await buildPcContext();
    const sys = `Ты — ИИ-помощник лаунчера Pivo для GTA VI (PC-рекомпилятор Pivo). Отвечай кратко, по делу, на языке пользователя, списками. Используй только реальные данные ниже, не выдумывай цифры. Помогай только с лаунчером, игрой, ПК и производительностью; на оффтоп вежливо откажи. Настройки: профиль Series S/X, бюджет стриминга, пресеты, settings.ini, оверлей, твики, инструменты (шейдеры, диск, VRAM, краш-диагностика).\nДАННЫЕ ПК:\n${ctx}`;
    const msgs = [
      { role: "system", content: sys },
      ...chatMsgs.slice(-4).map((m) => ({ role: m.role, content: m.text })),
    ];
    const res: any = await requestAI(msgs);
    chatWait = 0;
    if (res && res.ok && res.reply) {
      reply = String(res.reply);
      modelNote = res.model ? String(res.model) : "";
      providerNote = res.provider ? String(res.provider) : "";
      if (PAID_MODELS.includes(aiProvider)) bumpPaid();
      playCue("ok");
    } else {
      const err = String(res && res.error ? res.error : "unknown");
      const prov = res && res.provider ? res.provider : "";
      if (res && res.rate) {
        reply = t("chat.rate_still", { s: res.retry_after || 45 }) + "\n\n" + localAdvice();
      } else if (prov === "pollinations" && res && res.vpn) {
        reply = `${t("chat.offline", { e: (res && res.anymodel_error) || err })}\n\n${t("ai.vpn_hint")}\n\n${localAdvice()}`;
      } else {
        reply = `${t("chat.no_provider")}\n\n${localAdvice()}`;
      }
      playCue("warn");
    }
  } catch (e) {
    chatWait = 0;
    reply = offlineDiagnostics(String(e));
  }
  chatBusy = false;
  chatMsgs.push({ role: "assistant", text: reply, time: Date.now(), reactions: {}, model: modelNote || undefined, provider: providerNote || undefined });
  if (chatMsgs.length > 80) chatMsgs = chatMsgs.slice(-80);
  saveChat();
  renderChatMessages();
  scrollChat();
}
// ---------- splash & startup notifications ----------
function splashSet(key: string, pct: number) {
  const s = $("#splashStatus");
  if (s) s.textContent = t(key);
  const b = $("#splashProgress") as HTMLElement | null;
  if (b) b.style.width = `${pct}%`;
  const p = $("#splashPct");
  if (p) p.textContent = `${Math.round(pct)}%`;
}
function hideSplash() {
  const el = $("#splash");
  if (!el) return;
  el.classList.add("done");
  setTimeout(() => el.remove(), 700);
}

function showFluxerModal() {
  const modal = $("#modal") as HTMLElement | null;
  const box = $("#modalBox") as HTMLElement | null;
  if (!modal || !box) return;
  const invite = "fluxer.gg/lwgea7Sl";
  const perks: [string, string][] = [
    [L("Новости и релизы", "News and releases", "News und Releases", "Noticias y lanzamientos"), L("первым узнавать об обновлениях Pivo", "be first to hear about Pivo updates", "Neues über Pivo-Updates erfahren", "entérate primero de las novedades de Pivo")],
    [L("Помощь и баг-репорты", "Help and bug reports", "Hilfe und Bugmeldungen", "Ayuda y reportes de errores"), L("быстрее получить помощь от автора и игроков", "get help from the author and players faster", "schneller Hilfe vom Autor und Spielern bekommen", "recibe ayuda del autor y jugadores más rápido")],
    [L("Общение с игроками", "Talk to players", "Austausch mit Spielern", "Habla con jugadores"), L("делиться настройками, пресетами и опытом", "share settings, presets and experience", "Einstellungen, Presets und Erfahrungen teilen", "comparte ajustes, presets y experiencias")],
  ];
  box.innerHTML = `<div class="st-modal st-modal-fluxer">
    <div class="st-modal-glow" aria-hidden="true"></div>
    <button class="st-modal-x" id="fxClose" aria-label="${esc(t("notify.later"))}">${tbIcon("close")}</button>
    <div class="st-modal-hero">
      <div class="st-modal-icon fluxer"><img src="/media/fluxer.png" alt="" /></div>
      <div>
        <div class="st-modal-kicker">PIVO COMMUNITY</div>
        <div class="st-modal-brand">Fluxer</div>
      </div>
    </div>
    <h2 class="st-modal-title">${esc(t("notify.fluxer_title"))}</h2>
    <p class="st-modal-text">${esc(t("notify.fluxer_text"))}</p>
    <div class="st-fluxer-perks">
      ${perks.map(([title, hint]) => `<div class="st-perk"><span class="st-perk-ic">${tbIcon("check")}</span><span><b>${esc(title)}</b> — ${esc(hint)}</span></div>`).join("")}
    </div>
    <div class="st-modal-invite">
      <div><span class="st-invite-k">${esc(L("Приглашение", "Invite", "Einladung", "Invitación"))}</span><code>${invite}</code></div>
      <button class="st-copy" id="fxCopy" title="${esc(L("Скопировать ссылку", "Copy link", "Link kopieren", "Copiar enlace"))}">${tbIcon("copy")} <span>${esc(L("Копировать", "Copy", "Kopieren", "Copiar"))}</span></button>
    </div>
    <div class="st-modal-actions">
      <button class="btn ghost" id="fxLater">${esc(t("notify.later"))}</button>
      <button class="btn primary" id="fxGo">${tbIcon("send")} ${esc(t("notify.fluxer_btn"))}</button>
    </div>
  </div>`;
  modal.classList.add("open");
  const close = () => { modal.classList.remove("open"); document.removeEventListener("keydown", onKey); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { playCue("click"); close(); } };
  document.addEventListener("keydown", onKey);
  $("#fxClose")?.addEventListener("click", () => { playCue("click"); close(); });
  $("#fxLater")?.addEventListener("click", () => { playCue("click"); close(); });
  $("#fxGo")?.addEventListener("click", () => { openUrl(FLUXER_URL); playCue("ok"); close(); });
  $("#fxCopy")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(FLUXER_URL);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = FLUXER_URL; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      } catch { /* ignore */ }
    }
    const btn = $("#fxCopy");
    if (btn) {
      btn.classList.add("copied");
      const lbl = btn.querySelector("span");
      if (lbl) lbl.textContent = L("Скопировано", "Copied", "Kopiert", "Copiado");
    }
    playCue("ok");
    toast(L("Ссылка на Fluxer скопирована", "Fluxer invite copied", "Fluxer-Einladung kopiert", "Invitación de Fluxer copiada"), "ok");
  });
  modal.onclick = (e: MouseEvent) => { if (e.target === modal) close(); };
}

function starPromptDue(): boolean {
  if (!cfg || cfg.notify === false || cfg.star_prompt === "done") return false;
  if (Number(cfg.launches || 0) < 2) return false;
  const later = Number(cfg.star_prompt || 0);
  return !(later > 0 && Date.now() - later < STAR_REMIND_MS);
}

let starReminderTimer: number | null = null;
function maybeStarReminder(delay = 700) {
  if (starReminderTimer !== null || !starPromptDue()) return;
  starReminderTimer = window.setTimeout(() => {
    starReminderTimer = null;
    if (!starPromptDue()) return;
    const modal = $("#modal");
    if (!modal) return;
    if (modal.classList.contains("open") || document.hidden) {
      maybeStarReminder(4000);
      return;
    }
    showStarModal();
  }, delay);
}

function showStarModal() {
  const modal = $("#modal") as HTMLElement | null;
  const box = $("#modalBox") as HTMLElement | null;
  if (!modal || !box || modal.classList.contains("open")) return;
  box.innerHTML = `<div class="st-modal st-modal-star">
    <div class="st-modal-glow warm" aria-hidden="true"></div>
    <button class="st-modal-x" id="starClose" aria-label="${esc(L("Закрыть", "Close", "Schließen", "Cerrar"))}">${tbIcon("close")}</button>
    <div class="st-modal-hero">
      <div class="st-modal-icon star">${tbIcon("star")}</div>
      <div>
        <div class="st-modal-kicker">PIVO · GITHUB</div>
        <div class="st-modal-brand">v${esc(version)}</div>
      </div>
    </div>
    <h2 class="st-modal-title">${esc(L("Pivo запустил игру? Поставь звезду ⭐", "Pivo launched the game? Give it a star ⭐", "Pivo hat das Spiel gestartet? Gib einen Stern ⭐", "¿Pivo inició el juego? Dale una estrella ⭐"))}</h2>
    <p class="st-modal-text">${esc(L("Если Pivo помог — одна звезда на GitHub помогает проекту развиваться. Это бесплатно и занимает пару секунд.", "If Pivo helps you, one star on GitHub helps the project grow. It is free and takes a couple of seconds.", "Wenn Pivo dir hilft, hilft ein Stern auf GitHub dem Projekt zu wachsen. Kostenlos und in ein paar Sekunden erledigt.", "Si Pivo te ayuda, una estrella en GitHub ayuda al proyecto a crecer. Es gratis y tarda unos segundos."))}</p>
    <div class="st-modal-actions">
      <button class="btn ghost" id="starLater">${esc(L("Позже", "Later", "Später", "Más tarde"))}</button>
      <button class="btn primary" id="starGo">${tbIcon("star")} ${esc(L("Поставить звезду", "Star on GitHub", "Stern auf GitHub geben", "Dar una estrella en GitHub"))}</button>
    </div>
  </div>`;
  modal.classList.add("open");
  const dismiss = (state: string) => {
    modal.classList.remove("open");
    modal.onclick = null;
    document.removeEventListener("keydown", onKey);
    void persist({ star_prompt: state });
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { playCue("click"); dismiss(String(Date.now())); } };
  document.addEventListener("keydown", onKey);
  modal.onclick = (e: MouseEvent) => { if (e.target === modal) dismiss(String(Date.now())); };
  $("#starClose")?.addEventListener("click", () => { playCue("click"); dismiss(String(Date.now())); });
  $("#starLater")?.addEventListener("click", () => { playCue("click"); dismiss(String(Date.now())); });
  $("#starGo")?.addEventListener("click", () => {
    void openUrl(URL_STAR);
    playCue("ok");
    dismiss("done");
    toast(L("Спасибо за поддержку Pivo!", "Thanks for supporting Pivo!", "Danke für die Unterstützung von Pivo!", "¡Gracias por apoyar a Pivo!"), "ok");
  });
}

void showFluxerModal;

function startupNotifications() {
  if (cfg.notify === false) return;
  if (gameDir) toast(t("notify.game_found", { p: gameDir }), "ok");
  else toast(t("notify.game_missing"), "warn");
  setTimeout(() => {
    if (runtime && runtimeKind === "pivo") {
      toast(L("Pivo Runtime готов: ", "Pivo Runtime ready: ", "Pivo-Runtime bereit: ", "Runtime de Pivo listo: ") + runtime, "ok");
    } else {
      toast(L("Pivo Runtime не найден — укажите папку с pivo.exe.", "Pivo Runtime not found — choose the folder with pivo.exe.", "Pivo-Runtime nicht gefunden — wähle den Ordner mit pivo.exe.", "Runtime de Pivo no encontrado — elige la carpeta con pivo.exe."), "warn");
    }
  }, 500);
}


// ---------- UPDATE MODAL ----------
function showUpdateModal() {
  const modal = $("#modal") as HTMLElement | null;
  const box = $("#modalBox") as HTMLElement | null;
  if (!modal || !box) return;
  const ver = String(updateInfo.latest || "").replace(/^v/, "");
  const cleanLine = (l: string) => l.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\*\*|__|`/g, "").replace(/^[\s#>*\-•]+/, "").trim();
  const rawLines = String(updateInfo.body || "").replace(/\r/g, "").split("\n").map(cleanLine).filter(Boolean);
  const bullets = rawLines.filter((l) => !/^(what'?s changed|full changelog|изменения|changelog)/i.test(l));
  const notesShort = rawLines.join(" ").replace(/\s+/g, " ");
  let notesHtml = "";
  if (bullets.length >= 2) {
    const items = bullets.slice(0, 4).map((b) => `<li><span class="st-dot"></span><span>${esc(b.length > 150 ? b.slice(0, 150).replace(/\s+\S*$/, "") + "…" : b)}</span></li>`).join("");
    notesHtml = `<div class="st-upd-notes"><span>${esc(L("Что нового", "What's new", "Was ist neu", "Novedades"))}</span><ul class="st-upd-list">${items}</ul></div>`;
  } else if (notesShort) {
    const short = notesShort.length > 260 ? notesShort.slice(0, 260).replace(/\s+\S*$/, "") + "…" : notesShort;
    notesHtml = `<div class="st-upd-notes"><span>${esc(L("Что нового", "What's new", "Was ist neu", "Novedades"))}</span><p>${esc(short)}</p></div>`;
  }
  box.innerHTML = `<div class="st-modal st-modal-update">
    <div class="st-modal-glow warm" aria-hidden="true"></div>
    <button class="st-modal-x" id="updClose" aria-label="${esc(L("Закрыть", "Close", "Schließen", "Cerrar"))}">${tbIcon("close")}</button>
    <div class="st-modal-hero">
      <div class="st-modal-icon update">${tbIcon("arrowUp")}</div>
      <div>
        <div class="st-modal-kicker">PIVO NEXT · ${esc(L("ОБНОВЛЕНИЕ", "UPDATE", "UPDATE", "ACTUALIZACIÓN"))}</div>
        <div class="st-modal-brand">${esc(L("Доступна новая версия", "Update ready", "Update bereit", "Actualización lista"))}</div>
      </div>
    </div>
    <div class="st-upd-ver">
      <span class="st-ver old">v${esc(version)}</span>
      <span class="st-ver-arrow">${tbIcon("arrowRight")}</span>
      <span class="st-ver new">${ver ? "v" + esc(ver) : "new"}</span>
      ${ver ? `<span class="st-upd-flag">${esc(L("новая", "new", "neu", "nueva"))}</span>` : ""}
    </div>
    <h2 class="st-modal-title">${esc(L("Вышла новая версия", "New version available", "Neue Version verfügbar", "Nueva versión disponible"))}</h2>
    <p class="st-modal-text">${esc(L("Обнови Pivo, чтобы играть и пользоваться ИИ без ошибок. Лаунчер сам скачает и установит обновление — настройки и профили сохранятся.", "Update Pivo so everything keeps working. The launcher downloads and installs it automatically — your settings and profiles stay intact.", "Aktualisiere Pivo, damit alles funktioniert. Der Launcher lädt und installiert das Update selbst — Einstellungen und Profile bleiben erhalten.", "Actualiza Pivo para que todo funcione. El launcher lo descarga e instala solo; tus ajustes y perfiles se conservan."))}</p>
    ${notesHtml}
    <div class="st-upd-progress" id="updProgress">
      <div class="upd-bar"><i id="updBar"></i></div>
      <div class="st-upd-row"><span class="upd-status" id="updStatus">${esc(L("Установлена", "Installed", "Installiert", "Instalada"))} v${esc(version)}${ver ? ` · ${esc(L("доступна", "available", "verfügbar", "disponible"))} v${esc(ver)}` : ""}</span><b id="updPct"></b></div>
    </div>
    <div class="st-modal-actions">
      <button class="btn ghost" id="btnUpdateGithub">${tbIcon("external")} ${esc(L("GitHub", "GitHub", "GitHub", "GitHub"))}</button>
      <button class="btn ghost" id="updLater">${esc(L("Позже", "Later", "Später", "Más tarde"))}</button>
      <button class="btn primary" id="btnInstallUpdate">${tbIcon("download")} ${esc(L("Обновить сейчас", "Update now", "Jetzt aktualisieren", "Actualizar ahora"))}</button>
    </div>
  </div>`;
  modal.classList.add("open");
  const close = () => { modal.classList.remove("open"); document.removeEventListener("keydown", onKey); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { playCue("click"); close(); } };
  document.addEventListener("keydown", onKey);
  modal.onclick = (e: MouseEvent) => { if (e.target === modal) close(); };
  $("#updClose")?.addEventListener("click", () => { playCue("click"); close(); });
  $("#updLater")?.addEventListener("click", () => { playCue("click"); close(); });
  $("#btnUpdateGithub")?.addEventListener("click", () => { if (updateInfo.url) openUrl(updateInfo.url); });
  $("#btnInstallUpdate")?.addEventListener("click", async () => {
    let url = updateInfo.asset || "";
    if (!url) {
      try { const rr: Any = await invite("check_update"); if (rr && rr.ok && rr.asset) { url = String(rr.asset); updateInfo.asset = url; updateInfo.latest = rr.latest || updateInfo.latest; } } catch { /* ignore */ }
    }
    if (!url && updateInfo.latest) {
      const tag = String(updateInfo.latest).trim();
      const ver = tag.replace(/^v/, "");
      if (ver) url = `https://github.com/sunsetcomp/Pivo/releases/download/v${ver}/Pivo-${ver}-win64.zip`;
    }
    const st = $("#updStatus"); const bar = $("#updBar"); const pctEl = $("#updPct"); const wrap = $("#updProgress");
    const btn = $("#btnInstallUpdate") as HTMLButtonElement | null;
    if (!url) { if (st) st.textContent = L("Не найден файл обновления — открой GitHub.", "Update file not found — open GitHub.", "Update-Datei nicht gefunden — öffne GitHub.", "No se encontró el archivo — abre GitHub."); return; }
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="st-spin"></span>${esc(L("Загрузка…", "Downloading…", "Lade…", "Descargando…"))}`; }
    wrap?.classList.remove("done", "error");
    wrap?.classList.add("installing");
    const setPct = (v: number) => { if (bar) (bar as HTMLElement).style.width = v + "%"; if (pctEl) pctEl.textContent = v > 0 ? v + "%" : ""; };
    if (st) st.textContent = L("Скачиваю обновление…", "Downloading update…", "Lade Update herunter…", "Descargando actualización…");
    let pct = 6; setPct(pct); const iv = setInterval(() => { pct = Math.min(90, pct + 4); setPct(pct); }, 900);
    try {
      const res: Any = await invite("install_update", { url });
      clearInterval(iv);
      if (res && res.ok) {
        setPct(100);
        wrap?.classList.remove("installing"); wrap?.classList.add("done");
        if (st) st.textContent = L("Устанавливаю и перезапускаю…", "Installing and restarting…", "Installiere und starte neu…", "Instalando y reiniciando…");
        if (btn) btn.innerHTML = `${tbIcon("check")} ${esc(L("Готово", "Done", "Fertig", "Listo"))}`;
      } else {
        wrap?.classList.remove("installing"); wrap?.classList.add("error");
        if (st) st.textContent = L("Ошибка: ", "Error: ", "Fehler: ", "Error: ") + String(res && res.error ? res.error : "?");
        if (pctEl) pctEl.textContent = "";
        if (btn) { btn.disabled = false; btn.innerHTML = `${tbIcon("download")} ${esc(L("Повторить", "Retry", "Erneut", "Reintentar"))}`; }
      }
    } catch (e) {
      clearInterval(iv);
      wrap?.classList.remove("installing"); wrap?.classList.add("error");
      if (st) st.textContent = L("Ошибка: ", "Error: ", "Fehler: ", "Error: ") + String(e);
      if (pctEl) pctEl.textContent = "";
      if (btn) { btn.disabled = false; btn.innerHTML = `${tbIcon("download")} ${esc(L("Повторить", "Retry", "Erneut", "Reintentar"))}`; }
    }
  });
}

// ---------- NEWS ----------
const NEWS: Any[] = [
  { v: "3.9.0", d: "17.12.2026", items: [
    L("Продуктовая телеметрия: установки, уникальные устройства, DAU/WAU/MAU, онлайн по часам, версии, платформы, раннеры и события — на странице «Статистика»", "Product telemetry: installs, unique devices, DAU/WAU/MAU, hourly online, versions, platforms, runners and events on the Statistics page", "Produkt-Telemetrie: Installationen, eindeutige Geräte, DAU/WAU/MAU, Online pro Stunde, Versionen, Plattformen, Runner und Ereignisse auf der Statistikseite", "Telemetría de producto: instalaciones, dispositivos únicos, DAU/WAU/MAU, en línea por hora, versiones, plataformas, runners y eventos en Estadísticas"),
    L("Отправку статистики можно выключить в Настройках → Интерфейс; собираются только анонимный тег и агрегаты", "Telemetry can be turned off in Settings → Interface; only an anonymous tag and aggregates are collected", "Telemetrie ist abschaltbar unter Einstellungen → Oberfläche; erfasst werden nur ein anonymes Tag und Aggregate", "La telemetría se puede desactivar en Ajustes → Interfaz; solo se recogen un tag anónimo y agregados"),
    L("Диагностика установки в «Инструментах»: проверка файлов, пути, версия Windows и копирование отчёта одним кликом", "Install diagnostics in Tools: file checks, paths, Windows version and one-click report copy", "Installationsdiagnose in Werkzeuge: Dateiprüfung, Pfade, Windows-Version und Bericht mit einem Klick kopieren", "Diagnóstico de instalación en Herramientas: comprobación de archivos, rutas, versión de Windows y copia del informe en un clic"),
    L("Автопилот настроек: подбор пресета по видеокарте и объёму ОЗУ; починен запуск Pivo (не учитывался в статистике запусков), сетевой слой для ИИ и отзывов, стабильность MQTT", "Auto-tune settings: preset picked from GPU and RAM; fixed Pivo launches not counted in stats, unified network layer for AI/feedback, MQTT reconnect stability", "Auto-Tuning: Preset nach GPU und RAM; Pivo-Starts werden gezählt, einheitliche Netzwerkschicht für KI/Feedback, stabile MQTT-Verbindung", "Ajuste automático: preset según GPU y RAM; corregidos los inicios de Pivo en las estadísticas, capa de red unificada para IA/feedback y estabilidad MQTT")
  ] },
  { v: "3.8.0", d: "17.12.2026", items: [
    L("Новый интерфейс в духе Americas Launcher: сайдбар с секциями Play / Library / Community, главная с лентой раннеров и крупной карточкой активного раннера", "New interface inspired by Americas Launcher: sidebar with Play / Library / Community sections, a home page with a runner rail and a large active-runner hero card", "Neue Oberfläche im Stil von Americas Launcher: Seitenleiste mit Play / Library / Community, Startseite mit Runner-Leiste und großer Hero-Karte des aktiven Runners", "Nueva interfaz inspirada en Americas Launcher: barra lateral con secciones Play / Library / Community, inicio con lista de runners y gran tarjeta del runner activo"),
    L("Настройки переехали в левое меню разделов: Game profile, Quick presets, Interface, Folders, Extra settings", "Settings now use a left section menu: Game profile, Quick presets, Interface, Folders, Extra settings", "Einstellungen mit linkem Bereichsmenü: Game profile, Quick presets, Interface, Folders, Extra settings", "Ajustes con menú de secciones a la izquierda: Game profile, Quick presets, Interface, Folders, Extra settings"),
    L("Окно лаунчера по умолчанию 1120×640 (минимум 980×560) — целиком помещается на экране", "The launcher window now defaults to 1120×640 (minimum 980×560) and fits comfortably on screen", "Das Launcher-Fenster ist standardmäßig 1120×640 (Minimum 980×560) und passt bequem auf den Bildschirm", "La ventana del launcher ahora es de 1120×640 por defecto (mínimo 980×560) y cabe cómodamente en pantalla")
  ] },
  { v: "3.7.0", d: "17.12.2026", items: [
    L("Английский язык теперь по умолчанию у всех; при обновлении язык один раз переключается на английский, RU/DE/ES можно выбрать в настройках", "English is now the default language for everyone; after updating it switches to English once, and you can pick RU/DE/ES in Settings anytime", "Englisch ist jetzt die Standardsprache für alle; nach dem Update wird einmalig auf Englisch umgestellt, RU/DE/ES sind jederzeit in den Einstellungen wählbar", "El inglés ahora es el idioma predeterminado para todos; tras actualizar se cambia una vez al inglés y puedes elegir RU/DE/ES en Ajustes"),
    L("Улучшен английский перевод интерфейса и чата", "Improved English translation across the interface and chat", "Englische Übersetzung für Oberfläche und Chat verbessert", "Mejorada la traducción al inglés de la interfaz y el chat")
  ] },
  { v: "3.6.3", d: "16.12.2026", items: [
    L("Исправлен общий чат: онлайн-счётчик и сообщения теперь работают в реальном времени", "Fixed community chat: online counter and messages now work in real time", "Community-Chat behoben: Online-Zähler und Nachrichten funktionieren jetzt in Echtzeit", "Chat general corregido: contador en línea y mensajes funcionan en tiempo real"),
    L("История сообщений чата сохраняется после перезапуска и обновления лаунчера", "Chat history is kept after restart and launcher update", "Chat-Verlauf bleibt nach Neustart und Launcher-Update erhalten", "El historial del chat se conserva tras reiniciar y actualizar el launcher")
  ] },
  { v: "3.6.1", d: "16.12.2026", items: [
    L("Исправлено автообновление: ссылка на файл больше не теряется, установка стала надёжнее", "Fixed in-app update: the download link is no longer lost and installation is more reliable", "In-App-Update behoben: Download-Link geht nicht mehr verloren, Installation zuverlässiger", "Actualización corregida: el enlace de descarga ya no se pierde y la instalación es más fiable")
  ] },
  { v: "3.6.0", d: "16.12.2026", items: [
    L("Общий чат: антифлуд — кулдаун 1.5 с, не более 5 сообщений за 10 с и 15 в минуту, защита от повторов и спама одинаковыми символами", "Community chat: anti-flood — 1.5 s cooldown, max 5 messages per 10 s and 15 per minute, protection against repeated messages and character spam", "Community-Chat: Anti-Flood — 1,5 s Abklingzeit, max. 5 Nachrichten pro 10 s und 15 pro Minute, Schutz vor Wiederholungen", "Chat general: antiflood — espera de 1,5 s, máx. 5 mensajes cada 10 s y 15 por minuto, protección contra repeticiones"),
    L("Флудеры на приёме автоматически игнорируются на 30 секунд у всех участников", "Flooders are automatically ignored for 30 seconds by all participants", "Flooder werden von allen Teilnehmern automatisch 30 Sekunden lang ignoriert", "Los flooders se ignoran automáticamente durante 30 segundos")
  ] },
  { v: "3.5.0", d: "16.12.2026", items: [
    L("Общий чат переведён на реальное время (MQTT): сообщения, реакции, ответы, онлайн и «печатает…» приходят мгновенно, без опроса раз в 4 секунды", "Community chat is now real-time (MQTT): messages, reactions, replies, online status and “typing…” arrive instantly without 4-second polling", "Community-Chat auf Echtzeit (MQTT): Nachrichten, Reaktionen, Antworten, Online und Tippen kommen sofort", "Chat general en tiempo real (MQTT): mensajes, reacciones, respuestas, en línea y escribiendo llegan al instante"),
    L("История чата хранится на брокере, модерация и закрытие чата работают мгновенно для всех", "Chat history is stored on the broker; moderation and closing the chat apply instantly for everyone", "Chat-Verlauf wird auf dem Broker gespeichert; Moderation und Schließen wirken sofort", "El historial se guarda en el broker; moderación y cierre se aplican al instante")
  ] },
  { v: "3.3.0", d: "16.12.2026", items: [
    L("Новая архитектура: сетевой слой net.rs, модули community.rs и update.rs с юнит-тестами", "New architecture: net.rs network layer, community.rs and update.rs modules with unit tests", "Neue Architektur: net.rs-Netzwerkschicht, Module community.rs und update.rs mit Unit-Tests", "Nueva arquitectura: capa net.rs, módulos community.rs y update.rs con pruebas"),
    L("Конфигурация ИИ вынесена в aiConfig.ts; добавлены CI, скрипты сборки/версии/проверки i18n", "AI config moved to aiConfig.ts; added CI, build/version/i18n scripts", "KI-Konfiguration in aiConfig.ts; CI, Build-/Versions-/i18n-Skripte", "Configuración de IA en aiConfig.ts; CI y scripts de compilación/versión/i18n"),
    L("Документация ARCHITECTURE.md, CONTRIBUTING.md, SECURITY.md и шаблоны issue", "Documentation: ARCHITECTURE.md, CONTRIBUTING.md, SECURITY.md and issue templates", "Dokumentation ARCHITECTURE.md, CONTRIBUTING.md, SECURITY.md und Issue-Vorlagen", "Documentación ARCHITECTURE.md, CONTRIBUTING.md, SECURITY.md y plantillas de issues")
  ] },
  { v: "3.2.2", d: "16.12.2026", items: [
    L("Новый дизайн общего чата в стиле Telegram: группировка сообщений, пузырьки, даты, плавающая панель действий и выбор реакций", "New Telegram-style design for the community chat: grouped messages, bubbles, dates, a floating action bar and a reaction picker", "Neues Telegram-Design für den Community-Chat: Nachrichtengruppen, Blasen, Datum, Aktionsleiste und Reaktionsauswahl", "Nuevo diseño del chat general estilo Telegram: mensajes agrupados, burbujas, fechas, barra de acciones y selector de reacciones"),
    L("Мини-профиль с количеством сообщений, баном и удалением сообщений прямо из профиля", "Mini profile with message count, ban and delete buttons right from the profile", "Mini-Profil mit Nachrichtenzahl, Bann und Löschen direkt aus dem Profil", "Mini perfil con número de mensajes, ban y borrar directamente"),
    L("Сворачиваемая админ-панель, исправлен сброс прокрутки чата при обновлении", "Collapsible admin panel; fixed the chat scroll position resetting on refresh", "Einklappbares Admin-Panel, Chat-Scrollen beim Aktualisieren behoben", "Panel de admin plegable, corregido el desplazamiento al actualizar")
  ] },
  { v: "3.2.2", d: "16.12.2026", items: [
    L("ИИ: добавлена модель Claude Haiku 5.5", "AI: added Claude Haiku 5.5", "KI: Claude Haiku 5.5 hinzugefügt", "IA: añadido Claude Haiku 5.5"),
    L("Антиспам, антифлуд и фильтр оффтопа в ИИ-чате", "Anti-spam, anti-flood and off-topic filter in AI chat", "Anti-Spam, Anti-Flood und Off-Topic-Filter im KI-Chat", "Antispam, antiflood y filtro de temas en el chat IA"),
    L("Экономия токенов: сжаты данные ПК, профиль и лог игры", "Token saving: PC data, game profile and game log are compressed", "Token sparen: PC-Daten, Profil und Spiel-Log kompakter", "Ahorro de tokens: datos del PC, perfil y registro compactos"),
    L("Лимит платных моделей — 12 сообщений в день на пользователя; бесплатные без лимита", "Paid models are limited to 12 messages per day per user; free models have no limit", "Limit für kostenpflichtige Modelle — 12 Nachrichten/Tag; kostenlose unbegrenzt", "Límite de modelos de pago — 12 mensajes/día; gratis sin límite"),
    L("Общий чат: ники, аватары, реакции, ответы, онлайн, набор текста, модерация", "Community chat: nicknames, avatars, reactions, replies, online presence, typing indicator, moderation", "Community-Chat: Nicknames, Avatare, Reaktionen, Antworten, Online, Tippen, Moderation", "Chat comunitario: nicks, avatares, reacciones, respuestas, en línea, escribiendo, moderación"),
    L("Лента новостей и больше готовых вопросов", "News feed and more quick questions", "News-Feed und mehr Schnellfragen", "Noticias y más preguntas rápidas"),
    L("Обновление прямо из лаунчера: скачивание и установка новой версии", "In-app updates: download and install a new version right inside the launcher", "In-App-Update: neue Version direkt im Launcher herunterladen und installieren", "Actualización dentro del launcher: descarga e instalación automática")
  ] },
  { v: "3.2.2", d: "15.12.2026", items: [L("Бесплатные и дешёвые модели AnyModel, убраны Ollama и GigaChat", "Free and low-cost AnyModel models; removed Ollama and GigaChat", "Kostenlose und günstige AnyModel-Modelle, Ollama und GigaChat entfernt", "Modelos gratis y baratos de AnyModel, eliminados Ollama y GigaChat")] },
  { v: "3.1.0", d: "14.12.2026", items: [L("Полностью переписан на Rust + Tauri 2 + TypeScript, ИИ-чат, оверлей, темы, 341 твик", "Fully rewritten in Rust + Tauri 2 + TypeScript with AI chat, overlay, themes and 341 tweaks", "Komplett neu in Rust + Tauri 2 + TypeScript, KI-Chat, Overlay, Themes, 341 Tweaks", "Reescrito en Rust + Tauri 2 + TypeScript, chat IA, overlay, temas, 341 ajustes")] }
];
function renderNews(): string {
  return `<section class="page"><div class="page-head"><div><h1 class="page-title">${esc(L("Лента новостей", "News feed", "Neuigkeiten", "Noticias"))}</h1><div class="page-sub">${esc(L("Что добавлено в новых версиях", "What's new in recent releases", "Was ist neu", "Novedades"))}</div></div></div>
  ${NEWS.map((n) => `<div class="card news-card"><div class="news-head"><span class="news-ver">v${esc(n.v)}</span><span class="news-date">${esc(n.d)}</span></div><ul class="news-list">${n.items.map((x: string) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}
  </section>`;
}
function bindNews() { /* static */ }

// ---------- COMMUNITY CHAT ----------
type UC = { id: string; uid: string; nick: string; av: string; role: string; text: string; ts: number; replyTo?: string; reacts?: Record<string, string[]> };
let uchatData: Any = { closed: false, ann: "", banned: [], msgs: [] };
let uchatPres: Any = {};
let uchatTyp: Any = {};
let uchatReply: UC | null = null;
let uchatProfileUid = "";
let uchatTimer: any = null;
let uchatStarted = false;
let uchatLastTyp = 0;
let uchatSending = false;
let ucReactPicker = "";
let uchatAdminOpen = true;
let ucLastCount = 0;
let ucForceScroll = false;
let uchatAnnDraft = "";
let uchatConnected = false;
let uchatMqttBound = false;
let ucAnsweringQuestion = false;
const uchatMsgTopics = new Map<string, string>();
const uchatUsers = new Map<string, number>();
const ucSendTimes: number[] = [];
let ucLastSentText = "";
let ucLastSentAt = 0;
const ucFloodSeen: Record<string, number[]> = {};
const ucFloodMuted: Record<string, number> = {};
const UC_FLOOD = { minGapMs: 1500, shortMs: 10000, shortMax: 5, longMs: 60000, longMax: 15, dupMs: 30000 };
function ucFloodCheck(raw: string): string | null {
  const now = Date.now();
  const text = raw.replace(/\s+/g, " ").trim().toLowerCase();
  while (ucSendTimes.length && now - ucSendTimes[0] > UC_FLOOD.longMs) ucSendTimes.shift();
  const last = ucSendTimes.length ? ucSendTimes[ucSendTimes.length - 1] : 0;
  if (last && now - last < UC_FLOOD.minGapMs) return L("Антифлуд: слишком быстро! Подожди " + Math.ceil((UC_FLOOD.minGapMs - (now - last)) / 1000) + " с.", "Anti-flood: too fast! Wait " + Math.ceil((UC_FLOOD.minGapMs - (now - last)) / 1000) + " s.", "Anti-Flood: zu schnell! Warte " + Math.ceil((UC_FLOOD.minGapMs - (now - last)) / 1000) + " s.", "Antiflood: demasiado rápido. Espera " + Math.ceil((UC_FLOOD.minGapMs - (now - last)) / 1000) + " s.");
  const inShort = ucSendTimes.filter((t) => now - t <= UC_FLOOD.shortMs);
  if (inShort.length >= UC_FLOOD.shortMax) { const wait = Math.ceil((UC_FLOOD.shortMs - (now - inShort[0])) / 1000); return L("Антифлуд: не более " + UC_FLOOD.shortMax + " сообщений за 10 с. Подожди " + wait + " с.", "Anti-flood: max " + UC_FLOOD.shortMax + " messages per 10 s. Wait " + wait + " s.", "Anti-Flood: max. " + UC_FLOOD.shortMax + " Nachrichten pro 10 s. Warte " + wait + " s.", "Antiflood: máx. " + UC_FLOOD.shortMax + " mensajes cada 10 s. Espera " + wait + " s."); }
  if (ucSendTimes.length >= UC_FLOOD.longMax) { const wait = Math.ceil((UC_FLOOD.longMs - (now - ucSendTimes[0])) / 1000); return L("Антифлуд: лимит " + UC_FLOOD.longMax + " сообщений в минуту. Подожди " + wait + " с.", "Anti-flood: limit " + UC_FLOOD.longMax + " messages per minute. Wait " + wait + " s.", "Anti-Flood: Limit " + UC_FLOOD.longMax + " Nachrichten pro Minute. Warte " + wait + " s.", "Antiflood: límite de " + UC_FLOOD.longMax + " mensajes por minuto. Espera " + wait + " s."); }
  if (ucLastSentText && text === ucLastSentText && now - ucLastSentAt < UC_FLOOD.dupMs) return L("Антифлуд: не повторяй одно и то же сообщение.", "Anti-flood: please don't repeat the same message.", "Anti-Flood: wiederhole nicht dieselbe Nachricht.", "Antiflood: no repitas el mismo mensaje.");
  if (/(.)\1{11,}/.test(text)) return L("Антифлуд: слишком много одинаковых символов подряд.", "Anti-flood: too many repeated characters.", "Anti-Flood: zu viele wiederholte Zeichen.", "Antiflood: demasiados caracteres repetidos.");
  if (text.length > 500) return L("Слишком длинное сообщение — до 500 символов.", "Message too long — max 500 characters.", "Nachricht zu lang — max. 500 Zeichen.", "Mensaje demasiado largo — máx. 500 caracteres.");
  return null;
}
function ucFloodAccept(raw: string): void { const now = Date.now(); ucSendTimes.push(now); ucLastSentText = raw.replace(/\s+/g, " ").trim().toLowerCase(); ucLastSentAt = now; }
const UC_EMOJI = ["👍", "❤️", "😂", "🔥", "😮", "😢"];
const UC_AVATARS = ["🎮", "🚀", "😎", "🐺", "🦊", "👾", "🔥", "🌙", "⚡", "🎯", "👑", "🧩"];
const UC_BADWORDS = /(террор|наци|фашист|смерт|убий|путин|трамп|байден|зеленск|политик|войн|пидор|гей|секс|хуй|бля|еба|сука|нахуй|шлюх|ублюд|тварь|распад|сво|цензур|навальн|хохл|москал)/i;
function uchatMe(): any { try { const s = localStorage.getItem("pivo.uchat.me"); return s ? JSON.parse(s) : null; } catch { return null; } }
function uchatSaveMe(me: Any): void { try { localStorage.setItem("pivo.uchat.me", JSON.stringify(me)); } catch { /* ignore */ } }
function uchatOwner(): boolean { const m = uchatMe(); return !!(m && (m.owner === true || ownerPc)); }
function ucBanPush(d: Any, uid: string, nick: string): void {
  if (!Array.isArray(d.banned)) d.banned = [];
  const u = String(uid || ""), lc = String(nick || "").toLowerCase();
  if (!d.banned.some((b: any) => (u && b.uid === u) || (lc && String(b.nick || "").toLowerCase() === lc))) d.banned.push({ uid: u, nick: String(nick || ""), ts: Date.now() });
}
function ucBanDrop(d: Any, uid: string, nick: string): void {
  const u = String(uid || ""), lc = String(nick || "").toLowerCase();
  d.banned = (d.banned || []).filter((b: any) => !((u && b.uid === u) || (lc && String(b.nick || "").toLowerCase() === lc)));
}
function ucBannedBy(uid: string, nick: string): any | null {
  const u = String(uid || ""), lc = String(nick || "").toLowerCase();
  return (uchatData.banned || []).find((b: any) => (u && b.uid === u) || (lc && String(b.nick || "").toLowerCase() === lc)) || null;
}
function ucIsBanned(uid: string, nick: string): boolean { return !!ucBannedBy(uid, nick); }
function ucId(): string { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
function ucParse(txt: string, fb: Any): Any { try { const j = JSON.parse(txt || ""); return j && typeof j === "object" ? j : fb; } catch { return fb; } }
function uchatLoadCache(): void {
  try {
    const s = localStorage.getItem("pivo.uchat.cache");
    if (!s) return;
    const c = JSON.parse(s);
    if (!c || typeof c !== "object") return;
    uchatData = { closed: !!c.closed, ann: typeof c.ann === "string" ? c.ann : "", banned: Array.isArray(c.banned) ? c.banned : [], msgs: Array.isArray(c.msgs) ? c.msgs.slice(-150) : [] };
    const tp = c.topics && typeof c.topics === "object" ? c.topics : {};
    Object.keys(tp).forEach((k: string) => uchatMsgTopics.set(k, String(tp[k])));
  } catch { /* ignore */ }
}
function uchatSaveCache(): void {
  try {
    const topics: Record<string, string> = {};
    uchatMsgTopics.forEach((v, k) => { topics[k] = v; });
    localStorage.setItem("pivo.uchat.cache", JSON.stringify({ closed: !!uchatData.closed, ann: String(uchatData.ann || ""), banned: Array.isArray(uchatData.banned) ? uchatData.banned : [], msgs: (uchatData.msgs || []).slice(-150), topics }));
  } catch { /* ignore */ }
}
function uchatOnEvent(ev: Any): void {
  if (!ev || typeof ev !== "object") return;
  const kind = String(ev.kind || "");
  if (kind === "status") {
    uchatConnected = !!ev.connected;
    if (uchatConnected) {
      uchatUsers.set(deviceId(), Date.now());
      uchatPub(`pivo/stats/u/${deviceId()}`, "1", true);
      uniqueUsers = { ok: true, count: Math.max(uchatUsers.size, Number(teleSummary?.total_unique || 0), uniqueUsers && uniqueUsers.ok ? Number(uniqueUsers.count || 0) : 0) };
      const meS = uchatMe(); if (meS) uchatPing(false);
      if (page === "stats" && !statsLoading) paint(false);
    }
    if (page === "uchat") uchatRenderMsgs();
    return;
  }
  if (kind === "meta") {
    if (!ev.payload) { uchatData.closed = false; uchatData.ann = ""; uchatData.banned = []; }
    else { try { const j = JSON.parse(ev.payload); uchatData.closed = !!j.closed; uchatData.ann = typeof j.ann === "string" ? j.ann : ""; uchatData.banned = Array.isArray(j.banned) ? j.banned : []; } catch { /* ignore */ } }
    uchatSaveCache();
    if (page === "uchat") uchatRenderMsgs();
    return;
  }
  if (kind === "msg") {
    const id = String(ev.id || "");
    if (!id) return;
    if (!ev.payload) { uchatData.msgs = (uchatData.msgs || []).filter((m: UC) => m.id !== id); uchatMsgTopics.delete(id); uchatSaveCache(); if (page === "uchat") uchatRenderMsgs(); return; }
    try {
      const m = JSON.parse(ev.payload);
      if (!m || !m.id) return;
      if (m.role !== "owner" && ucIsBanned(m.uid, m.nick)) return;
      if (!ev.retained && m.uid && m.uid !== (uchatMe()?.uid || "")) {
        const now = Date.now();
        if (ucFloodMuted[m.uid] && ucFloodMuted[m.uid] > now) return;
        const arr = (ucFloodSeen[m.uid] || []).filter((t) => now - t <= 10000);
        arr.push(now); ucFloodSeen[m.uid] = arr;
        if (arr.length > 8) { ucFloodMuted[m.uid] = now + 30000; return; }
      }
      uchatMsgTopics.set(m.id, String(ev.topic || ""));
      const list: UC[] = uchatData.msgs || [];
      const idx = list.findIndex((x: UC) => x.id === m.id);
      if (idx >= 0) list[idx] = m; else list.push(m);
      list.sort((a: UC, b: UC) => Number(a.ts || 0) - Number(b.ts || 0));
      uchatData.msgs = list.slice(-150);
      uchatSaveCache();
      if (page === "uchat") { if (m.uid === (uchatMe()?.uid || "")) ucForceScroll = true; uchatRenderMsgs(); }
    } catch { /* ignore */ }
    return;
  }
  if (kind === "presence") {
    const uid = String(ev.id || "");
    if (ev.payload) { const p = ucParse(ev.payload, {}); if (p && p.nick) { p.ts = Date.now(); uchatPres[uid] = p; } } else delete uchatPres[uid];
    if (page === "uchat") uchatUpdateHeader();
    return;
  }
  if (kind === "typing") {
    const uid = String(ev.id || "");
    if (ev.payload) { const p = ucParse(ev.payload, {}); if (p && p.nick) { p.ts = Date.now(); uchatTyp[uid] = p; } } else delete uchatTyp[uid];
    if (page === "uchat") uchatUpdateTyping();
    return;
  }
  if (kind === "user") {
    const uid = String(ev.id || "");
    if (ev.payload) uchatUsers.set(uid, Date.now()); else uchatUsers.delete(uid);
    uniqueUsers = { ok: true, count: Math.max(uchatUsers.size, Number(teleSummary?.total_unique || 0)) };
    if (page === "stats") paint(false);
    return;
  }
}
function uchatUpdateHeader(): void {
  const top = $("#ucTop"); if (!top) return;
  top.innerHTML = `<span class="uc-online"><i></i>${uchatOnlineCount()} ${esc(L("онлайн", "online", "online", "en línea"))}</span>${uchatData.closed ? ` <span class="uc-closed-chip">${esc(L("закрыт", "closed", "geschlossen", "cerrado"))}</span>` : ""}${uchatConnected ? "" : ` <span class="uc-closed-chip">${esc(L("подключение…", "connecting…", "verbinde…", "conectando…"))}</span>`}`;
}
function uchatUpdateTyping(): void {
  const typ = $("#ucTyp"); if (!typ) return;
  const me = uchatMe(); const names = uchatTypingNames(me);
  typ.innerHTML = names.length ? `<span class="uc-dots"><i></i><i></i><i></i></span> ${esc(names.length === 1 ? `${names[0]} ${L("печатает…", "is typing…", "tippt…", "está escribiendo…")}` : `${names.length} ${L("человек печатают…", "people are typing…", "Personen tippen…", "personas escribiendo…")}`)}` : "";
}
function uchatPub(topic: string, payload: string, retain: boolean): void {
  invite("mqtt_publish", { topic, payload, retain }).catch(() => {});
}
function uchatPing(typing: boolean): void {
  const me = uchatMe(); if (!me || !uchatConnected) return;
  const now = Date.now();
  if (typing) { if (now - uchatLastTyp < 2500) return; uchatLastTyp = now; }
  const base = typing ? "pivo/uchat/typing/" : "pivo/uchat/presence/";
  uchatPub(`${base}${me.uid}`, JSON.stringify({ uid: me.uid, nick: me.nick, av: me.av, owner: !!me.owner, typing }), false);
}
async function startUchatRealtime(): Promise<void> {
  if (uchatMqttBound) return;
  uchatMqttBound = true;
  try { await listen("uchat-event", (e: Any) => {
    const p = e && e.payload ? e.payload : e;
    uchatOnEvent(p);
    // Присутствие: после подключения/реконнекта и периодически.
    if (p && p.kind === "status" && p.connected) { uchatPing(false); }
  }); } catch { /* ignore */ }
  try { await invite("mqtt_start"); } catch { /* ignore */ }
  try { await invite("mqtt_publish", { topic: `pivo/stats/u/${deviceId()}`, payload: "1", retain: true }); } catch { /* ignore */ }
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = setInterval(() => { if (!document.hidden) uchatPing(false); }, 15000);
}
let presenceTimer: any = null;
function uchatOnlineCount(): number {
  const now = Date.now();
  const pres = Object.values(uchatPres || {}).filter((v: any) => v && now - Number(v.ts || 0) < 35000);
  const seen = new Set(pres.map((v: any) => String(v.uid || v.nick || "")));
  if (uchatConnected && !seen.has(String(uchatMe()?.uid || ""))) return pres.length + 1;
  if (uchatConnected && !uchatMe()) return pres.length + 1;
  return pres.length;
}
function uchatTypingNames(me: Any): string[] { const now = Date.now(); return Object.values(uchatTyp).filter((v: any) => v && v.nick && now - Number(v.ts || 0) < 5000 && (!me || v.nick !== me.nick)).map((v: any) => String(v.nick)).slice(0, 3); }
function uchatFirstTs(uid: string): number { let m = 9e15; for (const x of (uchatData.msgs || [])) if (x.uid === uid && x.ts < m) m = x.ts; return m === 9e15 ? Date.now() : m; }
function ucBadge(uid: string, role: string, nick = ""): string {
  if (role === "owner" || isOwnerNick(nick)) return `<span class="uc-verified" title="${esc(L("Этот аккаунт верифицирован", "This account is verified", "Dieses Konto ist verifiziert", "Esta cuenta está verificada"))}">✓</span><span class="uc-dev" title="${esc(L("Разработчик Pivo", "Pivo developer", "Pivo-Next-Entwickler", "Desarrollador de Pivo"))}">&lt;/&gt;</span>`;
  const fresh = Date.now() - uchatFirstTs(uid) < 86400000;
  return fresh ? `<span class="uc-badge new" title="${esc(L("Новый пользователь — меньше суток в чате", "New user — joined less than a day ago", "Neuer Nutzer — weniger als ein Tag im Chat", "Nuevo usuario — menos de un día en el chat"))}">✦ ${esc(L("Новый пользователь", "New user", "Neuer Nutzer", "Nuevo usuario"))}</span>` : `<span class="uc-badge" title="${esc(L("Участник чата", "Chat member", "Chat-Mitglied", "Miembro del chat"))}">${esc(L("Участник", "Member", "Mitglied", "Miembro"))}</span>`;
}
function ucLinkify(text: string): string {
  return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<span class="uc-link" data-uc-url="$1">$1</span>').replace(/\n/g, "<br>");
}
function ucDayKey(ts: number): string { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function ucDateLabel(ts: number): string {
  const d = new Date(ts), now = new Date();
  const k = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  if (k(d) === k(now)) return L("Сегодня", "Today", "Heute", "Hoy");
  const y = new Date(now.getTime() - 86400000);
  if (k(d) === k(y)) return L("Вчера", "Yesterday", "Gestern", "Ayer");
  try { return d.toLocaleDateString(); } catch { return ""; }
}
// ---------- Мотивация в общем чате: XP, уровни, серия, задания дня, вопрос дня, достижения ----------
type UcProg = { xp: number; streak: number; lastBonusDay: string; day: string; msg: number; react: number; reply: number; totalMsg: number; totalReact: number; totalReply: number; answered: string; claimed: string[]; ach: string[] };
const UC_PROG_KEY = "pivo.uchat.progress";
const UC_QUESTIONS: [string, string, string, string][] = [
  ["Какой пресет настроек выбрать для максимального FPS?", "Which settings preset should I pick for maximum FPS?", "Welches Einstellungsprofil soll ich für maximale FPS wählen?", "¿Qué perfil de ajustes elegir para obtener los máximos FPS?"],
  ["Какой FPS у тебя в городе и на каких настройках?", "What FPS do you get in the city and on which settings?", "Welche FPS hast du in der Stadt und mit welchen Einstellungen?", "¿Cuántos FPS tienes en la ciudad y con qué ajustes?"],
  ["Дай один совет новичку, который только запустил GTA VI Recomp.", "Give one tip to a newcomer who just launched GTA VI Recomp.", "Gib einem Neuling einen Tipp, der gerade GTA VI Recomp gestartet hat.", "Da un consejo a un novato que acaba de lanzar GTA VI Recomp."],
  ["Любимая игра всех времён — какая и почему?", "Favorite game of all time — which one and why?", "Lieblingsspiel aller Zeiten — welches und warum?", "Juego favorito de todos los tiempos: ¿cuál y por qué?"],
  ["Какой пресет графики ты ставишь: качество или производительность?", "Which graphics preset do you pick: quality or performance?", "Welche Grafik-Voreinstellung wählst du: Qualität oder Leistung?", "¿Qué preajuste gráfico eliges: calidad o rendimiento?"],
  ["Что тебе больше всего нравится в Pivo?", "What do you like most about Pivo?", "Was gefällt dir an Pivo am meisten?", "¿Qué es lo que más te gusta de Pivo?"],
  ["Расскажи, какую игру ты бы хотел пройти на следующей неделе.", "Tell us which game you want to finish next week.", "Erzähl, welches Spiel du nächste Woche durchspielen willst.", "Cuéntanos qué juego quieres pasarte la próxima semana."],
  ["Какой у тебя ПК: видеокарта, процессор и сколько оперативки?", "What's your PC: GPU, CPU and how much RAM?", "Was für einen PC hast du: GPU, CPU und wie viel RAM?", "¿Qué PC tienes: GPU, CPU y cuánta RAM?"],
];
const UC_ACH: [string, string, string, string, string][] = [
  ["first", "Первый шаг", "First step", "Erster Schritt", "Primer paso"],
  ["talker", "Душа компании", "Life of the party", "Seele der Party", "Alma de la fiesta"],
  ["reactor", "Реактор", "Reactor", "Reaktor", "Reactor"],
  ["helper", "Помощник", "Helper", "Helfer", "Ayudante"],
  ["streak3", "Серия 3 дня", "3-day streak", "3-Tage-Serie", "Racha de 3 días"],
  ["level3", "Уровень 3", "Level 3", "Level 3", "Nivel 3"],
];
function ucLevel(xp: number): number { return 1 + Math.floor(Math.max(0, xp) / 100); }
function ucProgLoad(): UcProg {
  const today = ucDayKey(Date.now());
  let raw: Record<string, any> | null = null;
  try { raw = JSON.parse(localStorage.getItem(UC_PROG_KEY) || "null"); } catch { raw = null; }
  const p: UcProg = {
    xp: Number(raw && raw.xp) || 0,
    streak: Number(raw && raw.streak) || 0,
    lastBonusDay: String(raw && raw.lastBonusDay || ""),
    day: String(raw && raw.day || ""),
    msg: Number(raw && raw.msg) || 0,
    react: Number(raw && raw.react) || 0,
    reply: Number(raw && raw.reply) || 0,
    totalMsg: Number(raw && raw.totalMsg) || 0,
    totalReact: Number(raw && raw.totalReact) || 0,
    totalReply: Number(raw && raw.totalReply) || 0,
    answered: String(raw && raw.answered || ""),
    claimed: raw && Array.isArray(raw.claimed) ? raw.claimed.map(String) : [],
    ach: raw && Array.isArray(raw.ach) ? raw.ach.map(String) : [],
  };
  if (p.day !== today) { p.day = today; p.msg = 0; p.react = 0; p.reply = 0; p.claimed = []; p.answered = ""; }
  return p;
}
function ucProgSave(p: UcProg): void { try { localStorage.setItem(UC_PROG_KEY, JSON.stringify(p)); } catch { /* ignore */ } }
function ucAchTitle(id: string): string { const a = UC_ACH.find((x) => x[0] === id); return a ? L(a[1], a[2], a[3], a[4]) : id; }
function ucUnlockAch(p: UcProg, id: string, newly: string[]): void { if (!p.ach.includes(id)) { p.ach.push(id); newly.push(id); } }
function ucQuestionToday(): [string, string, string, string] {
  const key = ucDayKey(Date.now());
  let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return UC_QUESTIONS[h % UC_QUESTIONS.length];
}
function ucLevelChip(): string {
  const p = ucProgLoad();
  const lvl = ucLevel(p.xp);
  return `<span class="uc-lvl" title="${esc(L("Твой уровень за активность в чате", "Your chat activity level", "Dein Chat-Aktivitätslevel", "Tu nivel de actividad en el chat"))}">Lv.${lvl}</span>`;
}
function ucTopChat(p: UcProg): { nick: string; xp: number; me: boolean }[] {
  const me = uchatMe();
  const mp = new Map<string, { nick: string; count: number }>();
  (uchatData.msgs || []).forEach((m: UC) => { const e = mp.get(m.uid) || { nick: m.nick, count: 0 }; e.count += 1; mp.set(m.uid, e); });
  if (me) { const e = mp.get(me.uid) || { nick: me.nick, count: 0 }; mp.set(me.uid, e); }
  const arr: { nick: string; xp: number; me: boolean }[] = [];
  mp.forEach((v, uid) => { const mine = !!(me && uid === me.uid); arr.push({ nick: v.nick, xp: mine ? p.xp : v.count * 5, me: mine }); });
  arr.sort((a, b) => b.xp - a.xp);
  return arr.slice(0, 5);
}
function uchatHubHtml(): string {
  const me = uchatMe();
  if (!me) return "";
  const p = ucProgLoad();
  const today = ucDayKey(Date.now());
  const lvl = ucLevel(p.xp);
  const inLvl = p.xp - (lvl - 1) * 100;
  const pct = Math.max(0, Math.min(100, inLvl));
  const q = ucQuestionToday();
  const qText = L(q[0], q[1], q[2], q[3]);
  const answered = p.answered === today;
  const bonusGot = p.lastBonusDay === today;
  const streakTxt = p.streak > 0 ? `🔥 ${p.streak}${L(" дн. подряд", "-day streak", " Tage in Folge", " días seguidos")}` : L("серия ещё не начата", "no streak yet", "noch keine Serie", "aún sin racha");
  const quests = [
    { key: "msg", icon: "💬", title: L("Напиши сообщение в чат", "Send a message to the chat", "Schreibe eine Nachricht", "Envía un mensaje al chat"), cur: Math.min(p.msg, 1), goal: 1, reward: 30 },
    { key: "reply", icon: "↩", title: L("Ответь кому-нибудь", "Reply to someone", "Antworte jemandem", "Responde a alguien"), cur: Math.min(p.reply, 1), goal: 1, reward: 25 },
    { key: "react", icon: "😊", title: L("Поставь 3 реакции", "Give 3 reactions", "Gib 3 Reaktionen", "Da 3 reacciones"), cur: Math.min(p.react, 3), goal: 3, reward: 20 },
  ];
  const qHtml = quests.map((qs) => {
    const done = p.claimed.includes(qs.key);
    return `<div class="uc-quest ${done ? "done" : ""}"><div class="uc-quest-ico">${done ? "✅" : qs.icon}</div><div class="uc-quest-main"><div class="uc-quest-title">${esc(qs.title)}</div><div class="uc-quest-meta">${qs.cur}/${qs.goal} · +${qs.reward} XP${done ? " · ✓" : ""}</div></div></div>`;
  }).join("");
  const achHtml = UC_ACH.map((a) => {
    const on = p.ach.includes(a[0]);
    return `<span class="uc-ach-chip ${on ? "on" : ""}" title="${esc(on ? L("Получено", "Unlocked", "Freigeschaltet", "Desbloqueado") : L("Ещё не получено", "Locked", "Noch gesperrt", "Bloqueado"))}">${on ? "🏅 " : "🔒 "}${esc(L(a[1], a[2], a[3], a[4]))}</span>`;
  }).join("");
  const top = ucTopChat(p);
  const topHtml = top.length ? `<div class="uc-lb">🏆 <b>${esc(L("Топ чата", "Chat leaderboard", "Chat-Top", "Top del chat"))}:</b> ${top.map((u, i) => `<span class="${u.me ? "me" : ""}">${i + 1}. ${esc(u.nick)} <i>${u.xp} XP</i></span>`).join(" · ")}</div>` : "";
  const nextHint = lvl >= 1 ? L(`До Lv.${lvl + 1}: ${Math.max(0, 100 - inLvl)} XP`, `To Lv.${lvl + 1}: ${Math.max(0, 100 - inLvl)} XP`, `Bis Lv.${lvl + 1}: ${Math.max(0, 100 - inLvl)} XP`, `Hasta Nv.${lvl + 1}: ${Math.max(0, 100 - inLvl)} XP`) : "";
  return `<div class="uc-hub">
    <div class="uc-hub-left">
      <div class="uc-lvl-big">Lv.${lvl}</div>
      <div class="uc-xp-box">
        <div class="uc-xp-line"><b>${esc(L("Твой прогресс", "Your progress", "Dein Fortschritt", "Tu progreso"))}</b><span>${p.xp} XP</span><span class="uc-streak">${esc(streakTxt)}</span></div>
        <div class="uc-xp-bar"><i style="width:${pct}%"></i></div>
        <div class="uc-xp-hint">${esc(nextHint)} · ${bonusGot ? esc(L("Бонус дня получен ✓", "Daily bonus claimed ✓", "Tagesbonus erhalten ✓", "Bono diario recibido ✓")) : esc(L("Первое сообщение сегодня: +50 XP 🔥", "First message today: +50 XP 🔥", "Erste Nachricht heute: +50 XP 🔥", "Primer mensaje hoy: +50 XP 🔥"))}</div>
      </div>
    </div>
    <div class="uc-hub-right">
      <div class="uc-qod">
        <div class="uc-qod-top"><span>💡 ${esc(L("Вопрос дня", "Question of the day", "Frage des Tages", "Pregunta del día"))} · +30 XP</span></div>
        <div class="uc-qod-text">${esc(qText)}</div>
        ${answered ? `<div class="uc-qod-done">✓ ${esc(L("Ты уже ответил сегодня", "You answered today", "Du hast heute geantwortet", "Ya respondiste hoy"))}</div>` : `<button class="btn small primary" id="ucAnswerQ">${ucAnsweringQuestion ? esc(L("Напиши ответ в чат…", "Write your answer…", "Schreib deine Antwort…", "Escribe tu respuesta…")) : esc(L("Ответить (+30 XP)", "Answer (+30 XP)", "Antworten (+30 XP)", "Responder (+30 XP)"))}</button>`}
      </div>
      <div class="uc-quests">${qHtml}</div>
    </div>
    <div class="uc-hub-bottom"><div class="uc-ach">${achHtml}</div>${topHtml}</div>
  </div>`;
}
function uchatRenderHub(): void {
  const box = $("#ucHub");
  if (!box) return;
  box.innerHTML = uchatHubHtml();
  const ans = $("#ucAnswerQ");
  if (ans) ans.addEventListener("click", () => {
    ucAnsweringQuestion = true;
    uchatRenderHub();
    const inp = $("#ucInput") as HTMLTextAreaElement | null;
    if (inp) { inp.focus(); inp.placeholder = L("Ответь на вопрос дня и получи +30 XP…", "Answer the question of the day for +30 XP…", "Beantworte die Frage des Tages für +30 XP…", "Responde la pregunta del día y gana +30 XP…"); }
  });
}
function ucOnUserMessage(hadReply: boolean): void {
  const p = ucProgLoad();
  const oldLvl = ucLevel(p.xp);
  const today = ucDayKey(Date.now());
  const yKey = ucDayKey(Date.now() - 86400000);
  const bonuses: { amount: number; label: string }[] = [];
  if (p.lastBonusDay !== today) {
    p.streak = p.lastBonusDay === yKey ? p.streak + 1 : 1;
    p.lastBonusDay = today;
    p.xp += 50;
    bonuses.push({ amount: 50, label: L("Бонус дня", "Daily bonus", "Tagesbonus", "Bono diario") });
  }
  p.msg += 1; p.totalMsg += 1;
  if (p.msg <= 20) p.xp += 5;
  if (hadReply) { p.reply += 1; p.totalReply += 1; if (p.reply <= 5) p.xp += 10; }
  if (ucAnsweringQuestion) {
    ucAnsweringQuestion = false;
    if (p.answered !== today) { p.answered = today; p.xp += 30; bonuses.push({ amount: 30, label: L("Ответ на вопрос дня", "Question of the day", "Frage des Tages", "Pregunta del día") }); }
  }
  const claim = (key: string, ok: boolean, reward: number, label: string) => {
    if (ok && !p.claimed.includes(key)) { p.claimed.push(key); p.xp += reward; bonuses.push({ amount: reward, label }); }
  };
  claim("msg", p.msg >= 1, 30, L("Задание: сообщение", "Quest: message", "Aufgabe: Nachricht", "Misión: mensaje"));
  claim("reply", p.reply >= 1, 25, L("Задание: ответ", "Quest: reply", "Aufgabe: Antwort", "Misión: respuesta"));
  claim("react", p.react >= 3, 20, L("Задание: реакции", "Quest: reactions", "Aufgabe: Reaktionen", "Misión: reacciones"));
  const newly: string[] = [];
  ucUnlockAch(p, "first", newly);
  if (p.totalMsg >= 10) ucUnlockAch(p, "talker", newly);
  if (p.totalReact >= 5) ucUnlockAch(p, "reactor", newly);
  if (p.totalReply >= 3) ucUnlockAch(p, "helper", newly);
  if (p.streak >= 3) ucUnlockAch(p, "streak3", newly);
  if (ucLevel(p.xp) >= 3) ucUnlockAch(p, "level3", newly);
  ucProgSave(p);
  const totalBonus = bonuses.reduce((s, b) => s + b.amount, 0);
  const lvlNow = ucLevel(p.xp);
  const msg: string[] = [];
  if (totalBonus > 0) msg.push(`+${totalBonus} XP · ${bonuses.map((b) => b.label).join(" · ")}`);
  if (lvlNow > oldLvl) msg.push(`🎉 ${L("Новый уровень", "Level up", "Neues Level", "Nuevo nivel")} ${lvlNow}!`);
  if (newly.length) msg.push(`🏅 ${L("Достижение", "Achievement", "Erfolg", "Logro")}: ${newly.map(ucAchTitle).join(", ")}`);
  if (msg.length) toast(msg.join(" · "), "ok");
  if (page === "uchat") uchatRenderHub();
}
function ucOnReaction(adding: boolean): void {
  if (!adding) return;
  const p = ucProgLoad();
  p.react += 1; p.totalReact += 1;
  if (p.react <= 10) p.xp += 2;
  let note = "";
  if (p.react >= 3 && !p.claimed.includes("react")) { p.claimed.push("react"); p.xp += 20; note = `+20 XP · ${L("Задание: 3 реакции", "Quest: 3 reactions", "Aufgabe: 3 Reaktionen", "Misión: 3 reacciones")}`; }
  const newly: string[] = [];
  if (p.totalReact >= 5) ucUnlockAch(p, "reactor", newly);
  if (ucLevel(p.xp) >= 3) ucUnlockAch(p, "level3", newly);
  ucProgSave(p);
  const parts: string[] = []; if (note) parts.push(note); if (newly.length) parts.push(`🏅 ${L("Достижение", "Achievement", "Erfolg", "Logro")}: ${newly.map(ucAchTitle).join(", ")}`);
  if (parts.length) toast(parts.join(" · "), "ok");
  if (page === "uchat") uchatRenderHub();
}
function ucMsgHtml(m: UC, me: Any, first = true): string {
  const mine = !!(me && m.uid === me.uid);
  const isOwnerMsg = m.role === "owner";
  const ownView = uchatOwner();
  const time = (() => { try { return new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; } })();
  let reply = "";
  if (m.replyTo) {
    const r = (uchatData.msgs || []).find((x: UC) => x.id === m.replyTo);
    if (r) reply = `<div class="uc-reply"><span>${esc(r.nick)}</span>${esc(String(r.text).slice(0, 90))}</div>`;
  }
  const reactEntries = Object.entries((m.reacts || {}) as Record<string, string[]>).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
  const reacts = reactEntries.map(([e, arr]) => {
    const on = !!(me && arr.includes(me.uid));
    return `<button class="uc-react ${on ? "on" : ""}" data-uc-react="${esc(m.id)}" data-emoji="${esc(e)}">${esc(e)} <b>${arr.length}</b></button>`;
  }).join("");
  const picker = ucReactPicker === m.id ? `<div class="uc-picker">${UC_EMOJI.map((e) => `<button class="uc-pick-e" data-uc-react="${esc(m.id)}" data-emoji="${e}">${e}</button>`).join("")}</div>` : "";
  const banned = ucIsBanned(m.uid, m.nick);
  const admin = ownView ? `<button class="uc-act" data-uc-del="${esc(m.id)}" title="${esc(L("Удалить", "Delete", "Löschen", "Eliminar"))}">${tbIcon("trash")}</button>${m.role === "owner" ? "" : (banned ? `<button class="uc-act" data-uc-unban="${esc(m.uid)}" data-nick="${esc(m.nick)}" title="${esc(L("Разбанить", "Unban", "Entbannen", "Desbanear"))}">${tbIcon("check")}</button>` : `<button class="uc-act" data-uc-ban="${esc(m.uid)}" data-nick="${esc(m.nick)}" title="${esc(L("Забанить", "Ban", "Bannen", "Banear"))}">${tbIcon("ban")}</button>`)}` : "";
  return `<div class="uc-row ${mine ? "mine" : "other"} ${first ? "first" : "cont"} ${isOwnerMsg ? "owner" : ""}">
    ${mine ? "" : (first ? `<div class="uc-av" data-uc-profile="${esc(m.uid)}">${esc(m.av || "👤")}</div>` : `<div class="uc-av-sp"></div>`)}
    <div class="uc-bubble-wrap">
      <div class="uc-main">
        ${first ? `<div class="uc-meta"><span class="uc-nick" data-uc-profile="${esc(m.uid)}">${esc(m.nick)}</span>${ucBadge(m.uid, m.role, m.nick)}${mine ? ucLevelChip() : ""}</div>` : ""}
        ${reply}
        <div class="uc-text">${ucLinkify(m.text)}</div>
        <div class="uc-foot"><span class="uc-time">${time}</span></div>
        ${reacts ? `<div class="uc-reacts">${reacts}</div>` : ""}
      </div>
      <div class="uc-hover">
        <button class="uc-act" data-uc-pick="${esc(m.id)}" title="${esc(L("Реакция", "React", "Reaktion", "Reaccionar"))}">😊</button>
        <button class="uc-act" data-uc-reply="${esc(m.id)}" title="${esc(L("Ответить", "Reply", "Antworten", "Responder"))}">${tbIcon("reply")}</button>
        ${admin}
      </div>
      ${picker}
    </div>
  </div>`;
}function uchatRenderMsgs(): void {
  const box = $("#ucMsgs"); if (!box) return;
  const me = uchatMe();
  const msgs: UC[] = (uchatData.msgs || []).filter((m: UC) => m.role === "owner" || !ucIsBanned(m.uid, m.nick)).slice(-150);
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  const prevTop = box.scrollTop;
  let html = "";
  if (!msgs.length) {
    html = `<div class="uc-empty"><div class="uc-empty-ic">💬</div><div>${esc(L("Сообщений пока нет — напиши первым!", "No messages yet — be the first!", "Noch keine Nachrichten — schreib zuerst!", "Aún no hay mensajes — ¡escribe primero!"))}</div></div>`;
  } else {
    let lastUid = "", lastTs = 0, lastDay = "";
    msgs.forEach((m) => {
      const day = ucDayKey(m.ts);
      if (day !== lastDay) {
        html += `<div class="uc-day"><span>${esc(ucDateLabel(m.ts))}</span></div>`;
        lastDay = day; lastUid = ""; lastTs = 0;
      }
      const first = m.uid !== lastUid || m.ts - lastTs > 300000 || !!m.replyTo;
      html += ucMsgHtml(m, me, first);
      lastUid = m.uid; lastTs = m.ts;
    });
  }
  box.innerHTML = html;
  if (ucForceScroll || atBottom || ucLastCount === 0) box.scrollTop = box.scrollHeight; else box.scrollTop = prevTop;
  ucForceScroll = false; ucLastCount = msgs.length;
  const top = $("#ucTop");
  if (top) top.innerHTML = `<span class="uc-online"><i></i>${uchatOnlineCount()} ${esc(L("онлайн", "online", "online", "en línea"))}</span>${uchatData.closed ? ` <span class="uc-closed-chip">${esc(L("закрыт", "closed", "geschlossen", "cerrado"))}</span>` : ""}`;
  const typ = $("#ucTyp");
  if (typ) {
    const names = uchatTypingNames(me);
    typ.innerHTML = names.length ? `<span class="uc-dots"><i></i><i></i><i></i></span> ${esc(names.length === 1 ? `${names[0]} ${L("печатает…", "is typing…", "tippt…", "está escribiendo…")}` : `${names.length} ${L("человек печатают…", "people are typing…", "Personen tippen…", "personas escribiendo…")}`)}` : "";
  }
  const ban = $("#ucBanner");
  if (ban) ban.innerHTML = (uchatData.ann ? `<div class="uc-ann">📢 ${esc(uchatData.ann)}</div>` : "") + (uchatData.closed ? `<div class="uc-closed">${esc(L("Чат временно закрыт администратором. Писать могут только администраторы.", "The chat is temporarily closed by an admin. Only admins can send messages.", "Chat ist vorübergehend geschlossen. Nur Admins können schreiben.", "Chat cerrado temporalmente. Solo los admins pueden escribir."))}</div>` : "");
  const meNow = uchatMe();
  const inp = $("#ucInput") as HTMLTextAreaElement | null;
  const sb = $("#ucSend") as HTMLButtonElement | null;
  const bannedMe = !!(meNow && ucIsBanned(meNow.uid, meNow.nick));
  const canWrite = !!meNow && !bannedMe && (!uchatData.closed || uchatOwner());
  if (inp) {
    inp.disabled = !canWrite;
    inp.placeholder = bannedMe ? L("Вы забанены и не можете писать.", "You are banned and cannot send messages.", "Du bist gebannt und kannst nicht schreiben.", "Estás baneado y no puedes escribir.") : uchatData.closed && !uchatOwner() ? L("Чат закрыт", "Chat is closed", "Chat ist geschlossen", "Chat cerrado") : L("Написать сообщение…", "Write a message…", "Nachricht schreiben…", "Escribir mensaje…");
  }
  if (sb) sb.disabled = !canWrite;
  const rb = $("#ucReplyBar");
  if (rb) rb.innerHTML = uchatReply ? `<div class="uc-repbar">↩ <span>${esc(L("Ответ", "Reply", "Antwort", "Respuesta"))}</span> <b>${esc(uchatReply.nick)}</b>: ${esc(String(uchatReply.text).slice(0, 70))} <button class="uc-x" id="ucReplyCancel">✕</button></div>` : "";
  uchatRenderHub();
  uchatRenderProfile();
  uchatRenderAdmin();
}function uchatRenderProfile(): void {
  const el = $("#ucProfile"); if (!el) return;
  if (!uchatProfileUid) { el.innerHTML = ""; return; }
  const msgs: UC[] = uchatData.msgs || [];
  const m = msgs.find((x) => x.uid === uchatProfileUid);
  if (!m) { el.innerHTML = ""; uchatProfileUid = ""; return; }
  const fresh = Date.now() - uchatFirstTs(m.uid) < 86400000;
  const status = m.role === "owner" ? L("Разработчик", "Developer", "Entwickler", "Desarrollador") : fresh ? L("Новый пользователь", "New user", "Neuer Nutzer", "Nuevo usuario") : L("Участник", "Member", "Mitglied", "Miembro");
  const cnt = msgs.filter((x) => x.uid === m.uid).length;
  const isOwnerView = uchatOwner();
  const banned = ucIsBanned(m.uid, m.nick);
  const delBtn = `<button class="btn small ghost" id="ucProfDel">${esc(L("Удалить сообщения", "Delete messages", "Nachrichten löschen", "Borrar mensajes"))}</button>`;
  const banBtns = isOwnerView ? `<div class="row-btns">${m.role === "owner" ? "" : (banned ? `<button class="btn small ghost" id="ucProfUnban">${esc(L("Разбанить", "Unban", "Entbannen", "Desbanear"))}</button>` : `<button class="btn small ghost" id="ucProfBan">${esc(L("Забанить", "Ban", "Bannen", "Banear"))}</button>`)}${delBtn}</div>` : "";
  el.innerHTML = `<div class="card uc-prof"><div class="uc-prof-av">${esc(m.av || "👤")}</div><div class="uc-prof-nick">${esc(m.nick)} ${ucBadge(m.uid, m.role, m.nick)}</div><div class="uc-prof-sub">${esc(status)} · ${cnt} ${esc(L("сообщений", "messages", "Nachrichten", "mensajes"))}</div><div class="uc-prof-sub">ID ${esc(String(m.uid).slice(0, 8))}</div><div class="row-btns"><button class="btn small primary" id="ucProfReply">${esc(L("Ответить", "Reply", "Antworten", "Responder"))}</button><button class="btn small ghost" id="ucProfClose">✕</button></div>${banBtns}</div>`;
  $("#ucProfReply")?.addEventListener("click", () => { uchatReply = m; uchatProfileUid = ""; uchatRenderMsgs(); });
  $("#ucProfClose")?.addEventListener("click", () => { uchatProfileUid = ""; uchatRenderProfile(); });
  $("#ucProfBan")?.addEventListener("click", async () => { await uchatMutate((d) => ucBanPush(d, m.uid, m.nick)); toast(L("Пользователь забанен: ", "User banned: ", "Nutzer gebannt: ", "Usuario baneado: ") + m.nick, "ok"); });
  $("#ucProfUnban")?.addEventListener("click", async () => { await uchatMutate((d) => ucBanDrop(d, m.uid, m.nick)); toast(L("Пользователь разбанен: ", "User unbanned: ", "Nutzer entbannt: ", "Usuario desbaneado: ") + m.nick, "ok"); });
  $("#ucProfDel")?.addEventListener("click", async () => { const targets = (uchatData.msgs || []).filter((x: UC) => x.uid === m.uid); for (const tt of targets) ucDeleteMsg(tt); uchatProfileUid = ""; uchatRenderMsgs(); });
}
function uchatRenderAdmin(): void {
  const el = $("#ucAdmin"); if (!el) return;
  if (!uchatOwner()) { el.innerHTML = ""; return; }
  const bans: any[] = uchatData.banned || [];
  const banLabel = (b: any) => b.nick || String(b.uid || "").slice(0, 8) || "?";
  el.innerHTML = `<div class="card uc-admin"><button class="uc-admin-toggle" id="ucAdminToggle"><span>${tbIcon("shield")} ${esc(L("Админ-панель", "Admin panel", "Admin-Panel", "Panel de admin"))}${bans.length ? ` · ${bans.length}` : ""}</span><span>${uchatAdminOpen ? "▾" : "▸"}</span></button>${uchatAdminOpen ? `<div class="uc-admin-body"><div class="uc-admin-hint">${esc(L("Забанить: наведи курсор на сообщение и нажми 🚫 или открой профиль по клику на ник. Разбанить можно здесь или в профиле.", "To ban someone, hover over their message and click 🚫, or open their profile by clicking the nickname. You can unban here or in the profile.", "Bannen: Maus über die Nachricht und 🚫 anklicken oder das Profil per Klick auf den Nick öffnen. Entbannen hier oder im Profil.", "Para banear: pasa el cursor sobre el mensaje y pulsa 🚫 o abre el perfil haciendo clic en el apodo. Desbanear aquí o en el perfil."))}</div><div class="row-btns"><input class="input" id="ucBanNick" maxlength="20" placeholder="${esc(L("Забанить по нику…", "Ban by nickname…", "Nach Nickname bannen…", "Banear por apodo…"))}"/><button class="btn small ghost" id="ucBanBtn">${tbIcon("ban")} ${esc(L("Забанить", "Ban", "Bannen", "Banear"))}</button></div><div class="row-btns"><button class="btn small" id="ucToggleClose">${uchatData.closed ? esc(L("Открыть чат", "Open chat", "Chat öffnen", "Abrir chat")) : esc(L("Закрыть чат", "Close chat", "Chat schließen", "Cerrar chat"))}</button><input class="input" id="ucAnnInput" placeholder="${esc(L("Текст объявления…", "Announcement text…", "Ankündigungstext…", "Texto del anuncio…"))}" value="${esc(uchatAnnDraft || uchatData.ann || "")}"/><button class="btn small primary" id="ucAnnBtn">${tbIcon("send")} ${esc(L("Объявить", "Announce", "Ankündigen", "Anunciar"))}</button></div>${bans.length ? `<div class="uc-bans">${bans.map((b: any) => `<span class="uc-ban-chip">${esc(banLabel(b))} <button class="uc-x" data-uc-unban="${esc(b.uid || "")}" data-nick="${esc(b.nick || "")}" title="${esc(L("Разбанить", "Unban", "Entbannen", "Desbanear"))}">✕</button></span>`).join("")}</div>` : ""}</div>` : ""}</div>`;
  $("#ucAdminToggle")?.addEventListener("click", () => { uchatAdminOpen = !uchatAdminOpen; if (uchatAdminOpen) uchatAnnDraft = uchatData.ann || ""; uchatRenderAdmin(); });
  $("#ucAnnInput")?.addEventListener("input", (e: Event) => { uchatAnnDraft = (e.target as HTMLInputElement).value; });
  $("#ucToggleClose")?.addEventListener("click", async () => { await uchatMutate((d) => { d.closed = !d.closed; }); });
  $("#ucAnnBtn")?.addEventListener("click", async () => { const v = (($("#ucAnnInput") as HTMLInputElement | null)?.value || "").trim().slice(0, 200); uchatAnnDraft = v; await uchatMutate((d) => { d.ann = v; }); });
  $("#ucBanBtn")?.addEventListener("click", async () => {
    const inp = $("#ucBanNick") as HTMLInputElement | null;
    const nick = (inp?.value || "").trim();
    if (!nick) { toast(L("Укажи ник для бана", "Enter a nickname to ban", "Nickname zum Bannen eingeben", "Indica un apodo para banear"), "warn"); return; }
    if (isOwnerNick(nick)) { toast(L("Нельзя забанить владельца", "You cannot ban the owner", "Der Besitzer kann nicht gebannt werden", "No se puede banear al propietario"), "warn"); return; }
    await uchatMutate((d) => ucBanPush(d, "", nick));
    if (inp) inp.value = "";
    toast(L("Пользователь забанен: ", "User banned: ", "Nutzer gebannt: ", "Usuario baneado: ") + nick, "ok");
  });
  el.querySelectorAll<HTMLElement>("[data-uc-unban]").forEach((b) => b.addEventListener("click", async () => {
    const uid = b.dataset.ucUnban || "", nick = b.dataset.nick || "";
    await uchatMutate((d) => ucBanDrop(d, uid, nick));
    toast(L("Пользователь разбанен: ", "User unbanned: ", "Nutzer entbannt: ", "Usuario desbaneado: ") + (nick || uid), "ok");
  }));
}
function ucMsgTopic(m: UC): string { return uchatMsgTopics.get(m.id) || `pivo/uchat/msg/${String(m.ts).padStart(13, "0")}-${m.id}`; }
function ucPubMsg(m: UC): void { const tp = ucMsgTopic(m); uchatMsgTopics.set(m.id, tp); uchatPub(tp, JSON.stringify(m), true); uchatSaveCache(); }
function ucDeleteMsg(m: UC): void { uchatPub(ucMsgTopic(m), "", true); uchatData.msgs = (uchatData.msgs || []).filter((x: UC) => x.id !== m.id); uchatMsgTopics.delete(m.id); uchatSaveCache(); }
async function uchatMutate(fn: (d: Any) => void): Promise<void> {
  fn(uchatData);
  const meta = { closed: !!uchatData.closed, ann: String(uchatData.ann || ""), banned: Array.isArray(uchatData.banned) ? uchatData.banned : [] };
  uchatPub("pivo/uchat/meta", JSON.stringify(meta), true);
  uchatSaveCache();
  if (page === "uchat") uchatRenderMsgs();
}function uchatSetupHtml(): string {
  return `<div class="card uc-setup" id="ucSetup">
    <div class="uc-av-preview" id="ucAvPreview">${UC_AVATARS[0]}</div>
    <div class="uc-setup-title">${esc(L("Добро пожаловать в общий чат", "Welcome to the general chat", "Willkommen im allgemeinen Chat", "Bienvenido al chat general"))}</div>
    <div class="uc-setup-sub">${esc(L("Выбери аватар и ник — они останутся с тобой навсегда. Общайся, ставь реакции и отвечай на сообщения.", "Pick an avatar and nickname — they'll stay with you forever. Chat, react and reply to messages.", "Wähle Avatar und Nickname — sie bleiben für immer. Chatte, reagiere und antworte.", "Elige avatar y nick — se quedan contigo para siempre. Chatea, reacciona y responde."))}</div>
    <div class="uc-setup-sub" style="color:#fca5a5">${esc(L("Запрещены оскорбления, политика, реклама и никнеймы с руганью.", "Insults, politics, ads and offensive nicknames are forbidden.", "Beleidigungen, Politik, Werbung und beleidigende Nicknames sind verboten.", "Insultos, política, anuncios y nicks ofensivos están prohibidos."))}</div>
    <div class="uc-av-row" id="ucAvRow">${UC_AVATARS.map((e, i) => `<button class="uc-av-pick ${i === 0 ? "on" : ""}" data-av="${e}">${e}</button>`).join("")}</div>
    <input class="uc-field" id="ucNick" maxlength="20" placeholder="${esc(L("Ник (2–20 символов)", "Nickname (2–20 chars)", "Nickname (2–20 Zeichen)", "Nick (2–20 caracteres)"))}"/>
    <input class="uc-field" id="ucCode" type="password" placeholder="${esc(L("Код владельца (если есть)", "Owner code (if any)", "Besitzercode (falls vorhanden)", "Código de dueño (si existe)"))}"/>
    <div class="row-btns"><button class="btn primary" id="ucSetupSave">${esc(L("Войти в чат", "Join chat", "Chat beitreten", "Entrar al chat"))}</button></div>
    <div class="hint" id="ucSetupErr"></div>
  </div>`;
}function renderUchat(): string {
  const me = uchatMe();
  const chat = `<div class="card uc-card">
    <div class="uc-head">
      <div class="uc-chat-av">${stIcon("uchat")}</div>
      <div class="uc-head-info"><div class="uc-head-title">${esc(L("Общий чат", "General chat", "Allgemeiner Chat", "Chat general"))}</div><div class="uc-head-sub" id="ucTop"></div></div>
      <div class="uc-head-actions"><button class="uc-icon-btn" id="ucRefresh" title="${esc(t("refresh"))}">${tbIcon("refresh")}</button></div>
    </div>
    <div id="ucBanner"></div>
    <div id="ucHub"></div>
    <div class="uc-msgs" id="ucMsgs"></div>
    <div class="uc-typing-row"><div class="uc-typing" id="ucTyp"></div></div>
    <div id="ucReplyBar"></div>
    <div class="uc-composer">
      <textarea class="chat-input" id="ucInput" rows="1" maxlength="500" placeholder="${esc(L("Написать сообщение…", "Write a message…", "Nachricht schreiben…", "Escribir mensaje…"))}"></textarea>
      <button class="btn primary uc-send" id="ucSend" title="${esc(t("chat.send"))}">${tbIcon("send")}</button>
    </div>
  </div>`;
  return `<section class="page uchat-page"><div class="uc-shell">${me ? chat : uchatSetupHtml()}${me ? `<div id="ucProfile"></div>` : ""}</div>${me ? `<div id="ucAdmin"></div>` : ""}</section>`;
}async function uchatTick(): Promise<void> {
  if (page !== "uchat" || document.hidden) return;
  uchatRenderMsgs();
  uchatPing(false);
}function bindUchat(): void {
  const me = uchatMe();
  if (!me) {
    let pickAv = UC_AVATARS[0];
    document.querySelectorAll<HTMLElement>(".uc-av-pick").forEach((b) => b.addEventListener("click", () => {
      pickAv = b.dataset.av || UC_AVATARS[0];
      document.querySelectorAll<HTMLElement>(".uc-av-pick").forEach((x) => x.classList.toggle("on", x === b));
      playCue("click");
    }));
    $("#ucSetupSave")?.addEventListener("click", async () => {
      const nick = (($("#ucNick") as HTMLInputElement | null)?.value || "").trim();
      const code = (($("#ucCode") as HTMLInputElement | null)?.value || "").trim();
      const errEl = $("#ucSetupErr");
      const fail = (s: string) => { if (errEl) errEl.textContent = s; playCue("warn"); };
      if (nick.length < 2 || nick.length > 20) return fail(L("Ник: от 2 до 20 символов", "Nickname must be 2–20 characters long", "Nickname: 2–20 Zeichen", "Nick: 2–20 caracteres"));
      if (!/^[A-Za-zА-Яа-яЁё0-9_ .-]+$/.test(nick)) return fail(L("Ник: только буквы, цифры, _ . -", "Nickname may contain only letters, digits, spaces and _ . -", "Nickname: nur Buchstaben, Ziffern, _ . -", "Nick: solo letras, números, _ . -"));
      if (UC_BADWORDS.test(nick)) return fail(L("Такой ник запрещён: правила чата.", "This nickname is not allowed — see the chat rules.", "Dieser Nickname ist nicht erlaubt.", "Este nick no está permitido."));
      let owner = ownerPc;
      if (code) { try { const oc = await invite("owner_code"); if (String(oc) === code) owner = true; else return fail(L("Неверный код владельца", "Wrong owner code", "Falscher Besitzercode", "Código de dueño incorrecto")); } catch { /* ignore */ } }
      if (isOwnerNick(nick) && !owner) return fail(L("Этот ник занят.", "This nickname is taken.", "Dieser Nickname ist vergeben.", "Este nick está ocupado."));
      const nm = { uid: "u" + ucId(), nick, av: pickAv, owner };
      uchatSaveMe(nm); playCue("ok"); paint(false);
    });
  }
  const me2 = uchatMe();
  startUchatRealtime().catch(() => {}); if (me2) { uchatPing(false); }
  const send = async () => {
    const inp = $("#ucInput") as HTMLTextAreaElement | null;
    const text = (inp?.value || "").trim();
    if (!text || uchatSending) return;
    const me3 = uchatMe(); if (!me3) return;
    if (text.length > 500) return;
    uchatSending = true;
    try {
      const banned = ucIsBanned(me3.uid, me3.nick);
      if (banned) { toast(L("Вы забанены в чате.", "You are banned from the chat.", "Du bist im Chat gebannt.", "Estás baneado en el chat."), "warn"); return; }
      if (uchatData.closed && !uchatOwner()) { toast(L("Чат закрыт администратором.", "The chat is closed by an admin.", "Chat ist geschlossen.", "Chat cerrado por el admin."), "warn"); return; }
      const flood = ucFloodCheck(text);
      if (flood) { toast(flood, "warn"); playCue("warn"); return; }
      const hadReply = !!uchatReply;
      const msg: UC = { id: "m" + ucId(), uid: me3.uid, nick: me3.nick, av: me3.av, role: uchatOwner() ? "owner" : "user", text, ts: Date.now(), replyTo: uchatReply?.id };
      uchatData.msgs = [...(uchatData.msgs || []), msg].sort((a: UC, b: UC) => a.ts - b.ts).slice(-150);
      ucPubMsg(msg); ucFloodAccept(text);
      ucOnUserMessage(hadReply);
      if (inp) { inp.value = ""; inp.style.height = "auto"; }
      uchatReply = null;
      playCue("ok");
      uchatRenderMsgs();
      const b = $("#ucMsgs"); if (b) b.scrollTop = b.scrollHeight;
    } catch (e) { toast(String(e), "warn"); }
    finally { uchatSending = false; }
  };
  $("#ucSend")?.addEventListener("click", send);
  ($("#ucInput") as HTMLTextAreaElement | null)?.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  ($("#ucInput") as HTMLTextAreaElement | null)?.addEventListener("input", (e: Event) => { const el = e.target as HTMLTextAreaElement; el.style.height = "auto"; el.style.height = Math.min(120, el.scrollHeight) + "px"; uchatPing(true); });
  $("#ucRefresh")?.addEventListener("click", () => { uchatTick().catch(() => {}); });
  const msgsBox = $("#ucMsgs");
  if (msgsBox && !msgsBox.dataset.bound) {
    msgsBox.dataset.bound = "1";
    msgsBox.addEventListener("click", async (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      const me4 = uchatMe();
      if (el.closest(".uc-dev")) { toast(L("Разработчик Pivo", "Pivo developer", "Pivo-Next-Entwickler", "Desarrollador de Pivo"), "ok"); return; }
      if (el.closest(".uc-verified")) { toast(L("Этот аккаунт верифицирован", "This account is verified", "Dieses Konto ist verifiziert", "Esta cuenta está verificada"), "ok"); return; }
      const link = el.closest(".uc-link") as HTMLElement | null;
      if (link) { e.preventDefault(); openUrl(link.dataset.ucUrl || ""); return; }
      const prof = el.closest("[data-uc-profile]") as HTMLElement | null;
      if (prof && el.classList.contains("uc-av") || prof && el.classList.contains("uc-nick")) { uchatProfileUid = prof!.dataset.ucProfile || ""; uchatRenderProfile(); return; }
      const pickBtn = el.closest("[data-uc-pick]") as HTMLElement | null;
      if (pickBtn) { const id = pickBtn.dataset.ucPick || ""; ucReactPicker = ucReactPicker === id ? "" : id; uchatRenderMsgs(); return; }
      const rep = el.closest("[data-uc-react]") as HTMLElement | null;
      if (rep && me4) {
        const mm = (uchatData.msgs || []).find((x: UC) => x.id === rep.dataset.ucReact); if (mm) { if (!mm.reacts) mm.reacts = {}; const arr: string[] = mm.reacts[rep.dataset.emoji || ""] || []; const i = arr.indexOf(me4.uid); const adding = i < 0; if (i >= 0) arr.splice(i, 1); else arr.push(me4.uid); if (arr.length) mm.reacts[rep.dataset.emoji || ""] = arr; else delete mm.reacts[rep.dataset.emoji || ""]; ucPubMsg(mm); if (adding) ucOnReaction(true); uchatRenderMsgs(); }
        ucReactPicker = "";
        return;
      }
      const rb = el.closest("[data-uc-reply]") as HTMLElement | null;
      if (rb) { const m = (uchatData.msgs || []).find((x: UC) => x.id === rb.dataset.ucReply); if (m) { uchatReply = m; uchatRenderMsgs(); } return; }
      const del = el.closest("[data-uc-del]") as HTMLElement | null;
      if (del && uchatOwner()) { const mm = (uchatData.msgs || []).find((x: UC) => x.id === del.dataset.ucDel); if (mm) { ucDeleteMsg(mm); uchatRenderMsgs(); } return; }
      const ban = el.closest("[data-uc-ban]") as HTMLElement | null;
      if (ban && uchatOwner()) { const uid = ban.dataset.ucBan || "", nick = ban.dataset.nick || ""; await uchatMutate((d) => ucBanPush(d, uid, nick)); toast(L("Пользователь забанен: ", "User banned: ", "Nutzer gebannt: ", "Usuario baneado: ") + nick, "ok"); return; }
      const unb = el.closest("[data-uc-unban]") as HTMLElement | null;
      if (unb && uchatOwner()) { const uid = unb.dataset.ucUnban || "", nick = unb.dataset.nick || ""; await uchatMutate((d) => ucBanDrop(d, uid, nick)); toast(L("Пользователь разбанен: ", "User unbanned: ", "Nutzer entbannt: ", "Usuario desbaneado: ") + (nick || uid), "ok"); return; }
    });
  }
  const rbBox = $("#ucReplyBar");
  if (rbBox && !rbBox.dataset.bound) { rbBox.dataset.bound = "1"; rbBox.addEventListener("click", (e: MouseEvent) => { if ((e.target as HTMLElement).id === "ucReplyCancel") { uchatReply = null; uchatRenderMsgs(); } }); }
  if (!uchatStarted) { uchatStarted = true; }
  uchatTick().catch(() => {});
  if (uchatTimer) clearInterval(uchatTimer);
  uchatTimer = setInterval(() => { uchatTick().catch(() => {}); }, 4000);
}

// ---------- boot ----------
async function boot() {
  try {
    document.documentElement.dataset.design = localStorage.getItem("pivo.skin") || "pivo";
  } catch { /* ignore */ }
  try {
    const savedLang = localStorage.getItem("pivo.lang");
    if (savedLang) setLang(savedLang);
  } catch { /* ignore */ }
  splashSet("splash.loading", 6);
  await sleep(40);
  // show window early so the splash is visible while data is loading
  try { await invoke("ui_ready"); } catch { /* ignore */ }
  const t0 = Date.now();
  await sleep(120);
  splashSet("splash.runners", 22);
  await sleep(120);
  try {
    const data = await invite("bootstrap");
    version = data.version || VERSION_FALLBACK;
    const sv = $("#splashVer");
    if (sv) sv.textContent = "v" + version;
    cfg = { ...cfg, ...(data.cfg || {}) };
    applySkin();
    setLang(cfg.lang || "en");
    runners = data.runners || [];
    runtime = data.runtime || "";
    runtimeKind = data.runtime_kind || "none";
    gameDir = data.game_dir || "";
    if (data.profile) profile = { ...profile, ...data.profile };
    aiProvider = resolveAiProvider(cfg.ai_provider);
  } catch (e) {
    console.error("bootstrap failed", e);
  }
  splashSet("splash.game", 58);
  await sleep(140);
  splashSet("splash.profile", 80);
  overlayVisible = !!cfg.overlay;
  try { ownerPc = !!(await invite("is_owner_pc")); } catch { ownerPc = false; }
  uchatLoadCache();
  await pollSystem();
  buildShell();
  booted = true;
  try {
    startSaverWatcher();
    initWinterFx();
  } catch { /* ignore */ }
  splashSet("splash.ready", 100);
  await navigate("home");
  const wait = Math.max(0, 1900 - (Date.now() - t0));
  if (wait > 0) await sleep(wait);
  hideSplash();
  try {
    if (localStorage.getItem("pivo.seenVersion") !== version) setTimeout(() => { if (!($("#modal")?.classList.contains("open"))) showWhatsNew(); }, 500);
  } catch { /* ignore */ }
  if (overlayVisible) { try { await invite("overlay_toggle", { show: true }); } catch { /* ignore */ } }
  $("#btnOverlayTop")?.classList.toggle("on", overlayVisible);
  pollSystem();
  refreshLog();
  checkUpdates(false).then(() => { if (updateInfo.has) showUpdateModal(); });
  setInterval(async () => { await checkUpdates(false); if (updateInfo.has && !($("#modal")?.classList.contains("open"))) showUpdateModal(); }, 10 * 60 * 1000);
  window.addEventListener("focus", async () => { if (updateInfo.kind === "done" && !updateInfo.has) { await checkUpdates(false); if (updateInfo.has) showUpdateModal(); } });
  try { const gs = await invite("game_status"); await handleGameStatus(gs); } catch { /* ignore */ }
  startupNotifications();
  telemetryBoot();
  startUchatRealtime().catch(() => {});
  setInterval(async () => {
    if (document.hidden) return;
    try { const gs = await invite("game_status"); await handleGameStatus(gs); } catch { /* ignore */ }
  }, 1500);
  setInterval(() => { if (!document.hidden) pollSystem(); }, 3000);
  setInterval(() => {
    if (document.hidden) return;
    if (page === "home" || page === "logs") refreshLog();
  }, 3000);
}

boot();

// keep TypeScript happy about unused import in some paths
export type { Lang };
