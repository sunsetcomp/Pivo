// Pivo project monitor — live GitHub API + anonymous textdb telemetry with stats.json fallback.
const OWNER = "sunsetcomp";
const REPO = "Pivo";
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const TELEMETRY_PREFIX = "pivo_telemetry_v1_";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return "0";
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (Math.abs(v) >= 1e4) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return v.toLocaleString("en-US");
};
const dateStr = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};
const setBind = (key, value) => $$(`[data-bind="${key}"]`).forEach((el) => { el.textContent = value; });

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, { cache: "no-store", ...opts });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function loadBase() {
  try { return await fetchJson(`./stats.json?t=${Date.now()}`); }
  catch (e) { console.warn("stats.json unavailable", e); return null; }
}

function mapReleases(list) {
  return (list || [])
    .filter((r) => !r.draft)
    .map((r) => {
      const assets = (r.assets || []).map((a) => ({ name: a.name, downloads: a.download_count || 0 }));
      return {
        tag: r.tag_name,
        name: r.name || r.tag_name,
        url: r.html_url,
        publishedAt: r.published_at || r.created_at,
        prerelease: !!r.prerelease,
        assets,
        assetsCount: assets.length,
        downloads: assets.reduce((s, a) => s + a.downloads, 0),
      };
    })
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}

async function loadGitHub(base) {
  try {
    const [repo, rels, langs, contribs, activity] = await Promise.all([
      fetchJson(API, { headers: { Accept: "application/vnd.github+json" } }),
      fetchJson(`${API}/releases?per_page=100`, { headers: { Accept: "application/vnd.github+json" } }),
      fetchJson(`${API}/languages`, { headers: { Accept: "application/vnd.github+json" } }).catch(() => null),
      fetchJson(`${API}/contributors?per_page=100`, { headers: { Accept: "application/vnd.github+json" } }).catch(() => null),
      fetchJson(`${API}/stats/commit_activity`, { headers: { Accept: "application/vnd.github+json" } }).catch(() => null),
    ]);
    const releases = mapReleases(rels);
    const totalBytes = langs ? Object.values(langs).reduce((s, v) => s + v, 0) || 1 : 1;
    return {
      live: true,
      repo: {
        fullName: repo.full_name,
        description: repo.description || "",
        htmlUrl: repo.html_url,
        stars: repo.stargazers_count || 0,
        forks: repo.forks_count || 0,
        watchers: repo.subscribers_count ?? repo.watchers_count ?? 0,
        openIssues: repo.open_issues_count || 0,
      },
      releases,
      latestRelease: releases[0] || null,
      releaseCount: releases.length,
      totalDownloads: releases.reduce((s, r) => s + r.downloads, 0),
      languages: langs ? Object.entries(langs).map(([name, bytes]) => ({ name, bytes, pct: Math.round((bytes / totalBytes) * 1000) / 10 })).sort((a, b) => b.bytes - a.bytes) : (base?.languages || []),
      contributors: Array.isArray(contribs) ? contribs.map((c) => ({ login: c.login, avatar: c.avatar_url, contributions: c.contributions || 0 })) : (base?.contributors || []),
      commitActivity: Array.isArray(activity) ? activity.slice(-12).map((w) => ({ week: w.week, total: w.total })) : (base?.commitActivity || []),
    };
  } catch (e) {
    console.warn("GitHub API unavailable, using stats.json", e);
    if (!base) return null;
    return { ...base, live: false };
  }
}

function parseDay(text) {
  try {
    const m = JSON.parse((text || "").trim());
    return m && typeof m === "object" ? m : null;
  } catch { return null; }
}

