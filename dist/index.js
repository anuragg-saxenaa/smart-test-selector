function cosineSimilarity(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-10);
}
function estimateFlakiness(testName) {
    const lower = testName.toLowerCase();
    if (lower.includes("flaky") || lower.includes("retry") || lower.includes("eventually"))
        return 0.9;
    if (lower.includes("concurrent") || lower.includes("parallel") || lower.includes("async"))
        return 0.6;
    if (lower.includes("integration") || lower.includes("e2e"))
        return 0.3;
    return 0.1;
}
export function computeFlakyScores(tests) {
    const scores = new Map();
    for (const t of tests)
        scores.set(t.name, estimateFlakiness(t.name));
    return scores;
}
export function parseGitDiff(diff) {
    const added = [], removed = [];
    const lines = diff.split("\n");
    for (const line of lines) {
        const m = line.match(/^\+\+\+ b\/(.+)/);
        if (m)
            added.push(m[1]);
        const rm = line.match(/^--- a\/(.+)/);
        if (rm)
            removed.push(rm[1]);
    }
    return { addedFiles: [...new Set(added)], removedFiles: [...new Set(removed)] };
}
export function selectTestsByFlakiness(tests, topN = 10) {
    return [...tests]
        .sort((a, b) => estimateFlakiness(b.name) - estimateFlakiness(a.name))
        .slice(0, topN);
}
export function selectTestsByChangedFiles(tests, changedFiles) {
    const fileSet = new Set(changedFiles.map(f => f.replace(/\\/g, "/")));
    return tests.filter(t => {
        const tf = t.file.replace(/\\/g, "/");
        return [...fileSet].some(cf => tf.endsWith(cf) || cf.endsWith(tf.replace(/^.*\/src\//, "")));
    });
}
export async function selectTests(tests, diff, changedFiles, opts = {}) {
    const { addedFiles } = parseGitDiff(diff);
    const changed = [...new Set([...addedFiles, ...changedFiles])];
    if (changed.length === 0) {
        return {
            tests: selectTestsByFlakiness(tests, 5),
            reasoning: "No changed files detected, returning top flaky tests.",
            method: "flakiness"
        };
    }
    const apiKey = opts.apiKey || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY;
    const model = opts.model || "anthropic";
    if (!apiKey) {
        const candidates = selectTestsByChangedFiles(tests, changed);
        return {
            tests: candidates.length > 0 ? candidates.slice(0, 10) : selectTestsByFlakiness(tests, 5),
            reasoning: "No API key found. Used heuristic selection based on changed files.",
            method: "flakiness"
        };
    }
    const prompt = `You are a test selection expert. Given a list of tests and changed files, select the most relevant tests.

Changed files: ${changed.join(", ") || "none"}

Tests:
${tests.map(t => `  - ${t.name} (${t.file})`).join("\n")}

Rules:
1. Select tests that directly test or are impacted by changed files
2. Include unit tests for changed modules first
3. Include integration tests if changed files affect system behavior
4. Limit to 15 tests maximum
5. Prefer tests that are less flaky (avoid flaky tests unless directly relevant)

Return a JSON object with:
{
  "selected": ["test.name.or.path", ...],
  "reasoning": "brief explanation"
}`;
    try {
        if (model === "openai") {
            const { default: OpenAI } = await import("openai");
            const client = new OpenAI({ apiKey });
            const resp = await client.chat.completions.create({
                model: "gpt-4o",
                messages: [{ role: "user", content: prompt }],
                max_tokens: opts.maxTokens || 1024,
                temperature: 0.1
            });
            const content = resp.choices[0]?.message?.content || "";
            const match = content.match(/\{[\s\S]*?\}/);
            if (match) {
                const parsed = JSON.parse(match[0]);
                const selected = tests.filter(t => parsed.selected.some((s) => t.name.includes(s) || s.includes(t.name)));
                return {
                    tests: selected.slice(0, 15),
                    reasoning: parsed.reasoning || "LLM selection",
                    method: "llm"
                };
            }
        }
        else {
            const { Anthropic } = await import("@anthropic-ai/sdk");
            const client = new Anthropic({ apiKey });
            const resp = await client.messages.create({
                model: "claude-sonnet-4-20250514",
                max_tokens: opts.maxTokens || 1024,
                messages: [{ role: "user", content: prompt }]
            });
            const content = resp.content[0].type === "text" ? resp.content[0].text : "";
            const match = content.match(/\{[\s\S]*?\}/);
            if (match) {
                const parsed = JSON.parse(match[0]);
                const selected = tests.filter(t => parsed.selected.some((s) => t.name.includes(s) || s.includes(t.name)));
                return {
                    tests: selected.slice(0, 15),
                    reasoning: parsed.reasoning || "LLM selection",
                    method: "llm"
                };
            }
        }
    }
    catch (err) {
        console.warn("LLM call failed, falling back to heuristic:", err);
    }
    const candidates = selectTestsByChangedFiles(tests, changed);
    return {
        tests: candidates.length > 0 ? candidates.slice(0, 10) : selectTestsByFlakiness(tests, 5),
        reasoning: "Fallback to heuristic (changed files + flakiness).",
        method: "flakiness"
    };
}
