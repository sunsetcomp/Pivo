// Pivo site — renders verified public GitHub data generated into stats.json.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[ch]));

const fmt = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return n.toLocaleString("en-US");
};

const dateStr = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const setBind = (key, value) => {
  $$(`[data-bind="${key}"]`).forEach((el) => { el.textContent = value; });
};

function setLinks(data) {
  const latest = data.latestRelease || {};
  const assets = Array.isArray(latest.assets) ? latest.assets : [];
  const findAsset = (kind) => assets.find((a) => a.kind === kind && a.downloadUrl);
  const links = {
    launcher: findAsset("installer")?.downloadUrl || latest.url || "https://github.com/sunsetcomp/Pivo/releases/latest",
    source: findAsset("source")?.downloadUrl || latest.url || "https://github.com/sunsetcomp/Pivo/releases/latest",
    checksums: findAsset("checksum")?.downloadUrl || latest.url || "https://github.com/sunsetcomp/Pivo/releases/latest",
  };
  for (const [key, href] of Object.entries(links)) {
    $$(`[data-link="${key}"]`).forEach((a) => { a.href = href; });
  }
}

function renderReleases(releases) {
  const el = $("#releasesList");
  if (!el) return;
  const list = Array.isArray(releases) ? releases.slice(0, 12) : [];
  if (!list.length) {
    el.innerHTML = `<div class="empty-state">No published releases yet.</div>`;
    return;
  }
  const latestTag = list[0].tag;
  el.innerHTML = list.map((r) => {
    const href = r.url || `https://github.com/sunsetcomp/Pivo/releases/tag/${encodeURIComponent(r.tag)}`;
    const parts = [];
    if (Number(r.installerDownloads || 0) > 0) parts.push(`${fmt(r.installerDownloads)} launcher`);
    if (Number(r.sourceDownloads || 0) > 0) parts.push(`${fmt(r.sourceDownloads)} source`);
    const other = Math.max(0, Number(r.downloads || 0) - Number(r.installerDownloads || 0) - Number(r.sourceDownloads || 0));
    if (other > 0) parts.push(`${fmt(other)} other assets`);
    const split = parts.length ? parts.join(" · ") : "no downloads yet";
    const latest = r.tag === latestTag ? `<span class="release-latest">latest</span>` : "";
    return `<a class="release-card" href="${esc(href)}" target="_blank" rel="noopener">
      <div class="release-main">
        <div class="release-title-row"><span class="release-tag">${esc(r.tag)}</span>${latest}</div>
        <h3 class="release-name">${esc(r.name || r.tag)}</h3>
        <div class="release-meta"><span>${esc(dateStr(r.publishedAt))}</span><span>${esc(split)}</span></div>
      </div>
      <div class="release-count"><b>${fmt(r.downloads || 0)}</b><span>downloads</span></div>
      <span class="release-arrow" aria-hidden="true">↗</span>
    </a>`;
  }).join("");
}

function renderLanguages(languages) {
  const el = $("#languageList");
  const note = $("#languageNote");
  if (!el) return;
  const list = Array.isArray(languages) ? languages : [];
  if (!list.length) {
    el.innerHTML = `<div class="empty-state">Language data is not available yet.</div>`;
    return;
  }
  const shown = list.slice(0, 6);
  const rest = list.slice(6);
  el.innerHTML = shown.map((language) => {
    const pct = Number(language.pct || 0);
    const width = Math.max(2, Math.min(100, pct));
    return `<div class="lang-row">
      <span class="lang-name" title="${esc(language.name)}">${esc(language.name)}</span>
      <span class="lang-track"><span class="lang-fill" style="width:${width}%"></span></span>
      <span class="lang-pct">${pct.toFixed(1)}%</span>
    </div>`;
  }).join("");
  if (note) {
    const restPct = rest.reduce((sum, l) => sum + Number(l.pct || 0), 0);
    const restText = rest.length
      ? ` + ${rest.length} small support/build languages (${restPct.toFixed(1)}% combined: ${rest.map((l) => l.name).join(", ")}).`
      : "";
    note.textContent = `By bytes from GitHub Linguist. Code composition is shown separately from UI languages — it is not a count of launcher languages.${restText}`;
  }
}

