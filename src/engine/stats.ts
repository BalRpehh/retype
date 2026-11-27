export interface SessionRecord {
  id: string;
  completedAt: string;
  /** Local calendar day in YYYY-MM-DD, used for streaks. */
  day: string;
  language: string | null;
  wpm: number;
  accuracy: number;
  errors: number;
  durationMs: number;
  characters: number;
  skippedChars: number;
}

export interface StreakData {
  current: number;
  longest: number;
  lastDay: string | null;
}

export interface DailyActivity {
  day: string;
  sessions: number;
  bestWpm: number;
}

export interface HistoryExport {
  format: "retype-history";
  version: 1;
  exportedAt: string;
  history: SessionRecord[];
  streak: StreakData;
}

export interface StatsViewModel {
  totalSessions: number;
  totalCharacters: number;
  totalTimeMs: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  currentStreak: number;
  longestStreak: number;
  recent: SessionRecord[];
  daily: DailyActivity[];
  hasHistory: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function toDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dayKeyOffset(from: Date, offsetDays: number): string {
  const copy = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  copy.setDate(copy.getDate() + offsetDays);
  return toDayKey(copy);
}

export function updateStreak(streak: StreakData, today: string): StreakData {
  if (streak.lastDay === today) {
    return {
      current: Math.max(1, streak.current),
      longest: Math.max(streak.longest, Math.max(1, streak.current)),
      lastDay: today,
    };
  }

  const yesterday = shiftDayKey(today, -1);
  const nextCurrent = streak.lastDay === yesterday ? streak.current + 1 : 1;
  return {
    current: nextCurrent,
    longest: Math.max(streak.longest, nextCurrent),
    lastDay: today,
  };
}

export function activeStreak(streak: StreakData, today: string): number {
  if (!streak.lastDay) {
    return 0;
  }
  if (streak.lastDay === today || streak.lastDay === shiftDayKey(today, -1)) {
    return streak.current;
  }
  return 0;
}

export function shiftDayKey(day: string, offsetDays: number): string {
  const parts = day.split("-").map(Number);
  const date = new Date(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1);
  date.setDate(date.getDate() + offsetDays);
  return toDayKey(date);
}

export function buildStatsViewModel(
  history: readonly SessionRecord[],
  streak: StreakData,
  now: Date = new Date(),
): StatsViewModel {
  const today = toDayKey(now);
  const totalSessions = history.length;
  const totalWpm = history.reduce((sum, session) => sum + session.wpm, 0);
  const totalAccuracy = history.reduce(
    (sum, session) => sum + session.accuracy,
    0,
  );
  const totalTimeMs = history.reduce(
    (sum, session) => sum + session.durationMs,
    0,
  );
  const totalCharacters = history.reduce(
    (sum, session) => sum + session.characters,
    0,
  );
  const bestWpm = history.reduce(
    (best, session) => Math.max(best, session.wpm),
    0,
  );

  const daily: DailyActivity[] = [];
  for (let offset = -13; offset <= 0; offset += 1) {
    const day = dayKeyOffset(now, offset);
    const sessions = history.filter((session) => session.day === day);
    daily.push({
      day,
      sessions: sessions.length,
      bestWpm: sessions.reduce(
        (best, session) => Math.max(best, session.wpm),
        0,
      ),
    });
  }

  return {
    totalSessions,
    totalCharacters,
    totalTimeMs,
    averageWpm: totalSessions === 0 ? 0 : totalWpm / totalSessions,
    bestWpm,
    averageAccuracy: totalSessions === 0 ? 0 : totalAccuracy / totalSessions,
    currentStreak: activeStreak(streak, today),
    longestStreak: Math.max(streak.longest, activeStreak(streak, today)),
    recent: history.slice(0, 20),
    daily,
    hasHistory: totalSessions > 0,
  };
}

export function sessionDay(date: Date): string {
  return toDayKey(date);
}

/** Builds a portable, versioned snapshot for a local backup file. */
export function buildHistoryExport(
  history: readonly SessionRecord[],
  streak: StreakData,
  now: Date = new Date(),
): HistoryExport {
  return {
    format: "retype-history",
    version: 1,
    exportedAt: now.toISOString(),
    history: history.map((record) => ({ ...record })),
    streak: { ...streak },
  };
}

export { DAY_MS };
