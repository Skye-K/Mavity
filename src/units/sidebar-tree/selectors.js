'use strict';

/**
 * Centralized semantic DOM selectors for Antigravity's sidebar.
 * Avoids brittle hashed/generated class names; relies on data-testid,
 * data-* attributes, and structural roles.
 */

const SELECTORS = {
  scrollContainer: '[data-testid="conversation-list-sidebar"], [data-sidebar-scroll-container="true"]',
  sectionHeader: '[data-testid="section-header"]',
  mainSectionHeader: '[data-testid="section-header"][data-section-id="main-section-header"]',
  projectHeader: '[data-testid="project-header"]',
  projectHeaderName: '[data-testid="project-header-name"]',
  conversationRow: '[data-testid="conversation-row-sidebar"]',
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
  return title.toLowerCase() === 'projects';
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
    return {
      type: 'section',
      el: rowEl,
      index,
      nativeY,
      height,
      sectionId: sectionHeader.getAttribute('data-section-id') || '',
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
    return {
      type: 'conversation',
      el: rowEl,
      index,
      nativeY,
      height,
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

module.exports = {
  SELECTORS,
  parseTranslateY,
  getScrollContainer,
  getListContainer,
  isProjectsViewActive,
  getNativeRows,
  getConversationTitle,
  classifyRow
};
