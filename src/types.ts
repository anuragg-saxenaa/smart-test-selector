export interface ChangedFile {
  path: string;
  kind: "added" | "deleted" | "modified" | "renamed";
  hunks: DiffHunk[];
}

export interface DiffHunk {
  lines: string[];
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
}

export interface TestFile {
  path: string;
  testNames: string[];
  language: "typescript" | "javascript" | "python";
}

export interface SelectionResult {
  recommended: string[];
  optional: string[];
  reason: string;
  changedSymbols: ChangedSymbol[];
  depGraphSize: number;
}

export interface ChangedSymbol {
  name: string;
  file: string;
  kind: "function" | "class" | "method" | "variable" | "export";
  importedBy: string[];
}

export interface CliOptions {
  diff?: string;
  "test-dir": string;
  lang: "typescript" | "javascript" | "python";
  "api-key"?: string;
  model?: string;
  output: "json" | "text";
  "repo"?: string;
  "pr"?: number;
}