function renderUiLanguages(ui) {
  const el = $("#uiLanguageList");
  if (!el) return;
  const names = Array.isArray(ui?.names) ? ui.names : [];
  if (!names.length) return;
  el.innerHTML = names.map((name) => `<span class="chip">${esc(name)}</span>`).join("");
}

function render(data) {
  const repo = data.repo || {};
  const latest = data.latestRelease || {};
  const ui = data.uiLanguages || {};

  setBind("latestTag", latest.tag || "—");
  setBind("latestName", latest.name || latest.tag || "—");
  setBind("latestDate", dateStr(latest.publishedAt));
  setBind("latestDownloads", `${fmt(latest.downloads || 0)} downloads · ${fmt(latest.packageDownloads || 0)} package zips`);
  setBind("totalDownloads", fmt(data.totalDownloads || 0));
  setBind("packageDownloads", fmt(data.packageDownloads || 0));
  setBind("installerDownloads", fmt(data.installerDownloads || 0));
  setBind("sourceDownloads", fmt(data.sourceDownloads || 0));
  setBind("releaseCount", fmt(data.releaseCount || 0));
  setBind("stars", fmt(repo.stars || 0));
  setBind("forks", fmt(repo.forks || 0));
  setBind("watchers", fmt(repo.watchers || 0));
  setBind("uiLangCount", fmt(ui.count || 0));

  const updated = $("#updatedAt");
  if (updated) updated.textContent = dateStr(data.generatedAt);

  renderReleases(data.releases || []);
  renderLanguages(data.languages || []);
  renderUiLanguages(ui);
  setLinks(data);
}

function showError(error) {
  console.error("Pivo stats failed to load", error);
  const list = $("#releasesList");
  if (list) list.innerHTML = `<div class="empty-state">Could not load release data. Open the repository on GitHub instead.</div>`;
  const updated = $("#updatedAt");
  if (updated) updated.textContent = "unavailable";
}

// Live numbers straight from the public GitHub API, so the page stays fresh even
// when the scheduled stats workflow is delayed. The unauthenticated API allows only
// 60 requests an hour per IP, so this page throttles hard: live results are cached
// in localStorage (shared by every open tab), refreshed at most every 10 minutes,
// hidden tabs never poll, and a 403 pauses requests until GitHub's reset time.
// Falls back to stats.json when the API is unreachable or rate-limited.
const GH_API = "https://api.github.com/repos/sunsetcomp/Pivo";
const LIVE_CACHE_KEY = "pivo.live.v1";
const LIVE_BLOCK_KEY = "pivo.live.blockedUntil";
const LIVE_TRY_KEY = "pivo.live.lastTry";
const LIVE_TTL_MS = 10 * 60 * 1000;
const LIVE_RETRY_MS = 15 * 60 * 1000;

let liveData = null;
let liveAt = 0;

function storageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode / quota */ }
}

function readLiveCache() {
  try {
    const cached = JSON.parse(storageGet(LIVE_CACHE_KEY) || "null");
    if (!cached || !cached.data || !cached.at) return null;
    if (Date.now() - cached.at > LIVE_TTL_MS * 6) return null;
    return cached;
  } catch {
    return null;
  }
}

function classifyAsset(name) {
  const n = String(name || "").toLowerCase();
  if (/source.*\.zip$/.test(n) || /^pivo[-_]source/.test(n)) return "source";
  if (/win64.*\.zip$/.test(n) || /launcher.*\.zip$/.test(n) || /installer.*\.zip$/.test(n)) return "installer";
  if (/\.zip$/.test(n)) return "package";
  if (/\.(png|jpe?g|webp|gif)$/.test(n)) return "image";
  if (/sha256|checksum/.test(n)) return "checksum";
  return "other";
}

function mapRelease(r) {
  const assets = (r.assets || []).map((a) => {
    const kind = classifyAsset(a.name);
    return {
      name: a.name,
      kind,
      downloads: a.download_count || 0,
      sizeMb: Math.round(((a.size || 0) / 1048576) * 10) / 10,
      downloadUrl: a.browser_download_url,
    };
  });
  const packageAssets = assets.filter((a) => ["installer", "source", "package"].includes(a.kind));
  const installerDownloads = assets.filter((a) => a.kind === "installer").reduce((s, a) => s + a.downloads, 0);
  const sourceDownloads = assets.filter((a) => a.kind === "source").reduce((s, a) => s + a.downloads, 0);
  const packageDownloads = packageAssets.reduce((s, a) => s + a.downloads, 0);
  const assetDownloads = assets.reduce((s, a) => s + a.downloads, 0);
  return {
    tag: r.tag_name,
    name: r.name || r.tag_name,
    url: r.html_url,
    publishedAt: r.published_at || r.created_at,
    prerelease: !!r.prerelease,
    downloads: assetDownloads,
    packageDownloads,
    installerDownloads,
    sourceDownloads,
    assetsCount: assets.length,
    packageAssetsCount: packageAssets.length,
    assets,
  };
}

