import * as vscode from "vscode";
import type { HostToStatsMessage, StatsToHostMessage } from "../shared/protocol";
import { getStats } from "./storage";
import { getStatsHtml } from "./webviewHtml";

let currentPanel: vscode.WebviewPanel | undefined;

/** Refresh an open stats panel after a new session has been recorded. */
export function refreshStatsPanel(context: vscode.ExtensionContext): void {
  if (currentPanel) {
    void sendStats(context, currentPanel);
  }
}

export function showStatsPanel(context: vscode.ExtensionContext): void {
  if (currentPanel) {
    currentPanel.reveal();
    void sendStats(context, currentPanel);
    return;
  }

  const distUri = vscode.Uri.joinPath(context.extensionUri, "dist", "webview");
  const panel = vscode.window.createWebviewPanel(
    "retype.stats",
    "Retype: Stats",
    vscode.ViewColumn.Active,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [distUri],
    },
  );

  currentPanel = panel;
  panel.webview.html = getStatsHtml(panel.webview, context.extensionUri);

  const messageSubscription = panel.webview.onDidReceiveMessage(
    (raw: unknown) => {
      if (!raw || typeof raw !== "object") {
        return;
      }
      const message = raw as Partial<StatsToHostMessage>;
      if (message.type === "ready" || message.type === "refresh") {
        void sendStats(context, panel);
      }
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

async function sendStats(
  context: vscode.ExtensionContext,
  panel: vscode.WebviewPanel,
): Promise<void> {
  const message: HostToStatsMessage = {
    type: "stats",
    data: getStats(context),
  };
  try {
    await panel.webview.postMessage(message);
  } catch (error) {
    console.error("[Retype] Could not refresh the stats panel.", error);
  }
}
