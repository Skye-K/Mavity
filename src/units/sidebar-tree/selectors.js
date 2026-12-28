'use strict';

/**
 * Centralized semantic DOM selectors for Antigravity's sidebar.
 * Avoids brittle hashed/generated class names; relies on data-testid,
 * data-* attributes, and structural roles.
 */

const SELECTORS = {
  scrollContainer: '[data-testid="conversation-list-sidebar"], [data-sidebar-scroll-container="true"]',
  sectionHeader: '[data-testid="section-header"], [data-testid="pinned-section-header"]',
  mainSectionHeader: '[data-testid="section-header"][data-section-id="main-section-header"]',
  projectHeader: '[data-testid="project-header"]',
  projectHeaderName: '[data-testid="project-header-name"]',
  conversationRow: '[data-testid="conversation-row-sidebar"]',
  mentionUri: 'bdi.context-scope-mention [data-uri]',
  nativeRow: ':scope > div[data-index]:not([data-mavity-node="true"])',
  mavityNodes: ':scope > [data-mavity-node="true"]'
};

/**
 * Parse the Y offset from an inline style transform like `translateY(132px)`.
 */
function parseTranslateY(el) {
  if (!el) return 0;
  const inlineTransform = el.style && el.style.transform ? el.style.transform : '';
  const match = inlineTransform.match(/translateY\(\s*([-0-9.]+)px\s*\)/i);
  if (match) return parseFloat(match[1]);

  const topVal = el.style && el.style.top ? parseFloat(el.style.top) : 0;
  return Number.isFinite(topVal) ? topVal : 0;
}

/**
 * Find the sidebar scroll container.
 */
function getScrollContainer() {
  return document.querySelector(SELECTORS.scrollContainer);
}

/**
 * Find the virtualized list container inside the sidebar scroll container.
 */
function getListContainer(scrollContainer) {
  if (!scrollContainer) return null;
  return scrollContainer.firstElementChild || null;
}

/**
 * Check whether the sidebar is currently in "Projects" view.
 */
function isProjectsViewActive(listContainer) {
  if (!listContainer) return false;
  const mainHeader = listContainer.querySelector(SELECTORS.mainSectionHeader);
  if (!mainHeader) return false;
  const title = (mainHeader.getAttribute('data-title') || mainHeader.textContent || '').trim();
  const lower = title.toLowerCase();
  return lower === 'projects' || title === '项目';
}

/**
 * Return all native (React-managed) rows sorted by their numeric `data-index`.
 */
function getNativeRows(listContainer) {
  if (!listContainer) return [];
  const rows = Array.from(listContainer.querySelectorAll(SELECTORS.nativeRow));
  rows.sort((a, b) => Number(a.getAttribute('data-index')) - Number(b.getAttribute('data-index')));
  return rows;
}

/**
 * Extract the clean display title of a conversation row.
 */
function getConversationTitle(rowEl) {
  const convEl = rowEl.querySelector(SELECTORS.conversationRow) || rowEl;
  // Prefer the first meaningful text span/link inside the conversation row, avoiding shortcut badges ("Ctrl+1") and timestamps
  const text = (convEl.innerText || convEl.textContent || '').trim();
  if (!text) return '';
  return text.split('\n')[0].trim();
}

/**
 * Classify a native row element into one of:
 * - 'section' (e.g. Pinned, Projects)
 * - 'project' (a workspace/project folder header)
 * - 'conversation' (a conversation entry)
 * - 'spacer' (visual gap row)
 */
function classifyRow(rowEl) {
  const index = Number(rowEl.getAttribute('data-index'));
  const nativeY = parseTranslateY(rowEl);
  const rectHeight = rowEl.getBoundingClientRect().height;
  const height = rectHeight > 0 ? Math.round(rectHeight) : (Number(rowEl.dataset.mavityNativeH) || 33);

  const sectionHeader = rowEl.querySelector(SELECTORS.sectionHeader);
  if (sectionHeader) {
    const isPinnedHdr =
      Boolean(rowEl.querySelector('[data-testid="pinned-section-header"]')) ||
      sectionHeader.getAttribute('data-testid') === 'pinned-section-header' ||
      /pinned/i.test(sectionHeader.getAttribute('data-section-id') || '');
    return {
      type: 'section',
      el: rowEl,
      index,
      nativeY,
      height,
      sectionId: isPinnedHdr ? 'pinned-section-header' : (sectionHeader.getAttribute('data-section-id') || ''),
      sectionTitle: (sectionHeader.getAttribute('data-title') || sectionHeader.textContent || '').trim()
    };
  }

  const projectHeader = rowEl.querySelector(SELECTORS.projectHeader);
  if (projectHeader) {
    const nameEl = projectHeader.querySelector(SELECTORS.projectHeaderName);
    const label = (
      projectHeader.getAttribute('data-project-label') ||
      (nameEl && nameEl.textContent) ||
      projectHeader.textContent ||
      ''
    ).trim();

    return {
      type: 'project',
      el: rowEl,
      index,
      nativeY,
      height,
      projectLabel: label,
      expanded: projectHeader.getAttribute('aria-expanded') !== 'false'
    };
  }

  const convRow = rowEl.querySelector(SELECTORS.conversationRow);
  if (convRow) {
    const cascadeEl = convRow.hasAttribute('data-cascade-id')
      ? convRow
      : convRow.querySelector('[data-cascade-id]');
    return {
      type: 'conversation',
      el: rowEl,
      index,
      nativeY,
      height,
      cascadeId: cascadeEl ? cascadeEl.getAttribute('data-cascade-id') : null,
      title: getConversationTitle(rowEl)
    };
  }

  return {
    type: 'spacer',
    el: rowEl,
    index,
    nativeY,
    height
  };
}

