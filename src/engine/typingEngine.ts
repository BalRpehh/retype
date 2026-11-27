export type CharStatus = "pending" | "correct" | "wrong" | "skipped";

export interface TypingEngineOptions {
  /** Skip the target line's leading whitespace after a correct Enter. Defaults to true. */
  autoSkipIndent?: boolean;
}

export interface TypingMetrics {
  /** Net words per minute based on currently correct characters. */
  wpm: number;
  /** Correct character keystrokes / all character keystrokes, 0..100. */
  accuracy: number;
  /** Characters currently marked correct, including auto-skipped indentation. */
  correctChars: number;
  /** Positions currently holding a wrong character. */
  wrongChars: number;
  /** Leading whitespace characters skipped automatically or with Tab. */
  skippedChars: number;
  /** Character-producing keystrokes. Backspace is tracked separately. */
  totalKeystrokes: number;
  correctKeystrokes: number;
  errorKeystrokes: number;
  backspaces: number;
  elapsedMs: number;
  progress: number;
}

export interface TypingSnapshot extends TypingMetrics {
  target: string;
  cursor: number;
  length: number;
  statuses: CharStatus[];
  typedChars: Array<string | null>;
  started: boolean;
  finished: boolean;
  paused: boolean;
  autoSkipIndent: boolean;
}

/**
 * Pure typing state machine. It has no VS Code or DOM dependencies and takes
 * timestamps from the caller, which keeps the timer fully deterministic in tests.
 */
export class TypingEngine {
  readonly target: string;
  readonly autoSkipIndent: boolean;

  private readonly characters: string[];
  private readonly statuses: CharStatus[];
  private readonly typedChars: Array<string | null>;

  private cursorIndex = 0;
  private startedAt: number | null = null;
  private finishedAt: number | null = null;
  private pausedAt: number | null = null;
  private pausedTotalMs = 0;
  private pausedFlag = false;
  private finishedFlag = false;

  private correctCharCount = 0;
  private wrongCharCount = 0;
  private skippedCharCount = 0;
  private totalKeystrokeCount = 0;
  private correctKeystrokeCount = 0;
  private errorKeystrokeCount = 0;
  private backspaceCount = 0;

  constructor(target: string, options: TypingEngineOptions = {}) {
    this.target = target;
    this.autoSkipIndent = options.autoSkipIndent ?? true;
    this.characters = Array.from(target);
    this.statuses = new Array<CharStatus>(this.characters.length).fill("pending");
    this.typedChars = new Array<string | null>(this.characters.length).fill(null);

    if (this.characters.length === 0) {
      this.finishedFlag = true;
    }
  }

  get cursor(): number {
    return this.cursorIndex;
  }

  get length(): number {
    return this.characters.length;
  }

  get started(): boolean {
    return this.startedAt !== null;
  }

