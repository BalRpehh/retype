import { describe, expect, it } from "vitest";
import {
  activeStreak,
  buildHistoryExport,
  buildStatsViewModel,
  dayKeyOffset,
  mergeHistoryExports,
  parseHistoryExport,
  shiftDayKey,
  toDayKey,
  updateStreak,
  type SessionRecord,
  type StreakData,
} from "../src/engine/stats";

const emptyStreak: StreakData = { current: 0, longest: 0, lastDay: null };

function session(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: "1",
    completedAt: "2026-11-27T10:00:00.000Z",
    day: "2026-11-27",
    language: "typescript",
    wpm: 40,
    accuracy: 96,
    errors: 2,
    durationMs: 60000,
    characters: 200,
    skippedChars: 8,
    ...overrides,
  };
}

describe("streaks", () => {
  it("uses local calendar days", () => {
    expect(toDayKey(new Date(2026, 10, 27))).toBe("2026-11-27");
    expect(dayKeyOffset(new Date(2026, 10, 27), -1)).toBe("2026-11-26");
    expect(shiftDayKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("starts a streak on the first session", () => {
    expect(updateStreak(emptyStreak, "2026-11-27")).toEqual({
      current: 1,
      longest: 1,
      lastDay: "2026-11-27",
    });
  });

  it("does not double-count the same day", () => {
    const streak = { current: 3, longest: 5, lastDay: "2026-11-27" };
    expect(updateStreak(streak, "2026-11-27")).toEqual({
      current: 3,
      longest: 5,
      lastDay: "2026-11-27",
    });
  });

  it("extends a consecutive streak and tracks the longest", () => {
    const streak = { current: 3, longest: 3, lastDay: "2026-11-26" };
    expect(updateStreak(streak, "2026-11-27")).toEqual({
      current: 4,
      longest: 4,
      lastDay: "2026-11-27",
    });
  });

  it("resets after a missed day", () => {
    const streak = { current: 9, longest: 12, lastDay: "2026-11-24" };
    expect(updateStreak(streak, "2026-11-27")).toEqual({
      current: 1,
      longest: 12,
      lastDay: "2026-11-27",
    });
  });

  it("shows zero once the streak has expired", () => {
    const streak = { current: 4, longest: 7, lastDay: "2026-11-24" };
    expect(activeStreak(streak, "2026-11-27")).toBe(0);
    expect(activeStreak(streak, "2026-11-25")).toBe(4);
    expect(activeStreak(streak, "2026-11-26")).toBe(0);
  });
});

describe("buildStatsViewModel", () => {
  const now = new Date(2026, 10, 27, 12, 0, 0);

  it("handles an empty history", () => {
    const stats = buildStatsViewModel([], emptyStreak, now);
    expect(stats.hasHistory).toBe(false);
    expect(stats.totalSessions).toBe(0);
    expect(stats.averageWpm).toBe(0);
    expect(stats.daily).toHaveLength(14);
    expect(stats.daily[13]!.day).toBe("2026-11-27");
  });

  it("aggregates totals and keeps recent sessions limited", () => {
    const history = [
      session({ id: "a", wpm: 60, accuracy: 100, durationMs: 60000, characters: 300 }),
      session({ id: "b", wpm: 40, accuracy: 90, durationMs: 120000, characters: 200 }),
    ];
    const stats = buildStatsViewModel(
      history,
      { current: 2, longest: 4, lastDay: "2026-11-27" },
      now,
    );

    expect(stats.totalSessions).toBe(2);
    expect(stats.totalCharacters).toBe(500);
    expect(stats.totalTimeMs).toBe(180000);
    expect(stats.averageWpm).toBe(50);
    expect(stats.bestWpm).toBe(60);
    expect(stats.averageAccuracy).toBe(95);
    expect(stats.currentStreak).toBe(2);
    expect(stats.longestStreak).toBe(4);
    expect(stats.recent.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("builds 14 daily buckets with session counts and best WPM", () => {
    const history = [
      session({ id: "today-a", day: "2026-11-27", wpm: 50 }),
      session({ id: "today-b", day: "2026-11-27", wpm: 70 }),
      session({ id: "yesterday", day: "2026-11-26", wpm: 30 }),
    ];
    const stats = buildStatsViewModel(history, emptyStreak, now);
    const today = stats.daily.find((day) => day.day === "2026-11-27");
    const yesterday = stats.daily.find((day) => day.day === "2026-11-26");

    expect(today).toMatchObject({ sessions: 2, bestWpm: 70 });
    expect(yesterday).toMatchObject({ sessions: 1, bestWpm: 30 });
    expect(stats.daily[0]!.day).toBe("2026-11-14");
  });
});

describe("buildHistoryExport", () => {
  it("creates a versioned backup without sharing mutable state", () => {
    const history = [session({ id: "a" })];
    const streak: StreakData = {
      current: 2,
      longest: 3,
      lastDay: "2026-11-27",
    };

    const snapshot = buildHistoryExport(
      history,
      streak,
      new Date("2026-11-27T12:34:56.000Z"),
    );

    expect(snapshot).toEqual({
      format: "retype-history",
      version: 1,
      exportedAt: "2026-11-27T12:34:56.000Z",
      history,
      streak,
    });

    snapshot.history[0]!.wpm = 99;
    snapshot.streak.current = 9;

    expect(history[0]!.wpm).toBe(40);
    expect(streak.current).toBe(2);
  });
});

describe("backup parsing and merging", () => {
  it("parses and sanitizes a valid export", () => {
    const exported = buildHistoryExport(
      [session({ id: "a", accuracy: 140, skippedChars: -3 })],
      { current: 1, longest: 2, lastDay: "2026-11-27" },
      new Date("2026-11-27T09:00:00.000Z"),
    );

    const parsed = parseHistoryExport(JSON.stringify(exported));

    expect(parsed).not.toBeNull();
    expect(parsed!.history[0]!.accuracy).toBe(100);
    expect(parsed!.history[0]!.skippedChars).toBe(0);
    expect(parsed!.streak).toEqual({
      current: 1,
      longest: 2,
      lastDay: "2026-11-27",
    });
  });

  it("rejects invalid or foreign files", () => {
    expect(parseHistoryExport("not json")).toBeNull();
    expect(
      parseHistoryExport(
        JSON.stringify({
          format: "other-tool",
          version: 1,
          history: [],
          streak: emptyStreak,
        }),
      ),
    ).toBeNull();
    expect(
      parseHistoryExport(
        JSON.stringify({
          format: "retype-history",
          version: 2,
          history: [],
          streak: emptyStreak,
        }),
      ),
    ).toBeNull();
  });

  it("dedupes by id, keeps the newest record, and recomputes the streak", () => {
    const current = buildHistoryExport(
      [
        session({
          id: "a",
          completedAt: "2026-11-27T10:00:00.000Z",
          day: "2026-11-27",
          wpm: 40,
        }),
      ],
      emptyStreak,
    );
    const imported = buildHistoryExport(
      [
        session({
          id: "a",
          completedAt: "2026-11-27T11:00:00.000Z",
          day: "2026-11-27",
          wpm: 99,
        }),
        session({
          id: "b",
          completedAt: "2026-11-26T10:00:00.000Z",
          day: "2026-11-26",
        }),
      ],
      { current: 99, longest: 99, lastDay: "2020-01-01" },
    );

    const merged = mergeHistoryExports(current, imported);

    expect(merged.history.map((record) => record.id)).toEqual(["a", "b"]);
    expect(merged.history[0]!.wpm).toBe(99);
    expect(merged.streak).toEqual({
      current: 2,
      longest: 2,
      lastDay: "2026-11-27",
    });
  });
});
