import { languageDisplayName } from "../engine/languages";
import {
  TypingEngine,
  type CharStatus,
  type TypingSnapshot,
} from "../engine/typingEngine";
import type {
  ArenaToHostMessage,
  HostToArenaMessage,
  SessionResultPayload,
} from "../shared/protocol";
import hljs from "./highlight";
import "./base.css";
import "./styles.css";

interface VsCodeApi {
  postMessage(message: ArenaToHostMessage): void;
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

const loading = byId<HTMLDivElement>("loading");
const typingView = byId<HTMLElement>("typing-view");
const resultView = byId<HTMLElement>("result-view");
const codeEl = byId<HTMLElement>("code");
const arenaScroll = byId<HTMLDivElement>("arena-scroll");
const languageBadge = byId<HTMLSpanElement>("language-badge");
const metricWpm = byId<HTMLElement>("metric-wpm");
const metricAccuracy = byId<HTMLElement>("metric-accuracy");
const metricErrors = byId<HTMLElement>("metric-errors");
const metricTime = byId<HTMLElement>("metric-time");
const progressBar = byId<HTMLDivElement>("progress-bar");
const progressFill = byId<HTMLDivElement>("progress-fill");
const progressLabel = byId<HTMLSpanElement>("progress-label");
const pauseButton = byId<HTMLButtonElement>("pause-button");
const pauseLabel = byId<HTMLSpanElement>("pause-label");
const restartButton = byId<HTMLButtonElement>("restart-button");
const pauseOverlay = byId<HTMLDivElement>("pause-overlay");
const resumeButton = byId<HTMLButtonElement>("resume-button");
const restartOverlay = byId<HTMLDivElement>("restart-overlay");
const restartConfirmButton = byId<HTMLButtonElement>("restart-confirm-button");
const restartCancelButton = byId<HTMLButtonElement>("restart-cancel-button");
const autoSkipHint = byId<HTMLSpanElement>("auto-skip-hint");
const resultWpm = byId<HTMLSpanElement>("result-wpm");
const resultMessage = byId<HTMLParagraphElement>("result-message");
const resultAccuracy = byId<HTMLElement>("result-accuracy");
const resultErrors = byId<HTMLElement>("result-errors");
const resultTime = byId<HTMLElement>("result-time");
const resultChars = byId<HTMLElement>("result-chars");
const resultBackspaces = byId<HTMLElement>("result-backspaces");
const resultLanguage = byId<HTMLElement>("result-language");
const resultLanguageBadge = byId<HTMLSpanElement>("result-language-badge");
const saveButton = byId<HTMLButtonElement>("save-button");
const retryButton = byId<HTMLButtonElement>("retry-button");
const toastEl = byId<HTMLDivElement>("toast");

let engine: TypingEngine | null = null;
let sessionTarget = "";
let sessionLanguage: string | null = null;
let sessionAutoSkip = true;
let charSpans: HTMLSpanElement[] = [];
let targetChars: string[] = [];
let previousStatuses: CharStatus[] = [];
let previousTyped: Array<string | null> = [];
let lastCaretIndex = -1;
let ticker: number | null = null;
let toastTimer: number | null = null;
let completedSent = false;
let restartPromptOpen = false;

const caretEl = document.createElement("span");
caretEl.className = "caret";
caretEl.setAttribute("aria-hidden", "true");

function renderCode(code: string, language: string | null): void {
  caretEl.remove();
  charSpans = [];
  targetChars = Array.from(code);
  previousStatuses = [];
  previousTyped = [];
  lastCaretIndex = -1;
  codeEl.className = "hljs";

  let highlighted = false;
  if (language && language !== "text" && hljs.getLanguage(language)) {
    try {
      const result = hljs.highlight(code, {
        language,
        ignoreIllegals: true,
      });
      codeEl.innerHTML = result.value;
      wrapTextNodes(codeEl);
      highlighted = charSpans.length === targetChars.length;
    } catch {
      highlighted = false;
    }
  }

  if (!highlighted) {
    charSpans = [];
    codeEl.className = "hljs";
    codeEl.textContent = code;
    wrapTextNodes(codeEl);
  }

  // The caret is appended once and moved before the next target character.
  codeEl.appendChild(caretEl);
}

function wrapTextNodes(parent: Node): void {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const fragment = document.createDocumentFragment();
      for (const char of child.textContent ?? "") {
        const span = document.createElement("span");
        span.className = "ch pending";
        span.textContent = char;
        charSpans.push(span);
        fragment.appendChild(span);
      }
      parent.replaceChild(fragment, child);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      wrapTextNodes(child);
    }
  }
}

