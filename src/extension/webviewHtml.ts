import { randomBytes } from "node:crypto";
import * as vscode from "vscode";

function nonce(): string {
  return randomBytes(16).toString("base64");
}

function assetUri(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  ...segments: string[]
): vscode.Uri {
  return webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "dist", "webview", ...segments),
  );
}

function contentSecurityPolicy(webview: vscode.Webview, scriptNonce: string): string {
  return [
    "default-src 'none'",
    `style-src ${webview.cspSource}`,
    `img-src ${webview.cspSource} data:`,
    `font-src ${webview.cspSource}`,
    `script-src 'nonce-${scriptNonce}'`,
  ].join("; ");
}

function brandMarkup(): string {
  return `
    <span class="brand-mark" aria-hidden="true">
      <span class="brand-mark-letter">R</span>
    </span>
    <span class="brand-text"><span class="brand-name">Retype</span></span>
  `;
}

export function getArenaHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
): string {
  const scriptNonce = nonce();
  const styleUri = assetUri(webview, extensionUri, "main.css");
  const scriptUri = assetUri(webview, extensionUri, "main.js");
  const csp = contentSecurityPolicy(webview, scriptNonce);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="referrer" content="no-referrer">
  <title>Retype Arena</title>
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div class="app-shell">
    <div id="loading" class="loading-state">
      <span class="brand-mark brand-mark-large" aria-hidden="true"><span class="brand-mark-letter">R</span></span>
      <p>Preparing your typing arena…</p>
    </div>

    <section id="typing-view" class="typing-view" hidden>
      <header class="topbar">
        <div class="brand">${brandMarkup()}</div>
        <dl class="live-metrics" aria-label="Live typing metrics">
          <div class="metric"><dt>WPM</dt><dd id="metric-wpm">0</dd></div>
          <div class="metric"><dt>Accuracy</dt><dd id="metric-accuracy">100%</dd></div>
          <div class="metric"><dt>Errors</dt><dd id="metric-errors">0</dd></div>
          <div class="metric"><dt>Time</dt><dd id="metric-time">0:00</dd></div>
        </dl>
        <div class="topbar-actions">
          <button id="pause-button" class="ghost-button" type="button">
            <span id="pause-label">Pause</span>
            <kbd>Esc</kbd>
          </button>
          <button id="restart-button" class="ghost-button" type="button">Restart</button>
        </div>
      </header>

      <div class="progress-row">
        <span id="language-badge" class="language-badge">Plain text</span>
        <span id="progress-label" class="progress-count">0 / 0 chars</span>
      </div>
      <div id="progress-bar" class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Typing progress">
        <div id="progress-fill" class="progress-fill"></div>
      </div>

      <main class="arena-shell">
        <div class="arena-toolbar">
          <span class="arena-hint">Type the code exactly as shown. Mistakes advance the cursor; Backspace fixes them.</span>
          <span class="blocked-badge"><span class="blocked-dot" aria-hidden="true"></span> Paste blocked</span>
        </div>

        <div id="arena-scroll" class="arena-scroll" tabindex="0">
          <pre class="code-block"><code id="code" class="hljs" spellcheck="false"></code></pre>

          <div id="pause-overlay" class="pause-overlay" hidden>
            <div class="pause-card" role="dialog" aria-modal="true" aria-labelledby="pause-title">
              <p class="eyebrow">Session paused</p>
              <h2 id="pause-title">Take a breath.</h2>
              <p class="pause-copy">The timer is stopped. Press <kbd>Esc</kbd> to get back into it.</p>
              <button id="resume-button" class="primary-button" type="button">Resume</button>
            </div>
          </div>

          <div id="restart-overlay" class="pause-overlay restart-overlay" hidden>
            <div class="pause-card" role="dialog" aria-modal="true" aria-labelledby="restart-title">
              <p class="eyebrow">Restart session</p>
              <h2 id="restart-title">Start this snippet over?</h2>
              <p class="pause-copy">Your current progress will be lost. The target code stays the same.</p>
              <div class="dialog-actions">
                <button id="restart-confirm-button" class="primary-button" type="button">Restart</button>
                <button id="restart-cancel-button" class="secondary-button" type="button">Keep typing</button>
              </div>
            </div>
          </div>
        </div>

        <footer class="arena-footer">
          <span><kbd>Tab</kbd> indent</span>
          <span><kbd>Enter</kbd> new line</span>
          <span><kbd>Backspace</kbd> fix</span>
          <span class="footer-spacer"></span>
          <span id="auto-skip-hint" class="auto-skip-hint">Auto-skip indent on</span>
        </footer>
      </main>
    </section>

    <section id="result-view" class="result-view" hidden>
      <header class="topbar result-topbar">
        <div class="brand">${brandMarkup()}</div>
        <span class="language-badge" id="result-language-badge">Session complete</span>
      </header>

      <main class="result-shell">
        <p class="eyebrow">Session complete</p>
        <div class="result-hero">
          <span id="result-wpm" class="result-wpm">0</span>
          <span class="result-unit">WPM</span>
        </div>
        <p id="result-message" class="result-message"></p>

        <dl class="result-grid">
          <div class="result-card"><dt>Accuracy</dt><dd id="result-accuracy">–</dd></div>
          <div class="result-card"><dt>Errors</dt><dd id="result-errors">–</dd></div>
          <div class="result-card"><dt>Time</dt><dd id="result-time">–</dd></div>
          <div class="result-card"><dt>Characters</dt><dd id="result-chars">–</dd></div>
          <div class="result-card"><dt>Backspaces</dt><dd id="result-backspaces">–</dd></div>
          <div class="result-card"><dt>Language</dt><dd id="result-language">–</dd></div>
        </dl>

        <div class="result-actions">
          <button id="save-button" class="primary-button" type="button">Save as file</button>
          <button id="retry-button" class="secondary-button" type="button">Try again</button>
        </div>
        <p class="result-note">Progress is stored locally by VS Code. No account, no server, no telemetry.</p>
      </main>
    </section>

    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  </div>
  <script nonce="${scriptNonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

export function getStatsHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
): string {
  const scriptNonce = nonce();
  const styleUri = assetUri(webview, extensionUri, "stats.css");
  const scriptUri = assetUri(webview, extensionUri, "stats.js");
  const csp = contentSecurityPolicy(webview, scriptNonce);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="referrer" content="no-referrer">
  <title>Retype Stats</title>
  <link rel="stylesheet" href="${styleUri}">
</head>
<body>
  <div class="app-shell">
    <section class="stats-view">
      <header class="stats-topbar">
        <div class="brand">${brandMarkup()}</div>
        <div class="stats-topbar-actions">
          <span class="local-badge"><span class="local-dot" aria-hidden="true"></span> Local only</span>
          <button id="refresh-button" class="ghost-button" type="button">Refresh</button>
        </div>
      </header>

      <main class="stats-shell">
        <div id="stats-loading" class="stats-loading">
          <span class="brand-mark brand-mark-large" aria-hidden="true"><span class="brand-mark-letter">R</span></span>
          <p>Reading your local stats…</p>
        </div>

        <div id="stats-empty" class="empty-state" hidden>
          <p class="eyebrow">No sessions yet</p>
          <h1>Your first line starts here.</h1>
          <p class="empty-copy">
            Copy a snippet from your AI chat, run <strong>Retype: Start from Clipboard</strong>,
            and finish typing it. Your history, accuracy, and daily streak will show up here.
          </p>
          <div class="empty-actions">
            <button id="empty-refresh-button" class="secondary-button" type="button">Refresh</button>
          </div>
          <div class="empty-preview" aria-hidden="true">
            <div class="empty-preview-line"><span></span><span></span><span></span></div>
            <div class="empty-preview-line"><span></span><span></span></div>
            <div class="empty-preview-line short"><span></span></div>
          </div>
        </div>

        <div id="stats-dashboard" hidden>
          <section class="stats-intro">
            <p class="eyebrow">Retype stats</p>
            <h1>Progress, not vibes.</h1>
            <p class="stats-subtitle">Every completed session, kept only on this machine.</p>
          </section>

          <dl class="summary-grid">
            <div class="summary-card summary-featured">
              <dt>Current streak</dt>
              <dd><span id="stat-streak">0</span><span class="summary-suffix" id="stat-streak-suffix">days</span></dd>
              <p id="stat-streak-note" class="summary-note"></p>
            </div>
            <div class="summary-card">
              <dt>Longest streak</dt>
              <dd><span id="stat-longest">0</span><span class="summary-suffix" id="stat-longest-suffix">days</span></dd>
              <p id="stat-longest-note" class="summary-note"></p>
            </div>
            <div class="summary-card">
              <dt>Best WPM</dt>
              <dd id="stat-best">0</dd>
              <p id="stat-best-note" class="summary-note"></p>
            </div>
            <div class="summary-card">
              <dt>Average accuracy</dt>
              <dd id="stat-accuracy">0%</dd>
              <p id="stat-accuracy-note" class="summary-note"></p>
            </div>
            <div class="summary-card">
              <dt>Sessions</dt>
              <dd id="stat-sessions">0</dd>
              <p id="stat-sessions-note" class="summary-note"></p>
            </div>
            <div class="summary-card">
              <dt>Time in the arena</dt>
              <dd id="stat-time">0m</dd>
              <p id="stat-time-note" class="summary-note"></p>
            </div>
          </dl>

          <section class="stats-panel activity-panel">
            <header class="panel-header">
              <div>
                <h2>Last 14 days</h2>
                <p>Daily sessions and the best speed of each day.</p>
              </div>
              <span id="activity-summary" class="panel-meta"></span>
            </header>
            <div id="activity-chart" class="activity-chart" role="img" aria-label="Sessions in the last 14 days"></div>
          </section>

          <section class="stats-panel">
            <header class="panel-header">
              <div>
                <h2>Recent sessions</h2>
                <p>Your latest 20 completed runs.</p>
              </div>
              <span class="panel-meta">Newest first</span>
            </header>
            <div class="table-wrap">
              <table class="history-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Language</th>
                    <th scope="col" class="numeric">WPM</th>
                    <th scope="col" class="numeric">Accuracy</th>
                    <th scope="col" class="numeric">Errors</th>
                    <th scope="col" class="numeric">Chars</th>
                    <th scope="col" class="numeric">Time</th>
                  </tr>
                </thead>
                <tbody id="history-body"></tbody>
              </table>
            </div>
          </section>
        </div>
      </main>

      <footer class="stats-footer">
        <span>Stored in VS Code globalState</span>
        <span class="footer-dot" aria-hidden="true">·</span>
        <span>No account</span>
        <span class="footer-dot" aria-hidden="true">·</span>
        <span>No server</span>
        <span class="footer-dot" aria-hidden="true">·</span>
        <span>No telemetry</span>
      </footer>
    </section>
  </div>
  <script nonce="${scriptNonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
