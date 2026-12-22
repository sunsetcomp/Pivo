// Builds public, verifiable Pivo repository statistics for the GitHub Pages site.
// Run: GITHUB_TOKEN=... node scripts/update-stats.mjs
import { writeFile, mkdir, readFile } from "node:fs/promises";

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

function classifyAsset(name) {
  const n = String(name || "").toLowerCase();
  if (/source.*\.zip$/.test(n) || /^pivo[-_]source/.test(n)) return "source";
  if (/win64.*\.zip$/.test(n) || /launcher.*\.zip$/.test(n) || /installer.*\.zip$/.test(n)) return "installer";
  if (/\.zip$/.test(n)) return "package";
  if (/\.(png|jpe?g|webp|gif)$/.test(n)) return "image";
  if (/sha256|checksum/.test(n)) return "checksum";
  return "other";
}

const UI_LANG_NAMES = {
  ru: "Русский",
  en: "English",
  de: "Deutsch",
  es: "Español",
  uk: "Українська",
  pl: "Polski",
  fr: "Français",
  it: "Italiano",
  pt: "Português",
  tr: "Türkçe",
  ja: "日本語",
  ko: "한국어",
  zh: "中文",
  ar: "العربية",
};

async function readUiLanguages() {
  let codes = [];
  try {
    const src = await readFile(new URL("../launcher/src/i18n.ts", import.meta.url), "utf8");
    const match = src.match(/export\s+type\s+Lang\s*=\s*([^;]+);/);
    if (match) codes = Array.from(match[1].matchAll(/"([^"]+)"/g), (m) => m[1]);
  } catch {
    codes = [];
  }
  if (!codes.length) codes = ["ru", "en", "de", "es"];
  return {
    count: codes.length,
    codes,
    names: codes.map((code) => UI_LANG_NAMES[code] || code.toUpperCase()),
  };
}

const [repository, releases, languages, uiLanguages] = await Promise.all([
  fetchJson(`/repos/${owner}/${repo}`),
  fetchAllReleases(),
  fetchJson(`/repos/${owner}/${repo}/languages`),
  readUiLanguages(),
]);

const published = releases
  .filter((r) => !r.draft)
  .sort((a, b) => new Date(b.published_at || b.created_at) - new Date(a.published_at || a.created_at));

const mapped = published.map((r) => {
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
    stars: repository.stargazers_count || 0,
    forks: repository.forks_count || 0,
    watchers: repository.subscribers_count ?? repository.watchers_count ?? 0,
    openIssues: repository.open_issues_count || 0,
    defaultBranch: repository.default_branch,
    license: repository.license?.spdx_id || repository.license?.name || null,
    createdAt: repository.created_at,
    pushedAt: repository.pushed_at,
  },
  releaseCount: mapped.length,
  latestRelease: latest,
  totalDownloads: mapped.reduce((s, r) => s + r.downloads, 0),
  packageDownloads: mapped.reduce((s, r) => s + r.packageDownloads, 0),
  installerDownloads: mapped.reduce((s, r) => s + r.installerDownloads, 0),
  sourceDownloads: mapped.reduce((s, r) => s + r.sourceDownloads, 0),
  releases: mapped.slice(0, 30),
  languages: langList,
  uiLanguages,
};

const dir = new URL("../site/", import.meta.url);
await mkdir(dir, { recursive: true });
const statsUrl = new URL("stats.json", dir);
// Keep the previous timestamp when nothing but generatedAt changed, so a frequent
// schedule does not commit a new stats.json on every run for zero new numbers.
try {
  const previous = JSON.parse(await readFile(statsUrl, "utf8"));
  const withoutTime = (doc) => JSON.stringify({ ...doc, generatedAt: "" });
  if (withoutTime(previous) === withoutTime(stats)) stats.generatedAt = previous.generatedAt;
} catch { /* first run or corrupt file */ }
await writeFile(statsUrl, JSON.stringify(stats, null, 2) + "\n");

// Auto-updating shields.io endpoint badges (served from GitHub Pages).
const badge = (label, message) => JSON.stringify({
  schemaVersion: 1,
  label,
  message: String(message),
  color: "f2b02a",
  labelColor: "1a1206",
  style: "for-the-badge",
}) + "\n";
const badgesDir = new URL("badges/", dir);
await mkdir(badgesDir, { recursive: true });
await writeFile(new URL("releases.json", badgesDir), badge("releases", stats.releaseCount));
await writeFile(new URL("downloads.json", badgesDir), badge("downloads", stats.totalDownloads));
await writeFile(new URL("packages.json", badgesDir), badge("package downloads", stats.packageDownloads));
await writeFile(new URL("archives.json", badgesDir), badge("launcher downloads", stats.installerDownloads));
await writeFile(new URL("version.json", badgesDir), badge("latest", stats.latestRelease?.tag || "-"));

