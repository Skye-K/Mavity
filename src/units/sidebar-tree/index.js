/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const selectors = require('./selectors.js');

const DEFAULT_CONFIG = {
  debounceMs: 100,
  storageKey: 'mavity:sidebar-tree:collapsed',
  bindingsStorageKey: 'mavity:sidebar-tree:bindings',
  defaultCollapsed: false,
  projectSeparators: ['-', '/', '_'],
  conversationPrefixPatterns: [
    '^\\[([^\\]]+)\\]\\s*(.+)$',
    '^《([^》]+)》\\s*[-–—:：/]?\\s*(.+)$'
  ],
  conversationSeparators: ['/', ' - '],
  enableProjectGrouping: true,
  enableConversationGrouping: true,
  enableMentionGrouping: true,
  skipSubfoldersInProjects: true,
  minExplicitGroupSize: 1,
  minSeparatorGroupSize: 2,
  folderPosition: 'top',     // 'top' | 'bottom' | 'inline'
  folderSort: 'recent',      // 'recent' | 'oldest' | 'name-asc' | 'name-desc' | 'count-desc'
  folderItemSort: 'recent'   // 'recent' | 'oldest' | 'name-asc' | 'name-desc'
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
function createFolderElement({ key, label, count, level, collapsed, y, indentClass, onToggle, iconFn }) {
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
  arrow.innerHTML = iconFn(collapsed ? 'chevron-right' : 'chevron-down', { size: 12 });

  const icon = document.createElement('span');
  icon.className = 'mavity-tree-folder-icon';
  icon.innerHTML = iconFn('folder', { size: level === 'project' ? 13 : 12 });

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
  let bindingsMap = loadCollapsedState(cfg.bindingsStorageKey);
  // Auto-prune noisy hidden/code folder bindings (e.g. .agents, scripts, src)
  let pruned = false;
  for (const k of Object.keys(bindingsMap)) {
    if (selectors.isIgnoredMentionFolder(bindingsMap[k])) {
      delete bindingsMap[k];
      pruned = true;
    }
  }
  if (pruned) {
    saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
  }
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

  function compareName(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'zh-CN', { numeric: true, sensitivity: 'base' });
  }

  function sortFolderItems(items, mode) {
    const arr = items.slice();
    if (mode === 'oldest') {
      arr.sort((a, b) => b.index - a.index);
    } else if (mode === 'name-asc') {
      arr.sort((a, b) => compareName(a.title, b.title));
    } else if (mode === 'name-desc') {
      arr.sort((a, b) => compareName(b.title, a.title));
    } else {
      // 'recent' (default): native Antigravity order (smaller data-index = newer)
      arr.sort((a, b) => a.index - b.index);
    }
    return arr;
  }

  function sortFolderNodes(folderNodes, mode, getMinIndex, getCount) {
    const arr = folderNodes.slice();
    if (mode === 'oldest') {
      arr.sort((a, b) => getMinIndex(b) - getMinIndex(a));
    } else if (mode === 'name-asc') {
      arr.sort((a, b) => compareName(a.label, b.label));
    } else if (mode === 'name-desc') {
      arr.sort((a, b) => compareName(b.label, a.label));
    } else if (mode === 'count-desc') {
      arr.sort((a, b) => (getCount(b) - getCount(a)) || (getMinIndex(a) - getMinIndex(b)));
    } else {
      // 'recent' (default): folder containing the newest item appears on top
      arr.sort((a, b) => getMinIndex(a) - getMinIndex(b));
    }
    return arr;
  }

  function isNamedNativeProject(label) {
    const s = String(label || '').trim();
    if (!s) return false;
    return !/^(playground|other|others|no project|unassigned|general|default|未分类|无项目|其他)$/i.test(s);
  }

  /**
   * Build conversation-level subgroups inside a single project block.
   */
  function buildConversationNodes(projectBlock) {
    const convs = projectBlock.conversations;
    if (!cfg.enableConversationGrouping || convs.length === 0) {
      return convs.map((c) => ({ kind: 'conv', row: c }));
    }
    if (cfg.skipSubfoldersInProjects !== false && isNamedNativeProject(projectBlock.projectLabel)) {
      return convs.map((c) => ({ kind: 'conv', row: c }));
    }

    const parsedList = convs.map((c) => {
      let parsed = parseGroupLabel(c.title, convPatterns, cfg.conversationSeparators);
      if (!parsed && cfg.enableMentionGrouping && c.cascadeId && bindingsMap[c.cascadeId]) {
        parsed = {
          group: bindingsMap[c.cascadeId],
          rest: c.title,
          explicit: true
        };
      }
      return { row: c, parsed };
    });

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
    const inlineNodes = [];
    const folderNodes = [];
    const plainNodes = [];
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
          inlineNodes.push(gNode);
          folderNodes.push(gNode);
        }
        gNode.items.push(item.row);
      } else {
        const plain = { kind: 'conv', row: item.row };
        inlineNodes.push(plain);
        plainNodes.push(plain);
      }
    }

    // Sort items inside each folder
    for (const fNode of folderNodes) {
      fNode.items = sortFolderItems(fNode.items, cfg.folderItemSort);
    }

    if (cfg.folderPosition === 'inline') {
      return inlineNodes;
    }

    const sortedFolders = sortFolderNodes(
      folderNodes,
      cfg.folderSort,
      (f) => Math.min(...f.items.map((r) => r.index)),
      (f) => f.items.length
    );

    if (cfg.folderPosition === 'bottom') {
      return plainNodes.concat(sortedFolders);
    }

    // Default: 'top' — folders placed before ungrouped conversations
    return sortedFolders.concat(plainNodes);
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

    const inlineNodes = [];
    const folderNodes = [];
    const plainNodes = [];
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
          inlineNodes.push(gNode);
          folderNodes.push(gNode);
        }
        gNode.blocks.push(item.block);
      } else {
        const plain = { kind: 'project', block: item.block };
        inlineNodes.push(plain);
        plainNodes.push(plain);
      }
    }

    // Sort child projects inside each project group
    for (const fNode of folderNodes) {
      if (cfg.folderItemSort === 'oldest') {
        fNode.blocks.sort((a, b) => b.header.index - a.header.index);
      } else if (cfg.folderItemSort === 'name-asc') {
        fNode.blocks.sort((a, b) => compareName(a.projectLabel, b.projectLabel));
      } else if (cfg.folderItemSort === 'name-desc') {
        fNode.blocks.sort((a, b) => compareName(b.projectLabel, a.projectLabel));
      } else {
        fNode.blocks.sort((a, b) => a.header.index - b.header.index);
      }
    }

    if (cfg.folderPosition === 'inline') {
      return inlineNodes;
    }

    const sortedFolders = sortFolderNodes(
      folderNodes,
      cfg.folderSort,
      (f) => Math.min(...f.blocks.map((b) => b.header.index)),
      (f) => f.blocks.length
    );

    if (cfg.folderPosition === 'bottom') {
      return plainNodes.concat(sortedFolders);
    }

    return sortedFolders.concat(plainNodes);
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

  function syncActiveChatMentionBinding(projectBlocks) {
    if (!cfg.enableMentionGrouping) return false;
    const activeId = selectors.getActiveConversationId();
    if (!activeId) return false;

    // Find which project block owns the active conversation (if visible)
    let ownerProjectLabel = '';
    for (const b of projectBlocks || []) {
      if (b.conversations.some((c) => c.cascadeId === activeId)) {
        ownerProjectLabel = b.projectLabel;
        break;
      }
    }
    // Fallback: parse project name from document.title ("<Conv> - <Project> - Antigravity")
    if (!ownerProjectLabel && document.title) {
      const parts = document.title.split(' - ');
      if (parts.length >= 3) {
        ownerProjectLabel = parts[parts.length - 2].trim();
      }
    }

    if (cfg.skipSubfoldersInProjects !== false && isNamedNativeProject(ownerProjectLabel)) {
      if (bindingsMap[activeId]) {
        delete bindingsMap[activeId];
        saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
      }
      return false;
    }

    const detectedFolder = selectors.detectActiveChatMentionFolder(ownerProjectLabel);
    if (detectedFolder && bindingsMap[activeId] !== detectedFolder) {
      bindingsMap[activeId] = detectedFolder;
      saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
      ctx.debug('Bound conversation to mentioned folder:', activeId, '->', detectedFolder);
      return true;
    }
    return false;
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

      // Sync folder mention binding from the currently open conversation before building tree
      syncActiveChatMentionBinding(projectBlocks);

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
              onToggle: toggleFolder,
              iconFn: ctx.icon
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
            onToggle: toggleFolder,
            iconFn: ctx.icon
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

  // Periodic lightweight check for async sidebar mount & active chat folder mentions
  const attachCheckTimer = setInterval(() => {
    const sc = selectors.getScrollContainer();
    if (sc && observedTarget !== sc) {
      attachObservers();
      applyTree();
      return;
    }
    if (syncActiveChatMentionBinding()) {
      applyTree();
    }
  }, 1500);

  window.__MAVITY_TREE__ = {
    assign(cascadeId, folderName) {
      if (!cascadeId || !folderName) return false;
      bindingsMap[cascadeId] = String(folderName).trim();
      saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
      applyTree();
      return true;
    },
    unassign(cascadeId) {
      if (!cascadeId) return false;
      delete bindingsMap[cascadeId];
      saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
      applyTree();
      return true;
    },
    listBindings: () => Object.assign({}, bindingsMap),
    clearBindings() {
      bindingsMap = {};
      saveCollapsedState(cfg.bindingsStorageKey, bindingsMap);
      applyTree();
    }
  };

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
      delete window.__MAVITY_TREE__;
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
