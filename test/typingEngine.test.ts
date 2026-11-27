import { describe, expect, it } from "vitest";
import { TypingEngine } from "../src/engine/typingEngine";

function typeAll(engine: TypingEngine, text: string, start = 0, step = 100): void {
  Array.from(text).forEach((char, index) => {
    engine.typeChar(char, start + index * step);
  });
}

describe("TypingEngine cursor and statuses", () => {
  it("starts empty and advances one code point per correct character", () => {
    const engine = new TypingEngine("abc");
    expect(engine.getSnapshot(0).started).toBe(false);
    expect(engine.getSnapshot(0).cursor).toBe(0);

    engine.typeChar("a", 100);
    let snapshot = engine.getSnapshot(100);
    expect(snapshot.cursor).toBe(1);
    expect(snapshot.started).toBe(true);
    expect(snapshot.statuses).toEqual(["correct", "pending", "pending"]);
    expect(snapshot.correctChars).toBe(1);
    expect(snapshot.correctKeystrokes).toBe(1);
    expect(snapshot.accuracy).toBe(100);

    engine.typeChar("b", 200);
    engine.typeChar("c", 300);
    snapshot = engine.getSnapshot(300);
    expect(snapshot.cursor).toBe(3);
    expect(snapshot.finished).toBe(true);
    expect(snapshot.progress).toBe(100);
  });

  it("marks wrong characters red but still advances the cursor", () => {
    const engine = new TypingEngine("abc");
    engine.typeChar("a", 0);
    engine.typeChar("x", 1000);
    engine.typeChar("c", 2000);

    const snapshot = engine.getSnapshot(2000);
    expect(snapshot.cursor).toBe(3);
    expect(snapshot.statuses).toEqual(["correct", "wrong", "correct"]);
    expect(snapshot.wrongChars).toBe(1);
    expect(snapshot.correctChars).toBe(2);
    expect(snapshot.totalKeystrokes).toBe(3);
    expect(snapshot.correctKeystrokes).toBe(2);
    expect(snapshot.errorKeystrokes).toBe(1);
    expect(snapshot.accuracy).toBeCloseTo(66.6667, 3);
    expect(snapshot.finished).toBe(true);
    expect(snapshot.wpm).toBeCloseTo(12, 6);
  });

  it("keeps the typed wrong character available for rendering", () => {
    const engine = new TypingEngine("ab");
    engine.typeChar("a", 0);
    engine.typeChar("x", 1);
    expect(engine.getSnapshot(1).typedChars).toEqual(["a", "x"]);
    expect(engine.getTypedText()).toBe("ax");
  });

  it("ignores further input after completion", () => {
    const engine = new TypingEngine("a");
    engine.typeChar("a", 0);
    expect(engine.typeChar("b", 10)).toBe(false);
    expect(engine.getSnapshot(10).cursor).toBe(1);
  });
});

describe("TypingEngine backspace and accuracy", () => {
  it("steps back, clears status, and keeps erased mistakes in accuracy", () => {
    const engine = new TypingEngine("ab");
    engine.typeChar("x", 0);
    expect(engine.backspace()).toBe(true);
    let snapshot = engine.getSnapshot(10);

    expect(snapshot.cursor).toBe(0);
    expect(snapshot.statuses[0]).toBe("pending");
    expect(snapshot.wrongChars).toBe(0);
    expect(snapshot.backspaces).toBe(1);
    expect(snapshot.errorKeystrokes).toBe(1);

    engine.typeChar("a", 20);
    engine.typeChar("b", 30);
    snapshot = engine.getSnapshot(30);

    expect(snapshot.finished).toBe(true);
    expect(snapshot.totalKeystrokes).toBe(3);
    expect(snapshot.correctKeystrokes).toBe(2);
    expect(snapshot.accuracy).toBeCloseTo(66.6667, 3);
  });

  it("does not count the Backspace key as a character keystroke", () => {
    const engine = new TypingEngine("a");
    expect(engine.backspace()).toBe(false);
    engine.typeChar("a", 0);
    const snapshot = engine.getSnapshot(0);
    expect(snapshot.totalKeystrokes).toBe(1);
    expect(snapshot.backspaces).toBe(0);
  });

  it("can undo and retype a correct character", () => {
    const engine = new TypingEngine("ab");
    engine.typeChar("a", 0);
    engine.backspace();
    engine.typeChar("a", 100);
    engine.typeChar("b", 200);
    const snapshot = engine.getSnapshot(200);
    expect(snapshot.finished).toBe(true);
    expect(snapshot.totalKeystrokes).toBe(3);
    expect(snapshot.accuracy).toBe(100);
    expect(snapshot.backspaces).toBe(1);
  });
});

