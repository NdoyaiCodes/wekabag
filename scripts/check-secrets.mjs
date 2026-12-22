// Fails if any server-only secret from .env.local appears in the browser bundle or in a file git tracks.
// Prints only the setting's name, never its value. Run after next build (npm run check does both).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseEnv } from "node:util";

if (!fs.existsSync(".env.local")) { console.log("no .env.local: secrets scan skipped"); process.exit(0); }
const notSecret = ["SITE_URL", "WHATSAPP_TEST_TO", "PAYMENTS_MODE"];
const secrets = Object.entries(parseEnv(fs.readFileSync(".env.local", "utf8")))
  .filter(([k, v]) => !k.startsWith("NEXT_PUBLIC_") && !notSecret.includes(k) && v.length >= 12);
const files = [];
const walk = (dir) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) f.isDirectory() ? walk(path.join(dir, f.name)) : files.push(path.join(dir, f.name)); };
if (fs.existsSync(".next/static")) walk(".next/static"); else console.log("no build yet: bundle not scanned");
files.push(...execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter((f) => f && fs.existsSync(f)));

let found = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "latin1");
  for (const [name, value] of secrets) if (text.includes(value)) { console.error(`SECRET ${name} found in ${file}`); found++; }
}
console.log(`secrets scan: ${secrets.length} secrets, ${files.length} files, ${found} found`);
process.exit(found ? 1 : 0);
