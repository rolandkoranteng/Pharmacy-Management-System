import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
const staticSrc = path.join(root, ".next", "static");
const staticDest = path.join(standaloneDir, ".next", "static");
const publicSrc = path.join(root, "public");
const publicDest = path.join(standaloneDir, "public");

if (!fs.existsSync(standaloneDir)) {
  throw new Error("Missing .next/standalone. Run `next build` first.");
}

if (fs.existsSync(staticSrc)) {
  fs.rmSync(staticDest, { recursive: true, force: true });
  fs.cpSync(staticSrc, staticDest, { recursive: true });
}

if (fs.existsSync(publicSrc)) {
  fs.rmSync(publicDest, { recursive: true, force: true });
  fs.cpSync(publicSrc, publicDest, { recursive: true });
}

// Safety net: never ship secrets, local databases, tests, or earlier build outputs inside the installer.
const forbidden = [
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  "release",
  "dist-electron",
  "tests",
  "scripts",
  "prisma/dev.db",
  "prisma/prisma",
];
for (const rel of forbidden) {
  const target = path.join(standaloneDir, rel);
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`Removed ${rel} from .next/standalone`);
  }
}
for (const entry of fs.readdirSync(standaloneDir)) {
  if (/^\.env/.test(entry) || /\.(db|db-wal|db-shm|db-journal|pdf|md)$/i.test(entry) ||
    (/\.(js|mjs|cjs)$/i.test(entry) && entry !== "server.js") || /^tsconfig.*\.json$/.test(entry)) {
    fs.rmSync(path.join(standaloneDir, entry), { force: true });
    console.log(`Removed ${entry} from .next/standalone`);
  }
}

console.log("Prepared .next/standalone with static assets and public/ files.");
