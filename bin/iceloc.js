#!/usr/bin/env node

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../src/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_PATH = path.resolve(__dirname, "../package.json");

const HELP = `\
iceloc — DaisyDisk-style sunburst visualizer for code line counts

Usage: iceloc [options] [path]

Options:
  --no-ignore     Include files ignored by .gitignore / .ignore
  --no-open       Start local server without opening browser
  --port <n>      Bind HTTP server to a specific localhost port (default: random)
  -v, --version   Show version
  -h, --help      Show this help

Examples:
  npx iceloc
  npx iceloc ~/code/myapp
  npx iceloc --no-ignore --port 4321 .
`;

function readVersion() {
  try {
    const raw = fs.readFileSync(PKG_PATH, "utf8");
    return JSON.parse(raw).version || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function parseArgs(argv) {
  const out = {
    target: ".",
    noIgnore: false,
    noOpen: false,
    port: 0,
    help: false,
    version: false,
    error: null,
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      out.help = true;
    } else if (arg === "-v" || arg === "--version") {
      out.version = true;
    } else if (arg === "--no-ignore") {
      out.noIgnore = true;
    } else if (arg === "--no-open") {
      out.noOpen = true;
    } else if (arg === "--port") {
      const next = argv[++i];
      const parsed = Number.parseInt(next, 10);
      if (!next || Number.isNaN(parsed) || parsed < 0 || parsed > 65535) {
        out.error = `Invalid --port value: ${next ?? "(missing)"}`;
        return out;
      }
      out.port = parsed;
    } else if (arg.startsWith("--port=")) {
      const val = arg.slice(7);
      const parsed = Number.parseInt(val, 10);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 65535) {
        out.error = `Invalid --port value: ${val}`;
        return out;
      }
      out.port = parsed;
    } else if (arg === "--") {
      if (i + 1 < argv.length) out.target = argv[++i];
    } else if (arg.startsWith("-")) {
      out.error = `Unknown option: ${arg}`;
      return out;
    } else {
      out.target = arg;
    }
  }
  return out;
}

function openBrowser(url) {
  let cmd;
  let args;
  if (process.platform === "darwin") {
    cmd = "open";
    args = [url];
  } else if (process.platform === "win32") {
    cmd = "cmd";
    args = ["/c", "start", "", url];
  } else {
    cmd = "xdg-open";
    args = [url];
  }

  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    // Non-fatal if browser opener is missing (e.g. headless SSH)
  }
}

function formatCount(n) {
  return n.toLocaleString("en-US");
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.error) {
    process.stderr.write(`iceloc: ${args.error}\nRun "iceloc --help" for usage.\n`);
    process.exit(1);
  }
  if (args.help) {
    process.stdout.write(HELP);
    process.exit(0);
  }
  if (args.version) {
    process.stdout.write(`iceloc v${readVersion()}\n`);
    process.exit(0);
  }

  const targetAbs = path.resolve(args.target);
  let st;
  try {
    st = fs.statSync(targetAbs);
  } catch {
    process.stderr.write(`iceloc: ${args.target}: no such file or directory\n`);
    process.exit(1);
  }
  if (!st.isDirectory()) {
    process.stderr.write(`iceloc: ${args.target}: not a directory\n`);
    process.exit(1);
  }

  const { server, url, initialScan } = await startServer({
    rootAbs: targetAbs,
    initialUseIgnore: !args.noIgnore,
    port: args.port,
  });

  process.stdout.write(
    [
      "",
      `  iceloc  ${initialScan.root}`,
      `  files   ${formatCount(initialScan.totalFiles)} files · ${formatCount(initialScan.totalSloc)} sloc (${initialScan.durationMs}ms)`,
      `  url     ${url}`,
      "  press Ctrl+C to stop",
      "",
    ].join("\n") + "\n",
  );

  if (!args.noOpen) {
    openBrowser(url);
  }

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  process.stderr.write(`iceloc: ${err?.message || err}\n`);
  process.exit(1);
});
