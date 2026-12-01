import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { scanDirectory } from "../src/scanner.js";

test("scanDirectory respects ignore toggle, skips binaries, and survives symlink cycles", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iceloc-scan-"));
  try {
    fs.mkdirSync(path.join(tmp, "src"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "ignored_dir"), { recursive: true });

    fs.writeFileSync(path.join(tmp, ".gitignore"), "ignored_dir/\n");
    fs.writeFileSync(path.join(tmp, "src", "index.js"), "const a = 1;\nconst b = 2;\n");
    fs.writeFileSync(path.join(tmp, "ignored_dir", "gen.js"), "const c = 3;\n");
    fs.writeFileSync(path.join(tmp, "src", "bin.js"), Buffer.from([0x61, 0x00, 0x62]));

    // Symlink cycle pointing back to root
    fs.symlinkSync(tmp, path.join(tmp, "src", "loop"));

    const withIgnore = await scanDirectory(tmp, { useIgnore: true });
    assert.equal(withIgnore.totalFiles, 1);
    assert.equal(withIgnore.totalSloc, 2);
    assert.equal(withIgnore.files[0].p, "src/index.js");
    assert.ok(withIgnore.ignoredCount >= 1);

    const noIgnore = await scanDirectory(tmp, { useIgnore: false });
    assert.equal(noIgnore.totalFiles, 2);
    assert.equal(noIgnore.totalSloc, 3);
    assert.deepEqual(noIgnore.files.map((f) => f.p), ["ignored_dir/gen.js", "src/index.js"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("scanDirectory uses git commit timestamps and overrides dirty files with fs mtime", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iceloc-git-"));
  try {
    execFileSync("git", ["init"], { cwd: tmp, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmp, stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: tmp, stdio: "ignore" });

    const committedFile = path.join(tmp, "old.ts");
    const dirtyFile = path.join(tmp, "dirty.ts");
    fs.writeFileSync(committedFile, "export const x = 1;\n");
    fs.writeFileSync(dirtyFile, "export const y = 1;\n");

    const oldIso = "2022-05-01T12:00:00Z";
    execFileSync("git", ["add", "."], { cwd: tmp, stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "init"], {
      cwd: tmp,
      stdio: "ignore",
      env: { ...process.env, GIT_AUTHOR_DATE: oldIso, GIT_COMMITTER_DATE: oldIso },
    });

    // Modify dirtyFile in working tree without committing
    fs.writeFileSync(dirtyFile, "export const y = 2;\nexport const z = 3;\n");

    const res = await scanDirectory(tmp, { useIgnore: true });
    assert.equal(res.hasGit, true);
    assert.equal(res.timeSource, "git");

    const oldEntry = res.files.find((f) => f.p === "old.ts");
    const dirtyEntry = res.files.find((f) => f.p === "dirty.ts");
    assert.ok(oldEntry && dirtyEntry);
    assert.equal(oldEntry.m, Math.floor(Date.parse(oldIso) / 1000));
    assert.ok(dirtyEntry.m > oldEntry.m + 86400);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