describe("TypingEngine indentation", () => {
  it("auto-skips leading indentation after a correct newline by default", () => {
    const target = "if (x) {\n    y();\n}";
    const engine = new TypingEngine(target);
    typeAll(engine, "if (x) {\n", 0);

    let snapshot = engine.getSnapshot(1000);
    expect(snapshot.cursor).toBe(13);
    expect(snapshot.statuses.slice(9, 13)).toEqual([
      "skipped",
      "skipped",
      "skipped",
      "skipped",
    ]);
    expect(snapshot.statuses[13]).toBe("pending");
    expect(snapshot.skippedChars).toBe(4);
    expect(snapshot.totalKeystrokes).toBe(9);
    expect(snapshot.correctKeystrokes).toBe(9);
    expect(snapshot.correctChars).toBe(13);

    engine.typeChar("y", 1100);
    snapshot = engine.getSnapshot(1100);
    expect(snapshot.cursor).toBe(14);
    expect(snapshot.statuses[13]).toBe("correct");
  });

  it("does not auto-skip when autoSkipIndent is false", () => {
    const engine = new TypingEngine("a\n    b", { autoSkipIndent: false });
    typeAll(engine, "a\n", 0);
    const snapshot = engine.getSnapshot(100);
    expect(snapshot.cursor).toBe(2);
    expect(snapshot.skippedChars).toBe(0);
    expect(snapshot.statuses[2]).toBe("pending");
  });

  it("restores skipped indentation on backspace", () => {
    const engine = new TypingEngine("a\n    b");
    typeAll(engine, "a\n", 0);
    engine.backspace();
    const snapshot = engine.getSnapshot(100);
    expect(snapshot.cursor).toBe(5);
    expect(snapshot.skippedChars).toBe(3);
    expect(snapshot.statuses[5]).toBe("pending");
  });

  it("finishes when auto-skip reaches the end of the target", () => {
    const engine = new TypingEngine("a\n    ");
    typeAll(engine, "a\n", 0);
    const snapshot = engine.getSnapshot(100);
    expect(snapshot.finished).toBe(true);
    expect(snapshot.progress).toBe(100);
  });

  it("consumes target indentation with Tab as one keystroke", () => {
    const engine = new TypingEngine("    const x = 1;");
    engine.typeChar("\t", 0);
    engine.typeChar("c", 100);
    const snapshot = engine.getSnapshot(100);
    expect(snapshot.cursor).toBe(5);
    expect(snapshot.skippedChars).toBe(4);
    expect(snapshot.totalKeystrokes).toBe(2);
    expect(snapshot.correctKeystrokes).toBe(2);
    expect(snapshot.accuracy).toBe(100);
  });

  it("marks Tab wrong when the target has no whitespace to skip", () => {
    const engine = new TypingEngine("abc");
    engine.typeChar("\t", 0);
    const snapshot = engine.getSnapshot(0);
    expect(snapshot.cursor).toBe(1);
    expect(snapshot.statuses[0]).toBe("wrong");
    expect(snapshot.typedChars[0]).toBe("\t");
    expect(snapshot.errorKeystrokes).toBe(1);
  });

  it("does not auto-skip after a wrong newline", () => {
    const engine = new TypingEngine("ab\n    c");
    engine.typeChar("a", 0);
    engine.typeChar("\n", 10);
    const snapshot = engine.getSnapshot(10);
    expect(snapshot.cursor).toBe(2);
    expect(snapshot.statuses[1]).toBe("wrong");
    expect(snapshot.skippedChars).toBe(0);
  });
});

describe("TypingEngine timer and pause", () => {
  it("starts the timer on the first character, not on construction", () => {
    const engine = new TypingEngine("abc");
    expect(engine.getSnapshot(9999).elapsedMs).toBe(0);
    engine.typeChar("a", 5000);
    expect(engine.getSnapshot(5000).elapsedMs).toBe(0);
    expect(engine.getSnapshot(65000).elapsedMs).toBe(60000);
    expect(engine.getSnapshot(65000).wpm).toBeCloseTo(0.2, 6);
  });

  it("excludes paused time and ignores input while paused", () => {
    const engine = new TypingEngine("abcd");
    engine.typeChar("a", 1000);
    engine.togglePause(3000);
    expect(engine.getSnapshot(6000).elapsedMs).toBe(2000);
    expect(engine.typeChar("b", 5000)).toBe(false);
    engine.togglePause(7000);

    engine.typeChar("b", 7100);
    engine.typeChar("c", 7200);
    engine.typeChar("d", 7300);

    const snapshot = engine.getSnapshot(7300);
    expect(snapshot.finished).toBe(true);
    expect(snapshot.elapsedMs).toBe(2300);
  });

  it("does not start the timer while paused before the first key", () => {
    const engine = new TypingEngine("a");
    engine.togglePause(100);
    expect(engine.typeChar("a", 200)).toBe(false);
    engine.togglePause(300);
    engine.typeChar("a", 400);
    expect(engine.getSnapshot(400).elapsedMs).toBe(0);
  });

  it("cannot be paused after finishing", () => {
    const engine = new TypingEngine("a");
    engine.typeChar("a", 0);
    expect(engine.togglePause(10)).toBe(false);
    expect(engine.getSnapshot(100).elapsedMs).toBe(0);
  });
});