function moveCaret(index: number): void {
  const nextChar = charSpans[index];
  if (nextChar?.parentNode) {
    nextChar.parentNode.insertBefore(caretEl, nextChar);
  } else {
    codeEl.appendChild(caretEl);
  }
  caretEl.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function displayWrongChar(typed: string | null): string {
  if (typed === "\n") {
    return "⏎";
  }
  if (typed === "\t") {
    return "⇥";
  }
  if (typed === " ") {
    return "\u00a0";
  }
  return typed ?? "\u00a0";
}

function renderSnapshot(snapshot: TypingSnapshot, force = false): void {
  for (let index = 0; index < charSpans.length; index += 1) {
    const status = snapshot.statuses[index] ?? "pending";
    const typed = snapshot.typedChars[index] ?? null;

    if (
      !force &&
      previousStatuses[index] === status &&
      previousTyped[index] === typed
    ) {
      continue;
    }

    const span = charSpans[index]!;
    const display =
      status === "wrong"
        ? displayWrongChar(typed)
        : (targetChars[index] ?? "");
    if (span.textContent !== display) {
      span.textContent = display;
    }
    span.className = `ch ${status}`;
  }

  previousStatuses = snapshot.statuses.slice();
  previousTyped = snapshot.typedChars.slice();

  if (force || snapshot.cursor !== lastCaretIndex) {
    moveCaret(snapshot.cursor);
    lastCaretIndex = snapshot.cursor;
  }

  metricWpm.textContent = String(Math.round(snapshot.wpm));
  metricAccuracy.textContent = `${Math.round(snapshot.accuracy)}%`;
  metricErrors.textContent = String(snapshot.errorKeystrokes);
  metricTime.textContent = formatClock(snapshot.elapsedMs);
  const progress = Math.max(0, Math.min(100, snapshot.progress));
  progressFill.style.width = `${progress}%`;
  progressBar.setAttribute("aria-valuenow", String(Math.round(progress)));
  progressLabel.textContent = `${snapshot.cursor} / ${snapshot.length} chars`;
  pauseOverlay.hidden = !snapshot.paused;
  pauseLabel.textContent = snapshot.paused ? "Resume" : "Pause";
  autoSkipHint.hidden = !sessionAutoSkip;
}

function startSession(
  target: string,
  language: string | null,
  autoSkipIndent: boolean,
): void {
  sessionTarget = target;
  sessionLanguage = language;
  sessionAutoSkip = autoSkipIndent;
  completedSent = false;
  restartPromptOpen = false;
  restartOverlay.hidden = true;
  engine = new TypingEngine(target, { autoSkipIndent });

  loading.hidden = true;
  resultView.hidden = true;
  typingView.hidden = false;
  saveButton.textContent = "Save as file";
  languageBadge.textContent = languageDisplayName(language);
  resultLanguageBadge.textContent = languageDisplayName(language);
  arenaScroll.scrollTop = 0;

  renderCode(target, language);
  const snapshot = engine.getSnapshot(Date.now());
  renderSnapshot(snapshot, true);
  startTicker();

  window.focus();
  arenaScroll.focus({ preventScroll: true });
}

function typeKey(char: string): void {
  if (!engine || engine.paused || engine.finished) {
    return;
  }
  const now = Date.now();
  if (!engine.typeChar(char, now)) {
    return;
  }
  afterEngineAction(now);
}

function backspaceKey(): void {
  if (!engine || engine.paused || engine.finished) {
    return;
  }
  if (!engine.backspace()) {
    return;
  }
  afterEngineAction(Date.now());
}

function afterEngineAction(now: number): void {
  if (!engine) {
    return;
  }
  const snapshot = engine.getSnapshot(now);
  renderSnapshot(snapshot);
  if (snapshot.finished && !completedSent) {
    completeSession(snapshot);
  }
}

function togglePause(): void {
  if (!engine || engine.finished || restartPromptOpen) {
    return;
  }
  const now = Date.now();
  if (!engine.togglePause(now)) {
    return;
  }
  const snapshot = engine.getSnapshot(now);
  renderSnapshot(snapshot, true);
  if (snapshot.paused) {
    resumeButton.focus();
  } else {
    window.focus();
    arenaScroll.focus({ preventScroll: true });
  }
}

function openRestartPrompt(): void {
  if (!engine || !engine.started || engine.finished) {
    startSession(sessionTarget, sessionLanguage, sessionAutoSkip);
    return;
  }
  restartPromptOpen = true;
  restartOverlay.hidden = false;
  restartCancelButton.focus();
}

function closeRestartPrompt(): void {
  restartPromptOpen = false;
  restartOverlay.hidden = true;
  window.focus();
  arenaScroll.focus({ preventScroll: true });
}

function confirmRestart(): void {
  restartPromptOpen = false;
  restartOverlay.hidden = true;
  startSession(sessionTarget, sessionLanguage, sessionAutoSkip);
}

function startTicker(): void {
  stopTicker();
  ticker = window.setInterval(() => {
    if (!engine || typingView.hidden) {
      return;
    }
    const snapshot = engine.getSnapshot(Date.now());
    renderSnapshot(snapshot);
    if (snapshot.finished && !completedSent) {
      completeSession(snapshot);
    }
  }, 250);
}

function stopTicker(): void {
  if (ticker !== null) {
    window.clearInterval(ticker);
    ticker = null;
  }
}

function completeSession(snapshot: TypingSnapshot): void {
  completedSent = true;
  stopTicker();

  const payload: SessionResultPayload = {
    wpm: round(snapshot.wpm, 1),
    accuracy: round(Math.min(100, Math.max(0, snapshot.accuracy)), 1),
    errors: snapshot.errorKeystrokes,
    durationMs: Math.round(snapshot.elapsedMs),
    characters: snapshot.length,
    skippedChars: snapshot.skippedChars,
  };

  resultWpm.textContent = String(Math.round(snapshot.wpm));
  resultAccuracy.textContent = formatPercent(snapshot.accuracy);
  resultErrors.textContent = String(snapshot.errorKeystrokes);
  resultTime.textContent = formatDuration(snapshot.elapsedMs);
  resultChars.textContent = String(snapshot.length);
  resultBackspaces.textContent = String(snapshot.backspaces);
  resultLanguage.textContent = languageDisplayName(sessionLanguage);
  resultMessage.textContent = resultMessageFor(snapshot);

  typingView.hidden = true;
  resultView.hidden = false;
  resultView.scrollTop = 0;
  saveButton.focus({ preventScroll: true });

  vscode.postMessage({ type: "completed", result: payload });
}

function resultMessageFor(snapshot: TypingSnapshot): string {
  if (snapshot.errorKeystrokes === 0 && snapshot.accuracy >= 99.5) {
    return "Flawless run. That code is yours now.";
  }
  if (snapshot.accuracy >= 95) {
    return "Great recall. Keep the streak alive with one more snippet.";
  }
  if (snapshot.accuracy >= 85) {
    return "Solid run. Slow down where the red marks show up.";
  }
  return "Take your time. Read each line before typing the next one.";
}

function showBlockedPaste(): void {
  showToast(
    "Paste is disabled in the arena. Type the code yourself — that is the point.",
    "warning",
  );
}

function showToast(
  message: string,
  kind: "info" | "warning" | "error" | "success" = "info",
): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastEl.textContent = message;
  toastEl.className = `toast visible ${kind}`;
  toastTimer = window.setTimeout(() => {
    toastEl.className = "toast";
  }, 2800);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatPercent(value: number): string {
  const rounded = round(value, 1);
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours}:${String(minutes % 60).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDuration(ms: number): string {
  const totalSeconds = ms / 1000;
  if (totalSeconds < 10) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  if (totalSeconds < 60) {
    return `${Math.round(totalSeconds)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}m ${seconds}s`;
}

function isTypingScreenActive(): boolean {
  return engine !== null && !typingView.hidden && !restartPromptOpen;
}

window.addEventListener("keydown", (event) => {
  if (restartPromptOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeRestartPrompt();
    }
    return;
  }

  if (!isTypingScreenActive()) {
    return;
  }
  if (event.isComposing) {
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    togglePause();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
    event.preventDefault();
    showBlockedPaste();
    return;
  }

  const isAltGraph =
    typeof event.getModifierState === "function" &&
    event.getModifierState("AltGraph");
  if ((event.ctrlKey || event.metaKey || event.altKey) && !isAltGraph) {
    return;
  }

  if (event.key === "Tab") {
    event.preventDefault();
    typeKey("\t");
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    typeKey("\n");
    return;
  }

  if (event.key === "Backspace") {
    event.preventDefault();
    backspaceKey();
    return;
  }

  if (Array.from(event.key).length === 1) {
    event.preventDefault();
    typeKey(event.key);
  }
});

window.addEventListener("paste", (event) => {
  if (!isTypingScreenActive()) {
    return;
  }
  event.preventDefault();
  showBlockedPaste();
});

window.addEventListener("dragover", (event) => {
  if (isTypingScreenActive()) {
    event.preventDefault();
  }
});

window.addEventListener("drop", (event) => {
  if (!isTypingScreenActive()) {
    return;
  }
  event.preventDefault();
  showBlockedPaste();
});

pauseButton.addEventListener("click", togglePause);
resumeButton.addEventListener("click", togglePause);
restartButton.addEventListener("click", openRestartPrompt);
restartConfirmButton.addEventListener("click", confirmRestart);
restartCancelButton.addEventListener("click", closeRestartPrompt);

restartOverlay.addEventListener("click", (event) => {
  if (event.target === restartOverlay) {
    closeRestartPrompt();
  }
});

retryButton.addEventListener("click", () => {
  startSession(sessionTarget, sessionLanguage, sessionAutoSkip);
});

saveButton.addEventListener("click", () => {
  vscode.postMessage({ type: "requestSave" });
});

arenaScroll.addEventListener("click", () => {
  window.focus();
});

window.addEventListener("message", (event: MessageEvent<HostToArenaMessage>) => {
  const message = event.data;
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "init") {
    startSession(message.target, message.language, message.autoSkipIndent);
    return;
  }

  if (message.type === "saved") {
    showToast(`Saved to ${message.path}`, "success");
    return;
  }

  if (message.type === "saveFailed") {
    showToast(message.message, "error");
  }
});

vscode.postMessage({ type: "ready" });
