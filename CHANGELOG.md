# Changelog

All notable changes to **Mavity** are documented in this file.

## [1.4.0] - 2026-12-23
### Added
- **Zero-Flag Automatic CDP Discovery (`DevToolsActivePort`)**: Mavity now reads Antigravity's live `DevToolsActivePort` automatically across Windows, macOS, and Linux — survives account-switch restarts and works even when launching Antigravity normally without `--remote-debugging-port=9222`.
- **`browser-zoom` Unit**: Responsive auto-fit zoom for Antigravity's embedded browser panes, dynamically synced with sidebar/window resize (`defaultZoom: "auto"`).
- **Dynamic Island Quota/Error Blocker Detection**: Automatically detects `Baseline model quota reached` and error interruptions, stops running timers immediately, and displays a brief blocked alert instead of false-running.
- **Single-Source Versioning**: Runtime version (`window.__MAVITY__.version`) now reads dynamically from `package.json`.

## [1.3.0] - 2026-12-23
### Added
- **`dynamic-island` Unit**: Apple-style Split Live Activities island at top-center with spring Bezier animations, detached satellite bubble for multi-task rotation, theme-tinted surface + amber waiting glow, and IDE task bridge (`scripts/ide-task-reporter.js`).
- **`quick-capture` Unit (`Alt+N`)**: Instant capture modal that sends raw reminders into Antigravity chat for AI normalization (or direct Markdown append).
- **`privacy-blur` Unit (`Alt+P`)**: One-click blur mode for screen sharing, meetings, and open-source demo recordings.
- **`usage-dashboard` Titlebar Pill**: Compact real-time efficiency indicator in the top toolbar.

## [1.2.0] - 2026-12-23
### Added
- **`reading-enhancer` Unit**: Adjustable chat width, custom fonts/sizes, long code folding, and compact tool logs.
- **`calendar-sync` Unit**: Structured Markdown todo watcher, `.ics` LAN feed, and zero-dependency iCloud CalDAV one-way push.
- **`project-files` Unit**: Quick floating explorer for the active conversation's workspace with native Antigravity file opening.
- **`command-palette` Unit (`Ctrl+K`)**: Global keyboard fuzzy search for conversations, project files, themes, and units.
- **`usage-dashboard` Unit**: 12-week GitHub-style activity heatmap, 7-day trend, and PNG card export.
- **Third-Party Plugin Theme Sync**: Propagates active Mavity themes to `plugin://` iframes.
- **Seamless Launchers & Unit Template**: `start-mavity.*`, `install-mavity.bat`, `src/units/_template/`, and `CONTRIBUTING.md`.

## [1.1.0] - 2026-12-23
### Added
- **`theme-studio` Unit**: 6 curated palettes, gradient & local/URL/AI-generated wallpapers, plus CLI wallpaper helper.
- **`chat-outline` Unit**: Collapsible conversation navigator and per-chat bookmarks.
- **`chat-exporter` Unit**: Clean Markdown export and offline 2x Canvas PNG share cards.
- **`control-center` Unit**: Unified theme-adaptive settings hub.
- **Auto i18n (`en`/`zh`) & Unified SVG Icon System**.

## [1.0.0] - 2026-12-23
### Added
- Initial **Mavity** Core + Units CDP injection runtime and `sidebar-tree` collapsible folder organization.
