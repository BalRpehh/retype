import { normalizeLanguage } from "./languages";

export interface ProcessedCode {
  code: string;
  language: string | null;
  fromFence: boolean;
}

interface FenceContent {
  lines: string[];
  language: string | null;
  indent: string;
}

const OPENING_FENCE = /^([ \t]*)(`{3,}|~{3,})[ \t]*([^\n]*)$/;
const CLOSING_FENCE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;

/**
 * Detects the first complete fenced block and returns its content, language,
 * and the indentation of the opening fence. Prose around a fence is ignored.
 */
function findFence(text: string): FenceContent | null {
  const lines = text.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const opening = OPENING_FENCE.exec(lines[index]!);
    if (!opening) {
      continue;
    }

    const indent = opening[1] ?? "";
    const fence = opening[2]!;
    const info = opening[3] ?? "";
    const fenceChar = fence[0]!;

    if (fenceChar === "`" && info.includes("`")) {
      continue;
    }

    let closingIndex = -1;
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const closing = CLOSING_FENCE.exec(lines[cursor]!);
      if (
        closing &&
        closing[1]![0] === fenceChar &&
        closing[1]!.length >= fence.length
      ) {
        closingIndex = cursor;
        break;
      }
    }

    if (closingIndex === -1) {
      continue;
    }

    const content = lines.slice(index + 1, closingIndex);
    const dedented = removeFenceIndent(content, indent);
    const language = normalizeLanguage(firstInfoToken(info));
    return { lines: dedented, language, indent };
  }

  return null;
}

function firstInfoToken(info: string): string {
  const trimmed = info.trim();
  if (!trimmed) {
    return "";
  }
  return trimmed.split(/\s+/)[0] ?? "";
}

function removeFenceIndent(lines: string[], indent: string): string[] {
  if (!indent) {
    return lines;
  }

  return lines.map((line) => {
    let matched = 0;
    while (matched < indent.length && line[matched] === indent[matched]) {
      matched += 1;
    }
    return line.slice(matched);
  });
}

function cleanLines(lines: string[]): string {
  const withoutTrailingWhitespace = lines.map((line) =>
    line.replace(/[ \t]+$/, ""),
  );

  while (
    withoutTrailingWhitespace.length > 0 &&
    withoutTrailingWhitespace[0]!.trim() === ""
  ) {
    withoutTrailingWhitespace.shift();
  }

  while (
    withoutTrailingWhitespace.length > 0 &&
    withoutTrailingWhitespace[withoutTrailingWhitespace.length - 1]!.trim() === ""
  ) {
    withoutTrailingWhitespace.pop();
  }

  return withoutTrailingWhitespace.join("\n");
}

/**
 * Cleans clipboard or selection text for the typing arena:
 * - removes a BOM and normalizes CRLF/CR to LF
 * - extracts the first fenced code block and its language
 * - trims trailing whitespace on every line
 * - removes blank lines at both ends and the final newline
 */
export function preprocessCode(raw: string): ProcessedCode {
  const normalized = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");

  const fence = findFence(normalized);
  if (fence) {
    return {
      code: cleanLines(fence.lines),
      language: fence.language,
      fromFence: true,
    };
  }

  return {
    code: cleanLines(normalized.split("\n")),
    language: null,
    fromFence: false,
  };
}

export function countCodePoints(text: string): number {
  return Array.from(text).length;
}
