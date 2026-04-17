import { describe, it, expect } from "vitest";
import { parseDiff, extractChangedSymbols } from "../src/diff-parser.js";

describe("parseDiff", () => {
  it("parses a basic add file diff", () => {
    const diff = `diff --git a/src/auth/session.ts b/src/auth/session.ts
new file mode 100644
index 0000000..abc1234
--- /dev/null
+++ b/src/auth/session.ts
@@ -0,0 +1,5 @@
+export function createSession(user: string) {
+  return { user, token: "fake" };
+}
`;
    const files = parseDiff(diff);
    expect(files).toHaveLength(1);
    expect(files[0].path).toBe("src/auth/session.ts");
    expect(files[0].kind).toBe("added");
  });

  it("parses a modified file diff", () => {
    const diff = `diff --git a/src/utils/format.ts b/src/utils/format.ts
index abc1234..def5678 100644
--- a/src/utils/format.ts
+++ b/src/utils/format.ts
@@ -1,3 +1,4 @@
+export function formatDate(d: Date): string {
   return d.toISOString();
 }
`;
    const files = parseDiff(diff);
    expect(files).toHaveLength(1);
    expect(files[0].path).toBe("src/utils/format.ts");
    expect(files[0].kind).toBe("modified");
  });

  it("handles empty diff", () => {
    const files = parseDiff("");
    expect(files).toHaveLength(0);
  });
});

describe("extractChangedSymbols", () => {
  it("extracts function declarations", () => {
    const files = parseDiff(`diff --git a/src/foo.ts b/src/foo.ts
index abc..def 100644
--- a/src/foo.ts
+++ b/src/foo.ts
@@ -1 +1 @@
-export function foo() {}
+export function bar() {}
`);
    const symbols = extractChangedSymbols(files);
    expect(symbols).toContain("bar");
    expect(symbols).not.toContain("foo");
  });

  it("extracts class declarations", () => {
    const files = parseDiff(`diff --git a/src/user.ts b/src/user.ts
index abc..def 100644
--- a/src/user.ts
+++ b/src/user.ts
@@ -1 +1 @@
-export class User {}
+export class Admin {}
`);
    const symbols = extractChangedSymbols(files);
    expect(symbols).toContain("Admin");
    expect(symbols).not.toContain("User");
  });

  it("extracts export const/let", () => {
    const files = parseDiff(`diff --git a/src/config.ts b/src/config.ts
index abc..def 100644
--- a/src/config.ts
+++ b/src/config.ts
@@ -1 +1 @@
-export const API_URL = "";
+export const API_URL = "https://api.example.com";
`);
    const symbols = extractChangedSymbols(files);
    expect(symbols).toContain("API_URL");
  });

  it("extracts multiple symbols from same file", () => {
    const files = parseDiff(`diff --git a/src/foo.ts b/src/foo.ts
index abc..def 100644
--- a/src/foo.ts
+++ b/src/foo.ts
@@ -1 +1 @@
-export function a() {}
+export function b() {}
+export class C {}
+export const D = 1;
`);
    const symbols = extractChangedSymbols(files);
    expect(symbols).toContain("b");
    expect(symbols).toContain("C");
    expect(symbols).toContain("D");
  });

  it("returns empty for empty diff", () => {
    const symbols = extractChangedSymbols([]);
    expect(symbols).toHaveLength(0);
  });
});
