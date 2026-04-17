import { describe, it, expect } from "vitest";
import { selectRelevantTestFiles } from "../src/dep-graph";
import type { TestFile } from "../src/types";

describe("selectRelevantTestFiles", () => {
  const mockTestFiles: TestFile[] = [
    { path: "tests/auth.test.ts", testNames: ["login"], language: "typescript" },
    { path: "tests/api/users.test.ts", testNames: ["getUser"], language: "typescript" },
    { path: "tests/billing.test.ts", testNames: ["invoice"], language: "typescript" },
  ];

  it("returns empty when no dependencies found", () => {
    const result = selectRelevantTestFiles(mockTestFiles, new Map(), []);
    expect(result.recommended).toHaveLength(0);
    expect(result.depGraphSize).toBe(0);
  });

  it("marks test file as recommended when it imports a changed symbol", () => {
    const symbolToFiles = new Map<string, string[]>();
    symbolToFiles.set("createSession", ["tests/auth.test.ts"]);
    const result = selectRelevantTestFiles(mockTestFiles, symbolToFiles, ["createSession"]);
    expect(result.recommended).toContain("tests/auth.test.ts");
  });

  it("marks multiple test files as recommended", () => {
    const symbolToFiles = new Map<string, string[]>();
    symbolToFiles.set("formatDate", ["tests/auth.test.ts", "tests/api/users.test.ts"]);
    const result = selectRelevantTestFiles(mockTestFiles, symbolToFiles, ["formatDate"]);
    expect(result.recommended).toContain("tests/auth.test.ts");
    expect(result.recommended).toContain("tests/api/users.test.ts");
  });

  it("tracks depGraphSize correctly", () => {
    const symbolToFiles = new Map<string, string[]>();
    symbolToFiles.set("a", ["tests/auth.test.ts"]);
    symbolToFiles.set("b", ["tests/api/users.test.ts"]);
    const result = selectRelevantTestFiles(mockTestFiles, symbolToFiles, ["a", "b"]);
    expect(result.depGraphSize).toBe(2);
  });
});
