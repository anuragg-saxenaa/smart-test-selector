/**
 * Parse a unified diff into structured ChangedFile entries.
 * Handles:
 *   diff --git a/foo.ts b/foo.ts
 *   --- a/foo.ts
 *   +++ b/foo.ts
 *   @@ -1,3 +1,4 @@
 *   -deleted line
 *   +added line
 *   (blank, context lines)
 */
export function parseDiff(diffText) {
    const files = [];
    const rawLines = diffText.split("\n");
    let i = 0;
    while (i < rawLines.length) {
        const line = rawLines[i];
        // New file/change header
        const diffMatch = line.match(/^diff --git [ab]\/(.+?) [ab]\/(.+)$/);
        if (diffMatch) {
            const oldPath = diffMatch[1];
            const newPath = diffMatch[2];
            let kind = "modified";
            let j = i + 1;
            // Skip until we see actual content
            while (j < rawLines.length && !rawLines[j].startsWith("@@")) {
                const nl = rawLines[j];
                if (nl.startsWith("new file mode")) {
                    kind = "added";
                }
                else if (nl.startsWith("deleted file mode")) {
                    kind = "deleted";
                }
                else if (nl.startsWith("rename from")) {
                    kind = "renamed";
                }
                j++;
            }
            files.push({ path: newPath, kind, hunks: [] });
            i = j;
            continue;
        }
        // Hunk header
        const hunkMatch = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
        if (hunkMatch && files.length > 0) {
            const hunk = {
                oldStart: parseInt(hunkMatch[1]),
                oldCount: parseInt(hunkMatch[2] || "1"),
                newStart: parseInt(hunkMatch[3]),
                newCount: parseInt(hunkMatch[4] || "1"),
                lines: [],
            };
            i++;
            while (i < rawLines.length) {
                const cur = rawLines[i];
                if (cur.startsWith("@@") || cur.startsWith("diff --git")) {
                    break;
                }
                hunk.lines.push(cur);
                i++;
            }
            files[files.length - 1].hunks.push(hunk);
            continue;
        }
        i++;
    }
    return files;
}
/**
 * Extract changed function/class names from parsed diff hunks.
 * Scans + lines for function declarations, class definitions, export statements.
 */
export function extractChangedSymbols(files) {
    const symbols = [];
    const seen = new Set();
    for (const file of files) {
        for (const hunk of file.hunks) {
            for (const line of hunk.lines) {
                // Skip deletions and context lines — only process additions
                if (line.startsWith("-") || (!line.startsWith("+") && !line.startsWith(" "))) {
                    continue;
                }
                const trimmed = line.replace(/^[+ ]/, "").trim();
                // function declarations
                const funcMatch = trimmed.match(/(?:async\s+)?function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/);
                if (funcMatch && !seen.has(funcMatch[1])) {
                    symbols.push(funcMatch[1]);
                    seen.add(funcMatch[1]);
                }
                // arrow functions assigned to const
                const arrowMatch = trimmed.match(/(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:async\s+)?\(/);
                if (arrowMatch && !seen.has(arrowMatch[1])) {
                    symbols.push(arrowMatch[1]);
                    seen.add(arrowMatch[1]);
                }
                // class declarations
                const classMatch = trimmed.match(/class\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/);
                if (classMatch && !seen.has(classMatch[1])) {
                    symbols.push(classMatch[1]);
                    seen.add(classMatch[1]);
                }
                // interface declarations
                const ifaceMatch = trimmed.match(/interface\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/);
                if (ifaceMatch && !seen.has(ifaceMatch[1])) {
                    symbols.push(ifaceMatch[1]);
                    seen.add(ifaceMatch[1]);
                }
                // export const/let/class
                const exportMatch = trimmed.match(/^export\s+(?:const|let|var|class|interface|type|function)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/);
                if (exportMatch && !seen.has(exportMatch[1])) {
                    symbols.push(exportMatch[1]);
                    seen.add(exportMatch[1]);
                }
                // default export
                const defaultExport = trimmed.match(/^export\s+default\s+(?:class|function|const)?\s*([a-zA-Z_$][a-zA-Z0-9_$]*)?/);
                if (defaultExport && defaultExport[1] && !seen.has(defaultExport[1])) {
                    symbols.push(defaultExport[1]);
                    seen.add(defaultExport[1]);
                }
            }
        }
    }
    return symbols;
}
