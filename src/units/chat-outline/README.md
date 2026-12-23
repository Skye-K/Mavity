# chat-outline

Floating collapsible conversation outline (table of contents) for Antigravity chats.

## Features

- Extracts every user turn in the active conversation (`[data-testid="user-message"]`) into a clean right-edge outline drawer.
- Click any item to smoothly scroll to that turn with a brief visual highlight.
- Bookmark important turns (persisted per conversation in `localStorage`) and filter to view bookmarked turns only.
- Follows Antigravity's UI language automatically (`en` / `zh`).