// Vector overview card rendered directly in the GitHub README.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => {
  const v = Number(n || 0);
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (v >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return v.toLocaleString("en-US");
};
let logoData = "";
try {
  const logoBytes = await readFile(new URL("logo-64.png", dir));
  logoData = `data:image/png;base64,${logoBytes.toString("base64")}`;
} catch { logoData = ""; }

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
const logoMark = logoData
  ? `<image x="26" y="24" width="40" height="40" href="${logoData}"/>`
  : `<circle cx="46" cy="44" r="20" fill="url(#gold)"/><text x="46" y="52" text-anchor="middle" font-size="26" font-weight="800" fill="#1a1206" font-family="Segoe UI, Arial, sans-serif">P</text>`;
const uiLangLine = stats.uiLanguages.names.join(" · ");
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
  ${logoMark}
  <text x="78" y="42" fill="#fff4dd" font-size="22" font-weight="800" font-family="Segoe UI, Arial, sans-serif">Pivo live statistics</text>
  <text x="78" y="61" fill="#a7926b" font-size="12" font-family="Segoe UI, Arial, sans-serif">Reworked &amp; optimized fork of VODKA · GitHub data · updated ${esc(stats.generatedAt.slice(0, 10))}</text>
  <text x="894" y="44" text-anchor="end" fill="#f2b02a" font-size="14" font-weight="800" font-family="Segoe UI, Arial, sans-serif">${esc(latestTag)}</text>
  <text x="894" y="61" text-anchor="end" fill="#a7926b" font-size="11" font-family="Segoe UI, Arial, sans-serif">latest · ${esc(latestDate)}</text>
  <g font-family="Segoe UI, Arial, sans-serif">
    <rect x="28" y="86" width="190" height="104" rx="14" fill="#f2b02a" fill-opacity=".13" stroke="#f2b02a" stroke-opacity=".4"/>
    <text x="46" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">DOWNLOADS</text>
    <text x="46" y="152" fill="#fff4dd" font-size="38" font-weight="800">${fmt(stats.totalDownloads)}</text>
    <text x="46" y="174" fill="#d9c9a6" font-size="10">${fmt(stats.packageDownloads)} package zips · ${fmt(stats.installerDownloads)} launcher</text>
    <rect x="234" y="86" width="150" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="250" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">RELEASES</text>
    <text x="250" y="152" fill="#fff4dd" font-size="36" font-weight="800">${fmt(stats.releaseCount)}</text>
    <text x="250" y="174" fill="#d9c9a6" font-size="11">published</text>
    <rect x="400" y="86" width="150" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="416" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">STARS</text>
    <text x="416" y="152" fill="#fff4dd" font-size="36" font-weight="800">${fmt(stats.repo.stars)}</text>
    <text x="416" y="174" fill="#d9c9a6" font-size="11">${fmt(stats.repo.forks)} forks · ${fmt(stats.repo.watchers)} watchers</text>
    <rect x="566" y="86" width="366" height="104" rx="14" fill="#1e170d" stroke="#f2b02a" stroke-opacity=".22"/>
    <text x="584" y="112" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5">LAUNCHER UI LANGUAGES</text>
    <text x="584" y="152" fill="#fff4dd" font-size="30" font-weight="800">${fmt(stats.uiLanguages.count)} <tspan font-size="14" fill="#d9c9a6" font-weight="600">languages</tspan></text>
    <text x="584" y="174" fill="#d9c9a6" font-size="11">${esc(uiLangLine)}</text>
  </g>
  <text x="492" y="238" fill="#f2b02a" font-size="10" font-weight="800" letter-spacing="1.5" font-family="Segoe UI, Arial, sans-serif">DOWNLOADS BY RELEASE</text>
  <text x="894" y="238" text-anchor="end" fill="#a7926b" font-size="10" font-family="Segoe UI, Arial, sans-serif">all release assets</text>
  ${releaseRows}
  <text x="894" y="414" text-anchor="end" fill="#a7926b" font-size="10" font-family="Segoe UI, Arial, sans-serif">updated automatically by GitHub Actions · sunsetcomp/Pivo · sunsetcomp.github.io/Pivo</text>
</svg>
`;
await writeFile(new URL("overview.svg", badgesDir), overview);
console.log(`stats.json + badges + overview.svg updated: ${stats.releaseCount} releases, ${stats.totalDownloads} downloads (${stats.packageDownloads} package zips: ${stats.installerDownloads} launcher, ${stats.sourceDownloads} source), ${stats.uiLanguages.count} UI languages, latest ${latestTag}`);
