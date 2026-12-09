#!/usr/bin/env node
// Development-only setup. Production uses tracked migrations at startup.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
const file = join(root, ".env.local");
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (match && env[match[1]] === undefined) env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}
if (!/^postgres(?:ql)?:\/\//.test(env.DATABASE_URL ?? "")) throw new Error("Set a development PostgreSQL DATABASE_URL.");
if (env.NODE_ENV === "production" || env.AGD_PRIVATE_POSTGRES === "true") throw new Error("Use tracked production migrations, not db:setup.");
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["drizzle-kit", "push"], { cwd: root, env, stdio: "inherit" });
