import { invoke } from "@tauri-apps/api/core";
import "./overlay.css";

type Any = Record<string, any>;

const theme = (() => { try { return localStorage.getItem("pivo.theme") || "vice"; } catch { return "vice"; } })();
let lang = (() => { try { return localStorage.getItem("pivo.lang") || "en"; } catch { return "en"; } })();
document.documentElement.dataset.theme = theme;
document.documentElement.lang = lang;

function applyPalette() {
  try {
    const p = JSON.parse(localStorage.getItem("pivo.palette") || "{}");
    const r = document.documentElement.style;
    const rgba = (hex: string, a: number) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return `rgba(255,122,26,${a})`; const n = parseInt(m[1], 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
    if (theme === "custom" && p && p.accent) {
      r.setProperty("--accent", p.accent); r.setProperty("--accent-soft", rgba(p.accent, 0.2));
      if (p.accent2) { r.setProperty("--accent2", p.accent2); r.setProperty("--accent2-soft", rgba(p.accent2, 0.2)); }
    } else {
      ["--accent", "--accent2", "--accent-soft", "--accent2-soft"].forEach((k) => r.removeProperty(k));
    }
  } catch { /* ignore */ }
}
applyPalette();
window.addEventListener("storage", (event) => {
  if (event.key && ["pivo.lang", "pivo.theme", "pivo.palette", "pivo.skin"].includes(event.key)) location.reload();
});

const TXT: Record<string, Record<string, string>> = {
  ru: {
    live: "В ИГРЕ", idle: "ЛАУНЧЕР", gpuLoad: "ЗАГРУЗКА GPU", gpu: "GPU", cpu: "CPU", vram: "VRAM", ram: "RAM", temp: "Температура",
    gpuLimit: "GPU — узкое место", gpuHint: "Снизьте режим апскейлера или масштаб отрисовки",
    cpuLimit: "CPU — узкое место", cpuHint: "Закройте фоновые приложения",
    balanced: "Нагрузка сбалансирована", balancedHint: "Есть запас производительности",
    noGpu: "Нет данных GPU", noGpuHint: "Проверьте драйвер NVIDIA",
    avg: "Среднее", peak: "Пик", low: "Минимум", noData: "—", ready: "ГОТОВ",
  },
  en: {
    live: "IN GAME", idle: "LAUNCHER", gpuLoad: "GPU LOAD", gpu: "GPU", cpu: "CPU", vram: "VRAM", ram: "RAM", temp: "Temperature",
    gpuLimit: "GPU is the limit", gpuHint: "Lower the upscaling mode or render scale",
    cpuLimit: "CPU is the limit", cpuHint: "Close background applications",
    balanced: "Load is balanced", balancedHint: "Headroom available",
    noGpu: "No GPU data", noGpuHint: "Check the NVIDIA driver",
    avg: "Average", peak: "Peak", low: "Lowest", noData: "—", ready: "READY",
  },
  de: {
    live: "IM SPIEL", idle: "LAUNCHER", gpuLoad: "GPU-LAST", gpu: "GPU", cpu: "CPU", vram: "VRAM", ram: "RAM", temp: "Temperatur",
    gpuLimit: "GPU ist der Flaschenhals", gpuHint: "Upscaler-Modus oder Render-Skalierung senken",
    cpuLimit: "CPU ist der Flaschenhals", cpuHint: "Hintergrund-Apps schließen",
    balanced: "Last ist ausgewogen", balancedHint: "Leistungsreserve vorhanden",
    noGpu: "Keine GPU-Daten", noGpuHint: "NVIDIA-Treiber prüfen",
    avg: "Schnitt", peak: "Spitze", low: "Minimum", noData: "—", ready: "BEREIT",
  },
  es: {
    live: "EN JUEGO", idle: "LAUNCHER", gpuLoad: "CARGA GPU", gpu: "GPU", cpu: "CPU", vram: "VRAM", ram: "RAM", temp: "Temperatura",
    gpuLimit: "La GPU es el límite", gpuHint: "Baja el modo de escalado o la escala de render",
    cpuLimit: "La CPU es el límite", cpuHint: "Cierra aplicaciones en segundo plano",
    balanced: "Carga equilibrada", balancedHint: "Hay margen de rendimiento",
    noGpu: "Sin datos de GPU", noGpuHint: "Revisa el controlador NVIDIA",
    avg: "Media", peak: "Pico", low: "Mínimo", noData: "—", ready: "LISTO",
  },
};
const tx = () => TXT[lang] || TXT.en;

const root = document.getElementById("ov")!;
root.innerHTML = `
<div class="ov-panel">
  <header class="ov-top">
    <div class="ov-brand">
      <img class="ov-logo" src="/media/avatar.png" alt="Pivo" />
      <span class="ov-name">Pivo</span>
      <span class="ov-sub">NEXT</span>
    </div>
    <div class="ov-state" id="ovState" data-on="0">
      <span class="ov-dot"></span><span id="ovStateTxt">${tx().idle}</span>
      <span class="ov-sep">·</span>
      <span class="ov-timer" id="ovTimer">00:00</span>
    </div>
  </header>

  <section class="ov-hero">
    <div class="ov-big">
      <span class="ov-big-num" id="gUtil">—</span><span class="ov-big-unit">%</span>
    </div>
    <div class="ov-verdict">
      <div class="ov-k">${tx().gpuLoad}</div>
      <div class="ov-verdict-title" id="ovVerdict">${tx().noGpu}</div>
      <div class="ov-verdict-hint" id="ovVerdictHint">${tx().noGpuHint}</div>
    </div>
  </section>

  <section class="ov-chart">
    <svg viewBox="0 0 320 82" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="ovFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--accent)" stop-opacity=".34" />
          <stop offset="1" stop-color="var(--accent)" stop-opacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" y1="20" x2="320" y2="20" class="ov-grid-line" />
      <line x1="0" y1="41" x2="320" y2="41" class="ov-grid-line" />
      <line x1="0" y1="62" x2="320" y2="62" class="ov-grid-line" />
      <polygon id="ovFillPath" points="" fill="url(#ovFill)" />
      <polyline id="ovLine" points="" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" />
      <circle id="ovDot" cx="0" cy="0" r="2.4" fill="var(--accent)" style="display:none" />
    </svg>
    <div class="ov-chart-stats">
      <div><span>${tx().avg}</span><b id="ovAvg">—</b></div>
      <div><span>${tx().peak}</span><b id="ovPeak">—</b></div>
      <div><span>${tx().low}</span><b id="ovLow">—</b></div>
    </div>
  </section>

  <section class="ov-rows">
    <div class="ov-row">
      <span class="ov-row-k">${tx().gpu}</span>
      <div class="ov-track"><i id="bUtil"></i></div>
      <b id="rGpu">—</b>
    </div>
    <div class="ov-row">
      <span class="ov-row-k">${tx().cpu}</span>
      <div class="ov-track"><i id="bCpu" class="cool"></i></div>
      <b id="rCpu">—</b>
    </div>
    <div class="ov-row">
      <span class="ov-row-k">${tx().vram}</span>
      <div class="ov-track"><i id="bVram" class="vram"></i></div>
      <b id="rVram">—</b>
    </div>
    <div class="ov-row">
      <span class="ov-row-k">${tx().ram}</span>
      <div class="ov-track"><i id="bRam" class="cool"></i></div>
      <b id="rRam">—</b>
    </div>
    <div class="ov-row">
      <span class="ov-row-k">${tx().temp}</span>
      <div class="ov-track"><i id="bTemp" class="temp"></i></div>
      <b id="rTemp">—</b>
    </div>
  </section>

  <footer class="ov-foot">
    <span class="ov-gpu-name" id="ovGpuName">GPU</span>
    <span class="ov-foot-right" id="ovPower"></span>
  </footer>
</div>`;

const el = (id: string) => document.getElementById(id);
function setText(id: string, text: string) { const e = el(id); if (e) e.textContent = text; }
function setBar(id: string, pct: number) {
  const e = el(id);
  if (!e) return;
  const v = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  e.style.width = `${v}%`;
}
function num(v: any, digits = 0): string {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return "—";
  return digits > 0 ? n.toFixed(digits) : String(Math.round(n));
}

const hist: number[] = [];
function drawGraph() {
  const line = el("ovLine");
  const fill = el("ovFillPath");
  const dot = el("ovDot");
  if (!line || !fill) return;
  const W = 320, top = 6, bottom = 76;
  const data = hist.length ? hist : [];
  if (data.length === 0) {
    line.setAttribute("points", "");
    fill.setAttribute("points", "");
    if (dot) dot.style.display = "none";
    return;
  }
  const pts = data.map((v, i) => {
    const x = data.length > 1 ? (i / (data.length - 1)) * W : W;
    const y = bottom - (Math.max(0, Math.min(100, v)) / 100) * (bottom - top);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  line.setAttribute("points", pts.join(" "));
  fill.setAttribute("points", pts.length > 1 ? `0,${bottom} ${pts.join(" ")} ${W},${bottom}` : "");
  if (dot) {
    if (data.length === 1) {
      const y = bottom - (Math.max(0, Math.min(100, data[0])) / 100) * (bottom - top);
      dot.setAttribute("cx", (W - 3).toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      dot.style.display = "";
    } else {
      dot.style.display = "none";
    }
  }
}

let gameStart: number | null = null;
let gameRunning = false;
function resetHistory() {
  hist.length = 0;
  drawGraph();
  setText("ovAvg", "—");
  setText("ovPeak", "—");
  setText("ovLow", "—");
}
function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}

async function tickGame() {
  try {
    const gs: Any = await invoke("game_status");
    const on = !!gs?.running;
    const wasOn = gameRunning;
    gameRunning = on;
    if (on && gameStart === null) {
      const elapsedSec = Number(gs?.elapsed_secs);
      gameStart = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? Date.now() - elapsedSec * 1000 : Date.now();
    }
    if (!on) gameStart = null;
    if (on !== wasOn) resetHistory();
    const st = el("ovState");
    if (st) st.dataset.on = on ? "1" : "0";
    setText("ovStateTxt", on ? tx().live : tx().idle);
  } catch { /* ignore */ }
  setText("ovTimer", gameStart ? fmtTime(Date.now() - gameStart) : tx().ready);
}

function updateVerdict(util: number, cpu: number) {
  const title = el("ovVerdict");
  const hint = el("ovVerdictHint");
  const panel = root.querySelector(".ov-panel");
  if (!title || !hint || !panel) return;
  panel.classList.remove("limit-gpu", "limit-cpu", "balanced");
  if (!Number.isFinite(util) || util < 0) {
    title.textContent = tx().noGpu;
    hint.textContent = tx().noGpuHint;
    return;
  }
  if (util >= 88 && (!Number.isFinite(cpu) || util >= cpu)) {
    panel.classList.add("limit-gpu");
    title.textContent = tx().gpuLimit;
    hint.textContent = tx().gpuHint;
  } else if (Number.isFinite(cpu) && cpu >= 80 && cpu > util + 8) {
    panel.classList.add("limit-cpu");
    title.textContent = tx().cpuLimit;
    hint.textContent = tx().cpuHint;
  } else {
    panel.classList.add("balanced");
    title.textContent = tx().balanced;
    hint.textContent = tx().balancedHint;
  }
}

let ovGpuInfo: Any | null = null;
let ovGpuAt = 0;

async function tickSys() {
  try {
    const nowMs = Date.now();
    if (!ovGpuInfo || nowMs - ovGpuAt > 2500) {
      try { ovGpuInfo = await invoke("system_info"); ovGpuAt = nowMs; } catch { /* keep last */ }
    }
    let quick: Any | null = null;
    try { quick = await invoke("quick_metrics"); } catch { /* ignore */ }
    const info: Any = Object.assign({}, ovGpuInfo || {}, quick ? {
      cpu_pct: quick.cpu,
      ram_used_gb: quick.ram_used,
      ram_total_gb: quick.ram_total,
    } : {});
    const g: Any = info?.gpu || {};
    const gpuOk = !!g.ok;
    const u = gpuOk ? Number(g.util) : NaN;
    const util = Number.isFinite(u) && u >= 0 ? u : -1;
    const t = gpuOk ? Number(g.temp) : NaN;
    const temp = Number.isFinite(t) && t >= 0 ? t : -1;
    const cpuRaw = Number(info?.cpu_pct);
    const cpu = Number.isFinite(cpuRaw) && cpuRaw >= 0 ? cpuRaw : -1;

    setText("gUtil", util >= 0 ? num(util) : "—");
    setBar("bUtil", util >= 0 ? util : 0);
    setText("rGpu", util >= 0 ? `${num(util)}%` : "—");

    setText("rCpu", cpu >= 0 ? `${num(cpu)}%` : "—");
    setBar("bCpu", cpu >= 0 ? cpu : 0);

    const vUsed = Number(g.vram_used_gb) || 0;
    const vTot = Number(g.vram_gb) || 0;
    setText("rVram", gpuOk && vTot > 0 ? `${vUsed.toFixed(1)} / ${vTot.toFixed(0)} GB` : "—");
    setBar("bVram", vTot > 0 ? (vUsed / vTot) * 100 : 0);

    const rUsed = Number(info?.ram_used_gb) || 0;
    const rTot = Number(info?.ram_total_gb) || 0;
    setText("rRam", rTot > 0 ? `${rUsed.toFixed(1)} / ${rTot.toFixed(0)} GB` : "—");
    setBar("bRam", rTot > 0 ? (rUsed / rTot) * 100 : 0);

    setText("rTemp", temp >= 0 ? `${num(temp)} °C` : "—");
    setBar("bTemp", temp >= 0 ? temp : 0);
    const tb = el("bTemp");
    if (tb) { tb.classList.toggle("hot", temp >= 80); tb.classList.toggle("mid", temp >= 65 && temp < 80); }

    setText("ovGpuName", gpuOk && g.name ? g.name : "GPU");
    const p = Number(g.power);
    const pl = Number(g.power_limit);
    const parts: string[] = [];
    if (Number.isFinite(p) && p >= 0) parts.push(pl > 0 ? `${Math.round(p)} / ${Math.round(pl)} W` : `${Math.round(p)} W`);
    if (Number.isFinite(Number(g.fan)) && Number(g.fan) >= 0) parts.push(`Fan ${Math.round(Number(g.fan))}%`);
    const clocks = Number(g.clock_core);
    if (Number.isFinite(clocks) && clocks >= 0) parts.push(`${Math.round(clocks)} MHz`);
    setText("ovPower", parts.join(" · "));

    updateVerdict(util, cpu);

    if (util >= 0 && gameRunning) {
      hist.push(util);
      if (hist.length > 72) hist.shift();
      drawGraph();
      const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
      setText("ovAvg", `${Math.round(avg)}%`);
      setText("ovPeak", `${Math.round(Math.max(...hist))}%`);
      setText("ovLow", `${Math.round(Math.min(...hist))}%`);
    }
  } catch { /* ignore */ }
}

// Poll loops are chained with setTimeout so a slow invoke never queues overlapping ticks.
async function loopGame() {
  await tickGame();
  window.setTimeout(loopGame, 1000);
}
async function loopSys() {
  await tickSys();
  window.setTimeout(loopSys, 1500);
}
loopGame();
loopSys();