async function fetchTelemetryFallback(days = 14) {
  const now = Math.floor(Date.now() / 1000);
  const keys = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = Math.floor((now - i * 86400) / 86400);
    keys.push({ day, key: String(day) });
  }
  const docs = await Promise.all(keys.map(async (d) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const res = await fetch(`https://textdb.online/${TELEMETRY_PREFIX}${d.key}`, { cache: "no-store", signal: ctrl.signal });
      if (!res.ok) return null;
      return parseDay(await res.text());
    } catch { return null; }
    finally { clearTimeout(timer); }
  }));
  const users = new Set();
  const installSet = new Set();
  const versions = {};
  const platforms = {};
  const events = {};
  const runners = {};
  const perDay = [];
  const onlineHours = [];
  let opens = 0;
  const slices = [];
  docs.forEach((doc, i) => {
    const stamp = keys[i].day;
    if (!doc) {
      perDay.push({ day: stamp, date: "", users: 0, newInstalls: 0 });
      slices.push(new Set());
      return;
    }
    const seen = doc.seen && typeof doc.seen === "object" ? doc.seen : {};
    const ids = Object.keys(seen);
    const daySet = new Set(ids);
    slices.push(daySet);
    ids.forEach((id) => users.add(id));
    ids.filter((id) => seen[id] && seen[id].i).forEach((id) => installSet.add(id));
    const pv = doc.pv || {};
    opens += Number(pv.opens || 0);
    perDay.push({ day: stamp, date: new Date(stamp * 86400 * 1000).toISOString().slice(0, 10), users: ids.length, newInstalls: Number(pv.installs || 0) });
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
      const n = Number((hv && hv.n) || 0);
      if (n > 0) onlineHours.push({ d: stamp, h, n });
    }
  });
  perDay.forEach((d, i) => { if (!d.date) d.date = new Date(keys[i].day * 86400 * 1000).toISOString().slice(0, 10); });
  const unionLast = (count) => {
    const ids = new Set();
    slices.slice(-count).forEach((s) => s.forEach((id) => ids.add(id)));
    return ids.size;
  };
  const toList = (obj) => Object.entries(obj).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n);
  onlineHours.sort((a, b) => (a.d * 24 + a.h) - (b.d * 24 + b.h));
  const peak = onlineHours.reduce((m, x) => Math.max(m, x.n), 0);
  return {
    available: docs.some(Boolean),
    days,
    totalUnique: users.size,
    installs: installSet.size,
    opens,
    dau: unionLast(1),
    wau: unionLast(7),
    mau: unionLast(30),
    perDay,
    versions: toList(versions),
    platforms: toList(platforms),
    events: toList(events),
    runners: toList(runners),
    onlineHours: onlineHours.slice(-48),
    onlinePeak: peak,
  };
}

async function loadTelemetry(baseTelemetry) {
  const live = await fetchTelemetryFallback(14);
  if (live.available) return { ...live, live: true };
  if (baseTelemetry) {
    const t = baseTelemetry;
    const perDay = (t.perDay || []).map((d, i) => ({ ...d, date: d.date || "" }));
    const today = perDay[perDay.length - 1] || { users: 0, newInstalls: 0 };
    const last7 = perDay.slice(-7).reduce((m, d) => Math.max(m, d.users || 0), 0);
    const last14 = perDay.reduce((m, d) => Math.max(m, d.users || 0), 0);
    const onlineHours = (t.onlineHours || []).map((x) => ({ d: x.d || 0, h: x.h || 0, n: x.n || 0 }));
    return {
      ...t,
      perDay,
      dau: t.dau ?? today.users,
      wau: t.wau ?? last7,
      mau: t.mau ?? last14,
      onlineHours,
      onlinePeak: t.onlinePeak ?? onlineHours.reduce((m, x) => Math.max(m, x.n), 0),
      live: false,
    };
  }
  return { available: false, perDay: [], versions: [], platforms: [], runners: [], onlineHours: [], events: [], days: 14 };
}

