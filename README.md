<div align="center">
  <img src="media/icon.png" width="96" height="96" alt="Retype icon">
  <h1>Retype</h1>
  <p><strong>Retype AI-generated code by hand.</strong><br>Build understanding, one keystroke at a time.</p>
  <p>
    <code>VS Code ^1.90</code> &nbsp;·&nbsp;
    <code>MIT</code> &nbsp;·&nbsp;
    <code>Local only</code>
  </p>
</div>

Retype turns a code snippet into a typing arena inside VS Code. Copy code from an AI chat, or select it in an editor, then type it yourself while Retype tracks speed, accuracy, errors, and your daily streak.

No account. No server. No telemetry.

Landing page: **https://retype-landing.vercel.app**

![Retype typing arena](media/arena-dark.png)

## Why

AI can write code faster than we can read it. Retype gives your hands and attention a moment to catch up: you retype the snippet character by character, see mistakes immediately, and finish with a clean copy of the code and an honest speed measurement.

It is deliberately lenient. Retype is a practice tool, not an exam.

## Features

- **Start from clipboard** — extracts the first complete markdown code fence, including its language.
- **Start from selection** — available in the editor context menu when text is selected; the document language is used as a fallback.
- **Lenient typing mode** — a wrong character is marked red but the cursor still advances. Backspace fixes mistakes.
- **Target-aware indent** — press `Tab` to skip the target line's leading whitespace, or let Retype auto-skip it after `Enter`.
- **Pause and resume** — press `Esc`; the timer stops while paused.
- **Live metrics** — WPM, accuracy, error count, elapsed time, and progress update while you type.
- **Result screen** — final WPM, accuracy, errors, time, character count, backspaces, and language, with **Save as file** and **Try again**.
- **Blocked paste and drop** — the arena refuses pasted or dragged text so the session stays honest.
- **Local history and streaks** — completed sessions are stored in VS Code `globalState`.
- **Stats dashboard** — current and longest streak, best and average speed, total time, a 14-day activity chart, and the latest 20 sessions.
- **Local backup and restore** — export your history and streak as a versioned JSON file, and import it again later. No cloud involved.
- **Theme-aware code** — locally bundled highlight.js, `--vscode-*` theme variables, the editor font, and a strict nonce-based CSP.
- **Offline by design** — no network requests, no CDN, no analytics.

![Retype stats dashboard](media/stats-dark.png)

## Quick start

### Install the packaged extension

```bash
code --install-extension retype-0.2.0.vsix
```

You can also open the Extensions view, choose **…** → **Install from VSIX…**, and select the file.

### Use it

1. Copy a code snippet from your AI chat or another source.
2. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run **Retype: Start from Clipboard**.
3. Or select code in an editor, right-click, and choose **Retype: Start from Selection**.
4. Type the snippet. Mistakes are marked but do not stop you.
5. Finish the last character to see your result. Use **Save as file** to save the clean target code, or **Try again** to repeat it.
6. Run **Retype: Show Stats** to review your history and streak, **Retype: Export History** to save a JSON backup, or **Retype: Import History** to restore one.

### Keyboard and behavior

| Input | Behavior |
| --- | --- |
| Any character | Typed into the arena. A wrong character is marked red and the cursor advances. |
| `Backspace` | Moves back one character and clears its status. |
| `Enter` | Types a newline. With auto-skip enabled, the next line's leading indentation is skipped. |
| `Tab` | Skips the current run of spaces/tabs in the target. If the target expects a visible character, it is recorded as an error. |
| `Esc` | Pauses or resumes the session. |
| `Ctrl/Cmd+V` | Blocked in the arena. |
| Drag and drop | Blocked in the arena. |

The session ends automatically when the cursor reaches the end of the target. There is no strict mode, leaderboard, or multiplayer.

## How snippets are prepared

Retype cleans text before a session starts:

