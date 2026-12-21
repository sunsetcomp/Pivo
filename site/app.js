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

async function load() {
  try {
    const res = await fetch(`./stats.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`stats.json HTTP ${res.status}`);
    render(await res.json());
  } catch (error) {
    showError(error);
  }
}

load();
setInterval(load, 60000);
