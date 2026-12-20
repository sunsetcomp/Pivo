// Собирает публичную статистику репозитория Pivo для сайта GitHub Pages.
// Запуск: GITHUB_TOKEN=... node scripts/update-stats.mjs
import { writeFile, mkdir } from "node:fs/promises";

const owner = "sunsetcomp";
const repo = "Pivo";
const apiBase = "https://api.github.com";
const token = process.env.GITHUB_TOKEN;
const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "Pivo-stats-dashboard",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function fetchJson(path) {
  const res = await fetch(`${apiBase}${path}`, { headers });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${path}`);
  return res.json();
}

async function fetchAllReleases() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const list = await fetchJson(`/repos/${owner}/${repo}/releases?per_page=100&page=${page}`);
    all.push(...list);
    if (list.length < 100) break;
  }
  return all;
}

async function fetchText(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Pivo-stats-dashboard" } });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

function dayKey(ts) {
  return String(Math.floor(ts / 86400));
}

// Публичная телеметрия из textdb.online (те же ключи, что пишет лаунчер): анонимные агрегаты.
function parseDay(text) {
  try {
    const m = JSON.parse((text || "").trim());
    if (!m || typeof m !== "object") return null;
    return m;
  } catch {
    return null;
  }
}

async function fetchTelemetry(days = 14) {
  const base = Math.floor(Date.now() / 1000);
  const keys = [];
  for (let i = days - 1; i >= 0; i--) keys.push(dayKey(base - i * 86400));
  const docs = await Promise.all(keys.map((k) => fetchText(`https://textdb.online/pivo_telemetry_v1_${k}`).then(parseDay)));
  const users = new Set();
  const versions = {};
  const platforms = {};
  const events = {};
  const runners = {};
  const perDay = [];
  const installSet = new Set();
  let opens = 0;
  const hours = [];
  docs.forEach((doc, i) => {
    if (!doc) { perDay.push({ date: "", users: 0, newInstalls: 0 }); return; }
    const seen = doc.seen && typeof doc.seen === "object" ? doc.seen : {};
    const ids = Object.keys(seen);
    ids.forEach((id) => users.add(id));
    const pv = doc.pv || {};
    ids.filter((id) => seen[id] && seen[id].i).forEach((id) => installSet.add(id));
    opens += Number(pv.opens || 0);
    perDay.push({ date: "", users: ids.length, newInstalls: Number(pv.installs || 0) });
    for (const [k, v] of Object.entries(pv)) {
      if (k.startsWith("v|")) versions[k.slice(2)] = (versions[k.slice(2)] || 0) + Number(v || 0);
      else if (k.startsWith("os|")) platforms[k.slice(3)] = (platforms[k.slice(3)] || 0) + Number(v || 0);
    }
    for (const [k, v] of Object.entries(doc.ev || {})) events[k] = (events[k] || 0) + Number(v || 0);
    for (const [k, v] of Object.entries(doc.rv || {})) {
      const name = k.split("|")[0];
      runners[name] = (runners[name] || 0) + Number(v || 0);
    }
    for (const [hk, hv] of Object.entries(doc.hours || {})) {
      const h = Number(String(hk).replace(/^h/, "")) || 0;
      hours.push({ d: (base - (days - 1 - i) * 86400) / 86400 | 0, h, n: Number((hv && hv.n) || 0) });
    }
  });
  const toList = (obj) => Object.entries(obj).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
  return {
    totalUnique: users.size,
    installs: installSet.size,
    opens,
    perDay,
    versions: toList(versions),
    platforms: toList(platforms),
    events: toList(events),
    runners: toList(runners),
    onlineHours: hours.sort((a, b) => (a.d - b.d) || (a.h - b.h)).slice(-24),
    days,
    available: docs.some(Boolean),
  };
}

const [repository, releases, languages, contributors, commitActivity] = await Promise.all([
  fetchJson(`/repos/${owner}/${repo}`),
  fetchAllReleases(),
  fetchJson(`/repos/${owner}/${repo}/languages`),
  fetchJson(`/repos/${owner}/${repo}/contributors?per_page=100`).catch(() => []),
  fetchJson(`/repos/${owner}/${repo}/stats/commit_activity`).catch(() => null),
]);

const telemetry = await fetchTelemetry(14);

const published = releases
  .filter((r) => !r.draft)
  .sort((a, b) => new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at));

const mapped = published.map((r) => {
  const assets = (r.assets || []).map((a) => ({
    name: a.name,
    downloads: a.download_count || 0,
    sizeMb: Math.round(((a.size || 0) / 1048576) * 10) / 10,
  }));
  return {
    tag: r.tag_name,
    name: r.name || r.tag_name,
    url: r.html_url,
    downloads: assets.reduce((s, a) => s + a.downloads, 0),
    assetsCount: assets.length,
    assets,
    publishedAt: r.published_at,
    prerelease: !!r.prerelease,
  };
});

