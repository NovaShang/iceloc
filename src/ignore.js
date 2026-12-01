/**
 * Zero-dependency hierarchical .gitignore / .ignore / .git/info/exclude matcher.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const SKIP_DIRS = new Set([".git", ".hg", ".svn", ".bzr"]);
const IGNORE_FILES = [".gitignore", ".ignore"];

/**
 * Convert a gitignore glob pattern into a RegExp.
 * @param {string} pat
 * @param {boolean} anchored
 * @returns {RegExp}
 */
function compileGlob(pat, anchored) {
  let out = "";
  let i = 0;

  while (i < pat.length) {
    const ch = pat[i];

    if (ch === "\\") {
      if (i + 1 < pat.length) {
        out += escapeRegex(pat[i + 1]);
        i += 2;
      } else {
        out += "\\\\";
        i++;
      }
      continue;
    }

    if (ch === "*") {
      if (pat[i + 1] === "*") {
        const prevIsSlash = i === 0 || pat[i - 1] === "/";
        const nextIsSlash = i + 2 >= pat.length || pat[i + 2] === "/";
        if (prevIsSlash && nextIsSlash) {
          if (i + 2 < pat.length && pat[i + 2] === "/") {
            // `**/` matches zero or more directories
            out += "(?:.+/)?";
            i += 3;
          } else {
            // trailing `**`
            out += ".*";
            i += 2;
          }
          continue;
        }
        out += ".*";
        i += 2;
        continue;
      }
      out += "[^/]*";
      i++;
      continue;
    }

    if (ch === "?") {
      out += "[^/]";
      i++;
      continue;
    }

    if (ch === "[") {
      const close = findCharClassClose(pat, i + 1);
      if (close !== -1) {
        let body = pat.slice(i + 1, close);
        if (body.startsWith("!")) body = "^" + body.slice(1);
        out += `[${body}]`;
        i = close + 1;
        continue;
      }
    }

    out += escapeRegex(ch);
    i++;
  }

  if (anchored) {
    return new RegExp(`^${out}$`);
  }
  return new RegExp(`(?:^|/)${out}$`);
}

function findCharClassClose(str, start) {
  let i = start;
  if (i < str.length && (str[i] === "!" || str[i] === "^")) i++;
  if (i < str.length && str[i] === "]") i++;
  while (i < str.length) {
    if (str[i] === "\\") {
      i += 2;
      continue;
    }
    if (str[i] === "]") return i;
    i++;
  }
  return -1;
}

