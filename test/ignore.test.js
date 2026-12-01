import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildInitialChain, isIgnored, loadDirContext, parseIgnoreRules } from "../src/ignore.js";

test("parseIgnoreRules handles comments, trailing spaces, negation, and dirOnly", () => {
  const rules = parseIgnoreRules([
    "# comment",
    "",
    "*.log",
    "!important.log",
    "dist/",
    "/root-only.txt",
    "foo/**/bar.js",
  ].join("\n"));

  assert.equal(rules.length, 5);
  assert.equal(rules[0].negated, false);
  assert.equal(rules[1].negated, true);
  assert.equal(rules[2].dirOnly, true);
});

test("hierarchical ignore supports ancestor override, negation, and .git/info/exclude", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iceloc-ignore-"));
  try {
    fs.mkdirSync(path.join(tmp, ".git", "info"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "src", "nested"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "dist"), { recursive: true });

    fs.writeFileSync(path.join(tmp, ".git", "info", "exclude"), "*.local\n");
    fs.writeFileSync(path.join(tmp, ".gitignore"), "dist/\n*.log\n/top.js\n");
    fs.writeFileSync(path.join(tmp, "src", ".gitignore"), "!keep.log\nsub-only/\n");

    const rootChain = buildInitialChain(tmp, tmp);
    assert.equal(isIgnored(path.join(tmp, "dist"), true, rootChain), true);
    assert.equal(isIgnored(path.join(tmp, "dist", "bundle.js"), false, rootChain), true);
    assert.equal(isIgnored(path.join(tmp, "top.js"), false, rootChain), true);
    assert.equal(isIgnored(path.join(tmp, "src", "top.js"), false, rootChain), false);
    assert.equal(isIgnored(path.join(tmp, "secret.local"), false, rootChain), true);
    assert.equal(isIgnored(path.join(tmp, "app.log"), false, rootChain), true);

    const srcCtx = loadDirContext(path.join(tmp, "src"));
    const srcChain = srcCtx ? [...rootChain, srcCtx] : rootChain;
    assert.equal(isIgnored(path.join(tmp, "src", "keep.log"), false, srcChain), false);
    assert.equal(isIgnored(path.join(tmp, "src", "drop.log"), false, srcChain), true);
    assert.equal(isIgnored(path.join(tmp, "src", "sub-only"), true, srcChain), true);
    assert.equal(isIgnored(path.join(tmp, "src", "sub-only"), false, srcChain), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