/**
 * Extract the active conversation UUID from the current URL (`/c/<uuid>`).
 */
function getActiveConversationId() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : null;
}

const IGNORED_MENTION_FOLDERS = new Set([
  'src', 'scripts', 'script', 'node_modules', 'dist', 'build', 'out',
  'data', 'assets', 'public', 'static', 'docs', 'doc', 'test', 'tests',
  '__tests__', 'lib', 'utils', 'config', 'configs', 'bin', 'tmp', 'temp'
]);

function isIgnoredMentionFolder(name) {
  if (!name) return true;
  const trimmed = String(name).trim();
  if (!trimmed) return true;
  // Ignore dot-folders (.agents, .agent, .git, .vscode) and underscore-prefixed template/system folders
  if (trimmed.startsWith('.') || trimmed.startsWith('_')) return true;
  return IGNORED_MENTION_FOLDERS.has(trimmed.toLowerCase());
}

/**
 * Detect a subfolder name from `@`-mentioned folders/files in the active chat.
 * E.g. `file:///.../小说创作总工作区/认亲宴刚端茶，我把全豪门黑料投了屏` -> `认亲宴刚端茶，我把全豪门黑料投了屏`.
 */
function detectActiveChatMentionFolder(projectLabel) {
  const mentions = Array.from(document.querySelectorAll(SELECTORS.mentionUri));
  if (mentions.length === 0) return null;

  function extractSubfolderFromUri(uri, isFolderIcon) {
    if (!uri) return null;
    let decoded = '';
    try {
      decoded = decodeURIComponent(uri);
    } catch (_) {
      decoded = uri;
    }
    const clean = decoded.replace(/^file:\/+/i, '').replace(/\\/g, '/').replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts.length === 0) return null;

    if (projectLabel) {
      const projIdx = parts.lastIndexOf(projectLabel);
      if (projIdx !== -1 && projIdx + 1 < parts.length) {
        const nextSeg = parts[projIdx + 1];
        if (isIgnoredMentionFolder(nextSeg)) return null;
        // If there is a segment after nextSeg, nextSeg is definitely a subfolder;
        // otherwise accept nextSeg if it's a folder mention (no file extension or has folder icon).
        if (projIdx + 2 < parts.length || isFolderIcon || !/\.[a-z0-9]{1,6}$/i.test(nextSeg)) {
          return nextSeg;
        }
        return null;
      }
    }

    if (isFolderIcon) {
      const last = parts[parts.length - 1];
      return isIgnoredMentionFolder(last) ? null : last;
    }
    return null;
  }

  // Priority 1: Explicit folder mentions
  for (const el of mentions) {
    const isFolder = Boolean(el.querySelector('img[src*="folder"]'));
    if (!isFolder) continue;
    const uri = el.getAttribute('data-uri');
    const folder = extractSubfolderFromUri(uri, true);
    if (folder && folder !== projectLabel) return folder;
  }

  // Priority 2: File mentions nested inside a subfolder of the current project
  if (projectLabel) {
    for (const el of mentions) {
      const uri = el.getAttribute('data-uri');
      const folder = extractSubfolderFromUri(uri, false);
      if (folder && folder !== projectLabel) return folder;
    }
  }

  return null;
}

module.exports = {
  SELECTORS,
  parseTranslateY,
  getScrollContainer,
  getListContainer,
  isProjectsViewActive,
  getNativeRows,
  getConversationTitle,
  classifyRow,
  getActiveConversationId,
  detectActiveChatMentionFolder,
  isIgnoredMentionFolder
};
