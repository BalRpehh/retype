import { homedir } from "node:os";
import { basename } from "node:path";
import * as vscode from "vscode";
import { normalizeLanguage } from "../engine/languages";
import { countCodePoints, preprocessCode } from "../engine/preprocess";
import { showArena, type ArenaSession } from "./arenaPanel";
import { exportHistory, importHistory } from "./storage";
import { showStatsPanel } from "./statsPanel";

const CONTINUE = "Continue Anyway";

export function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("retype.startFromClipboard", () =>
      startFromClipboard(context),
    ),
    vscode.commands.registerCommand("retype.startFromSelection", () =>
      startFromSelection(context),
    ),
    vscode.commands.registerCommand("retype.showStats", () =>
      showStatsPanel(context),
    ),
    vscode.commands.registerCommand("retype.exportHistory", () =>
      exportHistoryToFile(context),
    ),
    vscode.commands.registerCommand("retype.importHistory", () =>
      importHistoryFromFile(context),
    ),
  );
}

async function startFromClipboard(
  context: vscode.ExtensionContext,
): Promise<void> {
  let raw: string;
  try {
    raw = await vscode.env.clipboard.readText();
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Retype could not read the clipboard: ${errorMessage(error)}`,
    );
    return;
  }

  if (!raw.trim()) {
    void vscode.window.showInformationMessage(
      "Retype: your clipboard is empty. Copy a code snippet first, then try again.",
    );
    return;
  }

  await startFromText(context, raw, null);
}

async function startFromSelection(
  context: vscode.ExtensionContext,
): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.selection.isEmpty) {
    void vscode.window.showInformationMessage(
      "Retype: select some code in an editor first.",
    );
    return;
  }

  const raw = editor.document.getText(editor.selection);
  const fallbackLanguage = normalizeLanguage(editor.document.languageId);
  await startFromText(context, raw, fallbackLanguage);
}

async function startFromText(
  context: vscode.ExtensionContext,
  raw: string,
  fallbackLanguage: string | null,
): Promise<void> {
  const processed = preprocessCode(raw);
  if (!processed.code.trim()) {
    void vscode.window.showWarningMessage(
      "Retype could not find any code in that text. Try copy-pasting a code snippet or a fenced markdown block.",
    );
    return;
  }

  const config = vscode.workspace.getConfiguration("retype");
  const maxChars = sanitizeMaxChars(config.get<number>("maxChars", 8000));
  const characterCount = countCodePoints(processed.code);

  if (characterCount > maxChars) {
    const choice = await vscode.window.showWarningMessage(
      `This snippet has ${characterCount.toLocaleString()} characters, above your ${maxChars.toLocaleString()} character warning limit. Long sessions can take a while.`,
      { modal: true },
      CONTINUE,
      "Cancel",
    );
    if (choice !== CONTINUE) {
      return;
    }
  }

  const session: ArenaSession = {
    target: processed.code,
    language: processed.language ?? fallbackLanguage,
    autoSkipIndent: config.get<boolean>("autoSkipIndent", true),
  };

  showArena(context, session);
}

async function exportHistoryToFile(
  context: vscode.ExtensionContext,
): Promise<void> {
  let payload: string;
  try {
    payload = exportHistory(context);
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Retype could not read your history: ${errorMessage(error)}`,
    );
    return;
  }

  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
    now.getDate(),
  )}`;
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri;
  const baseFolder = workspaceFolder ?? vscode.Uri.file(homedir());
  const defaultUri = vscode.Uri.joinPath(
    baseFolder,
    `retype-history-${stamp}.json`,
  );

  const target = await vscode.window.showSaveDialog({
    defaultUri,
    filters: {
      JSON: ["json"],
      "All Files": ["*"],
    },
    saveLabel: "Export history",
    title: "Export Retype history",
  });
  if (!target) {
    return;
  }

  try {
    await vscode.workspace.fs.writeFile(
      target,
      new TextEncoder().encode(payload),
    );
    void vscode.window.showInformationMessage(
      `Retype exported ${basename(target.fsPath)}`,
    );
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Retype could not export history: ${errorMessage(error)}`,
    );
  }
}

async function importHistoryFromFile(
  context: vscode.ExtensionContext,
): Promise<void> {
  const targets = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      JSON: ["json"],
      "All Files": ["*"],
    },
    openLabel: "Import history",
    title: "Import Retype history",
  });
  if (!targets || targets.length === 0) {
    return;
  }

  try {
    const bytes = await vscode.workspace.fs.readFile(targets[0]!);
    const text = new TextDecoder().decode(bytes);
    const result = await importHistory(context, text);

    if (!result) {
      void vscode.window.showErrorMessage(
        "Retype could not read that file. Choose a JSON exported by Retype: Export History.",
      );
      return;
    }

    void vscode.window.showInformationMessage(
      `Retype imported history. ${result.sessions} sessions kept${
        result.skipped > 0 ? `, ${result.skipped} duplicate or overflow records skipped` : ""
      }.`,
    );
    showStatsPanel(context);
  } catch (error) {
    void vscode.window.showErrorMessage(
      `Retype could not import history: ${errorMessage(error)}`,
    );
  }
}

function sanitizeMaxChars(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 8000;
  }
  return Math.max(100, Math.round(value));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
