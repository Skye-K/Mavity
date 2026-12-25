# Changelog

All notable changes to **Mavity** are documented in this file.

## [1.7.0] - 2026-12-25
### Added
- **Sponsor & Supporters Wall (`sponsor`, `local-bridge`)**: Added a theme-adaptive sponsor modal (`--mavity-surface-solid` solid theme surface over wallpapers) with Ko-fi link, bundled offline WeChat QR code (`/api/assets/wechat-sponsor-qr.jpg`) with zoom lightbox, cloud supporters JSON sync (`Skye-K/sponsors-data` via jsDelivr + GitHub raw fallback), amount/time/sort filters, and 8-item pagination. Enabled by default in `config.json` and overridable via git-ignored `config.local.json`.
- **Standalone Reusable Component (`packages/sponsor-modal`)**: Extracted `SponsorModal` as a zero-dependency standalone component with `demo.html` and full documentation for reuse across external web/Electron/extension projects.
- **Quick Capture Silent Background Delivery (`quick-capture`)**: Added a default-on **Silent (stay here)** mode that delivers reminders to the bound target conversation and immediately returns you to your active working chat while the target conversation runs in the background.
- **Official Single-Page Website & GitHub Showcase (`docs/`, `.github/FUNDING.yml`, `README.md`)**: Added the GitHub Pages showcase site in `docs/` with feature screenshots, enabled GitHub Sponsor (`ko_fi: skyekai`), added `funding`/`homepage`/`repository` metadata to `package.json`, and refreshed `README.md`.

### Fixed
- **Desktop Dynamic Island Screenshot Suppression (`scripts/desktop-island.ps1`)**: Automatically detects standalone screenshot tools (Snipaste, Windows Snipping Tool, PixPin, ShareX, etc.) and fullscreen topmost screenshot overlays from WeChat, QQ, TIM, WXWork, DingTalk, and Feishu so the Desktop Island never pops up over screenshots taken inside Antigravity.
- **Quick Capture Send Reliability (`quick-capture`)**: Fixed clicking the exact `[data-testid="send-button"]` instead of broad `aria-label*="Send"` (which could trigger third-party status bar pills) and automatically exits plugin overlay views (`Back to Chat`) before composing.
- **CDP Target Selection (`core/cdp-client`)**: Prioritizes the genuine Antigravity desktop host window over local preview tabs that happen to contain "Antigravity" in their title.
- **Reconnect Log Deduplication & Session-Scoped Diagnostics (`scripts/launch.js`, `control-center`)**: Silenced repetitive idle `ECONNREFUSED` / sleep-timeout reconnect logs and scoped Control Center health status to the current active session.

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
