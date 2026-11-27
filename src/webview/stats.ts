import { languageDisplayName } from "../engine/languages";
import type {
  DailyActivity,
  SessionRecord,
  StatsViewModel,
} from "../engine/stats";
import type { HostToStatsMessage, StatsToHostMessage } from "../shared/protocol";
import "./base.css";
import "./stats.css";

interface VsCodeApi {
  postMessage(message: StatsToHostMessage): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

const vscode = acquireVsCodeApi();

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

const loading = byId<HTMLDivElement>("stats-loading");
const emptyState = byId<HTMLDivElement>("stats-empty");
const dashboard = byId<HTMLDivElement>("stats-dashboard");
const refreshButton = byId<HTMLButtonElement>("refresh-button");
const emptyRefreshButton = byId<HTMLButtonElement>("empty-refresh-button");
const activityChart = byId<HTMLDivElement>("activity-chart");
const activitySummary = byId<HTMLSpanElement>("activity-summary");
const historyBody = byId<HTMLTableSectionElement>("history-body");

const statStreak = byId<HTMLElement>("stat-streak");
const statStreakSuffix = byId<HTMLElement>("stat-streak-suffix");
const statStreakNote = byId<HTMLElement>("stat-streak-note");
const statLongest = byId<HTMLElement>("stat-longest");
const statLongestSuffix = byId<HTMLElement>("stat-longest-suffix");
const statLongestNote = byId<HTMLElement>("stat-longest-note");
const statBest = byId<HTMLElement>("stat-best");
const statBestNote = byId<HTMLElement>("stat-best-note");
const statAccuracy = byId<HTMLElement>("stat-accuracy");
const statAccuracyNote = byId<HTMLElement>("stat-accuracy-note");
const statSessions = byId<HTMLElement>("stat-sessions");
const statSessionsNote = byId<HTMLElement>("stat-sessions-note");
const statTime = byId<HTMLElement>("stat-time");
const statTimeNote = byId<HTMLElement>("stat-time-note");

function requestStats(): void {
  refreshButton.disabled = true;
  emptyRefreshButton.disabled = true;
  document.body.setAttribute("aria-busy", "true");
  vscode.postMessage({ type: "refresh" });
}

function renderStats(stats: StatsViewModel): void {
  loading.hidden = true;
  refreshButton.disabled = false;
  emptyRefreshButton.disabled = false;
  document.body.removeAttribute("aria-busy");

  emptyState.hidden = stats.hasHistory;
  dashboard.hidden = !stats.hasHistory;

  if (!stats.hasHistory) {
    return;
  }

  const daysLabel = (count: number): string => (count === 1 ? "day" : "days");
  statStreak.textContent = stats.currentStreak.toLocaleString();
  statStreakSuffix.textContent = daysLabel(stats.currentStreak);
  statStreakNote.textContent =
    stats.currentStreak === 0
      ? "No active streak. Finish a session today to start one."
      : stats.currentStreak >= stats.longestStreak
        ? "Your best streak so far. Keep it alive."
        : `${stats.longestStreak} days is your personal best.`;

  statLongest.textContent = stats.longestStreak.toLocaleString();
  statLongestSuffix.textContent = daysLabel(stats.longestStreak);
  statLongestNote.textContent =
    stats.longestStreak === 0
      ? "Your first completed day starts the count."
      : `${daysLabel(stats.longestStreak)} of showing up.`;

  statBest.textContent = Math.round(stats.bestWpm).toLocaleString();
  statBestNote.textContent =
    stats.averageWpm > 0
      ? `Session average: ${formatDecimal(stats.averageWpm)} WPM.`
      : "Finish a session to set a benchmark.";

  statAccuracy.textContent = formatPercent(stats.averageAccuracy);
  statAccuracyNote.textContent =
    stats.averageAccuracy >= 95
      ? "Precision is becoming a habit."
      : "Accuracy counts every character you type.";

  statSessions.textContent = stats.totalSessions.toLocaleString();
  statSessionsNote.textContent = `${stats.totalCharacters.toLocaleString()} characters typed.`;

  statTime.textContent = formatCompactDuration(stats.totalTimeMs);
  statTimeNote.textContent = `Average session: ${formatCompactDuration(
    stats.totalTimeMs / stats.totalSessions,
  )}.`;

  renderActivity(stats.daily);
  renderHistory(stats.recent);
}

function renderActivity(daily: DailyActivity[]): void {
  const totalSessions = daily.reduce((sum, day) => sum + day.sessions, 0);
  const activeDays = daily.filter((day) => day.sessions > 0).length;
  const bestWpm = daily.reduce((best, day) => Math.max(best, day.bestWpm), 0);

  activitySummary.textContent = `${totalSessions} session${
    totalSessions === 1 ? "" : "s"
  } · ${activeDays} active day${activeDays === 1 ? "" : "s"}`;

  activityChart.replaceChildren();
  activityChart.setAttribute("role", "list");
  activityChart.setAttribute(
    "aria-label",
    `Last 14 days: ${totalSessions} sessions, best ${Math.round(bestWpm)} words per minute`,
  );

  const highest = Math.max(1, ...daily.map((day) => day.sessions));

  for (const day of daily) {
    const date = parseDayKey(day.day);
    const column = document.createElement("div");
    column.className = "activity-day";
    if (date && date.getTime() === startOfToday().getTime()) {
      column.classList.add("is-today");
    }
    column.setAttribute("role", "listitem");

    const dayTitle = date
      ? date.toLocaleDateString(undefined, {
          weekday: "long",
          month: "short",
          day: "numeric",
        })
      : day.day;
    const best = day.bestWpm > 0 ? `${Math.round(day.bestWpm)} WPM best` : "";
    const label = `${dayTitle}: ${day.sessions} session${
      day.sessions === 1 ? "" : "s"
    }${best ? `, ${best}` : ""}`;
    column.setAttribute("aria-label", label);
    column.title = label;

    const count = document.createElement("span");
    count.className = "activity-count";
    count.textContent = day.sessions > 0 ? String(day.sessions) : "";

    const track = document.createElement("div");
    track.className = "activity-track";

    const bar = document.createElement("div");
    const level =
      day.sessions === 0
        ? 0
        : Math.min(4, Math.ceil((day.sessions / highest) * 4));
    bar.className = `activity-bar level-${level}`;
    track.appendChild(bar);

    const dayLabel = document.createElement("span");
    dayLabel.className = "activity-label";
    dayLabel.textContent = date ? String(date.getDate()) : day.day.slice(-2);

    column.append(count, track, dayLabel);
    activityChart.appendChild(column);
  }
}

function renderHistory(history: SessionRecord[]): void {
  historyBody.replaceChildren();

  for (const record of history) {
    const row = document.createElement("tr");

    const when = document.createElement("td");
    const completed = new Date(record.completedAt);
    when.textContent = Number.isNaN(completed.getTime())
      ? record.day
      : completed.toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
    when.title = Number.isNaN(completed.getTime())
      ? record.day
      : completed.toLocaleString();

    row.append(
      when,
      textCell(languageDisplayName(record.language)),
      textCell(Math.round(record.wpm).toLocaleString(), "numeric"),
      textCell(formatPercent(record.accuracy), "numeric"),
      textCell(record.errors.toLocaleString(), "numeric"),
      textCell(record.characters.toLocaleString(), "numeric"),
      textCell(formatCompactDuration(record.durationMs), "numeric"),
    );
    historyBody.appendChild(row);
  }
}

function textCell(text: string, className = ""): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.textContent = text;
  if (className) {
    cell.className = className;
  }
  return cell;
}

function parseDayKey(day: string): Date | null {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) {
    return null;
  }
  return new Date(year, month - 1, date);
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function formatCompactDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return "0s";
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    const seconds = totalSeconds % 60;
    return seconds === 0 ? `${totalMinutes}m` : `${totalMinutes}m ${seconds}s`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

refreshButton.addEventListener("click", requestStats);
emptyRefreshButton.addEventListener("click", requestStats);

window.addEventListener("message", (event: MessageEvent<HostToStatsMessage>) => {
  const message = event.data;
  if (message?.type === "stats") {
    renderStats(message.data);
  }
});

vscode.postMessage({ type: "ready" });
