import { describe, expect, it } from "vitest";
import {
  extensionForLanguage,
  languageDisplayName,
  normalizeLanguage,
} from "../src/engine/languages";

describe("normalizeLanguage", () => {
  it("maps VS Code React language ids to their base language", () => {
    expect(normalizeLanguage("javascriptreact")).toBe("javascript");
    expect(normalizeLanguage("typescriptreact")).toBe("typescript");
  });

  it("maps VS Code shell and Objective-C ids", () => {
    expect(normalizeLanguage("shellscript")).toBe("bash");
    expect(normalizeLanguage("objective-cpp")).toBe("objectivec");
  });

  it("keeps common fence aliases working", () => {
    expect(normalizeLanguage("language-tsx")).toBe("tsx");
    expect(normalizeLanguage("C++")).toBe("cpp");
    expect(normalizeLanguage("golang")).toBe("go");
    expect(normalizeLanguage("docker")).toBe("dockerfile");
  });

  it("cleans decorated info strings", () => {
    expect(normalizeLanguage("{ .python }")).toBe("python");
    expect(normalizeLanguage("js title=\"demo.js\"")).toBe("javascript");
  });

  it("returns null for empty or punctuation-only hints", () => {
    expect(normalizeLanguage(null)).toBeNull();
    expect(normalizeLanguage("   ")).toBeNull();
    expect(normalizeLanguage("@@@")).toBeNull();
  });
});

describe("language presentation helpers", () => {
  it("uses friendly display names with a plain-text fallback", () => {
    expect(languageDisplayName("csharp")).toBe("C#");
    expect(languageDisplayName("javascript")).toBe("JavaScript");
    expect(languageDisplayName(null)).toBe("Plain text");
    expect(languageDisplayName("brainfuck")).toBe("brainfuck");
  });

  it("chooses sensible file extensions", () => {
    expect(extensionForLanguage("typescript")).toBe("ts");
    expect(extensionForLanguage("python")).toBe("py");
    expect(extensionForLanguage("dockerfile")).toBe("dockerfile");
    expect(extensionForLanguage(null)).toBe("txt");
    expect(extensionForLanguage("brainfuck")).toBe("txt");
  });
});
