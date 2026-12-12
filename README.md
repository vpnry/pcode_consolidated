# Consolidated Code Report

A VS Code & Antigravity IDE extension that generates a consolidated Markdown report of all source code files in a folder — each file preceded by a `# // filename.ext` comment header so you can feed the entire report to an AI for analysis.

---

## Quick Start

| Step | Action |
|---|---|
| **1. Install** | Symlink or VSIX (see [Installation](#installation)) |
| **2. Reload** | `Cmd+Shift+P` → `Developer: Reload Window` |
| **3. Right-click** a folder in the Explorer | Context menu → **Consolidated Code Report: Generate pCode_Consolidated.md** |
| **4. Done** | `pCode_Consolidated.md` opens automatically in your editor |

---

## Installation

### Option 1 — Symlink (fastest)

```bash
# VS Code:
npm run install:vscode

# Antigravity IDE (uses ~/.antigravity-ide/extensions/, whereas older Antigravity builds used ~/.antigravity/extensions/):
npm run install:antigravity

# Both:
npm run install:all
```

Or manually from this extension's root directory (where `package.json` lives):

```bash
ln -sf "$(pwd)" ~/.vscode/extensions/pcode-consolidated
ln -sf "$(pwd)" ~/.antigravity-ide/extensions/pcode-consolidated
```

Then reload VS Code or Antigravity IDE: `Cmd+Shift+P` → `Developer: Reload Window`.

### Option 2 — VSIX package (portable)

1. **Package the extension:**
   ```bash
   cd /path/to/pcode-consolidated
   npm run package
   ```
   (Uses `npx @vscode/vsce package` without `--no-dependencies` so the `ignore` dependency is included.)
   This creates `pcode-consolidated-1.0.0.vsix`.

2. **Install in VS Code or Antigravity IDE:**
   - Via CLI:
     ```bash
     agy-ide --install-extension pcode-consolidated-1.0.0.vsix
     # or for VS Code:
     code --install-extension pcode-consolidated-1.0.0.vsix
     ```
   - Or via UI:
     - `Cmd+Shift+X` to open the Extensions panel
     - Click the `···` (More Actions) button at the top
     - Select **Install from VSIX...**
     - Pick the `.vsix` file

3. **Reload:** `Cmd+Shift+P` → `Developer: Reload Window`

### Option 3 — Copy to extensions folder

```bash
cp -r /path/to/pcode-consolidated ~/.vscode/extensions/pcode-consolidated
# and/or for Antigravity IDE:
cp -r /path/to/pcode-consolidated ~/.antigravity-ide/extensions/pcode-consolidated
```

Then reload VS Code / Antigravity IDE.

---

## Usage

### From the File Explorer (recommended)

1. **Right-click any folder** in the VS Code Explorer sidebar (not a file — the menu only shows on folders)
2. Select **"Consolidated Code Report: Generate pCode_Consolidated.md"**
3. A progress notification appears while files are scanned and written
4. The generated `pCode_Consolidated.md` opens automatically in your editor

### From the Command Palette

1. `Cmd+Shift+P` to open the Command Palette
2. Type **Consolidated Code Report** and select the command
3. If you have a multi-root workspace, you'll be prompted to pick a folder
4. If no workspace is open, an error message guides you to use the Explorer context menu instead

---

## Output Format

The generated `pCode_Consolidated.md` is saved in the folder you selected:

```markdown
# Consolidated Code Report

Generated from: `my-project`
Date: 2026-06-07T12:34:56.789Z
Total files: 42

---

// src/index.ts
console.log("Hello, world!");

---

// src/utils/helpers.ts
export function helper() { return 42; }

---

// src/app.py
def main():
    print("Hello")
```

- **Header** — report title, source folder, timestamp, and file count
- **Each file block** — starts with `// relative/path/to/file.ext`, followed by the full file contents
- **Separator** — files are delimited by `---` for readability

This format is ideal for pasting directly into ChatGPT, Claude, or any AI coding assistant for analysis.

---

## Configuration

Open VS Code Settings (`Cmd+,`) and search for **pcode-consolidated**:

| Setting | Type | Default | Description |
|---|---|---|---|
| `pcode-consolidated.extensions` | `string[]` | `.js`, `.ts`, `.py`, `.go`, `.rs`, `.java`, `.cpp`, `.cs`, `.rb`, `.swift`, `.html`, `.css`, `.json`, `.md`, `.yaml`, `.toml`, `.sh`, `.sql`, `.env`, `.svelte`, `.vue`, and 40+ more | File extensions to include in the report |
| `pcode-consolidated.includeNamedFiles` | `string[]` | `Makefile`, `Dockerfile`, `.gitignore`, `.gitattributes`, `.editorconfig` | Exact filenames (without extensions) to include |
| `pcode-consolidated.excludeDirectories` | `string[]` | `node_modules`, `.git`, `dist`, `build`, `.next`, `target`, `__pycache__`, `.venv`, `coverage`, `.vscode`, and more | Directories to skip during scan |
| `pcode-consolidated.maxFileSizeKb` | `number` | `1024` | Maximum file size in KB (larger files are skipped) |

### Example customization

To add `.tex`, `.graphql`, and `.proto` files, and exclude a `vendor` directory:

```jsonc
{
  "pcode-consolidated.extensions": [
    ".js", ".ts", ".py",
    ".tex", ".graphql", ".proto"
  ],
  "pcode-consolidated.excludeDirectories": [
    "node_modules", ".git", "dist", "build", "vendor"
  ]
}
```

---

## Testing

### Verify the extension is active

1. After installing, reload VS Code
2. `Cmd+Shift+P` and type **Consolidated Code Report** — the command should appear in the list

### Generate a test report

1. Create a small test folder with a few source files (e.g., `test.js`, `test.py`, `style.css`)
2. Open that folder in VS Code
3. Right-click the folder in the Explorer → select the command
4. Verify:
   - A progress notification appears
   - `pCode_Consolidated.md` is created in the folder
   - The file opens automatically
   - Each file is preceded by `// filename.ext`
   - The header shows the correct file count

### Test edge cases

- **Single file folder** — report should work with just one source file
- **Deeply nested folders** — subdirectories are scanned recursively
- **Empty folder** — shows a warning: "No source code files found"
- **Large folder** — use the progress indicator; you can click **Cancel** to abort
- **Command Palette** — run without a folder selected; error message guides you

---

## Troubleshooting

| Problem | Solution |
|---|---|
| **Menu item doesn't appear** | Make sure you right-click a **folder** in the Explorer panel, not a file |
| **Command not found** | Run `Developer: Reload Window` after installing. For Antigravity IDE, ensure the extension is in `~/.antigravity-ide/extensions/` (not `~/.antigravity/extensions/`). |
| **"No source code files found"** | Check the folder contains files with extensions in the default list (`.js`, `.ts`, `.py`, etc.) |
| **Report is missing certain files** | Add the file extensions or filenames in VS Code Settings → `pcode-consolidated.extensions` or `pcode-consolidated.includeNamedFiles` |
| **Report includes unwanted files** | Add the directory name to `pcode-consolidated.excludeDirectories` |
| **Scan is too slow** | Reduce `pcode-consolidated.maxFileSizeKb` or add more directories to the exclude list. You can also cancel mid-operation |
| **Error: "No folder selected"** | Run the command from the Explorer context menu (right-click a folder) instead of the Command Palette, or open a workspace first |

---

## Requirements

- **VS Code** 1.80 or later, or **Antigravity IDE**
- **Node.js** (only needed if packaging with `vsce` — not required for normal use)

---

## How It Works

1. You right-click a folder in the Explorer
2. The extension recursively walks the directory tree
3. It collects files whose extensions match the configured list (e.g., `.ts`, `.py`, `.js`) or whose exact name matches the named files list (e.g., `Makefile`, `Dockerfile`)
4. Directories like `node_modules`, `.git`, `dist`, `build`, and `.vscode` are skipped by default
5. Each file is read and written to `pCode_Consolidated.md` with a `// path/to/file.ext` header
6. The file opens automatically in your editor — ready to copy and send to an AI

---

## License

MIT
