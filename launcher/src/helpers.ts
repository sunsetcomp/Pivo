export type Any = Record<string, any>;

export function hexRgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return `rgba(255,122,26,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function esc(v: any): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"
  );
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function fmtBytes(b: number): string {
  if (b >= 1073741824) return (b / 1073741824).toFixed(2) + " GB";
  if (b >= 1048576) return Math.round(b / 1048576) + " MB";
  return Math.round(b / 1024) + " KB";
}

export function portInfo(r: Any): { title: string; pct: number; cls: string } {
  const n = String(r.name || "").toLowerCase();
  const p = String(r.path || "").toLowerCase();
  if (n.includes("cnf") || p.includes("cnf")) return { title: "CNF Larp", pct: 90, cls: "c-yellow" };
  if (n.includes("vodka") || p.includes("vodka") || n.includes("pivo") || p.includes("pivo")) return { title: "Pivo", pct: 94, cls: "c-green" };
  if (n.includes("larp") || p.includes("larp")) return { title: "larpcity", pct: 92, cls: "c-green" };
  return { title: r.name || String(r.path || "").split(/[\\/]/).pop() || "Port", pct: 90, cls: "c-green" };
}

export function runnerPathKey(p: string): string {
  return String(p || "").replace(/[\\/]+$/, "").toLowerCase().replace(/[\\/]([^\\/]+?)\s*\(\d+\)$/, "\\$1");
}

export function sameRunnerPath(a: string, b: string): boolean {
  return runnerPathKey(a) === runnerPathKey(b);
}

export function dedupRunners(list: Any[]): Any[] {
  const norm = (p: string) => String(p || "").replace(/\\+$/, "").toLowerCase();
  const paths = new Set(list.map((r) => norm(r.path)));
  return list.filter((r) => {
    const p = String(r.path || "");
    const leaf = p.split(/[\\/]/).pop() || "";
    const m = /^(.*?)\s*\(\d+\)$/.exec(leaf);
    if (m && m[1]) {
      const orig = p.replace(/[\\/][^\\/]*$/, "\\" + m[1]);
      if (paths.has(norm(orig))) return false;
    }
    return true;
  });
}

export function mdLite(src: string): string {
  const codes: string[] = [];
  let s = esc(src);
  s = s.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, (_m, c) => {
    const i = codes.length;
    codes.push(`<pre class="chat-code">${String(c).replace(/\n$/, "")}</pre>`);
    return `\u0001${i}\u0001`;
  });
  s = s.replace(/`([^`\n]+)`/g, `<code class="chat-inline">$1</code>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, `<b>$1</b>`);
  s = s.replace(/^#{1,4}\s?(.+)$/gm, `<b class="chat-h">$1</b>`);
  s = s.replace(/^\s*[-•*]\s+(.+)$/gm, `<div class="chat-li">• $1</div>`);
  s = s.replace(/^\s*(\d+[.)])\s+(.+)$/gm, `<div class="chat-li">$1 $2</div>`);
  s = s.replace(/\n{2,}/g, `<div class="chat-gap"></div>`);
  s = s.replace(/\n/g, `<br>`);
  s = s.replace(/\u0001(\d+)\u0001/g, (_m, i) => codes[Number(i)] || "");
  return s;
}
