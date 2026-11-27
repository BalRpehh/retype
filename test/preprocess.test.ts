import { describe, expect, it } from "vitest";
import {
  countCodePoints,
  preprocessCode,
} from "../src/engine/preprocess";
import {
  extensionForLanguage,
  languageDisplayName,
  normalizeLanguage,
} from "../src/engine/languages";

describe("preprocessCode", () => {
  it("extracts a fenced block and its language, ignoring prose", () => {
    const raw = [
      "Here is the code:",
      "",
      "```ts",
      "const x = 1;   ",
      "console.log(x);",
      "```",
      "",
      "Let me know!",
    ].join("\n");

    expect(preprocessCode(raw)).toEqual({
      code: "const x = 1;\nconsole.log(x);",
      language: "typescript",
      fromFence: true,
    });
  });

  it("reads the first token of a fence info string", () => {
    const raw = "```js title=\"example.js\"\nconst a = 2;\n```";
    const result = preprocessCode(raw);
    expect(result.language).toBe("javascript");
    expect(result.code).toBe("const a = 2;");
  });

  it("supports tilde fences", () => {
    const raw = "~~~python\nprint('hello')\n~~~";
    const result = preprocessCode(raw);
    expect(result.language).toBe("python");
    expect(result.code).toBe("print('hello')");
  });

  it("removes the indentation of an indented fence", () => {
    const raw = [
      "    ```js",
      "    const a = 1;",
      "    ```",
    ].join("\n");
    const result = preprocessCode(raw);
    expect(result.language).toBe("javascript");
    expect(result.code).toBe("const a = 1;");
  });

  it("uses the first complete fence when several exist", () => {
    const raw = [
      "```js",
      "const first = true;",
      "```",
      "",
      "```py",
      "second = True",
      "```",
    ].join("\n");
    const result = preprocessCode(raw);
    expect(result.language).toBe("javascript");
    expect(result.code).toBe("const first = true;");
  });

  it("normalizes CRLF, trailing whitespace, blank edges, and trailing newlines", () => {
    const raw = "\r\nconst a = 1;  \r\nconst b = 2;\r\n\r\n";
    const result = preprocessCode(raw);
    expect(result.code).toBe("const a = 1;\nconst b = 2;");
    expect(result.fromFence).toBe(false);
    expect(result.language).toBeNull();
  });

  it("preserves meaningful internal blank lines and indentation", () => {
    const raw = "    function x() {\n\n      return 1;\n    }";
    const result = preprocessCode(raw);
    expect(result.code).toBe("    function x() {\n\n      return 1;\n    }");
  });

  it("returns empty code for an empty fence", () => {
    const result = preprocessCode("```\n```");
    expect(result.code).toBe("");
    expect(result.fromFence).toBe(true);
  });

  it("does not strip an unclosed fence", () => {
    const result = preprocessCode("```js\nconst a = 1;");
    expect(result.fromFence).toBe(false);
    expect(result.code).toBe("```js\nconst a = 1;");
  });

  it("strips a BOM", () => {
    const result = preprocessCode("\uFEFFconst a = 1;");
    expect(result.code).toBe("const a = 1;");
    expect(result.language).toBeNull();
  });

  it("counts Unicode code points rather than UTF-16 units", () => {
    expect(countCodePoints("a😀b")).toBe(3);
    expect("a😀b".length).toBe(4);
  });
});

describe("language helpers", () => {
  it("normalizes common aliases", () => {
    expect(normalizeLanguage("ts")).toBe("typescript");
    expect(normalizeLanguage("PY")).toBe("python");
    expect(normalizeLanguage("c++")).toBe("cpp");
    expect(normalizeLanguage("shell")).toBe("bash");
    expect(normalizeLanguage("yml")).toBe("yaml");
    expect(normalizeLanguage("{.js}")).toBe("javascript");
    expect(normalizeLanguage("language-typescript")).toBe("typescript");
    expect(normalizeLanguage("")).toBeNull();
    expect(normalizeLanguage(null)).toBeNull();
  });

  it("maps languages to display names and file extensions", () => {
    expect(languageDisplayName("typescript")).toBe("TypeScript");
    expect(languageDisplayName(null)).toBe("Plain text");
    expect(extensionForLanguage("python")).toBe("py");
    expect(extensionForLanguage("typescript")).toBe("ts");
    expect(extensionForLanguage("unknown-lang")).toBe("txt");
  });
});
