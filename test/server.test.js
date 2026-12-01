import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { startServer } from "../src/server.js";

test("startServer serves static assets and /api/scan with ignore & refresh support", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iceloc-srv-"));
  let server;
  try {
    fs.writeFileSync(path.join(tmp, ".gitignore"), "skip.js\n");
    fs.writeFileSync(path.join(tmp, "main.js"), "const a = 1;\n");
    fs.writeFileSync(path.join(tmp, "skip.js"), "const b = 2;\n");

    const started = await startServer({ rootAbs: tmp, initialUseIgnore: true, port: 0 });
    server = started.server;
    const { url } = started;

    const htmlRes = await fetch(`${url}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get("content-type") || "", /text\/html/);
    const html = await htmlRes.text();
    assert.match(html, /iceloc/);

    const cssRes = await fetch(`${url}/style.css`);
    assert.equal(cssRes.status, 200);

    const jsRes = await fetch(`${url}/app.js`);
    assert.equal(jsRes.status, 200);

    const scan1 = await (await fetch(`${url}/api/scan?ignore=1`)).json();
    assert.equal(scan1.totalFiles, 1);
    assert.equal(scan1.useIgnore, true);

    const scan0 = await (await fetch(`${url}/api/scan?ignore=0`)).json();
    assert.equal(scan0.totalFiles, 2);
    assert.equal(scan0.useIgnore, false);

    // Mutate file and verify ?refresh=1 picks it up
    fs.writeFileSync(path.join(tmp, "main.js"), "const a = 1;\nconst c = 3;\n");
    const refreshed = await (await fetch(`${url}/api/scan?ignore=1&refresh=1`)).json();
    assert.equal(refreshed.totalSloc, 2);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