function renderTelemetry(t) {
  setBind("uniqueUsers", num(t.totalUnique));
  setBind("installs", num(t.installs));
  setBind("dau", num(t.dau));
  setBind("wau", num(t.wau));
  setBind("mau", num(t.mau));
  setBind("opens", num(t.opens));

  const perDay = (t.perDay || []).slice(-14);
  const maxDay = Math.max(1, ...perDay.map((d) => Math.max(d.users || 0, d.newInstalls || 0)));
  const dayEl = $("#perDayChart");
  if (dayEl) {
    dayEl.innerHTML = perDay.length && perDay.some((d) => (d.users || 0) + (d.newInstalls || 0) > 0)
      ? perDay.map((d) => {
          const u = Math.round(((d.users || 0) / maxDay) * 100);
          const n = Math.round(((d.newInstalls || 0) / maxDay) * 100);
          const label = d.date ? d.date.slice(5) : "";
          const title = `${d.date || "day"}: ${d.users || 0} active, ${d.newInstalls || 0} new installs`;
          return `<div class="bar-col" title="${esc(title)}"><div class="bar-pair"><div class="bar" style="height:${Math.max(2, u)}%"></div><div class="bar install" style="height:${Math.max(2, n)}%"></div></div><span class="bar-label">${esc(label)}</span></div>`;
        }).join("")
      : `<div class="empty">No daily telemetry yet — launch Pivo to light this chart up.</div>`;
  }

  const onlineEl = $("#onlineChart");
  if (onlineEl) {
    const hours = (t.onlineHours || []).slice(-48);
    if (hours.length) {
      const w = 560, h = 150, pad = 14;
      const max = Math.max(1, ...hours.map((x) => x.n || 0));
      const pts = hours.map((x, i) => {
        const px = pad + (i / Math.max(1, hours.length - 1)) * (w - pad * 2);
        const py = h - pad - ((x.n || 0) / max) * (h - pad * 2);
        return [px, py];
      });
      const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h - pad} L${pts[0][0].toFixed(1)},${h - pad} Z`;
      onlineEl.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Online devices by hour">
        <defs><linearGradient id="og" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2b02a" stop-opacity=".45"/><stop offset="1" stop-color="#f2b02a" stop-opacity="0"/></linearGradient></defs>
        <path d="${area}" fill="url(#og)"></path>
        <path d="${line}" fill="none" stroke="#f2b02a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>
        ${pts.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.5" fill="#ffe2a0"/>`).join("")}
      </svg>`;
    } else {
      onlineEl.innerHTML = `<div class="empty">No hourly online data yet.</div>`;
    }
  }

  const pivoVersions = (t.versions || []).filter((x) => !/^0\./.test(String(x.k || "")));
  const pivoRuntimes = (t.runners || []).filter((x) => String(x.k || "").toLowerCase() !== "larp");
  renderList("#versionsList", pivoVersions, "No Pivo version telemetry yet");
  renderList("#platformsList", t.platforms, "No platform telemetry yet");
  renderList("#runnersList", pivoRuntimes, "No runtime telemetry yet");
}

function renderList(selector, items, emptyText) {
  const el = $(selector);
  if (!el) return;
  const list = (items || []).slice(0, 8);
  if (!list.length) { el.innerHTML = `<div class="empty">${esc(emptyText)}</div>`; return; }
  const max = Math.max(1, ...list.map((x) => Number(x.n || 0)));
  el.innerHTML = list.map((x) => {
    const pct = Math.max(4, Math.round((Number(x.n || 0) / max) * 100));
    return `<div class="list-row"><span class="name" title="${esc(x.k)}">${esc(x.k || "unknown")}</span><span class="num">${num(x.n)}</span><div class="list-meter"><i style="width:${pct}%"></i></div></div>`;
  }).join("");
}

function renderReleases(releases) {
  const el = $("#releasesList");
  if (!el) return;
  const list = (releases || []).slice(0, 12);
  if (!list.length) { el.innerHTML = `<div class="empty">No releases yet.</div>`; return; }
  const max = Math.max(1, ...list.map((r) => r.downloads || 0));
  el.innerHTML = list.map((r) => {
    const pct = Math.max(3, Math.round(((r.downloads || 0) / max) * 100));
    const date = dateStr(r.publishedAt);
    const href = r.url || `https://github.com/${OWNER}/${REPO}/releases/tag/${encodeURIComponent(r.tag)}`;
    return `<a class="release-row" href="${esc(href)}" target="_blank" rel="noopener">
      <span class="release-tag">${esc(r.tag)}</span>
      <span class="release-title">${esc(r.name || r.tag)} <span style="color:var(--subtle)">· ${esc(date)}</span></span>
      <span class="release-bar"><i style="width:${pct}%"></i></span>
      <span class="release-count">${num(r.downloads)}<small>downloads</small></span>
    </a>`;
  }).join("");
}

