#!/usr/bin/env node
import { readFileSync } from "fs";
import { parseArgs } from "util";
import { parseDiff, extractChangedSymbols } from "./diff-parser.js";
import { buildDepGraph, selectRelevantTestFiles } from "./dep-graph.js";
import { llmSelectTests } from "./llm-select.js";
const USAGE = `
Smart Test Selector — LLM-powered CI test suite optimizer

Usage:
  smart-test-selector --diff /tmp/changes.diff --test-dir ./tests --lang typescript
  smart-test-selector --pr 142 --repo myorg/myrepo --test-dir ./tests

Options:
  --diff          Path to git diff file (or use stdin)
  --test-dir      Path to test directory (required)
  --lang          Language: typescript, javascript, python (default: typescript)
  --api-key       OpenAI API key (or set OPENAI_API_KEY env var)
  --model         LLM model to use (default: gpt-4o-mini)
  --output        Output format: json, text (default: json)
  --dry-run       Skip LLM call, output heuristics only
  --help          Show this help
`.trim();
async function main() {
    const parsed = parseArgs({
        options: {
            diff: { type: "string", short: "d" },
            "test-dir": { type: "string", short: "t" },
            lang: { type: "string", default: "typescript" },
            "api-key": { type: "string" },
            model: { type: "string" },
            output: { type: "string", default: "json" },
            "dry-run": { type: "boolean" },
            help: { type: "boolean" },
        },
        allowPositionals: true,
    });
    if (parsed.values.help) {
        console.log(USAGE);
        return;
    }
    const testDir = parsed.values["test-dir"];
    if (!testDir) {
        console.error("Error: --test-dir is required");
        console.error(USAGE);
        process.exit(1);
    }
    // Read diff
    let diffText = "";
    if (parsed.values.diff) {
        try {
            diffText = readFileSync(parsed.values.diff, "utf-8");
        }
        catch {
            console.error(`Error: cannot read diff file: ${parsed.values.diff}`);
            process.exit(1);
        }
    }
    else {
        // Try reading from stdin
        diffText = readFileSync(0, "utf-8");
    }
    if (!diffText.trim()) {
        console.error("Error: no diff content provided");
        process.exit(1);
    }
    // Parse diff
    const changedFiles = parseDiff(diffText);
    const rawSymbols = extractChangedSymbols(changedFiles);
    if (rawSymbols.length === 0) {
        // No symbols detected — output empty result
        const result = {
            recommended: [],
            optional: [],
            reason: "No changed symbols detected in diff.",
            changedSymbols: [],
            depGraphSize: 0,
        };
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    // Build dependency graph
    const filePaths = changedFiles.map((f) => f.path);
    const { testFiles, symbolToFiles } = await buildDepGraph(testDir, filePaths, rawSymbols);
    // Build ChangedSymbol list for LLM
    const changedSymbols = rawSymbols.map((name) => {
        const symFiles = Array.from(symbolToFiles.entries())
            .filter(([, files]) => files.some((f) => f.includes(name)))
            .flatMap(([, files]) => files);
        return {
            name,
            file: filePaths.find((p) => p.includes(name)) ?? filePaths[0],
            kind: "function",
            importedBy: symFiles,
        };
    });
    const { recommended, optional, depGraphSize } = selectRelevantTestFiles(testFiles, symbolToFiles, rawSymbols);
    let finalResult;
    if (parsed.values["dry-run"]) {
        finalResult = {
            recommended,
            optional,
            reason: `Dry-run: ${recommended.length} test(s) found via dependency graph (${depGraphSize} edges). No LLM call.`,
            changedSymbols,
            depGraphSize,
        };
    }
    else {
        const llmResult = await llmSelectTests(changedSymbols, testFiles, depGraphSize, {
            apiKey: parsed.values["api-key"],
            model: parsed.values.model,
        });
        finalResult = {
            ...llmResult,
            changedSymbols,
            depGraphSize,
        };
    }
    if (parsed.values.output === "json") {
        console.log(JSON.stringify(finalResult, null, 2));
    }
    else {
        console.log(`RECOMMENDED (${finalResult.recommended.length}):`);
        for (const p of finalResult.recommended)
            console.log("  ", p);
        if (finalResult.optional.length > 0) {
            console.log(`\nOPTIONAL (${finalResult.optional.length}):`);
            for (const p of finalResult.optional)
                console.log("  ", p);
        }
        console.log(`\nREASON: ${finalResult.reason}`);
    }
}
main().catch((err) => {
    console.error("Error:", err);
    process.exit(1);
});
