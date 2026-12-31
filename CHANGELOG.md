# Changelog

All notable changes to **Mavity** are documented in this file.

## [1.9.0] - 2026-12-31
### Added
- **Wallpaper Screensaver Mode (`theme-studio`)**: 4-way edge glide-out screensaver when idle (configurable `Off / 1m / 3m / 5m / 10m`) or triggered instantly via `Alt + Shift + W`. Slides the entire sidebar, top bar, right panels, bottom composer, and Mavity dock cleanly off-edge while smoothly fading out the center conversation and clearing frosted glass to showcase the pure HD wallpaper; wakes smoothly on mouse move or keypress with zero jolt.
- **Silent 24h Favorite Wallpaper Auto-Save (`theme-studio`, `local-bridge`)**: Automatically and silently archives any custom wallpaper (image, GIF, video, or URL) used for ≥ 24 hours to the local vault (`data/wallpapers/`, SHA-256 deduplicated, up to 30 favorites) with 1-click switching, focal point memory, and hover delete.
- **Smart Wallpaper Brightness Detection & Focal Point (`theme-studio`)**: Samples uploaded wallpaper luminance automatically so dark photos in Light mode auto-engage high-contrast dark frosted glass; adds `Top / Center / Bottom` focal point framing and a seamless full-window frosted glass veil with zero top/bottom seams.

