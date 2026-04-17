import OpenAI from "openai";
import type { TestFile, ChangedSymbol, SelectionResult } from "./types.js";

export interface LlmOptions {
  apiKey?: string;
  model?: string;
}

/**
 * Use LLM to reason about which test files are relevant to changed symbols.
 * Prompt: given list of changed symbols, dependency paths, and test files,
 * decide which test files should run.
 */
export async function llmSelectTests(
  changedSymbols: ChangedSymbol[],
  testFiles: TestFile[],
  depGraphSize: number,
  options: LlmOptions,
): Promise<Omit<SelectionResult, "changedSymbols" | "depGraphSize">> {
  const model = options.model ?? "gpt-4o-mini";
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;

  if (!apiKey) {
    // Fallback: return all test files as recommended
    return {
      recommended: testFiles.map((tf) => tf.path),
      optional: [],
      reason: "No API key provided — returning all test files.",
    };
  }

  const client = new OpenAI({ apiKey });

  const symbolSummary = changedSymbols
    .map(
      (s) =>
        `  - ${s.name} (${s.kind}) in ${s.file}, imported by: ${s.importedBy.join(", ") || "(none)"}`,
    )
    .join("\n");

  const testSummary = testFiles
    .map(
      (tf) =>
        `  - ${tf.path}: ${tf.testNames.slice(0, 3).join(", ") || "(no named tests)"}`,
    )
    .join("\n");

  const prompt = `You are an expert test selection algorithm. Given a code change and a list of test files, select which tests are relevant.

CHANGED SYMBOLS:
${symbolSummary || "(none detected)"}

AVAILABLE TEST FILES:
${testSummary}

DEPENDENCY GRAPH SIZE: ${depGraphSize} edges

RULES:
1. Recommend tests that directly test the changed symbols or files that import them
2. Recommend tests for high-risk areas: auth, billing, payment, session, security, API
3. Mark as optional tests that might be tangentially related
4. If changed symbols are in shared utilities (utils/, common/, lib/), recommend ALL tests that import them
5. Keep recommended list minimal — only tests that would actually catch regressions from this change

OUTPUT FORMAT (JSON only, no markdown):
{
  "recommended": ["path/to/test1.ts", "path/to/test2.ts"],
  "optional": ["path/to/test3.ts"],
  "reason": "One paragraph explaining why these tests were selected."
}`;

  const completion = await client.chat.completions.create({
    model,
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    temperature: 0.1,
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as {
    recommended?: string[];
    optional?: string[];
    reason?: string;
  };

  return {
    recommended: parsed.recommended ?? testFiles.map((tf) => tf.path),
    optional: parsed.optional ?? [],
    reason: parsed.reason ?? "LLM fallback — all tests recommended.",
  };
}
