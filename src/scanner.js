/**
 * Async directory scanner with bounded concurrency, symlink cycle protection,
 * hierarchical ignore filtering, SLOC counting, and Git/FS recency timestamps.
 */

import fs from "node:fs";
import path from "node:path";
import { collectGitTimestamps } from "./git.js";
import { buildInitialChain, isIgnored, loadDirContext, SKIP_DIRS } from "./ignore.js";
import { countSloc, detectLanguage, isBinaryBuffer } from "./sloc.js";

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB cap per file
const READ_CONCURRENCY = 32;

/**
 * Run async worker pool over an array of items.
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T) => Promise<void>} fn
 */
async function mapConcurrent(items, concurrency, fn) {
  let cursor = 0;
  const workerCount = Math.min(concurrency, items.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await fn(items[idx]);
    }
  });
  await Promise.all(workers);
}

/**
 * Scan a directory tree and return the compact JSON payload consumed by the UI.
 * @param {string} rootAbs
 * @param {{ useIgnore?: boolean }} [opts]
 */
export async function scanDirectory(rootAbs, opts = {}) {
  const useIgnore = opts.useIgnore !== false;
  const start = performance.now();
  const root = await fs.promises.realpath(rootAbs);

  const gitInfo = await collectGitTimestamps(root);
  const initialChain = useIgnore ? buildInitialChain(root, gitInfo.gitRoot) : [];

  const visitedDirs = new Set([root]);
  const queue = [{ dir: root, chain: initialChain }];
  const candidateFiles = [];

  let ignoredCount = 0;
  let unreadableCount = 0;

  while (queue.length > 0) {
    const { dir, chain } = queue.shift();
    let entries;
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      unreadableCount++;
      continue;
    }

    // Avoid loading dir's own ignore context twice when dir === root (already in initialChain).
    let childChain = chain;
    if (useIgnore && dir !== root) {
      const localCtx = loadDirContext(dir);
      if (localCtx) childChain = [...chain, localCtx];
    }

    for (const entry of entries) {
      const name = entry.name;
      if (SKIP_DIRS.has(name)) continue;

      const abs = path.join(dir, name);
      let st;
      try {
        st = entry.isSymbolicLink()
          ? await fs.promises.stat(abs)
          : await fs.promises.lstat(abs);
      } catch {
        unreadableCount++;
        continue;
      }

      const isDir = st.isDirectory();
      if (!isDir && !st.isFile()) continue;
      if (isDir && SKIP_DIRS.has(name)) continue;

      if (useIgnore && isIgnored(abs, isDir, childChain)) {
        ignoredCount++;
        continue;
      }

      if (isDir) {
        let realDir = abs;
        if (entry.isSymbolicLink()) {
          try {
            realDir = await fs.promises.realpath(abs);
          } catch {
            unreadableCount++;
            continue;
          }
        }
        if (visitedDirs.has(realDir)) continue;
        visitedDirs.add(realDir);
        queue.push({ dir: abs, chain: childChain });
        continue;
      }

      const lang = detectLanguage(name);
      if (!lang) continue;

      if (st.size > MAX_FILE_SIZE) {
        unreadableCount++;
        continue;
      }

      candidateFiles.push({ abs, lang, size: st.size, mtimeMs: st.mtimeMs });
    }
  }

  const files = [];
  const langTotals = new Map();
  let totalSloc = 0;

  const gitRootPrefix = gitInfo.gitRoot
    ? gitInfo.gitRoot === path.sep
      ? path.sep
      : gitInfo.gitRoot + path.sep
    : null;

  await mapConcurrent(candidateFiles, READ_CONCURRENCY, async (item) => {
    let buf;
    try {
      buf = await fs.promises.readFile(item.abs);
    } catch {
      unreadableCount++;
      return;
    }

    if (isBinaryBuffer(buf)) return;

    const content = buf.toString("utf8");
    const counts = countSloc(content, item.lang.id);
    if (counts.sloc <= 0) return;

    const relPath = path.relative(root, item.abs).split(path.sep).join("/");
    let mtimeSec = Math.floor(item.mtimeMs / 1000);

    if (gitInfo.hasGit && gitRootPrefix) {
      let realFile = item.abs;
      try {
        realFile = await fs.promises.realpath(item.abs);
      } catch {
        // fallback to item.abs
      }
      if (realFile.startsWith(gitRootPrefix)) {
        const gitRel = realFile.slice(gitRootPrefix.length).split(path.sep).join("/");
        if (!gitInfo.dirtyPaths.has(gitRel)) {
          const commitTs = gitInfo.mtimes.get(gitRel);
          if (commitTs) mtimeSec = commitTs;
        }
      }
    }

    files.push({
      p: relPath,
      l: item.lang.id,
      t: counts.total,
      c: counts.sloc,
      b: counts.blank,
      g: counts.comment,
      s: item.size,
      m: mtimeSec,
    });

    totalSloc += counts.sloc;
    const prev = langTotals.get(item.lang.id);
    if (prev) {
      prev.sloc += counts.sloc;
      prev.files += 1;
    } else {
      langTotals.set(item.lang.id, {
        id: item.lang.id,
        name: item.lang.name,
        color: item.lang.color,
        sloc: counts.sloc,
        files: 1,
      });
    }
  });

  files.sort((a, b) => a.p.localeCompare(b.p));
  const languages = [...langTotals.values()].sort((a, b) => b.sloc - a.sloc);

  return {
    root,
    rootName: path.basename(root) || root,
    useIgnore,
    hasGit: gitInfo.hasGit,
    timeSource: gitInfo.hasGit ? "git" : "fs",
    scannedAt: Math.floor(Date.now() / 1000),
    durationMs: Math.round(performance.now() - start),
    totalFiles: files.length,
    totalSloc,
    ignoredCount,
    unreadableCount,
    languages,
    files,
  };
}