### Improved
- **Desktop Dynamic Island First-Click Fluidity (`scripts/desktop-island.ps1`)**: Pre-warms task cards while collapsed, freezes WPF brushes and vector geometries, removes synchronous Win32 polling on click frames (eliminating first-click stutter after long idle), and fixes dark-mode card background contrast.
- **Sidebar Pinned Project Pills & Custom Hover Card (`sidebar-tree`)**: Replaced `+450px` virtualizer-shifting Pinned folders with zero-displacement CSS project pills (`::after`) and a custom theme-adaptive project hover card positioned cleanly above the hovered row (zero overlap with Antigravity's native hover card).

### Fixed
- **Sidebar Virtual Scroll & Pill Visibility (`sidebar-tree`)**: Eliminated scroll bounce and missing conversations in the Pinned list, kept project pills visible when scrolled to the very top, and faded pills cleanly on row hover.
- **Dynamic Island Layout, Subagents & Anti-Double-Island (`dynamic-island`, `scripts/desktop-island.ps1`)**: Enforced Win32 foreground precedence over stale `windowHidden` (preventing double islands on login/account-switch screens), added `flex-shrink: 0` to prevent squashed task cards with 7+ tasks, filtered child subagent trajectories via `indexes.topLevel`, and cleared Chinese `Scroll to Top` buttons below the Dynamic Island.

## [1.8.0] - 2026-12-28
### Added
- **Live Quota Monitor (`quota-monitor`)**: Real-time multi-pool quota dashboard (`Gemini 5h / Weekly`, `Claude & GPT 5h / Weekly`) reading directly from Antigravity's Redux `modelQuotaApi` & `userStatus` with exact reset countdowns, burn-rate estimates, warning/critical color alerts, and automatic per-account isolation.
- **Context Guard, Smart Handoff & Token Saver (`context-guard`)**: Live conversation health monitor (`Fresh / Warm / Polluted`) synced via Redux `convoState` + local `transcript.jsonl` token stats with 1-click `/compact`, structured Smart Handoff Prompt generator (copy or open new chat & auto-fill), and an automatic large-paste/noise warning bar with head/tail log trimming and 4 token-saver prompt templates.
- **Auto-Accept Guardrails (`auto-guard`)**: Whitelist-only auto-approval assistant (starts paused by default) with hardcoded immutable high-risk guardrails (`rm`/`del`, `git reset --hard`/`--force`, privilege/system commands, sensitive network pipes, cross-dir/system paths, SQL drops), red-light alert banner, visual allow/block rule editor, rule simulator, and audit log.
- **Real-Time Native Projects Directory (`projects-hub`)**: Live-synced clean list of all Antigravity projects from Redux `sidebarProjects` with instant search, active project highlight, exact chat counts, 1-click New Project, and local folder reveal.
- **Browser Password Vault (`browser-vault`, Experimental Opt-In)**: Windows DPAPI OS-encrypted local credential vault (`src/core/vault-store.js`) for Antigravity's embedded browser with 1-click auto-fill and interactive 2-step manual field picker.
- **Sidebar Pinned-by-Project Folders & Smart Subfolders (`sidebar-tree`)**: Groups Pinned conversations into collapsible Project folders using authoritative `indexes.byProject` without renaming chats; adds smart auto-subfolder threshold + per-project `auto / on / off` toggle.
- **Official Release Auto-Updater & CI Release Workflow (`core/updater.js`, `.github/workflows/release.yml`)**: Release-only update check and 1-click self-upgrade (Git + ZIP overlay preserving personal data), plus automated GitHub Release publishing on `v*` tags.
- **Unified Read-Only Redux Store Bridge (`core/injector.js`)**: Shared `ctx.getHostState()` & `ctx.subscribeHostStore()` powering real-time, virtual-scroll-proof updates across `quota-monitor`, `context-guard`, `projects-hub`, `sidebar-tree`, `usage-dashboard`, `command-palette`, `project-files`, and `dynamic-island`.

### Improved
- **4px UI Spacing Standardization & Navigation (`ui`, `control-center`)**: Standardized all 13 floating panels to a strict 4px spacing hierarchy with zero double-spacing, mutually exclusive panel switching, automatic `←` Back-to-Control-Center navigation, and theme-adaptive custom dropdown popovers.
- **Calendar Incremental Sync (`calendar-sync`, `local-bridge`)**: Added `ETag` / `304 Not Modified` on `.ics` feeds, per-item `SEQUENCE` & `LAST-MODIFIED` revisions, and hash-diff incremental iCloud CalDAV sync.
- **Desktop Dynamic Island 60fps & Theme Sync (`scripts/desktop-island.ps1`, `theme-studio`)**: Converted HTTP calls to async, removed nested blur effects, froze theme brushes, cached Antigravity HWND, and persisted theme state across Antigravity random localhost ports (`/api/theme/state`).

### Fixed
- **Chat Outline Full History & Scroll Stability (`chat-outline`)**: Loads the complete turn list from `transcript.jsonl` (bypassing virtual-scroll truncation), auto-scrolls to unmounted turns on jump, and skips redundant DOM rebuilds so scrolling never snaps back to top.
- **Dynamic Island Scroll Stability (`dynamic-island`)**: Merges Redux `trajectorySummaries.indexes.active` / `hasWaitingSteps` so scrolling the sidebar never drops active tasks to `Idle`.
- **Sidebar Tree Layout & Typography (`sidebar-tree`)**: Preserved virtualized scroll offset for `leadingOrphans` (eliminating bottom blank gap) and fixed CJK top glyph clipping in folder headers.
- **Core Runtime & Quick Capture Stability (`core/injector.js`, `quick-capture`)**: Prevented `Mavity` badge clicks from triggering persistent `disableAll()` (with startup self-heal), and eliminated Quick Capture white-screen crashes by removing hard reloads and waiting for composer flush.

## [1.7.0] - 2026-12-25
### Added
- **Sponsor & Supporters Wall (`sponsor`, `local-bridge`)**: Added a theme-adaptive sponsor modal (`--mavity-surface-solid` solid theme surface over wallpapers) with Ko-fi link, bundled offline WeChat QR code (`/api/assets/wechat-sponsor-qr.jpg`) with zoom lightbox, cloud supporters JSON sync (`Skye-K/sponsors-data` via jsDelivr + GitHub raw fallback), amount/time/sort filters, and 8-item pagination. Enabled by default in `config.json` and overridable via git-ignored `config.local.json`.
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