const langTotal = Object.values(languages).reduce((s, v) => s + v, 0) || 1;
const langList = Object.entries(languages)
  .map(([name, bytes]) => ({ name, bytes, pct: Math.round((bytes / langTotal) * 1000) / 10 }))
  .sort((a, b) => b.bytes - a.bytes);

const latest = mapped[0] || null;
const stats = {
  generatedAt: new Date().toISOString(),
  repo: {
    fullName: repository.full_name,
    description: repository.description || "",
    htmlUrl: repository.html_url,
    stars: repository.stargazers_count,
    forks: repository.forks_count,
    watchers: repository.subscribers_count ?? repository.watchers_count ?? 0,
    openIssues: repository.open_issues_count,
    sizeKb: repository.size,
    defaultBranch: repository.default_branch,
    license: repository.license?.spdx_id || repository.license?.name || null,
    createdAt: repository.created_at,
    pushedAt: repository.pushed_at,
  },
  releaseCount: mapped.length,
  latestRelease: latest,
  totalDownloads: mapped.reduce((s, r) => s + r.downloads, 0),
  totalAssets: mapped.reduce((s, r) => s + r.assetsCount, 0),
  releases: mapped.slice(0, 30),
  languages: langList,
  stableRelease: mapped.find((r) => !r.prerelease) || latest,
  contributors: (Array.isArray(contributors) ? contributors : [])
    .map((c) => ({ login: c.login, avatar: c.avatar_url, contributions: c.contributions || 0 }))
    .slice(0, 12),
  commitActivity: Array.isArray(commitActivity)
    ? commitActivity.slice(-12).map((w) => ({ week: w.week, total: w.total }))
    : [],
  telemetry,
};

