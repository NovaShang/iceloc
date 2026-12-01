/**
 * Collect Git commit timestamps and dirty working-tree paths for recency coloring.
 * Gracefully degrades when git is unavailable or directory is not a git repo.
 */

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 4000;
const GIT_MAX_BUFFER = 32 * 1024 * 1024;

async function runGit(cwd, args) {
  const { stdout } = await execFileAsync("git", args, {
    cwd,
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
    encoding: "utf8",
  });
  return stdout;
}

/**
 * Collect most recent commit timestamps and dirty paths relative to gitRoot.
 * @param {string} rootAbs
 * @returns {Promise<{
 *   hasGit: boolean,
 *   gitRoot: string | null,
 *   mtimes: Map<string, number>,
 *   dirtyPaths: Set<string>
 * }>}
 */
export async function collectGitTimestamps(rootAbs) {
  const empty = {
    hasGit: false,
    gitRoot: null,
    mtimes: new Map(),
    dirtyPaths: new Set(),
  };

  let gitRootRaw;
  try {
    gitRootRaw = await runGit(rootAbs, ["rev-parse", "--show-toplevel"]);
  } catch {
    return empty;
  }

  let gitRoot = gitRootRaw.trim();
  if (!gitRoot) return empty;
  try {
    gitRoot = await fs.promises.realpath(gitRoot);
  } catch {
    // Keep trimmed output if realpath fails
  }

  const mtimes = new Map();
  const dirtyPaths = new Set();

  const [logRes, statusRes] = await Promise.allSettled([
    runGit(rootAbs, [
      "log",
      "--format=format:__C__%ct",
      "--name-only",
      "--no-renames",
      "-n",
      "2000",
      "--",
      ".",
    ]),
    runGit(rootAbs, ["status", "--porcelain", "-z", "--", "."]),
  ]);

  if (logRes.status === "fulfilled") {
    let curTs = 0;
    for (const line of logRes.value.split("\n")) {
      if (!line) continue;
      if (line.startsWith("__C__")) {
        curTs = Number.parseInt(line.slice(5), 10) || 0;
        continue;
      }
      if (curTs > 0 && !mtimes.has(line)) {
        mtimes.set(line, curTs);
      }
    }
  }

  if (statusRes.status === "fulfilled") {
    const tokens = statusRes.value.split("\0");
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!tok || tok.length < 4) continue;
      const statusCode = tok.slice(0, 2);
      const filePath = tok.slice(3);
      if (filePath) dirtyPaths.add(filePath);
      // Rename/copy entries in `-z` format emit a second NUL-delimited path.
      if ((statusCode[0] === "R" || statusCode[0] === "C") && i + 1 < tokens.length) {
        i++;
      }
    }
  }

  return { hasGit: true, gitRoot, mtimes, dirtyPaths };
}
