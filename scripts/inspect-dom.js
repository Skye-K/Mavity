/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Inspect the live Antigravity sidebar DOM via CDP so we can accurately configure
 * semantic selectors in `src/units/sidebar-tree/selectors.js`.
 */

const fs = require('fs');
const path = require('path');
const { CDPClient } = require('../src/core/cdp-client');

const config = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'config.json'), 'utf8')
);

async function main() {
  const client = new CDPClient(config.cdp);
  const { target, port } = await client.connect();
  console.log(`Connected to port ${port}: "${target.title}"`);

  const snapshot = await client.evaluate(`
    (function inspectSidebarRows() {
      const sc = document.querySelector('[data-testid="conversation-list-sidebar"]');
      if (!sc) return { error: 'NO_SIDEBAR' };
      const list = sc.firstElementChild;
      const children = Array.from(list.children).map((el, i) => {
        const cs = getComputedStyle(el);
        const ph = el.querySelector('[data-testid="project-header"]');
        const sh = el.querySelector('[data-testid="section-header"]');
        const convLink = el.querySelector('a, [data-testid="conversation-item"], [data-cascade-id]');
        return {
          i,
          tag: el.tagName.toLowerCase(),
          dataIndex: el.getAttribute('data-index'),
          style: el.getAttribute('style'),
          position: cs.position,
          transform: cs.transform,
          top: cs.top,
          height: Math.round(el.getBoundingClientRect().height),
          sectionId: sh ? sh.getAttribute('data-section-id') : null,
          sectionTitle: sh ? sh.getAttribute('data-title') : null,
          projectLabel: ph ? ph.getAttribute('data-project-label') : null,
          projectExpanded: ph ? ph.getAttribute('aria-expanded') : null,
          hasConv: Boolean(convLink && !ph && !sh),
          firstLine: (el.innerText || '').trim().split('\\n')[0].slice(0, 80),
          testIds: Array.from(el.querySelectorAll('[data-testid]'))
            .map((x) => x.getAttribute('data-testid'))
            .slice(0, 6)
        };
      });
      return {
        scrollContainerClass: sc.className,
        listClass: list.className,
        listStyle: list.getAttribute('style'),
        totalChildren: list.children.length,
        rows: children
      };
    })();
  `);

  console.log(JSON.stringify(snapshot, null, 2));
  client.close();
}

main().catch((err) => {
  console.error('Inspect failed:', err);
  process.exit(1);
});
