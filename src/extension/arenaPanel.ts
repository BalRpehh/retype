import { homedir } from "node:os";
import { basename } from "node:path";
import * as vscode from "vscode";
import {
  extensionForLanguage,
  languageDisplayName,
} from "../engine/languages";
import type { ArenaToHostMessage } from "../shared/protocol";
import { refreshStatsPanel } from "./statsPanel";
import { recordSession } from "./storage";
import { getArenaHtml } from "./webviewHtml";

export interface ArenaSession {
  target: string;
  language: string | null;
  autoSkipIndent: boolean;
}

let currentPanel: vscode.WebviewPanel | undefined;

export function showArena(
  context: vscode.ExtensionContext,
  session: ArenaSession,
): void {
  currentPanel?.dispose();

  const distUri = vscode.Uri.joinPath(context.extensionUri, "dist", "webview");
  const panel = vscode.window.createWebviewPanel(
    "retype.arena",
    "Retype: Typing Arena",
    vscode.ViewColumn.Active,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [distUri],
    },
  );
  currentPanel = panel;
  panel.webview.html = getArenaHtml(panel.webview, context.extensionUri);

  const messageSubscription = panel.webview.onDidReceiveMessage(
    (raw: unknown) => {
      void handleMessage(raw, session, panel, context);
    },
  );

  panel.onDidDispose(
    () => {
      messageSubscription.dispose();
      if (currentPanel === panel) {
        currentPanel = undefined;
      }
    },
    null,
    context.subscriptions,
  );

  context.subscriptions.push(panel);
}

async function handleMessage(
  raw: unknown,
  session: ArenaSession,
  panel: vscode.WebviewPanel,
  context: vscode.ExtensionContext,
): Promise<void> {
  if (!raw || typeof raw !== "object") {
    return;
  }
  const message = raw as Partial<ArenaToHostMessage>;

  if (message.type === "ready") {
    await panel.webview.postMessage({
      type: "init",
      target: session.target,
      language: session.language,
      autoSkipIndent: session.autoSkipIndent,
    });
    return;
  }

  if (message.type === "completed") {
    const result = "result" in message ? message.result : undefined;
    if (!result) {
      return;
    }
    try {
      await recordSession(context, result, session.language);
      refreshStatsPanel(context);
    } catch (error) {
      console.error("[Retype] Could not save the session history.", error);
    }
    return;
  }

  if (message.type === "requestSave") {
    await saveTargetAsFile(panel, session);
  }
}

async function saveTargetAsFile(
  panel: vscode.WebviewPanel,
  session: ArenaSession,
): Promise<void> {
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
    now.getDate(),
  )}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const extension = extensionForLanguage(session.language);
  const fileName = `retype-${stamp}.${extension}`;
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri;
  const baseFolder = workspaceFolder ?? vscode.Uri.file(homedir());
  const defaultUri = vscode.Uri.joinPath(baseFolder, fileName);

  try {
    const targetUri = await vscode.window.showSaveDialog({
      defaultUri,
      saveLabel: "Save code",
      filters: {
        [languageDisplayName(session.language)]: [extension],
        "All Files": ["*"],
      },
      title: "Save retyped code",
    });

    if (!targetUri) {
      return;
    }

    const content = session.target.endsWith("\n")
      ? session.target
      : `${session.target}\n`;
    await vscode.workspace.fs.writeFile(
      targetUri,
      new TextEncoder().encode(content),
    );

    await panel.webview.postMessage({
      type: "saved",
      path: targetUri.fsPath,
    });

    const open = await vscode.window.showInformationMessage(
      `Saved ${basename(targetUri.fsPath)}`,
      "Open file",
    );
    if (open === "Open file") {
      await vscode.window.showTextDocument(targetUri);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    void panel.webview.postMessage({
      type: "saveFailed",
      message: `Could not save the file: ${message}`,
    });
    await vscode.window.showErrorMessage(
      `Retype could not save the file: ${message}`,
    );
  }
}
