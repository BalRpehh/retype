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

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isSessionRecord(value: unknown): value is SessionRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.completedAt === "string" &&
    typeof record.day === "string" &&
    (record.language === null || typeof record.language === "string") &&
    isFiniteNumber(record.wpm) &&
    isFiniteNumber(record.accuracy) &&
    isFiniteNumber(record.errors) &&
    isFiniteNumber(record.durationMs) &&
    isFiniteNumber(record.characters) &&
    (record.skippedChars === undefined || isFiniteNumber(record.skippedChars))
  );
}

export function isStreakData(value: unknown): value is StreakData {
  if (!value || typeof value !== "object") {
    return false;
  }
  const streak = value as Record<string, unknown>;
  return (
    isFiniteNumber(streak.current) &&
    isFiniteNumber(streak.longest) &&
    (streak.lastDay === null || typeof streak.lastDay === "string")
  );
}

export function sanitizeSessionRecord(record: SessionRecord): SessionRecord {
  return {
    id: record.id,
    completedAt: record.completedAt,
    day: record.day,
    language: record.language,
    wpm: Math.max(0, record.wpm),
    accuracy: Math.min(100, Math.max(0, record.accuracy)),
    errors: Math.max(0, Math.round(record.errors)),
    durationMs: Math.max(0, Math.round(record.durationMs)),
    characters: Math.max(0, Math.round(record.characters)),
    skippedChars: Math.max(0, Math.round(record.skippedChars ?? 0)),
  };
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

/** Parses and sanitizes an exported JSON file. Returns null if it is unusable. */
export function parseHistoryExport(text: string): HistoryExport | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }

  if (!raw || typeof raw !== "object") {
    return null;
  }

  const value = raw as Record<string, unknown>;
  if (value.format !== "retype-history" || value.version !== 1) {
    return null;
  }
  if (!Array.isArray(value.history) || !value.history.every(isSessionRecord)) {
    return null;
  }
  if (!isStreakData(value.streak)) {
    return null;
  }

  const streak = value.streak;
  return {
    format: "retype-history",
    version: 1,
    exportedAt:
      typeof value.exportedAt === "string"
        ? value.exportedAt
        : new Date().toISOString(),
    history: value.history.map(sanitizeSessionRecord),
    streak: {
      current: Math.max(0, Math.round(streak.current)),
      longest: Math.max(0, Math.round(streak.longest)),
      lastDay: streak.lastDay,
    },
  };
}

/**
 * Merges an imported snapshot into the current one. Duplicate ids keep the
 * newest record, the result is capped at 500 sessions, and the streak is
 * recomputed from the merged history instead of trusting the imported value.
 */
export function mergeHistoryExports(
  current: HistoryExport,
  imported: HistoryExport,
): { history: SessionRecord[]; streak: StreakData } {
  const seen = new Set<string>();
  const history: SessionRecord[] = [];

  const byNewest = [...current.history, ...imported.history].sort(
    (a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt),
  );

  for (const record of byNewest) {
    if (seen.has(record.id)) {
      continue;
    }
    seen.add(record.id);
    history.push(record);
  }

  const capped = history.slice(0, 500);
  const chronological = capped.slice().sort((a, b) => {
    const timeA = Date.parse(a.completedAt) || 0;
    const timeB = Date.parse(b.completedAt) || 0;
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    return a.day.localeCompare(b.day);
  });

  let streak: StreakData = { current: 0, longest: 0, lastDay: null };
  for (const record of chronological) {
    streak = updateStreak(streak, record.day);
  }

  return { history: capped, streak };
}

export { DAY_MS };