  get finished(): boolean {
    return this.finishedFlag;
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  /**
   * Type a single code point. Returns false when the input was ignored.
   * Tab performs target-aware indentation. Enter is passed as "\n".
   */
  typeChar(char: string, now: number): boolean {
    if (this.pausedFlag || this.finishedFlag) {
      return false;
    }

    const input = Array.from(char === "\r" ? "\n" : char);
    if (input.length !== 1 || this.cursorIndex >= this.characters.length) {
      return false;
    }

    const normalized = input[0]!;
    const expected = this.characters[this.cursorIndex]!;
    this.startTimer(now);

    if (normalized === "\t") {
      this.handleTab();
    } else {
      this.totalKeystrokeCount += 1;

      if (normalized === expected) {
        this.markCorrect(normalized);
        this.cursorIndex += 1;
        this.correctKeystrokeCount += 1;

        if (normalized === "\n" && this.autoSkipIndent) {
          this.skipIndentation();
        }
      } else {
        this.markWrong(normalized);
      }
    }

    this.finishIfComplete(now);
    return true;
  }

  /**
   * Moves back one code point and clears its status. Typed characters that were
   * later erased remain part of the accuracy denominator.
   */
  backspace(): boolean {
    if (this.pausedFlag || this.finishedFlag || this.cursorIndex === 0) {
      return false;
    }

    this.backspaceCount += 1;
    this.cursorIndex -= 1;

    const status = this.statuses[this.cursorIndex]!;
    if (status === "correct") {
      this.correctCharCount -= 1;
    } else if (status === "skipped") {
      this.correctCharCount -= 1;
      this.skippedCharCount -= 1;
    } else if (status === "wrong") {
      this.wrongCharCount -= 1;
    }

    this.statuses[this.cursorIndex] = "pending";
    this.typedChars[this.cursorIndex] = null;
    return true;
  }

  /**
   * Toggles pause. Elapsed time does not advance while paused and input is
   * ignored until resume.
   */
  togglePause(now: number): boolean {
    if (this.finishedFlag) {
      return false;
    }

    if (this.pausedFlag) {
      if (this.pausedAt !== null && this.startedAt !== null) {
        this.pausedTotalMs += Math.max(0, now - this.pausedAt);
      }
      this.pausedAt = null;
      this.pausedFlag = false;
    } else {
      this.pausedFlag = true;
      this.pausedAt = this.startedAt === null ? null : now;
    }

    return true;
  }

  elapsedMs(now: number): number {
    if (this.startedAt === null) {
      return 0;
    }

    const end = this.finishedAt ?? (this.pausedFlag ? (this.pausedAt ?? now) : now);
    return Math.max(0, end - this.startedAt - this.pausedTotalMs);
  }

  getTypedText(): string {
    return this.characters
      .map((char, index) => this.typedChars[index] ?? char)
      .join("");
  }

  getSnapshot(now: number): TypingSnapshot {
    const elapsedMs = this.elapsedMs(now);
    const minutes = elapsedMs / 60000;
    const activeKeystrokes = this.totalKeystrokeCount;
    const accuracy =
      activeKeystrokes === 0
        ? 100
        : (this.correctKeystrokeCount / activeKeystrokes) * 100;
    const wpm = minutes > 0 ? this.correctCharCount / 5 / minutes : 0;
    const length = this.characters.length;

    return {
      target: this.target,
      cursor: this.cursorIndex,
      length,
      statuses: [...this.statuses],
      typedChars: [...this.typedChars],
      wpm,
      accuracy,
      correctChars: this.correctCharCount,
      wrongChars: this.wrongCharCount,
      skippedChars: this.skippedCharCount,
      totalKeystrokes: this.totalKeystrokeCount,
      correctKeystrokes: this.correctKeystrokeCount,
      errorKeystrokes: this.errorKeystrokeCount,
      backspaces: this.backspaceCount,
      elapsedMs,
      progress: length === 0 ? 100 : (this.cursorIndex / length) * 100,
      started: this.started,
      finished: this.finishedFlag,
      paused: this.pausedFlag,
      autoSkipIndent: this.autoSkipIndent,
    };
  }

  private startTimer(now: number): void {
    if (this.startedAt === null) {
      this.startedAt = now;
    }
  }

  private markCorrect(char: string): void {
    this.statuses[this.cursorIndex] = "correct";
    this.typedChars[this.cursorIndex] = char;
    this.correctCharCount += 1;
  }

  private markWrong(char: string): void {
    this.statuses[this.cursorIndex] = "wrong";
    this.typedChars[this.cursorIndex] = char;
    this.wrongCharCount += 1;
    this.errorKeystrokeCount += 1;
    this.cursorIndex += 1;
  }

  private skipIndentation(): void {
    while (
      this.cursorIndex < this.characters.length &&
      (this.characters[this.cursorIndex] === " " ||
        this.characters[this.cursorIndex] === "\t")
    ) {
      this.statuses[this.cursorIndex] = "skipped";
      this.typedChars[this.cursorIndex] = this.characters[this.cursorIndex]!;
      this.cursorIndex += 1;
      this.correctCharCount += 1;
      this.skippedCharCount += 1;
    }
  }

  private handleTab(): void {
    this.totalKeystrokeCount += 1;

    let runEnd = this.cursorIndex;
    while (
      runEnd < this.characters.length &&
      (this.characters[runEnd] === " " || this.characters[runEnd] === "\t")
    ) {
      runEnd += 1;
    }

    if (runEnd > this.cursorIndex) {
      while (this.cursorIndex < runEnd) {
        this.statuses[this.cursorIndex] = "skipped";
        this.typedChars[this.cursorIndex] = this.characters[this.cursorIndex]!;
        this.cursorIndex += 1;
        this.correctCharCount += 1;
        this.skippedCharCount += 1;
      }
      this.correctKeystrokeCount += 1;
      return;
    }

    // Tab was pressed where the target expects a visible character.
    this.statuses[this.cursorIndex] = "wrong";
    this.typedChars[this.cursorIndex] = "\t";
    this.cursorIndex += 1;
    this.wrongCharCount += 1;
    this.errorKeystrokeCount += 1;
  }

  private finishIfComplete(now: number): void {
    if (this.cursorIndex >= this.characters.length && !this.finishedFlag) {
      this.finishedFlag = true;
      this.finishedAt = now;
      this.pausedFlag = false;
      this.pausedAt = null;
    }
  }
}
