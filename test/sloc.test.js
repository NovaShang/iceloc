import assert from "node:assert/strict";
import test from "node:test";
import { countSloc, detectLanguage, isBinaryBuffer } from "../src/sloc.js";

test("detectLanguage resolves extensions and special basenames", () => {
  assert.equal(detectLanguage("app.tsx")?.id, "typescript");
  assert.equal(detectLanguage("main.py")?.id, "python");
  assert.equal(detectLanguage("lib.rs")?.id, "rust");
  assert.equal(detectLanguage("main.go")?.id, "go");
  assert.equal(detectLanguage("CMakeLists.txt")?.id, "cmake");
  assert.equal(detectLanguage("Dockerfile")?.id, "dockerfile");
  assert.equal(detectLanguage("Dockerfile.prod")?.id, "dockerfile");
  assert.equal(detectLanguage("Makefile")?.id, "makefile");
  assert.equal(detectLanguage("README.md")?.id, "markdown");
  assert.equal(detectLanguage("noext"), null);
});

test("countSloc ignores comments inside JS/TS string literals", () => {
  const code = [
    'const url = "https://example.com/a/b";',
    "const fakeBlock = '/* not a comment */';",
    "const tpl = `// also not a comment`;",
    "// real line comment",
    "const x = 1; // trailing comment",
    "",
    "/* multi-line",
    "   block comment",
    "*/",
    "const y = 2;",
  ].join("\n");

  const res = countSloc(code, "javascript");
  assert.equal(res.total, 10);
  assert.equal(res.sloc, 5);
  assert.equal(res.comment, 4);
  assert.equal(res.blank, 1);
  assert.equal(res.sloc + res.comment + res.blank, res.total);
});

test("countSloc handles inline block comments and code after block end", () => {
  const code = [
    "/* lead */ const a = 1;",
    "const b = /* mid */ 2;",
    "/* pure inline */",
    "/* start",
    "   middle */ const c = 3;",
  ].join("\n");

  const res = countSloc(code, "typescript");
  assert.equal(res.total, 5);
  assert.equal(res.sloc, 3);
  assert.equal(res.comment, 2);
  assert.equal(res.blank, 0);
});

test("countSloc supports Python, Lua, HTML, SQL, and JSON", () => {
  const py = [
    "# header comment",
    '"""',
    "docstring",
    '"""',
    "def hi():",
    '    return "# not a comment"',
  ].join("\n");
  assert.deepEqual(countSloc(py, "python"), { sloc: 2, total: 6, comment: 4, blank: 0 });

  const lua = ["-- line", "--[[", "block", "]]", "local x = 1"].join("\n");
  assert.deepEqual(countSloc(lua, "lua"), { sloc: 1, total: 5, comment: 4, blank: 0 });

  const html = ["<!-- banner -->", "<div>", "  hello", "</div>"].join("\n");
  assert.deepEqual(countSloc(html, "html"), { sloc: 3, total: 4, comment: 1, blank: 0 });

  const sql = ["-- query", "SELECT 'a -- b';", "/* c */"].join("\n");
  assert.deepEqual(countSloc(sql, "sql"), { sloc: 1, total: 3, comment: 2, blank: 0 });

  const json = ['{"a": 1,', "", '"b": 2}'].join("\n");
  assert.deepEqual(countSloc(json, "json"), { sloc: 2, total: 3, comment: 0, blank: 1 });
});

test("countSloc handles Rust lifetimes without swallowing comments", () => {
  const rs = [
    "fn foo<'a>(s: &'a str) -> &'a str { // inline",
    "    s",
    "}",
  ].join("\n");
  assert.deepEqual(countSloc(rs, "rust"), { sloc: 3, total: 3, comment: 0, blank: 0 });
});

test("isBinaryBuffer detects NUL bytes", () => {
  assert.equal(isBinaryBuffer(Buffer.from("hello world\n")), false);
  assert.equal(isBinaryBuffer(Buffer.from([0x61, 0x00, 0x62])), true);
});
