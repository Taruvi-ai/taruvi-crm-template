// Fails if a privileged key from .env ended up in the built bundle (SAST #3).
// Run after `npm run build`; scripts/deploy.mjs calls it before uploading.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const DIST = join(ROOT, "dist");
const KEY_NAMES = ["TARUVI_API_KEY", "CONTEXT7_API_KEY"];

function loadEnv() {
  const env = { ...process.env };
  const envPath = join(ROOT, ".env");
  if (!existsSync(envPath)) return env;
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    env[trimmed.slice(0, idx).trim()] ??= trimmed.slice(idx + 1).trim();
  }
  return env;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

if (!existsSync(DIST)) {
  console.error("ERROR: dist/ not found. Run the build first.");
  process.exit(1);
}

const env = loadEnv();
const keys = KEY_NAMES.map((name) => [name, env[name]]).filter(([, v]) => v && v.length >= 8);
const hits = [];
for (const file of walk(DIST)) {
  const text = readFileSync(file, "latin1");
  for (const [name, value] of keys) {
    if (text.includes(value)) hits.push(`${name} found in ${file.slice(ROOT.length + 1)}`);
  }
  if (/Api-Key\s+[0-9a-f]{64}/i.test(text)) hits.push(`Api-Key header literal found in ${file.slice(ROOT.length + 1)}`);
}

if (hits.length) {
  console.error("ERROR: privileged key material in the bundle:\n  " + hits.join("\n  "));
  process.exit(1);
}
console.log("Bundle check passed: no privileged keys in dist/.");
