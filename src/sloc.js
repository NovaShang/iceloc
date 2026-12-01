/**
 * Language detection and SLOC (Source Lines of Code) counter.
 * Counts physical lines split into code (sloc), comment, and blank lines.
 */

export const LANGUAGES = {
  typescript: {
    name: "TypeScript",
    color: "#3178C6",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'", "`"],
    exts: ["ts", "tsx", "mts", "cts"],
  },
  javascript: {
    name: "JavaScript",
    color: "#E8C547",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'", "`"],
    exts: ["js", "jsx", "mjs", "cjs"],
  },
  python: {
    name: "Python",
    color: "#3572A5",
    line: ["#"],
    block: [['"""', '"""'], ["'''", "'''"]],
    quotes: ['"', "'"],
    exts: ["py", "pyi", "pyw"],
  },
  go: {
    name: "Go",
    color: "#00ADD8",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'", "`"],
    exts: ["go"],
  },
  rust: {
    name: "Rust",
    color: "#DEA584",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["rs"],
  },
  java: {
    name: "Java",
    color: "#B07219",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["java"],
  },
  kotlin: {
    name: "Kotlin",
    color: "#A97BFF",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["kt", "kts"],
  },
  scala: {
    name: "Scala",
    color: "#C22D40",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["scala", "sc"],
  },
  swift: {
    name: "Swift",
    color: "#F05138",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["swift"],
  },
  c: {
    name: "C",
    color: "#555555",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["c", "h"],
  },
  cpp: {
    name: "C++",
    color: "#F34B7D",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["cpp", "cc", "cxx", "hpp", "hh", "hxx", "ipp"],
  },
  objc: {
    name: "Objective-C",
    color: "#438EFF",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["m", "mm"],
  },
  csharp: {
    name: "C#",
    color: "#178600",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["cs"],
  },
  dart: {
    name: "Dart",
    color: "#00B4AB",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["dart"],
  },
  ruby: {
    name: "Ruby",
    color: "#701516",
    line: ["#"],
    block: [["=begin", "=end"]],
    quotes: ['"', "'"],
    exts: ["rb", "rbi", "rake", "gemspec"],
    basenames: ["Gemfile", "Rakefile", "Brewfile", "Vagrantfile"],
  },
  php: {
    name: "PHP",
    color: "#4F5D95",
    line: ["//", "#"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["php"],
  },
  perl: {
    name: "Perl",
    color: "#0298C3",
    line: ["#"],
    block: [["=pod", "=cut"]],
    quotes: ['"', "'"],
    exts: ["pl", "pm", "t"],
  },
  shell: {
    name: "Shell",
    color: "#89E051",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["sh", "bash", "zsh", "fish"],
  },
  html: {
    name: "HTML",
    color: "#E34C26",
    line: [],
    block: [["<!--", "-->"]],
    quotes: ['"', "'"],
    exts: ["html", "htm", "xhtml"],
  },
  xml: {
    name: "XML",
    color: "#0060AC",
    line: [],
    block: [["<!--", "-->"]],
    quotes: ['"', "'"],
    exts: ["xml", "svg", "csproj", "fsproj", "vbproj", "plist"],
  },
  vue: {
    name: "Vue",
    color: "#41B883",
    line: ["//"],
    block: [["<!--", "-->"], ["/*", "*/"]],
    quotes: ['"', "'", "`"],
    exts: ["vue"],
  },
  svelte: {
    name: "Svelte",
    color: "#FF3E00",
    line: ["//"],
    block: [["<!--", "-->"], ["/*", "*/"]],
    quotes: ['"', "'", "`"],
    exts: ["svelte"],
  },
  css: {
    name: "CSS",
    color: "#563D7C",
    line: [],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["css"],
  },
  scss: {
    name: "SCSS",
    color: "#C6538C",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["scss", "sass"],
  },
  less: {
    name: "Less",
    color: "#1D365D",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["less"],
  },
  sql: {
    name: "SQL",
    color: "#E38C00",
    line: ["--"],
    block: [["/*", "*/"]],
    quotes: ["'"],
    exts: ["sql", "psql"],
  },
  lua: {
    name: "Lua",
    color: "#000080",
    line: ["--"],
    block: [["--[[", "]]"]],
    quotes: ['"', "'"],
    exts: ["lua"],
  },
  haskell: {
    name: "Haskell",
    color: "#5E5086",
    line: ["--"],
    block: [["{-", "-}"]],
    quotes: ['"'],
    exts: ["hs", "lhs"],
  },
  elm: {
    name: "Elm",
    color: "#60B5CC",
    line: ["--"],
    block: [["{-", "-}"]],
    quotes: ['"'],
    exts: ["elm"],
  },
  elixir: {
    name: "Elixir",
    color: "#6E4A7E",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["ex", "exs"],
  },
  erlang: {
    name: "Erlang",
    color: "#B83998",
    line: ["%"],
    block: [],
    quotes: ['"'],
    exts: ["erl", "hrl"],
  },
  clojure: {
    name: "Clojure",
    color: "#DB5855",
    line: [";"],
    block: [],
    quotes: ['"'],
    exts: ["clj", "cljs", "cljc", "edn"],
  },
  lisp: {
    name: "Lisp",
    color: "#3FB68B",
    line: [";"],
    block: [["#|", "|#"]],
    quotes: ['"'],
    exts: ["lisp", "lsp", "cl", "scm", "ss", "rkt"],
  },
  zig: {
    name: "Zig",
    color: "#EC915C",
    line: ["//"],
    block: [],
    quotes: ['"'],
    exts: ["zig"],
  },
  nim: {
    name: "Nim",
    color: "#FFE953",
    line: ["#"],
    block: [["#[", "]#"]],
    quotes: ['"'],
    exts: ["nim", "nimble"],
  },
  glsl: {
    name: "GLSL",
    color: "#5686A5",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["glsl", "vert", "frag", "hlsl"],
  },
  graphql: {
    name: "GraphQL",
    color: "#E10098",
    line: ["#"],
    block: [],
    quotes: ['"'],
    exts: ["graphql", "gql"],
  },
  proto: {
    name: "Protobuf",
    color: "#4B8BBE",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["proto"],
  },
  terraform: {
    name: "Terraform",
    color: "#5C4EE5",
    line: ["#", "//"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["tf", "tfvars"],
  },
  nix: {
    name: "Nix",
    color: "#7E7EFF",
    line: ["#"],
    block: [["/*", "*/"]],
    quotes: ['"'],
    exts: ["nix"],
  },
  dockerfile: {
    name: "Dockerfile",
    color: "#384D54",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["dockerfile"],
    basenames: ["Dockerfile", "Containerfile"],
  },
  makefile: {
    name: "Makefile",
    color: "#427819",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["mk"],
    basenames: ["Makefile", "GNUmakefile", "Justfile", "justfile"],
  },
  cmake: {
    name: "CMake",
    color: "#064F8C",
    line: ["#"],
    block: [["#[[", "]]"]],
    quotes: ['"'],
    exts: ["cmake"],
    basenames: ["CMakeLists.txt"],
  },
  yaml: {
    name: "YAML",
    color: "#CB171E",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["yaml", "yml"],
  },
  toml: {
    name: "TOML",
    color: "#9C4221",
    line: ["#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["toml"],
  },
  ini: {
    name: "INI",
    color: "#6D8086",
    line: [";", "#"],
    block: [],
    quotes: ['"', "'"],
    exts: ["ini", "cfg", "conf", "properties"],
    basenames: [".editorconfig"],
  },
  json: {
    name: "JSON",
    color: "#292929",
    line: [],
    block: [],
    quotes: [],
    exts: ["json", "geojson"],
  },
  json5: {
    name: "JSON5",
    color: "#2671E5",
    line: ["//"],
    block: [["/*", "*/"]],
    quotes: ['"', "'"],
    exts: ["json5", "jsonc"],
  },
  markdown: {
    name: "Markdown",
    color: "#083FA1",
    line: [],
    block: [],
    quotes: [],
    exts: ["md", "markdown", "mdx"],
  },
};

const EXT_TO_LANG = new Map();
const BASENAME_TO_LANG = new Map();

for (const [id, spec] of Object.entries(LANGUAGES)) {
  for (const ext of spec.exts || []) {
    EXT_TO_LANG.set(ext, id);
  }
  for (const base of spec.basenames || []) {
    BASENAME_TO_LANG.set(base, id);
  }
}

/**
 * Detect language metadata from a filename.
 * @param {string} filename
 * @returns {{ id: string, name: string, color: string } | null}
 */
export function detectLanguage(filename) {
  let id = BASENAME_TO_LANG.get(filename);
  if (!id) {
    // Support Dockerfile.prod / Containerfile.dev
    if (filename.startsWith("Dockerfile.") || filename.startsWith("Containerfile.")) {
      id = "dockerfile";
    } else {
      const dot = filename.lastIndexOf(".");
      if (dot > 0 && dot < filename.length - 1) {
        const ext = filename.slice(dot + 1).toLowerCase();
        id = EXT_TO_LANG.get(ext);
      }
    }
  }
  if (!id) return null;
  const spec = LANGUAGES[id];
  return { id, name: spec.name, color: spec.color };
}

/**
 * Count physical lines into sloc, comment, blank, and total.
 * Invariant: sloc + comment + blank === total.
 * @param {string} content
 * @param {string} langId
 * @returns {{ sloc: number, total: number, comment: number, blank: number }}
 */
export function countSloc(content, langId) {
  if (!content || content.length === 0) {
    return { sloc: 0, total: 0, comment: 0, blank: 0 };
  }

  const spec = LANGUAGES[langId];
  if (!spec) {
    return { sloc: 0, total: 0, comment: 0, blank: 0 };
  }

  const lines = content.split(/\r?\n/);
  // Trim trailing empty line caused by final newline at EOF.
  if (lines.length > 1 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  const lineComments = spec.line || [];
  const blockComments = spec.block || [];
  const quoteChars = new Set(spec.quotes || []);

  if (lineComments.length === 0 && blockComments.length === 0) {
    let sloc = 0;
    let blank = 0;
    for (const line of lines) {
      if (line.trim().length === 0) blank++;
      else sloc++;
    }
    return { sloc, total: lines.length, comment: 0, blank };
  }

  let sloc = 0;
  let comment = 0;
  let blank = 0;
  let inBlockEnd = null;

  for (const line of lines) {
    if (line.trim().length === 0) {
      if (inBlockEnd !== null) comment++;
      else blank++;
      continue;
    }

    let hasCode = false;
    let hasComment = false;
    let i = 0;
    const len = line.length;

    while (i < len) {
      if (inBlockEnd !== null) {
        hasComment = true;
        const closeIdx = line.indexOf(inBlockEnd, i);
        if (closeIdx === -1) {
          i = len;
        } else {
          i = closeIdx + inBlockEnd.length;
          inBlockEnd = null;
        }
        continue;
      }

      const ch = line[i];
      if (ch === " " || ch === "\t") {
        i++;
        continue;
      }

      // Check block comments before line comments so e.g. `--[[` beats `--` and `#[[` beats `#`.
      let matchedBlock = false;
      for (let b = 0; b < blockComments.length; b++) {
        const [start, end] = blockComments[b];
        if (line.startsWith(start, i)) {
          hasComment = true;
          inBlockEnd = end;
          i += start.length;
          matchedBlock = true;
          break;
        }
      }
      if (matchedBlock) continue;

      let matchedLine = false;
      for (let l = 0; l < lineComments.length; l++) {
        const prefix = lineComments[l];
        if (line.startsWith(prefix, i)) {
          hasComment = true;
          i = len;
          matchedLine = true;
          break;
        }
      }
      if (matchedLine) break;

      if (quoteChars.has(ch)) {
        hasCode = true;
        i++;
        while (i < len) {
          const cur = line[i];
          if (cur === "\\") {
            i += 2;
            continue;
          }
          i++;
          if (cur === ch) break;
        }
        continue;
      }

      hasCode = true;
      i++;
    }

    if (hasCode) sloc++;
    else if (hasComment) comment++;
    else blank++;
  }

  return { sloc, total: lines.length, comment, blank };
}

/**
 * Check if a Buffer looks like a binary file (NUL byte in first 8KB).
 * @param {Buffer} buf
 * @returns {boolean}
 */
export function isBinaryBuffer(buf) {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}
