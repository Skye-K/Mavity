'use strict';

const selectors = require('./selectors.js');

const DEFAULT_CONFIG = {
  debounceMs: 100,
  storageKey: 'mavity:sidebar-tree:collapsed',
  defaultCollapsed: false,
  projectSeparators: ['-', '/', '_'],
  conversationPrefixPatterns: [
    '^\\[([^\\]]+)\\]\\s*(.+)$',
    '^《([^》]+)》\\s*[-–—:：/]?\\s*(.+)$'
  ],
  conversationSeparators: ['/', ' - '],
  enableProjectGrouping: true,
  enableConversationGrouping: true,
  minExplicitGroupSize: 1,
  minSeparatorGroupSize: 2
};

const FOLDER_HEIGHT_PROJECT = 30;
const FOLDER_HEIGHT_CONV = 28;

function loadCollapsedState(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveCollapsedState(storageKey, state) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch (_) {}
}

function compilePatterns(patterns) {
  if (!Array.isArray(patterns)) return [];
  const compiled = [];
  for (const p of patterns) {
    try {
      compiled.push(new RegExp(p));
    } catch (_) {}
  }
  return compiled;
}

/**
 * Parse a label (project name or conversation title) into { group, rest, explicit } or null.
 * `explicit: true` means matched an explicit prefix syntax like `[Group] Title` or `《Book》Title`.
 * `explicit: false` means matched a separator like `-`, `/`, `_`.
 */
function parseGroupLabel(text, patterns, separators) {
  if (!text) return null;
  const trimmed = text.trim();

  for (const regex of patterns) {
    const m = trimmed.match(regex);
    if (m && m[1] && m[1].trim()) {
      return {
        group: m[1].trim(),
        rest: (m[2] || '').trim(),
        explicit: true
      };
    }
  }

  if (Array.isArray(separators)) {
    for (const sep of separators) {
      if (!sep) continue;
      const idx = trimmed.indexOf(sep);
      if (idx > 0 && idx < trimmed.length - sep.length) {
        const left = trimmed.slice(0, idx).trim();
        const right = trimmed.slice(idx + sep.length).trim();
        if (left && right) {
          return { group: left, rest: right, explicit: false };
        }
      }
    }
  }

  return null;
}

/**
 * Create a virtual folder header DOM element (owned by Mavity, never React).
 */
function createFolderElement({ key, label, count, level, collapsed, y, indentClass, onToggle }) {
  const el = document.createElement('div');
  el.className = 'mavity-tree-folder' + (indentClass ? ' ' + indentClass : '');
  el.setAttribute('data-mavity-node', 'true');
  el.setAttribute('data-mavity-folder-key', key);
  el.setAttribute('data-mavity-level', level);
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-expanded', String(!collapsed));
  el.style.setProperty('--mavity-y', y + 'px');

  const arrow = document.createElement('span');
  arrow.className = 'mavity-tree-arrow';
  arrow.textContent = collapsed ? '▸' : '▾';

  const icon = document.createElement('span');
  icon.className = 'mavity-tree-folder-icon';
  icon.innerHTML = level === 'project'
    ? '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M1.75 4.25A1.5 1.5 0 0 1 3.25 2.75h3.1l1.4 1.5h5A1.5 1.5 0 0 1 14.25 5.75v6A1.5 1.5 0 0 1 12.75 13.25h-9.5a1.5 1.5 0 0 1-1.5-1.5v-7.5Z"/></svg>'
    : '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.3 1.3h4.7A1.5 1.5 0 0 1 14 5.8v5.7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7Z"/></svg>';

  const titleSpan = document.createElement('span');
  titleSpan.className = 'mavity-tree-label';
  titleSpan.textContent = label;
  titleSpan.title = label;

  const countSpan = document.createElement('span');
  countSpan.className = 'mavity-tree-count';
  countSpan.textContent = String(count);

  el.appendChild(arrow);
  el.appendChild(icon);
  el.appendChild(titleSpan);
  el.appendChild(countSpan);

  const handleToggle = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onToggle(key);
  };
  el.addEventListener('click', handleToggle);
  el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      handleToggle(ev);
    }
  });

  return el;
}

