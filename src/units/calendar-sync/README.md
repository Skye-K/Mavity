# calendar-sync

Sync Antigravity reminders and Markdown todo lists to **Apple Calendar** and **Apple Reminders** (iPhone / Mac) — strictly **one-way** (Antigravity / Markdown → iOS).

## Three Flexible Sync Modes (Choose What Fits You)

1. **Zero-Account `.ics` Export** (works completely offline inside Antigravity):
   - Manually add reminders or click **Scan Chat** to auto-extract checklist items and reminder sentences.
   - Export as Apple Calendar (`VEVENT`) or Apple Reminders (`VTODO`) `.ics` files with 10-minute `VALARM` alerts.
2. **Zero-Account Local Subscription Feed (LAN / Tunnel)**:
   - Configure `config.json -> calendarSync.watchMarkdownFiles` (or add a `.md` path directly in the panel).
   - Whenever Antigravity appends or updates tasks in your Markdown todo file, Mavity automatically parses active items (skipping `已完成` / `已停止提醒`) and updates `/mavity.ics` and `/mavity-reminders.ics` in real time.
3. **Optional iCloud CalDAV Cloud Push (Works Anywhere on 5G/Wi-Fi, No SSL Warnings)**:
   - Set `calendarSync.icloud.enabled: true` in `config.json` and enter your `appleId` + an Apple **App-Specific Password** (from `account.apple.com`).
   - Mavity automatically discovers your iCloud Calendar / Reminders CalDAV URLs (no manual `calendarUrl` required) and pushes active items (`PUT`) while removing completed ones (`DELETE`) in real time and on schedule.
   - Disabled by default so users who prefer not to connect an Apple ID can use Modes 1 & 2 with zero sign-in.
