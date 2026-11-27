import type { StatsViewModel } from "../engine/stats";

export interface SessionResultPayload {
  wpm: number;
  accuracy: number;
  errors: number;
  durationMs: number;
  characters: number;
  skippedChars: number;
}

export interface ArenaInitMessage {
  type: "init";
  target: string;
  language: string | null;
  autoSkipIndent: boolean;
}

export type HostToArenaMessage =
  | ArenaInitMessage
  | { type: "saved"; path: string }
  | { type: "saveFailed"; message: string };

export type ArenaToHostMessage =
  | { type: "ready" }
  | { type: "completed"; result: SessionResultPayload }
  | { type: "requestSave" }
  | { type: "toast"; message: string };

export type HostToStatsMessage = {
  type: "stats";
  data: StatsViewModel;
};

export type StatsToHostMessage = { type: "ready" } | { type: "refresh" };
