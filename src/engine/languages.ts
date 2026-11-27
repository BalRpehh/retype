const ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "jsx",
  javascriptreact: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "tsx",
  typescriptreact: "typescript",
  py: "python",
  py3: "python",
  rb: "ruby",
  rs: "rust",
  kt: "kotlin",
  kts: "kotlin",
  cs: "csharp",
  "c#": "csharp",
  "c++": "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  h: "c",
  sh: "bash",
  shell: "bash",
  shellscript: "bash",
  zsh: "bash",
  console: "bash",
  yml: "yaml",
  md: "markdown",
  mdx: "markdown",
  ps1: "powershell",
  pwsh: "powershell",
  golang: "go",
  rsx: "rust",
  html5: "html",
  xml: "xml",
  svg: "xml",
  plaintext: "text",
  plain: "text",
  txt: "text",
  text: "text",
  jsonc: "json",
  json5: "json",
  docker: "dockerfile",
  "dockerfile": "dockerfile",
  make: "makefile",
  objc: "objectivec",
  "objective-c": "objectivec",
  "objective-cpp": "objectivec",
  "f#": "fsharp",
  fs: "fsharp",
  vb: "vbnet",
  "vb.net": "vbnet",
};

const DISPLAY_NAMES: Record<string, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  jsx: "JSX",
  tsx: "TSX",
  python: "Python",
  ruby: "Ruby",
  rust: "Rust",
  kotlin: "Kotlin",
  csharp: "C#",
  cpp: "C++",
  c: "C",
  java: "Java",
  go: "Go",
  bash: "Bash",
  powershell: "PowerShell",
  yaml: "YAML",
  markdown: "Markdown",
  html: "HTML",
  xml: "XML",
  css: "CSS",
  scss: "SCSS",
  json: "JSON",
  sql: "SQL",
  php: "PHP",
  swift: "Swift",
  dart: "Dart",
  lua: "Lua",
  r: "R",
  scala: "Scala",
  perl: "Perl",
  dockerfile: "Dockerfile",
  makefile: "Makefile",
  objectivec: "Objective-C",
  fsharp: "F#",
  vbnet: "VB.NET",
  vue: "Vue",
  svelte: "Svelte",
  text: "Plain text",
};

const EXTENSIONS: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  jsx: "jsx",
  tsx: "tsx",
  python: "py",
  ruby: "rb",
  rust: "rs",
  kotlin: "kt",
  csharp: "cs",
  cpp: "cpp",
  c: "c",
  java: "java",
  go: "go",
  bash: "sh",
  powershell: "ps1",
  yaml: "yaml",
  markdown: "md",
  html: "html",
  xml: "xml",
  css: "css",
  scss: "scss",
  json: "json",
  sql: "sql",
  php: "php",
  swift: "swift",
  dart: "dart",
  lua: "lua",
  r: "r",
  scala: "scala",
  perl: "pl",
  dockerfile: "dockerfile",
  makefile: "mk",
  objectivec: "m",
  fsharp: "fs",
  vbnet: "vb",
  vue: "vue",
  svelte: "svelte",
};

/**
 * Extracts a highlight.js-friendly language identifier from a markdown fence
 * info string or a user-provided hint.
 */
export function normalizeLanguage(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  let value = raw.trim().toLowerCase();
  if (!value) {
    return null;
  }

  value = value
    .replace(/^language-/, "")
    .replace(/^\{\s*\.?\s*/, "")
    .replace(/\s*\}$/, "")
    .trim();
  const firstToken = value.split(/[\s,;]+/)[0] ?? "";
  value = firstToken.replace(/^\./, "");
  if (!value) {
    return null;
  }

  const alias = ALIASES[value];
  if (alias) {
    return alias;
  }

  const sanitized = value.replace(/[^a-z0-9+#._-]/g, "");
  return sanitized || null;
}

export function languageDisplayName(language: string | null | undefined): string {
  if (!language) {
    return "Plain text";
  }
  return DISPLAY_NAMES[language] ?? language;
}

export function extensionForLanguage(language: string | null | undefined): string {
  if (!language) {
    return "txt";
  }
  return EXTENSIONS[language] ?? "txt";
}
