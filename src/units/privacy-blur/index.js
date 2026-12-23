/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

let instance = null;

function mount(ctx) {
  const t = ctx.createTranslator(MESSAGES);
  let active = false;

  const pill = document.createElement('button');
  pill.id = 'mavity-privacy-pill';
  pill.type = 'button';
  pill.title = t('pillTooltip');
  pill.innerHTML = ctx.icon('eye-off', { size: 13 }) + '<span>' + t('pillOn') + ' (Alt+P)</span>';

  function setPrivacy(next) {
    active = Boolean(next);
    if (active) {
      document.documentElement.setAttribute('data-mavity-privacy', 'true');
    } else {
      document.documentElement.removeAttribute('data-mavity-privacy');
    }
    return active;
  }

  pill.addEventListener('click', () => setPrivacy(false));

  function onKeyDown(ev) {
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 'p') {
      ev.preventDefault();
      ev.stopPropagation();
      setPrivacy(!active);
    }
  }

  window.addEventListener('keydown', onKeyDown, true);
  document.body.appendChild(pill);

  window.__MAVITY_PRIVACY__ = {
    enable: () => setPrivacy(true),
    disable: () => setPrivacy(false),
    toggle: () => setPrivacy(!active),
    isActive: () => active
  };

  instance = {
    cleanup() {
      window.removeEventListener('keydown', onKeyDown, true);
      setPrivacy(false);
      pill.remove();
      delete window.__MAVITY_PRIVACY__;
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
  name: 'privacy-blur',
  mount,
  unmount
};