function escapeRegex(ch) {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strip unescaped trailing spaces/tabs from a gitignore line.
 * @param {string} line
 * @returns {string}
 */
function trimUnescapedTrailingWhitespace(line) {
  let end = line.length;
  while (end > 0 && (line[end - 1] === " " || line[end - 1] === "\t")) {
    let slashes = 0;
    let k = end - 2;
    while (k >= 0 && line[k] === "\\") {
      slashes++;
      k--;
    }
    if (slashes % 2 === 1) break;
    end--;
  }
  return line.slice(0, end);
}

/**
 * Parse gitignore file content into compiled rules.
 * @param {string} content
 * @returns {Array<{ negated: boolean, dirOnly: boolean, regex: RegExp }>}
 */
export function parseIgnoreRules(content) {
  const rules = [];
  const lines = content.split(/\r?\n/);

  for (const raw of lines) {
    let line = trimUnescapedTrailingWhitespace(raw);
    if (!line || line.startsWith("#")) continue;

    let negated = false;
    if (line.startsWith("!")) {
      negated = true;
      line = line.slice(1);
    }

    if (!line) continue;

    let dirOnly = false;
    if (line.endsWith("/") && !line.endsWith("\\/")) {
      dirOnly = true;
      line = line.slice(0, -1);
    }

    if (!line) continue;

    // Leading `/` anchors to the ignore file's directory; any internal `/` also anchors.
    const hasLeadingSlash = line.startsWith("/");
    if (hasLeadingSlash) line = line.slice(1);
    const anchored = hasLeadingSlash || line.includes("/");

    const regex = compileGlob(line, anchored);
    rules.push({ negated, dirOnly, regex });
  }

  return rules;
}

/**
 * Load ignore context for a single directory (.gitignore and .ignore).
 * @param {string} absDir
 */
export function loadDirContext(absDir) {
  const rules = [];
  for (const file of IGNORE_FILES) {
    try {
      const content = fs.readFileSync(path.join(absDir, file), "utf8");
      rules.push(...parseIgnoreRules(content));
    } catch {
      // Missing or unreadable ignore file
    }
  }
  if (rules.length === 0) return null;
  return { absDir, rules };
}

function loadExcludeContext(gitRootAbs) {
  try {
    const excludePath = path.join(gitRootAbs, ".git", "info", "exclude");
    const content = fs.readFileSync(excludePath, "utf8");
    const rules = parseIgnoreRules(content);
    if (rules.length > 0) return { absDir: gitRootAbs, rules };
  } catch {
    // Not present or unreadable
  }
  return null;
}

function safeHome() {
  try {
    return process.env.HOME || os.homedir() || null;
  } catch {
    return null;
  }
}

/**
 * Build initial ignore context chain from ancestor directories (shallowest first).
 * Stops at gitRootAbs if provided, otherwise stops at $HOME.
 * @param {string} rootAbs
 * @param {string | null} gitRootAbs
 */
export function buildInitialChain(rootAbs, gitRootAbs = null) {
  const dirs = [];
  const home = safeHome();
  const stopAt = gitRootAbs ? path.resolve(gitRootAbs) : null;

  let cur = path.resolve(rootAbs);
  let guard = 64;
  while (cur && guard-- > 0) {
    dirs.push(cur);
    if (stopAt && cur === stopAt) break;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    if (!stopAt && home && cur === home) break;
    cur = parent;
    if (!stopAt && home && !cur.startsWith(home + path.sep) && cur !== home) break;
  }

  dirs.reverse(); // shallowest first

  const chain = [];
  if (stopAt) {
    const excludeCtx = loadExcludeContext(stopAt);
    if (excludeCtx) chain.push(excludeCtx);
  }

  for (const dir of dirs) {
    const ctx = loadDirContext(dir);
    if (ctx) chain.push(ctx);
  }

  return chain;
}

/**
 * Evaluate whether `absPath` is ignored given an ordered chain of contexts.
 * Checks prefixes when evaluating ancestor contexts so directory-only rules
 * like `dist/` also apply to paths inside `dist`.
 * @param {string} absPath
 * @param {boolean} isDir
 * @param {Array<{ absDir: string, rules: Array }>} chain
 * @returns {boolean}
 */
export function isIgnored(absPath, isDir, chain) {
  let ignored = false;

  for (const ctx of chain) {
    if (absPath === ctx.absDir) continue;
    const prefix = ctx.absDir === path.sep ? path.sep : ctx.absDir + path.sep;
    if (!absPath.startsWith(prefix)) continue;

    const rel = absPath.slice(prefix.length).split(path.sep).join("/");
    if (!rel) continue;

    const parts = rel.split("/");
    for (const rule of ctx.rules) {
      let matched = false;
      if (parts.length === 1) {
        if (!rule.dirOnly || isDir) {
          matched = rule.regex.test(rel);
        }
      } else {
        // Test directory prefixes (e.g. `dist/foo.js` against `dist/`), then the leaf itself.
        for (let i = 0; i < parts.length; i++) {
          const segIsDir = i < parts.length - 1 ? true : isDir;
          if (rule.dirOnly && !segIsDir) continue;
          const sub = parts.slice(0, i + 1).join("/");
          if (rule.regex.test(sub)) {
            matched = true;
            break;
          }
        }
      }
      if (matched) {
        ignored = !rule.negated;
      }
    }
  }

  return ignored;
}
