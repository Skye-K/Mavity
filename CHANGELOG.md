# Changelog

All notable changes to **Mavity** are documented in this file.

## [1.6.0] - 2026-12-25
### Added
- **Production Logging & Diagnostics (`core`, `control-center`)**: Added rotating, redacted production logging (`src/core/logger.js`) with 1-click diagnostic export and a redesigned Diagnostics & Logs card in Control Center featuring live status and inline log preview.
- **Interactive Embedded Browser Zoom (`browser-zoom`)**: Added pointer-anchored `Ctrl+Wheel` and `Ctrl+0`/`+`/`-` viewport zooming inside Antigravity's embedded browser.

### Fixed
- **Wallpaper Layer Cutout (`theme-studio`)**: Cut out the embedded browser `WebContentsView` region from the wallpaper layer so wallpapers no longer obscure embedded browser panes.
- **Floating Pill Dock (`core`, `ui`)**: Unified bottom-right floating pills (`browser-zoom`, `project-files`, `theme-studio`) into a flex dock to prevent overlap across locales.
- **Control Center Quick Actions (`control-center`)**: Stopped click propagation on quick actions so newly opened panels stay open.

## [1.5.0] - 2026-12-24
### Added
- **Desktop Dynamic Island (`scripts/desktop-island.ps1`)**: Frameless Windows WPF top-center overlay on the primary monitor with WWDC 2023 visual & 60fps spring-damping parity, seamless foreground/background hand-off choreography, Win32 occlusion anti-double-island detection, click-outside collapse, and 1-click jump directly into the clicked task conversation.
- **WWDC 2023 In-App Dynamic Island Refinements**: Ultra-compact idle pill, strict concentric corners, 3-bar live equalizer waveform & semantic icons, exact-height spring expansion, Smart Auto / Chat / Window centering modes, persisted task timers, and historical quota-error filtering.
- **Dynamic Wallpapers & Color Mode Switch (`theme-studio`)**: Hardware-decoded MP4/WebM video wallpapers via local HTTP Range streaming (with auto-pause on minimize), animated GIF support, built-in live presets (`Live Aurora`, `Live Matcha`, `Starlight Blue`, `Peach Xuan`), 2 new themes (`Obsidian Cobalt`, `Lavender Cream`), Auto/Light/Dark mode switch, and high-contrast dark-theme readability fixes.
- **Quick Capture Target Routing (`quick-capture`)**: Bind & strictly verify a dedicated target conversation (with reload-safe delivery and custom theme-adaptive dropdown popover) so quick reminders never pollute active working chats.
- **Calendar Sync Auto-Connect & LAN-Return Watchdog**: Auto-connects on Mavity startup, detects iPhone returning to home Wi-Fi (ARP) & PC sleep/wake to flush pending syncs, and refreshes dynamic LAN IPs.
- **Auto-Attach Reliability & Licensing**: 5s in-page reload health check (`scripts/launch.js`), real Volta Node binary resolution (`scripts/install-autostart.ps1`), custom non-commercial `LICENSE`, and source copyright headers.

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