function renderLanguages(langs) {
  renderList("#languagesList", (langs || []).map((l) => ({ k: `${l.name} · ${l.pct}%`, n: l.bytes })), "No language data yet");
}

function renderCommitActivity(activity) {
  const el = $("#commitChart");
  if (!el) return;
  const weeks = (activity || []).slice(-12);
  if (!weeks.length || weeks.every((w) => !w.total)) {
    el.innerHTML = `<div class="empty">No commit activity data yet.</div>`;
    return;
  }
  const w = 560, h = 150, pad = 16;
  const max = Math.max(1, ...weeks.map((x) => x.total || 0));
  const barW = (w - pad * 2) / weeks.length;
  const bars = weeks.map((x, i) => {
    const bh = Math.max(4, ((x.total || 0) / max) * (h - pad * 2));
    const bw = Math.max(6, barW - 10);
    const px = pad + i * barW + (barW - bw) / 2;
    const py = h - pad - bh;
    return `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="url(#cg)"><title>${new Date(x.week * 1000).toISOString().slice(0, 10)}: ${x.total} commits</title></rect>`;
  }).join("");
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Commit activity by week">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2a0"/><stop offset="1" stop-color="#b8770c"/></linearGradient></defs>
    ${bars}
  </svg>`;
}

function renderContributors(list) {
  const el = $("#contributorsList");
  if (!el) return;
  const items = (list || []).slice(0, 8);
  el.innerHTML = items.map((c) => `<a class="contributor" href="https://github.com/${esc(c.login)}" target="_blank" rel="noopener">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" loading="lazy">` : ""}<span><b>${esc(c.login)}</b> · ${num(c.contributions)}</span></a>`).join("");
}

function renderAll(data) {
  const repo = data.repo || {};
  const latest = data.latestRelease || {};
  setBind("stars", num(repo.stars));
  setBind("forks", num(repo.forks));
  setBind("watchers", num(repo.watchers));
  setBind("totalDownloads", num(data.totalDownloads));
  setBind("releaseCount", num(data.releaseCount));
  setBind("latestTag", latest.tag || "—");
  setBind("languagesCount", num((data.languages || []).length));
  setBind("contributors", num((data.contributors || []).length));
  setBind("installs", num(data.telemetry?.installs));
  setBind("uniqueUsers", num(data.telemetry?.totalUnique));
  const upd = $("#updatedAt");
  if (upd) upd.textContent = dateStr(data.generatedAt || new Date().toISOString());
  renderReleases(data.releases || []);
  renderLanguages(data.languages || []);
  renderCommitActivity(data.commitActivity || []);
  renderContributors(data.contributors || []);
  renderTelemetry(data.telemetry || {});
  const live = $("#liveStatus");
  if (live) {
    const ghLive = data.githubLive !== false;
    const telLive = data.telemetry?.live !== false;
    const both = ghLive && telLive;
    live.classList.toggle("snapshot", !both);
    live.innerHTML = `<i></i> ${both ? "live · GitHub + telemetry" : (ghLive ? "live · GitHub API" : "snapshot · stats.json")}`;
  }
}

async function refresh() {
  const base = await loadBase();
  const gh = await loadGitHub(base);
  const quick = {
    ...(base || {}),
    ...(gh || {}),
    githubLive: gh ? gh.live !== false : false,
    telemetry: { ...(base?.telemetry || {}), live: false },
    generatedAt: base?.generatedAt || new Date().toISOString(),
  };
  renderAll(quick);
  const telemetry = await loadTelemetry(base?.telemetry || gh?.telemetry);
  renderAll({ ...quick, telemetry, generatedAt: new Date().toISOString() });
}

refresh();
setInterval(refresh, 5 * 60 * 1000);
