'use strict';

/**
 * Mavity Unit Template
 *
 * Copy this folder to `src/units/<your-unit-name>/` and add `<your-unit-name>`
 * to `enabledUnits` in `config.json`. Core will auto-discover and bundle it.
 */

const { MESSAGES } = require('./i18n.js');

let instance = null;

function mount(ctx) {
  const t = ctx.createTranslator(MESSAGES);
  ctx.log(t('hello'));

  // Use ctx.icon('layers', { size: 14 }) for unified 16x16 outline icons.
  // Use Antigravity CSS variables (--background, --foreground, --primary, --border)
  // so your UI adapts automatically to Light, Dark, and Theme Studio palettes.

  instance = {
    cleanup() {
      // Remove all DOM nodes, event listeners, timers, and observers created here.
    }
  };
}

function unmount() {
  if (instance && typeof instance.cleanup === 'function') {
    instance.cleanup();
    instance = null;
  }
}

module.exports = {
  name: 'my-unit',
  mount,
  unmount
};
