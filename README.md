# iceloc

Zero-dependency interactive **Sunburst** visualizer for codebase SLOC and structure — inspired by DaisyDisk. Run one command, explore in your browser.

```sh
npx iceloc
```

## Features

- **Zero dependencies & fast**: pure Node.js (`>= 18`) backend + vanilla Canvas/DOM frontend, runs immediately via `npx iceloc`.
- **DaisyDisk-style Sunburst**: concentric hierarchy rings with smooth zoom-in/zoom-out animations, center readout, and bidirectional hover sync with the ranked inspector list.
- **3 Color Modes**:
  - **Module**: high-harmony hues assigned per top-level module/directory.
  - **Language**: Linguist-inspired language colors.
  - **Recency**: heatmap from cool slate (`> 1y`) to hot coral (`today`), powered by Git commit timestamps + live working-tree mtime.
- **Instant Filters**: multi-select language filter chips and a live `.gitignore` on/off toggle.

## Usage

```sh
npx iceloc               # scan current directory and open browser
npx iceloc ~/code/myapp  # scan a specific directory
npx iceloc --no-ignore   # include .gitignore / .ignore excluded files
npx iceloc --no-open     # start server without auto-opening browser
npx iceloc --port 4321   # bind to a specific localhost port
```

## Keyboard Shortcuts (Web UI)

| Key | Action |
| --- | --- |
| `1` / `2` / `3` | Switch color mode (Module / Language / Recency) |
| `Esc` / `Backspace` | Zoom up one directory level |
| `g` | Toggle `.gitignore` filtering |
| `t` | Toggle Light / Dark theme |
| `r` | Rescan directory |

## License

MIT
