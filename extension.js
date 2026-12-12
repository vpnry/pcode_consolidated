const vscode = require('vscode');
const fs = require('fs').promises;
const path = require('path');
const ignore = require('ignore');

/**
 * Load .gitignore from a directory and return an ignore instance.
 * Returns null if no .gitignore exists.
 */
async function loadGitignore(dirPath) {
  const gitignorePath = path.join(dirPath, '.gitignore');
  try {
    const content = await fs.readFile(gitignorePath, 'utf-8');
    const ig = ignore().add(content);
    return ig;
  } catch {
    return null;
  }
}

function activate(context) {
  console.log('[pcode-consolidated] Activating...');

  const disposable = vscode.commands.registerCommand(
    'pcode-consolidated.generate',
    async (uri) => {
      try {
        // If triggered via command palette with no folder, prompt the user
        if (!uri) {
          const folders = vscode.workspace.workspaceFolders;
          if (!folders || folders.length === 0) {
            vscode.window.showErrorMessage(
              'Consolidated Code Report: No folder selected. Right-click a folder in the Explorer, or open a workspace.'
            );
            return;
          }
          // Ask which workspace folder to use
          const picks = folders.map((f) => ({
            label: f.name,
            description: f.uri.fsPath,
            uri: f.uri,
          }));
          const picked = await vscode.window.showQuickPick(picks, {
            placeHolder: 'Select a folder to generate the report from',
          });
          if (!picked) return;
          uri = picked.uri;
        }

        const folderPath = uri.fsPath;
        const outputPath = path.join(folderPath, 'pCode_Consolidated.md');

        // Load .gitignore from the root folder
        const gitignoreFilter = await loadGitignore(folderPath);

        // Show progress notification for scanning
        let scanCancelled = false;
        const allFiles = [];
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Generating Consolidated Code Report...',
            cancellable: true,
          },
          async (progress, token) => {
            progress.report({ message: 'Scanning files...' });

            const config = vscode.workspace.getConfiguration('pcode-consolidated');
            const sourceExts = config.get('extensions', []);
            const namedFiles = config.get('includeNamedFiles', []);
            const excludeDirs = config.get('excludeDirectories', []);
            const maxSizeKb = config.get('maxFileSizeKb', 1024);
            const maxSizeBytes = maxSizeKb * 1024;

            // Collect all matching files
            await collectFiles(folderPath, sourceExts, namedFiles, excludeDirs, maxSizeBytes, allFiles, folderPath, token, gitignoreFilter);

            if (token.isCancellationRequested) {
              scanCancelled = true;
              return;
            }

            if (allFiles.length === 0) {
              vscode.window.showWarningMessage(
                'No source code files found in the selected folder.'
              );
              scanCancelled = true;
              return;
            }
          }
        );

        if (scanCancelled) return;

        // Allow user to uncheck files/folders they don't want
        const selectedFiles = await showFilePicker(allFiles, folderPath);
        if (!selectedFiles) {
          return; // User cancelled
        }
        if (selectedFiles.length === 0) {
          vscode.window.showWarningMessage(
            'No files selected. Report generation cancelled.'
          );
          return;
        }

        // Write the report with the selected files
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Writing Consolidated Code Report...',
            cancellable: true,
          },
          async (progress, token) => {
            progress.report({ message: `Writing ${selectedFiles.length} files...` });

            // Build the consolidated Markdown content
            const lines = [];
            lines.push('# Consolidated Code Report');
            lines.push('');
            lines.push(
              `Generated from: \`${path.basename(folderPath)}\``
            );
            lines.push(`Date: ${new Date().toISOString()}`);
            lines.push(`Total files: ${selectedFiles.length}`);
            lines.push('');
            lines.push('---');
            lines.push('');

            for (let i = 0; i < selectedFiles.length; i++) {
              if (token.isCancellationRequested) return;

              const file = selectedFiles[i];
              const relativePath = path.relative(folderPath, file);

              lines.push(`# // ${relativePath}`);
              lines.push('');

              try {
                const content = await fs.readFile(file, 'utf-8');
                lines.push(content);
                lines.push('');
                lines.push('---');
                lines.push('');
              } catch (err) {
                lines.push(`[Error reading file: ${err.message}]`);
                lines.push('');
                lines.push('---');
                lines.push('');
              }

              // Update progress every 10 files
              if ((i + 1) % 10 === 0 || i === selectedFiles.length - 1) {
                progress.report({
                  message: `Processing ${i + 1}/${selectedFiles.length}...`,
                });
              }
            }

            if (token.isCancellationRequested) return;

            await fs.writeFile(outputPath, lines.join('\n'), 'utf-8');

            // Reveal and open the file
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(outputPath));
            await vscode.window.showTextDocument(doc);

            vscode.window.showInformationMessage(
              `Consolidated Code Report generated: ${selectedFiles.length} files → pCode_Consolidated.md`
            );
          }
        );
      } catch (err) {
        vscode.window.showErrorMessage(
          `Consolidated Code Report error: ${err.message}`
        );
      }
    }
  );

  context.subscriptions.push(disposable);
}