const dir = new URL("../site/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL("stats.json", dir), JSON.stringify(stats, null, 2) + "\n");

// Auto-updating shields.io endpoint badges (served from GitHub Pages).
const badge = (label, message) => JSON.stringify({
  schemaVersion: 1,
  label,
  message: String(message),
  color: "f2b02a",
  labelColor: "1a1206",
  style: "for-the-badge",
}) + "\n";
const archives = mapped.reduce((sum, r) => sum + r.assets.filter((a) => /\.zip$/i.test(a.name)).reduce((x, a) => x + a.downloads, 0), 0);
const badgesDir = new URL("badges/", dir);
await mkdir(badgesDir, { recursive: true });
await writeFile(new URL("releases.json", badgesDir), badge("releases", stats.releaseCount));
await writeFile(new URL("downloads.json", badgesDir), badge("downloads", stats.totalDownloads));
await writeFile(new URL("archives.json", badgesDir), badge("archives", archives));
await writeFile(new URL("version.json", badgesDir), badge("latest", stats.latestRelease?.tag || "-"));
// Vector overview card rendered directly in the GitHub README (no site visit needed).
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return v.toLocaleString("en-US");
};
const tel = stats.telemetry || {};
const latestTag = stats.latestRelease?.tag || "-";
const latestDate = stats.latestRelease?.publishedAt ? new Date(stats.latestRelease.publishedAt).toISOString().slice(0, 10) : "-";
const topReleases = mapped.slice(0, 4);
const maxDl = Math.max(1, ...topReleases.map((r) => r.downloads || 0));
const releaseRows = topReleases.map((r, i) => {
  const y = 278 + i * 30;
  const w = Math.max(8, Math.round(((r.downloads || 0) / maxDl) * 220));
  return `<text x="492" y="${y}" fill="#e0d1b2" font-size="13" font-family="Segoe UI, Arial, sans-serif" font-weight="700">${esc(r.tag)}</text>` +
    `<rect x="580" y="${y - 12}" width="220" height="11" rx="5.5" fill="#2b2113"/>` +
    `<rect x="580" y="${y - 12}" width="${w}" height="11" rx="5.5" fill="url(#bar)"/>` +
    `<text x="888" y="${y}" fill="#fff4dd" font-size="13" font-family="Segoe UI, Arial, sans-serif" font-weight="700" text-anchor="end">${fmt(r.downloads)}</text>`;
}).join("");
const overview = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="430" viewBox="0 0 960 430" role="img" aria-label="Pivo live statistics">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#151006"/><stop offset="1" stop-color="#0c0913"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4dd"/><stop offset="1" stop-color="#f2b02a"/></linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.08" r="0.6"><stop offset="0" stop-color="#f2b02a" stop-opacity=".22"/><stop offset="1" stop-color="#f2b02a" stop-opacity="0"/></radialGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8770c"/><stop offset=".6" stop-color="#f2b02a"/><stop offset="1" stop-color="#ffe2a0"/></linearGradient>
  </defs>
  <rect width="960" height="430" rx="22" fill="url(#bg)"/>
  <rect width="960" height="430" rx="22" fill="url(#glow)"/>
  <rect x="1" y="1" width="958" height="428" rx="21" fill="none" stroke="#f2b02a" stroke-opacity=".35"/>
  <line x1="40" y1="212" x2="920" y2="212" stroke="#f2b02a" stroke-opacity=".15"/>
  <g fill="#f2b02a" opacity=".45"><circle cx="884" cy="38" r="2.5"/><circle cx="894" cy="46" r="1.8"/><circle cx="904" cy="38" r="2.2"/></g>
  <circle cx="46" cy="44" r="20" fill="url(#gold)"/>
  <text x="46" y="52" text-anchor="middle" font-size="26" font-weight="800" fill="#1a1206" font-family="Segoe UI, Arial, sans-serif">P</text>
  <text x="78" y="42" fill="#fff4dd" font-size="22" font-weight="800" font-family="Segoe UI, Arial, sans-serif">Pivo live statistics</text>
  <text x="78" y="61" fill="#a7926b" font-size="12" font-family="Segoe UI, Arial, sans-serif">Reworked &amp; optimized fork of VODKA · auto-updated ${esc(stats.generatedAt.slice(0, 10))}</text>
  <text x="894" y="44" text-anchor="end" fill="#f2b02a" font-size="14" font-weight="800" font-family="Segoe UI, Arial, sans-serif">${esc(latestTag)}</text>
  <text x="894" y="61" text-anchor="end" fill="#a7926b" font-size="11" font-family="Segoe UI, Arial, sans-serif">latest · ${esc(latestDate)}</text>
  <g font-family="Segoe UI, Arial, sans-serif">
    <rect x="28" y="86" width="190" height="104" rx="14" fill="#f2b02a" fill-opacity=".13" stroke="#f2b02a" stroke-opacity=".4"/>
    <text x="46" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">DOWNLOADS</text>
    <text x="46" y="152" fill="#fff4dd" font-size="38" font-weight="800">${fmt(stats.totalDownloads)}</text>
    <text x="46" y="174" fill="#d9c9a6" font-size="11">all assets · ${fmt(archives)} archives (.zip)</text>
    <rect x="234" y="86" width="150" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="250" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">RELEASES</text>
    <text x="250" y="152" fill="#fff4dd" font-size="36" font-weight="800">${fmt(stats.releaseCount)}</text>
    <text x="250" y="174" fill="#d9c9a6" font-size="11">published</text>
    <rect x="400" y="86" width="150" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="416" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">STARS</text>
    <text x="416" y="152" fill="#fff4dd" font-size="36" font-weight="800">${fmt(stats.repo.stars)}</text>
    <text x="416" y="174" fill="#d9c9a6" font-size="11">${fmt(stats.repo.forks)} forks · ${fmt(stats.repo.watchers)} watchers</text>
    <rect x="566" y="86" width="366" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="584" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">COMMUNITY TELEMETRY · LAST 14 DAYS</text>
    <text x="584" y="152" fill="#fff4dd" font-size="30" font-weight="800">${fmt(tel.totalUnique)} <tspan font-size="14" fill="#d9c9a6" font-weight="600">devices</tspan>  ${fmt(tel.installs)} <tspan font-size="14" fill="#d9c9a6" font-weight="600">installs</tspan></text>
    <text x="584" y="174" fill="#d9c9a6" font-size="11">${fmt(tel.opens)} launcher opens · anonymous, no personal data</text>
  </g>
  <text x="492" y="238" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5" font-family="Segoe UI, Arial, sans-serif">DOWNLOADS BY RELEASE</text>
  <text x="894" y="238" text-anchor="end" fill="#a7926b" font-size="10" font-family="Segoe UI, Arial, sans-serif">all assets</text>
  ${releaseRows}
  <text x="894" y="414" text-anchor="end" fill="#a7926b" font-size="10" font-family="Segoe UI, Arial, sans-serif">updated automatically by GitHub Actions · sunsetcomp/Pivo · sunsetcomp.github.io/Pivo</text>
</svg>
`;
await writeFile(new URL("overview.svg", badgesDir), overview);
console.log(`stats.json + badges + overview.svg updated: ${stats.releaseCount} releases, ${stats.totalDownloads} downloads (${archives} archives), latest ${stats.latestRelease?.tag || "-"}`);
