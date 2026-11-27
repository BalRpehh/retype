import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import {
  buildHistoryExport,
  buildStatsViewModel,
  sessionDay,
  updateStreak,
  type SessionRecord,
  type StatsViewModel,
  type StreakData,
} from "../engine/stats";
import type { SessionResultPayload } from "../shared/protocol";

const HISTORY_KEY = "retype.history.v1";
const STREAK_KEY = "retype.streak.v1";
const MAX_HISTORY = 500;

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asNonNegativeInteger(value: unknown): number {
  return Math.max(0, Math.round(asFiniteNumber(value, 0)));
}

function isSessionRecord(value: unknown): value is SessionRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Partial<SessionRecord>;
  return (
    typeof record.id === "string" &&
    typeof record.completedAt === "string" &&
    typeof record.day === "string" &&
    (record.language === null || typeof record.language === "string") &&
    typeof record.wpm === "number" &&
    typeof record.accuracy === "number" &&
    typeof record.errors === "number" &&
    typeof record.durationMs === "number" &&
    typeof record.characters === "number"
  );
}

function readStreak(context: vscode.ExtensionContext): StreakData {
  const raw = context.globalState.get<unknown>(STREAK_KEY);
  if (!raw || typeof raw !== "object") {
    return { current: 0, longest: 0, lastDay: null };
  }
  const candidate = raw as Partial<StreakData>;
  const lastDay =
    typeof candidate.lastDay === "string" && candidate.lastDay.length > 0
      ? candidate.lastDay
      : null;

  return {
    current: Math.max(0, Math.round(asFiniteNumber(candidate.current))),
    longest: Math.max(0, Math.round(asFiniteNumber(candidate.longest))),
    lastDay,
  };
}

export function readHistory(context: vscode.ExtensionContext): SessionRecord[] {
  const raw = context.globalState.get<unknown>(HISTORY_KEY);
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter(isSessionRecord)
    .map((record) => ({
      ...record,
      wpm: Math.max(0, asFiniteNumber(record.wpm)),
      accuracy: Math.min(100, Math.max(0, asFiniteNumber(record.accuracy))),
      errors: asNonNegativeInteger(record.errors),
      durationMs: asNonNegativeInteger(record.durationMs),
      characters: asNonNegativeInteger(record.characters),
      skippedChars: asNonNegativeInteger(record.skippedChars),
    }))
    .sort(
      (a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt),
    )
    .slice(0, MAX_HISTORY);
}

export async function recordSession(
  context: vscode.ExtensionContext,
  result: SessionResultPayload,
  language: string | null,
): Promise<SessionRecord> {
  const now = new Date();
  const record: SessionRecord = {
    id: randomUUID(),
    completedAt: now.toISOString(),
    day: sessionDay(now),
    language,
    wpm: Math.max(0, Math.round(asFiniteNumber(result.wpm) * 10) / 10),
    accuracy: Math.min(100, Math.max(0, asFiniteNumber(result.accuracy))),
    errors: asNonNegativeInteger(result.errors),
    durationMs: asNonNegativeInteger(result.durationMs),
    characters: asNonNegativeInteger(result.characters),
    skippedChars: asNonNegativeInteger(result.skippedChars),
  };

  const history = [record, ...readHistory(context)].slice(0, MAX_HISTORY);
  const streak = updateStreak(readStreak(context), record.day);

  await Promise.all([
    context.globalState.update(HISTORY_KEY, history),
    context.globalState.update(STREAK_KEY, streak),
  ]);

  return record;
}

export function getStats(context: vscode.ExtensionContext): StatsViewModel {
  return buildStatsViewModel(readHistory(context), readStreak(context));
}

/** Returns a pretty-printed, versioned JSON backup of local progress. */
export function exportHistory(context: vscode.ExtensionContext): string {
  const snapshot = buildHistoryExport(
    readHistory(context),
    readStreak(context),
  );
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}