/**
 * Show a QuickPick dialog listing all collected files grouped by directory.
 * All files are pre-checked. The user can uncheck individual files.
 * Returns the array of selected file paths, or null if cancelled.
 */
async function showFilePicker(allFiles, folderPath) {
  // Group files by their parent directory
  const groups = new Map();
  for (const file of allFiles) {
    const relPath = path.relative(folderPath, file);
    const dir = path.dirname(relPath);
    if (!groups.has(dir)) {
      groups.set(dir, []);
    }
    groups.get(dir).push(file);
  }

  // Build QuickPick items with separators between directories
  const fileItemToPath = new Map();
  const items = [];
  for (const [dir, files] of groups) {
    if (dir !== '.') {
      items.push({
        label: dir,
        kind: vscode.QuickPickItemKind.Separator,
      });
    }
    for (const file of files) {
      const relPath = path.relative(folderPath, file);
      const item = {
        label: `$(file) ${path.basename(file)}`,
        description: relPath,
        kind: vscode.QuickPickItemKind.Default,
      };
      items.push(item);
      fileItemToPath.set(item, file);
    }
  }

  // All non-separator items pre-selected
  const allSelected = items.filter((i) => i.kind !== vscode.QuickPickItemKind.Separator);

  return new Promise((resolve) => {
    const quickPick = vscode.window.createQuickPick();
    let settled = false;
    quickPick.canSelectMany = true;
    quickPick.title = 'Select files to include in the report';
    quickPick.placeholder = 'Uncheck files or folders to exclude them from the report';
    quickPick.ignoreFocusOut = true;
    quickPick.matchOnDescription = true;
    quickPick.items = items;
    quickPick.selectedItems = allSelected;

    // Show file count as step text
    quickPick.onDidChangeSelection((selected) => {
      const fileCount = selected.filter((i) => fileItemToPath.has(i)).length;
      quickPick.title = `Select files to include (${fileCount} of ${allFiles.length} selected)`;
    });

    quickPick.onDidAccept(() => {
      if (settled) return;
      settled = true;
      const selected = quickPick.selectedItems
        .filter((i) => fileItemToPath.has(i))
        .map((i) => fileItemToPath.get(i));
      resolve(selected);
      quickPick.dispose();
    });

    quickPick.onDidHide(() => {
      if (settled) return;
      settled = true;
      resolve(null);
      quickPick.dispose();
    });

    quickPick.show();
  });
}

/**
 * Recursively collect files matching source code extensions or named files,
 * while skipping:
 * - directories starting with "." (dot)
 * - excluded directories (user-configured)
 * - files/directories matching .gitignore patterns
 * - oversized files
 */
async function collectFiles(
  dirPath,
  sourceExts,
  namedFiles,
  excludeDirs,
  maxSizeBytes,
  result,
  rootPath,
  token,
  gitignoreFilter
) {
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    // Permission denied or similar — skip silently
    return;
  }

  // Normalise exclude dirs and extensions to lowercase for case-insensitive comparison
  const excludeLower = excludeDirs.map((d) => d.toLowerCase());
  const sourceExtSet =
    sourceExts instanceof Set
      ? sourceExts
      : new Set(sourceExts.map((e) => e.toLowerCase()));
  const namedFileSet =
    namedFiles instanceof Set ? namedFiles : new Set(namedFiles);

  for (const entry of entries) {
    if (token.isCancellationRequested) return;

    const fullPath = path.join(dirPath, entry.name);
    const relativePath = path.relative(rootPath, fullPath);
    const posixRelativePath = relativePath.split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (
        gitignoreFilter &&
        (gitignoreFilter.ignores(`${posixRelativePath}/`) ||
          gitignoreFilter.ignores(posixRelativePath))
      ) {
        continue;
      }

      // Skip any directory whose name starts with "." (dot)
      if (entry.name.startsWith('.')) continue;

      const dirNameLower = entry.name.toLowerCase();

      // Skip excluded / common binary / artifact directories
      if (excludeLower.includes(dirNameLower)) continue;

      await collectFiles(
        fullPath,
        sourceExtSet,
        namedFileSet,
        excludeDirs,
        maxSizeBytes,
        result,
        rootPath,
        token,
        gitignoreFilter
      );
    } else if (entry.isFile()) {
      if (gitignoreFilter && gitignoreFilter.ignores(posixRelativePath)) {
        continue;
      }

      // Check size
      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > maxSizeBytes) continue;
      } catch {
        continue;
      }

      // Never include the consolidated report output file itself
      if (entry.name === 'pCode_Consolidated.md') continue;

      const ext = path.extname(entry.name).toLowerCase();
      const baseName = entry.name;

      // Match by extension or exact filename
      if (sourceExtSet.has(ext) || namedFileSet.has(baseName)) {
        result.push(fullPath);
      }
    }
  }
}

function deactivate() {}

module.exports = { activate, deactivate };
