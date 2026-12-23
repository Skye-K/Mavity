# Contributing to Mavity

Thank you for your interest in contributing to **Mavity — A modular enhancement toolkit for Antigravity**!

## Creating a New Unit (5 Minutes)

Mavity uses a **Core + Units** architecture. You never need to modify `src/core/` to add a new feature:

1. Copy `src/units/_template/` to `src/units/<your-unit-name>/`.
2. Implement `mount(ctx)` and `unmount()` in `index.js`:
   - `ctx.config`: Your unit's config block from `config.json`.
   - `ctx.createTranslator(MESSAGES)`: Automatic `en` / `zh` i18n following Antigravity's UI language.
   - `ctx.icon(name, { size })`: Unified `16x16` (`1.4px` stroke) icon renderer from `src/core/icons.js`.
   - `ctx.log(...)` / `ctx.debug(...)`: Namespaced console logging.
3. Add `<your-unit-name>` to `enabledUnits` in `config.json`.
4. Run `npm run dev` to test with live hot-reloading.

## Guidelines

- **Never reparent or remove React-owned DOM nodes** in Antigravity (use non-destructive overlays or CSS custom properties).
- **Clean teardown**: `unmount()` must remove every DOM node, listener, observer, and timer created in `mount()`.
- **Theme-adaptive CSS**: Use host variables (`var(--background)`, `var(--foreground)`, `var(--primary)`, `var(--border)`) instead of hardcoded colors.
- **Unified icons**: Register new icons in `src/core/icons.js` (`16x16`, `stroke-width="1.4"`, round caps/joins) instead of using emojis or ad-hoc SVGs.
- **Bilingual i18n**: Provide both `en` and `zh` strings in `i18n.js`.