- Removes a UTF-8 BOM and normalizes Windows/old-Mac line endings to `\n`.
- Finds the **first complete** fenced code block (```` ``` ```` or `~~~`) and uses its content. Prose outside the fence is ignored.
- Reads the first token of the fence info string as the language, and dedents indented fences.
- Trims trailing whitespace from every line, removes blank lines at both ends, and drops the final newline.
- If there is no fence, the whole input is treated as plain text. A selection uses the editor's `languageId` as the language fallback; clipboard text without a fence stays plain text.

Empty input shows a friendly message. Input longer than `retype.maxChars` shows a modal warning with **Continue Anyway** and **Cancel**.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `retype.autoSkipIndent` | `true` | Automatically skip the target line's leading indentation after pressing `Enter`. |
| `retype.maxChars` | `8000` | Warn before starting when the cleaned code is longer than this many characters. Minimum `100`, maximum `200000`. |

Both settings are window-scoped.

## How metrics are calculated

- **WPM** = `(correct characters / 5) / minutes elapsed`. Only characters that are currently correct count. Auto-skipped indentation counts as correct characters.
- **Accuracy** = `correct character keystrokes / all character keystrokes × 100`. Erased characters remain in the denominator, so fixing a mistake does not erase it from your accuracy. `Backspace` itself is tracked separately and is not a character keystroke.
- **Errors** counts character-producing keystrokes that did not match the target. Auto-skipped indentation and `Tab`-skipped indentation do not add extra keystrokes.
- **Time** starts on the first keystroke, stops at completion, and excludes paused time.

## Local history and stats

Completed sessions are saved in VS Code's extension `globalState`:

- Up to **500** sessions are kept, newest first.
- The stats dashboard shows the latest **20** sessions.
- The activity chart covers the **last 14 calendar days**.
- Streaks use the local calendar day of completion. A streak stays active if your last session was today or yesterday.
- **Save as file** writes the clean target code, not the possibly incorrect buffer you typed.
- **Retype: Export History** writes a versioned JSON backup. **Retype: Import History** merges it back, skipping duplicate ids and recomputing the streak from the merged sessions.

There is no login, cloud sync, backend, or telemetry. Uninstalling the extension removes its local state with the extension host's storage.

## Privacy

Retype runs entirely inside VS Code. It does not make network requests:

- Syntax highlighting is bundled locally with highlight.js; no CDN is used.
- Webviews use a strict Content Security Policy with a per-load nonce.
- No analytics, crash reporting, or remote logging.
- No account, server, leaderboard, or AI-tool integration.

## Development

Requirements: Node.js 20+ and VS Code 1.90+.

```bash
npm install
npm run build   # typecheck + bundle extension and webviews
npm test        # Vitest unit tests
npm run watch   # rebuild on change
```

Press `F5` in VS Code to launch an Extension Development Host using the included launch configuration. The extension is bundled with esbuild; the typing engine is pure TypeScript with no VS Code or DOM dependencies.

### Project layout

```text
src/
  engine/       Pure typing engine, preprocessing, language aliases, stats helpers
  extension/    VS Code commands, panels, storage, CSP/HTML
  shared/       Extension ↔ webview message contracts
  webview/      Arena and stats clients, theme-aware CSS
test/           Vitest unit tests
landing/        Optional static marketing page (not packaged)
media/          Icon and screenshots
```

### Package a VSIX

```bash
npm run package
```

This runs the build and then `vsce package --allow-missing-repository`, producing `retype-0.2.0.vsix`. Update `publisher` in `package.json` and create a Marketplace publisher before publishing publicly.

## Demo GIF placeholder

A short recorded walkthrough is planned. A placeholder frame is already at `media/demo.gif`; replace it with a real recording, then embed it at the top of this README.

The `media/` folder also contains reference captures: `arena-dark.png`, `result-dark.png`, and `stats-dark.png`, plus the extension icon.

## Design notes and limitations

- Lenient mode is intentional. There is no strict typing mode.
- Only the first complete markdown fence is used; surrounding prose is ignored.
- The target never keeps a trailing newline or blank lines at its edges.
- Syntax highlighting uses the common highlight.js bundle plus a small set of extra grammars. Languages outside that set fall back to plain text.
- History is local to the current VS Code profile/workspace storage and capped at 500 sessions. Use **Retype: Export History** / **Retype: Import History** for manual JSON backup and restore.
- The publisher id is `BalRpehh`; a Marketplace publisher with that id is required before publishing.
- All UI copy is in English.

## License

MIT © 2026 Retype contributors. See the `LICENSE` file.

Retype is not affiliated with OpenAI, Anthropic, GitHub, Microsoft, or any AI vendor.
