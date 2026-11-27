# Changelog

All notable changes to Retype are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Use the common highlight.js bundle plus a small set of extra grammars, reducing the arena script from ~1.05 MB to ~186 KB.

### Fixed

- An open stats dashboard now refreshes automatically after a session is recorded.
- Clipboard read failures show a friendly error message instead of throwing.
- Language hints such as `{ .python }` normalize correctly.
- VS Code language ids `javascriptreact`, `typescriptreact`, `shellscript`, and `objective-cpp` map to their highlight.js languages.

### Added

- `Retype: Export History` command that writes a versioned JSON backup of sessions and streaks.
- GitHub Actions workflow to build, test, package, and upload the VSIX artifact.
- Unit tests for language aliases, display names, file extensions, and history export snapshots.

### Changed

- Unused reference screenshots are excluded from the packaged VSIX to keep it small.

## [0.1.0] - 2026-11-27

### Added

- Initial public release.
- **Retype: Start from Clipboard** and **Retype: Start from Selection** commands, including an editor context-menu entry for selected text.
- Lenient typing arena with live WPM, accuracy, errors, time, and progress.
- Target-aware `Tab` indentation and optional automatic indentation skipping after `Enter`.
- Pause/resume with `Esc`, Backspace correction, and a custom restart confirmation.
- Paste and drag-and-drop blocking inside the arena.
- Clipboard preprocessing: markdown fence extraction, language detection, CRLF normalization, trailing-whitespace cleanup, and edge blank-line removal.
- Result screen with **Save as file** and **Try again**.
- Local session history, daily streaks, and a stats dashboard with a 14-day activity chart and recent sessions.
- Theme-aware, locally bundled highlight.js highlighting with a strict nonce-based Content Security Policy.
- `retype.autoSkipIndent` and `retype.maxChars` settings.
- Unit tests for the typing engine, preprocessing, statistics, and streaks.

### Security

- No account, server, telemetry, or network requests.
- History stays in VS Code `globalState`.