async function loadLive(base) {
  try {
    const headers = { Accept: "application/vnd.github+json" };
    const [repoRes, relRes] = await Promise.all([
      fetch(GH_API, { headers }),
      fetch(`${GH_API}/releases?per_page=100`, { headers }),
    ]);
    if (repoRes.status === 403 || relRes.status === 403) {
      const limited = repoRes.status === 403 ? repoRes : relRes;
      const resetMs = Number(limited.headers.get("x-ratelimit-reset") || 0) * 1000;
      const until = Number.isFinite(resetMs) && resetMs > Date.now()
        ? resetMs + 5000
        : Date.now() + LIVE_RETRY_MS;
      storageSet(LIVE_BLOCK_KEY, String(until));
      return null;
    }
    if (!repoRes.ok || !relRes.ok) return null;
    const repo = await repoRes.json();
    const rels = await relRes.json();
    if (!Array.isArray(rels)) return null;
    const mapped = rels
      .filter((r) => !r.draft)
      .sort((a, b) => new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at))
      .map(mapRelease);
    const latest = mapped[0] || null;
    const prevRepo = (base && base.repo) || {};
    return Object.assign({}, base, {
      generatedAt: new Date().toISOString(),
      live: true,
      repo: Object.assign({}, prevRepo, {
        stars: repo.stargazers_count || 0,
        forks: repo.forks_count || 0,
        watchers: repo.subscribers_count ?? repo.watchers_count ?? 0,
        openIssues: repo.open_issues_count || 0,
        defaultBranch: repo.default_branch,
        license: repo.license?.spdx_id || repo.license?.name || prevRepo.license || null,
        createdAt: repo.created_at,
        pushedAt: repo.pushed_at,
      }),
      releaseCount: mapped.length,
      latestRelease: latest,
      totalDownloads: mapped.reduce((s, r) => s + r.downloads, 0),
      packageDownloads: mapped.reduce((s, r) => s + r.packageDownloads, 0),
      installerDownloads: mapped.reduce((s, r) => s + r.installerDownloads, 0),
      sourceDownloads: mapped.reduce((s, r) => s + r.sourceDownloads, 0),
      releases: mapped.slice(0, 30),
    });
  } catch {
    return null;
  }
}

async function refreshLive(base) {
  const baseAt = base && base.generatedAt ? Date.parse(base.generatedAt) || 0 : 0;
  const cached = readLiveCache();
  if (cached) {
    if (cached.at > baseAt) {
      liveData = cached.data;
      liveAt = cached.at;
      render(liveData);
    }
    if (Date.now() - cached.at < LIVE_TTL_MS) return;
  }
  if (Date.now() < Number(storageGet(LIVE_BLOCK_KEY) || 0)) return;
  if (document.visibilityState === "hidden") return;
  // All tabs share one request window, so a burst of open Pivo tabs cannot
  // exhaust the 60-requests-per-hour anonymous GitHub API quota.
  if (Date.now() - Number(storageGet(LIVE_TRY_KEY) || 0) < 60 * 1000) return;
  storageSet(LIVE_TRY_KEY, String(Date.now()));
  const live = await loadLive(base);
  if (live) {
    liveData = live;
    liveAt = Date.now();
    storageSet(LIVE_CACHE_KEY, JSON.stringify({ at: liveAt, data: live }));
    render(live);
  }
}

async function load() {
  let base = null;
  try {
    const res = await fetch(`./stats.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`stats.json HTTP ${res.status}`);
    base = await res.json();
    const baseAt = base && base.generatedAt ? Date.parse(base.generatedAt) || 0 : 0;
    render(liveData && liveAt >= baseAt ? liveData : base);
  } catch (error) {
    if (!liveData) showError(error);
  }
  if (base) await refreshLive(base);
}

load();
setInterval(load, 60000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") load();
});