/**
 * Clean all Mavity classes, custom properties, and synthetic folder nodes from a list container.
 */
function clearLayout(listContainer) {
  if (!listContainer) return;

  listContainer.classList.remove('mavity-managed-list');
  listContainer.style.removeProperty('--mavity-list-height');

  const syntheticNodes = listContainer.querySelectorAll(selectors.SELECTORS.mavityNodes);
  syntheticNodes.forEach((node) => node.remove());

  const managedRows = listContainer.querySelectorAll(
    '.mavity-managed-row, .mavity-hidden-row, .mavity-indent-1, .mavity-indent-2'
  );
  managedRows.forEach((row) => {
    row.classList.remove('mavity-managed-row', 'mavity-hidden-row', 'mavity-indent-1', 'mavity-indent-2');
    row.style.removeProperty('--mavity-y');
  });
}

let state = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const convPatterns = compilePatterns(cfg.conversationPrefixPatterns);
  const projectPatterns = compilePatterns([
    '^\\[([^\\]]+)\\]\\s*(.+)$',
    '^《([^》]+)》\\s*[-–—:：/]?\\s*(.+)$'
  ]);

  let collapsedMap = loadCollapsedState(cfg.storageKey);
  let debounceTimer = null;
  let scrollRaf = null;
  let observer = null;
  let observedTarget = null;
  let scrollEl = null;
  let applying = false;

  function isCollapsed(key) {
    if (Object.prototype.hasOwnProperty.call(collapsedMap, key)) {
      return Boolean(collapsedMap[key]);
    }
    return Boolean(cfg.defaultCollapsed);
  }

  function toggleFolder(key) {
    collapsedMap[key] = !isCollapsed(key);
    saveCollapsedState(cfg.storageKey, collapsedMap);
    applyTree();
  }

  function shouldGroupBucket(bucket, isExplicit) {
    const minSize = isExplicit ? cfg.minExplicitGroupSize : cfg.minSeparatorGroupSize;
    return bucket.length >= minSize;
  }

  /**
   * Build conversation-level subgroups inside a single project block.
   */
  function buildConversationNodes(projectBlock) {
    const convs = projectBlock.conversations;
    if (!cfg.enableConversationGrouping || convs.length === 0) {
      return convs.map((c) => ({ kind: 'conv', row: c }));
    }

    const parsedList = convs.map((c) => ({
      row: c,
      parsed: parseGroupLabel(c.title, convPatterns, cfg.conversationSeparators)
    }));

    // Count occurrences per group key
    const groupCounts = new Map();
    const groupExplicit = new Map();
    for (const item of parsedList) {
      if (!item.parsed) continue;
      const g = item.parsed.group;
      groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
      if (item.parsed.explicit) groupExplicit.set(g, true);
    }

    // Group conversations while preserving first-seen order
    const nodes = [];
    const groupNodeMap = new Map();

    for (const item of parsedList) {
      const p = item.parsed;
      const groupName = p ? p.group : null;
      const qualifies =
        groupName &&
        shouldGroupBucket(
          { length: groupCounts.get(groupName) || 0 },
          Boolean(groupExplicit.get(groupName))
        );

      if (qualifies) {
        let gNode = groupNodeMap.get(groupName);
        if (!gNode) {
          gNode = {
            kind: 'conv-group',
            key: 'conv:' + projectBlock.projectLabel + '::' + groupName,
            label: groupName,
            items: []
          };
          groupNodeMap.set(groupName, gNode);
          nodes.push(gNode);
        }
        gNode.items.push(item.row);
      } else {
        nodes.push({ kind: 'conv', row: item.row });
      }
    }

    return nodes;
  }

  /**
   * Build project-level groups from all project blocks under the Projects section.
   */
  function buildProjectNodes(projectBlocks) {
    if (!cfg.enableProjectGrouping || projectBlocks.length === 0) {
      return projectBlocks.map((b) => ({ kind: 'project', block: b }));
    }

    const parsedList = projectBlocks.map((b) => ({
      block: b,
      parsed: parseGroupLabel(b.projectLabel, projectPatterns, cfg.projectSeparators)
    }));

    const groupCounts = new Map();
    const groupExplicit = new Map();
    for (const item of parsedList) {
      if (!item.parsed) continue;
      const g = item.parsed.group;
      groupCounts.set(g, (groupCounts.get(g) || 0) + 1);
      if (item.parsed.explicit) groupExplicit.set(g, true);
    }

    const nodes = [];
    const groupNodeMap = new Map();

    for (const item of parsedList) {
      const p = item.parsed;
      const groupName = p ? p.group : null;
      const qualifies =
        groupName &&
        shouldGroupBucket(
          { length: groupCounts.get(groupName) || 0 },
          Boolean(groupExplicit.get(groupName))
        );

      if (qualifies) {
        let gNode = groupNodeMap.get(groupName);
        if (!gNode) {
          gNode = {
            kind: 'project-group',
            key: 'proj:' + groupName,
            label: groupName,
            blocks: []
          };
          groupNodeMap.set(groupName, gNode);
          nodes.push(gNode);
        }
        gNode.blocks.push(item.block);
      } else {
        nodes.push({ kind: 'project', block: item.block });
      }
    }

    return nodes;
  }

  function setRowPosition(rowEl, y, indentClass) {
    rowEl.classList.remove('mavity-hidden-row', 'mavity-indent-1', 'mavity-indent-2');
    rowEl.classList.add('mavity-managed-row');
    if (indentClass) rowEl.classList.add(indentClass);
    rowEl.style.setProperty('--mavity-y', y + 'px');
  }

  function hideRow(rowEl) {
    rowEl.classList.remove('mavity-managed-row', 'mavity-indent-1', 'mavity-indent-2');
    rowEl.classList.add('mavity-hidden-row');
    rowEl.style.removeProperty('--mavity-y');
  }

  function applyTree() {
    if (applying) return;
    const sc = selectors.getScrollContainer();
    const list = selectors.getListContainer(sc);
    if (!list) return;

    applying = true;
    try {
      // Only activate in Projects view; restore native layout in Idle/other views
      if (!selectors.isProjectsViewActive(list)) {
        clearLayout(list);
        ctx.debug('Projects view not active; native layout preserved.');
        return;
      }

      const nativeRows = selectors.getNativeRows(list);
      if (nativeRows.length === 0) return;

      // Record native heights before any hiding occurs
      const classified = nativeRows.map((el) => {
        const info = selectors.classifyRow(el);
        if (info.height > 0 && !el.classList.contains('mavity-hidden-row')) {
          el.dataset.mavityNativeH = String(info.height);
        }
        return info;
      });

      // Find the "Projects" section header row
      const projectsSectionIdx = classified.findIndex(
        (r) =>
          r.type === 'section' &&
          (r.sectionId === 'main-section-header' || r.sectionTitle.toLowerCase() === 'projects')
      );

      if (projectsSectionIdx === -1) {
        clearLayout(list);
        return;
      }

      // Compute native bottom of rendered rows before re-layout (to preserve virtualized offscreen tail)
      const nativeListHeight = parseFloat(list.style.height) || 0;
      let nativeRenderedBottom = 0;
      for (const r of classified) {
        const bottom = r.nativeY + r.height;
        if (bottom > nativeRenderedBottom) nativeRenderedBottom = bottom;
      }
      const offscreenTail = Math.max(0, nativeListHeight - nativeRenderedBottom);

      // Rows strictly before or including the Projects header remain untouched
      for (let i = 0; i <= projectsSectionIdx; i++) {
        const el = classified[i].el;
        el.classList.remove('mavity-managed-row', 'mavity-hidden-row', 'mavity-indent-1', 'mavity-indent-2');
        el.style.removeProperty('--mavity-y');
      }

      // Collect rows belonging to the Projects section (up to any subsequent section header)
      const projectSectionRows = [];
      let trailingRows = [];
      for (let i = projectsSectionIdx + 1; i < classified.length; i++) {
        if (classified[i].type === 'section') {
          trailingRows = classified.slice(i);
          break;
        }
        projectSectionRows.push(classified[i]);
      }

      // Group flat rows into Project blocks
      const projectBlocks = [];
      const leadingOrphans = [];
      let currentBlock = null;

      for (const row of projectSectionRows) {
        if (row.type === 'project') {
          currentBlock = {
            header: row,
            projectLabel: row.projectLabel,
            conversations: [],
            spacers: []
          };
          projectBlocks.push(currentBlock);
        } else if (currentBlock) {
          if (row.type === 'conversation') {
            currentBlock.conversations.push(row);
          } else {
            currentBlock.spacers.push(row);
          }
        } else {
          leadingOrphans.push(row);
        }
      }

      // Build tree model
      const topNodes = buildProjectNodes(projectBlocks);
      const hasAnyVirtualFolder =
        topNodes.some((n) => n.kind === 'project-group') ||
        projectBlocks.some((b) => buildConversationNodes(b).some((cn) => cn.kind === 'conv-group'));

      if (!hasAnyVirtualFolder) {
        clearLayout(list);
        ctx.debug('No matching group prefixes found; keeping native layout.');
        return;
      }

      // Remove old synthetic folder nodes before inserting fresh ones
      list.querySelectorAll(selectors.SELECTORS.mavityNodes).forEach((n) => n.remove());

      const projectsHeader = classified[projectsSectionIdx];
      let cursorY = projectsHeader.nativeY + projectsHeader.height;
      const fragment = document.createDocumentFragment();

      // Lay out any leading orphan rows (if virtual scroll started mid-project)
      for (const row of leadingOrphans) {
        setRowPosition(row.el, cursorY, '');
        cursorY += row.height;
      }

      function layoutProjectBlock(block, parentCollapsed, inProjectGroup) {
        const projectIndent = inProjectGroup ? 'mavity-indent-1' : '';
        const convBaseIndent = inProjectGroup ? 'mavity-indent-1' : '';
        const convNestedIndent = inProjectGroup ? 'mavity-indent-2' : 'mavity-indent-1';

        if (parentCollapsed) {
          hideRow(block.header.el);
          block.conversations.forEach((c) => hideRow(c.el));
          block.spacers.forEach((s) => hideRow(s.el));
          return;
        }

        // Render project header
        setRowPosition(block.header.el, cursorY, projectIndent);
        cursorY += block.header.height;

        // Render conversations (possibly grouped into virtual subfolders)
        const convNodes = buildConversationNodes(block);
        for (const cNode of convNodes) {
          if (cNode.kind === 'conv') {
            setRowPosition(cNode.row.el, cursorY, convBaseIndent);
            cursorY += cNode.row.height;
          } else if (cNode.kind === 'conv-group') {
            const groupCollapsed = isCollapsed(cNode.key);
            const folderEl = createFolderElement({
              key: cNode.key,
              label: cNode.label,
              count: cNode.items.length,
              level: 'conv',
              collapsed: groupCollapsed,
              y: cursorY,
              indentClass: projectIndent,
              onToggle: toggleFolder
            });
            fragment.appendChild(folderEl);
            cursorY += FOLDER_HEIGHT_CONV;

            for (const cRow of cNode.items) {
              if (groupCollapsed) {
                hideRow(cRow.el);
              } else {
                setRowPosition(cRow.el, cursorY, convNestedIndent);
                cursorY += cRow.height;
              }
            }
          }
        }

        // Render spacers belonging to this project
        for (const sp of block.spacers) {
          setRowPosition(sp.el, cursorY, '');
          cursorY += sp.height;
        }
      }

      for (const node of topNodes) {
        if (node.kind === 'project') {
          layoutProjectBlock(node.block, false, false);
        } else if (node.kind === 'project-group') {
          const groupCollapsed = isCollapsed(node.key);
          const folderEl = createFolderElement({
            key: node.key,
            label: node.label,
            count: node.blocks.length,
            level: 'project',
            collapsed: groupCollapsed,
            y: cursorY,
            indentClass: '',
            onToggle: toggleFolder
          });
          fragment.appendChild(folderEl);
          cursorY += FOLDER_HEIGHT_PROJECT;

          for (const block of node.blocks) {
            layoutProjectBlock(block, groupCollapsed, true);
          }
        }
      }

      // Lay out any trailing sections after Projects (e.g. Archived / Other)
      for (const row of trailingRows) {
        setRowPosition(row.el, cursorY, '');
        cursorY += row.height;
      }

      list.appendChild(fragment);

      // Update list container visual height
      const finalHeight = Math.max(cursorY + offscreenTail, 100);
      list.classList.add('mavity-managed-list');
      list.style.setProperty('--mavity-list-height', finalHeight + 'px');

      ctx.debug('Applied tree layout', {
        projects: projectBlocks.length,
        topNodes: topNodes.length,
        finalHeight
      });
    } finally {
      applying = false;
    }
  }

  function scheduleApply() {
    if (applying) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      applyTree();
    }, cfg.debounceMs);
  }

  function onScroll() {
    if (applying || scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = null;
      applyTree();
    });
  }

  function attachObservers() {
    const sc = selectors.getScrollContainer();
    const target = sc || document.body;
    if (!target) return;

    if (observer && observedTarget === target) return;
    if (observer) observer.disconnect();

    observer = new MutationObserver((mutations) => {
      if (applying) return;
      // Ignore mutations solely from Mavity's own synthetic nodes
      const relevant = mutations.some((m) => {
        if (m.target && m.target.nodeType === 1 && m.target.getAttribute('data-mavity-node') === 'true') {
          return false;
        }
        if (m.type === 'childList') {
          const allMavity =
            Array.from(m.addedNodes).every((n) => n.nodeType === 1 && n.getAttribute('data-mavity-node') === 'true') &&
            Array.from(m.removedNodes).every((n) => n.nodeType === 1 && n.getAttribute('data-mavity-node') === 'true');
          return !allMavity;
        }
        return true;
      });
      if (relevant) {
        scheduleApply();
      }
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-title', 'aria-expanded', 'data-index']
    });
    observedTarget = target;

    if (sc && scrollEl !== sc) {
      if (scrollEl) scrollEl.removeEventListener('scroll', onScroll);
      sc.addEventListener('scroll', onScroll, { passive: true });
      scrollEl = sc;
    }
  }

  attachObservers();
  applyTree();

  // Periodic lightweight check in case sidebar mounts asynchronously after page load
  const attachCheckTimer = setInterval(() => {
    const sc = selectors.getScrollContainer();
    if (sc && observedTarget !== sc) {
      attachObservers();
      applyTree();
    }
  }, 1500);

  state = {
    cleanup() {
      clearTimeout(debounceTimer);
      clearInterval(attachCheckTimer);
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (scrollEl) {
        scrollEl.removeEventListener('scroll', onScroll);
        scrollEl = null;
      }
      const sc = selectors.getScrollContainer();
      const list = selectors.getListContainer(sc);
      clearLayout(list);
    }
  };
}

function unmount() {
  if (state && typeof state.cleanup === 'function') {
    state.cleanup();
    state = null;
  }
}

module.exports = {
  name: 'sidebar-tree',
  mount,
  unmount
};
