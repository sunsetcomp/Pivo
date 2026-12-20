// Проверяет таблицу переводов i18n.ts: дубли ключей, структуру строк и
// использование статических t("...") в исходниках интерфейса.
// Запуск: node scripts/check-i18n.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const file = path.join(root, "launcher", "src", "i18n.ts");
const src = fs.readFileSync(file, "utf8");
const lines = src.split(/\r?\n/);
const seen = new Map();
const errors = [];
let count = 0;

const rowRe = /^\s*\["([^"]+)",\s*(.*)\],?\s*$/;
for (let i = 0; i < lines.length; i++) {
  const m = rowRe.exec(lines[i]);
  if (!m) continue;
  count++;
  const key = m[1];
  if (seen.has(key)) errors.push(`дубль ключа "${key}": строки ${seen.get(key)} и ${i + 1}`);
  else seen.set(key, i + 1);
  const rest = m[2];
  const cols = [];
  let cur = "", inStr = false, esc = false;
  for (const ch of rest) {
    if (esc) { cur += ch; esc = false; continue; }
    if (ch === "\\") { cur += ch; esc = true; continue; }
    if (ch === '"') { inStr = !inStr; if (!inStr) { cols.push(cur); cur = ""; } continue; }
    if (inStr) cur += ch;
  }
  if (inStr || cols.length < 5) errors.push(`строка ${i + 1} (${key}): ожидается 5 колонок, найдено ${cols.length}`);
}

// Статические ключи t("...") в остальных исходниках должны существовать.
const srcDir = path.join(root, "launcher", "src");
const tsFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.isFile() && entry.name.endsWith(".ts") && entry.name !== "i18n.ts" && !entry.name.endsWith(".test.ts")) tsFiles.push(p);
  }
}
if (fs.existsSync(srcDir)) walk(srcDir);
const tRe = /\bt\(\s*["']([^"']+)["']\s*\)/g;
const used = new Set();
for (const f of tsFiles) {
  const text = fs.readFileSync(f, "utf8");
  let m;
  while ((m = tRe.exec(text))) {
    used.add(m[1]);
    if (!seen.has(m[1])) errors.push(`неизвестный ключ "${m[1]}" в ${path.relative(root, f)}`);
  }
}
for (const key of seen.keys()) {
  if (!used.has(key)) {
    // Не ошибка: часть ключей используется динамически или зарезервирована.
  }
}

if (errors.length) {
  console.error(`i18n: найдено ошибок: ${errors.length}`);
  for (const e of errors.slice(0, 40)) console.error(" - " + e);
  process.exit(1);
}
console.log(`i18n OK: ${count} ключей, ${used.size} статических ключей в коде, дублей и битых строк нет.`);
