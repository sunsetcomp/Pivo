// Синхронно поднимает версию во всех файлах проекта.
// Запуск: node scripts/bump-version.mjs 3.3.0
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || "")) {
  console.error("Использование: node scripts/bump-version.mjs <x.y.z>");
  process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const targets = [
  ["launcher/package.json", /("version"\s*:\s*")[^"]+(")/],
  ["launcher/src-tauri/Cargo.toml", /(^version\s*=\s*")[^"]+(")/m],
  ["launcher/src-tauri/tauri.conf.json", /("version"\s*:\s*")[^"]+(")/],
  ["launcher/src-tauri/src/state.rs", /(pub const APP_VERSION: &str = ")[^"]+(")/],
  ["launcher/src/main.ts", /(const VERSION_FALLBACK = ")[^"]+(")/],
  ["launcher/src-tauri/Cargo.lock", /(name = "pivo-launcher"\nversion = ")[^"]+(")/],
];
const optional = new Set(["launcher/src-tauri/Cargo.lock"]);
for (const [rel, re] of targets) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    if (optional.has(rel)) continue;
    console.error(`нет файла ${rel}`);
    process.exit(1);
  }
  const before = fs.readFileSync(file, "utf8");
  const after = before.replace(re, (m, a, b) => `${a}${version}${b ?? ""}`);
  if (after === before) {
    if (optional.has(rel)) continue;
    console.error(`не найдено поле версии в ${rel}`);
    process.exit(1);
  }
  fs.writeFileSync(file, after);
  console.log(`${rel} -> ${version}`);
}

// Документация и сайт: обновляем только существующие файлы, чтобы скрипт
// можно было запускать и в урезанной копии репозитория.
const docTargets = [
  ["README.md", /(# Pivo )\d+\.\d+\.\d+/, `$1${version}`, true],
  ["site/index.html", /(Pivo )\d+\.\d+\.\d+/g, `$1${version}`, false],
  ["site/index.html", /(Recomp )\d+\.\d+\.\d+/g, `$1${version}`, false],
  ["site/index.html", /("softwareVersion": ")\d+\.\d+\.\d+(")/, `$1${version}$2`, false],
  ["site/index.html", /(<span class="promo-tag"><i><\/i> )\d+\.\d+\.\d+( ·)/, `$1${version}$2`, false],
];
for (const [rel, re, replacement, required] of docTargets) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    if (required) {
      console.error(`нет файла ${rel}`);
      process.exit(1);
    }
    continue;
  }
  const before = fs.readFileSync(file, "utf8");
  const after = before.replace(re, replacement);
  if (after === before) {
    if (required) {
      console.error(`не найдено версии в ${rel}`);
      process.exit(1);
    }
    continue;
  }
  fs.writeFileSync(file, after);
  console.log(`${rel} -> ${version}`);
}
