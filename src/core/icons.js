/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

/**
 * Mavity Unified Icon System
 *
 * Design specification (aligned with Antigravity's native outline iconography):
 * - Grid: 16x16 viewBox ("0 0 16 16")
 * - Style: minimalist geometric outline (fill="none", stroke="currentColor")
 * - Stroke: 1.4px, round linecap, round linejoin
 *
 * All units should render icons via `ctx.icon(name, { size, className })`
 * instead of embedding ad-hoc SVGs or Unicode symbols.
 */

const ICON_PATHS = {
  'chevron-right': '<path d="M6 3.75 10.25 8 6 12.25"/>',
  'chevron-down': '<path d="M3.75 6 8 10.25 12.25 6"/>',
  'folder': '<path d="M1.75 4.25A1.5 1.5 0 0 1 3.25 2.75h3.1l1.4 1.5h5A1.5 1.5 0 0 1 14.25 5.75v6a1.5 1.5 0 0 1-1.5 1.5h-9.5a1.5 1.5 0 0 1-1.5-1.5v-7.5Z"/>',
  'palette': '<path d="M8 2a6 6 0 1 0 0 12h.8a1.4 1.4 0 0 0 1.4-1.4c0-.38-.15-.74-.4-1a1.2 1.2 0 0 1 .85-2.05H12a2 2 0 0 0 2-2A5.55 5.55 0 0 0 8 2Z"/><circle cx="5.2" cy="7.2" r="0.6" fill="currentColor" stroke="none"/><circle cx="7.4" cy="5.2" r="0.6" fill="currentColor" stroke="none"/><circle cx="10.2" cy="5.8" r="0.6" fill="currentColor" stroke="none"/>',
  'upload': '<path d="M8 10.25v-6.5M5.25 6.25 8 3.5l2.75 2.75"/><path d="M2.5 10.75v1.5a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-1.5"/>',
  'download': '<path d="M8 3.25v6.5M5.25 7.25 8 10l2.75-2.75"/><path d="M2.5 10.75v1.5a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-1.5"/>',
  'close': '<path d="M4 4l8 8M12 4l-8 8"/>',
  'reset': '<path d="M3.25 7.25A4.75 4.75 0 1 1 4.6 11.1"/><path d="M3 4v3.25h3.25"/>',
  'image': '<rect x="2" y="2.75" width="12" height="10.5" rx="1.75"/><circle cx="5.75" cy="6.25" r="1"/><path d="M2.5 11.25 6 7.75l2.5 2.5 2-2 3 3"/>',
  'layers': '<path d="M8 2.25 2.25 5.5 8 8.75 13.75 5.5 8 2.25Z"/><path d="M2.25 8.5 8 11.75 13.75 8.5"/><path d="M2.25 11.25 8 14.25 13.75 11.25"/>',
  'list': '<path d="M5.5 4.25h8M5.5 8h8M5.5 11.75h8"/><circle cx="2.75" cy="4.25" r="0.65" fill="currentColor" stroke="none"/><circle cx="2.75" cy="8" r="0.65" fill="currentColor" stroke="none"/><circle cx="2.75" cy="11.75" r="0.65" fill="currentColor" stroke="none"/>',
  'bookmark': '<path d="M4.25 2.75h7.5a1 1 0 0 1 1 1v10l-4.75-2.6-4.75 2.6v-10a1 1 0 0 1 1-1Z"/>',
  'file-text': '<path d="M4 2.25h5.25L12.5 5.5v8.25a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.25a1 1 0 0 1 1-1Z"/><path d="M9 2.5v3.25h3.25M5.5 8.25h5M5.5 10.75h3.5"/>',
  'copy': '<rect x="5.5" y="5.5" width="7.75" height="7.75" rx="1.25"/><path d="M3.75 10.5H3.5a1.25 1.25 0 0 1-1.25-1.25V3.5A1.25 1.25 0 0 1 3.5 2.25h5.75A1.25 1.25 0 0 1 10.5 3.5v.25"/>',
  'check': '<path d="M3.25 8.5 6.5 11.75 12.75 4.5"/>',
  'sliders': '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.25" fill="currentColor"/><circle cx="10.5" cy="8" r="1.25" fill="currentColor"/><circle cx="6.75" cy="11.5" r="1.25" fill="currentColor"/>',
  'globe': '<circle cx="8" cy="8" r="5.75"/><path d="M2.5 8h11M8 2.25a8.5 8.5 0 0 1 0 11.5M8 2.25a8.5 8.5 0 0 0 0 11.5"/>',
  'sidebar': '<rect x="2" y="2.75" width="12" height="10.5" rx="1.5"/><path d="M6 2.75v10.5"/>',
  'book-open': '<path d="M2 3.5h4.25A2.25 2.25 0 0 1 8 5.25v8a1.75 1.75 0 0 0-1.75-1.5H2V3.5Z"/><path d="M14 3.5H9.75A2.25 2.25 0 0 0 8 5.25v8a1.75 1.75 0 0 1 1.75-1.5H14V3.5Z"/>',
  'calendar': '<rect x="2.25" y="3.25" width="11.5" height="10.5" rx="1.75"/><path d="M2.25 6.75h11.5M5.25 2v2.25M10.75 2v2.25"/>',
  'refresh': '<path d="M13.25 8a5.25 5.25 0 1 1-1.3-3.45"/><path d="M13.25 2.75v2.75H10.5"/>',
  'plus': '<path d="M8 3.25v9.5M3.25 8h9.5"/>',
  'trash': '<path d="M3.25 4.5h9.5M6 4.5V3.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 .75.75V4.5M4.5 4.5l.6 8.25a1 1 0 0 0 1 .95h3.8a1 1 0 0 0 1-.95l.6-8.25"/>',
  'folder-open': '<path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.8l1.3 1.4h4.9A1.5 1.5 0 0 1 14 5.9V7H3.6a1.5 1.5 0 0 0-1.45 1.12L1.5 10.5V4.5Z"/><path d="M2.2 12.75 3.4 7.8a1 1 0 0 1 .97-.8h9.88a.8.8 0 0 1 .78 1l-1.15 4.75a1.2 1.2 0 0 1-1.17.92H3.15a1 1 0 0 1-.95-.92Z"/>',
  'external-link': '<path d="M9.5 2.75h3.75V6.5M13 3 7.5 8.5"/><path d="M12.25 9.25v2.5a1.5 1.5 0 0 1-1.5 1.5h-6.5a1.5 1.5 0 0 1-1.5-1.5v-6.5a1.5 1.5 0 0 1 1.5-1.5h2.5"/>',
  'arrow-left': '<path d="M12.5 8H3.5M7 4.25 3.25 8 7 11.75"/>',
  'search': '<circle cx="7.25" cy="7.25" r="4.75"/><path d="m10.75 10.75 2.75 2.75"/>',
  'command': '<path d="M5.5 5.5a1.75 1.75 0 1 1 1.75-1.75v8.5a1.75 1.75 0 1 1-1.75-1.75h5a1.75 1.75 0 1 1-1.75 1.75v-8.5a1.75 1.75 0 1 1 1.75 1.75h-5Z"/>',
  'bar-chart': '<path d="M3 13.25h10M4.75 13.25V8.5M8 13.25V4.25M11.25 13.25V6.5"/>',
  'zap': '<path d="M8.75 2.25 3.5 9h4.25L7.25 13.75 12.5 7H8.25l.5-4.75Z"/>',
  'eye-off': '<path d="M2.25 2.25 13.75 13.75"/><path d="M6.5 6.6A2.25 2.25 0 0 0 9.4 9.5"/><path d="M4.3 4.8C2.9 5.7 2 7 2 8c0 1.4 2.5 4.25 6 4.25 1.1 0 2.1-.3 3-.8"/><path d="M6.3 3.95A6.7 6.7 0 0 1 8 3.75c3.5 0 6 2.85 6 4.25 0 .6-.5 1.5-1.4 2.35"/>',
  'activity': '<path d="M2 8h2.5l1.75-4.25L9.5 12.25 11.5 8H14"/>',
  'alert-circle': '<circle cx="8" cy="8" r="5.75"/><path d="M8 5.25v3.25"/><circle cx="8" cy="10.85" r="0.6" fill="currentColor" stroke="none"/>',
  'terminal': '<rect x="2" y="3" width="12" height="10" rx="1.75"/><path d="M4.75 6.25 7 8 4.75 9.75M8.5 9.75h2.75"/>',
  'heart': '<path d="M8 13.25S2.25 9.7 2.25 5.6A3.1 3.1 0 0 1 8 4.05a3.1 3.1 0 0 1 5.75 1.55c0 4.1-5.75 7.65-5.75 7.65Z"/>',
  'trophy': '<path d="M5 2.75h6v3.75a3 3 0 0 1-6 0V2.75Z"/><path d="M5 4H3a1.5 1.5 0 0 0 0 3h2M11 4h2a1.5 1.5 0 0 1 0 3h-2"/><path d="M8 9.5v3.25M5.5 13.25h5"/>',
  'coffee': '<path d="M2.75 6.25h7.75v4a3.25 3.25 0 0 1-3.25 3.25H6A3.25 3.25 0 0 1 2.75 10.25v-4Z"/><path d="M10.5 7h1.25a1.75 1.75 0 0 1 0 3.5H10.5"/><path d="M5 3.25v1.25M7.75 2.75v1.75"/>',
  'key': '<circle cx="5.5" cy="8.5" r="3.25"/><path d="m8 6.5 5.5-3.75M11.5 4.25l1.5 1.5M9.75 5.5l1.25 1.25"/>',
  'gauge': '<path d="M2.75 11.75a6 6 0 1 1 10.5 0"/><path d="M8 9.25 10.75 6"/><circle cx="8" cy="9.5" r="1.15" fill="currentColor" stroke="none"/>',
  'shield': '<path d="M8 2.25 3 4.25v3.6c0 3.1 2.15 5.25 5 6.15 2.85-.9 5-3.05 5-6.15v-3.6L8 2.25Z"/>',
  'sparkles': '<path d="M8 2.25 9.15 5.85 12.75 7 9.15 8.15 8 11.75 6.85 8.15 3.25 7 6.85 5.85 8 2.25Z"/><path d="M12.5 10.75l.55 1.7 1.7.55-1.7.55-.55 1.7-.55-1.7-1.7-.55 1.7-.55.55-1.7Z"/>',
  'scissors': '<circle cx="4.5" cy="4.75" r="1.75"/><circle cx="4.5" cy="11.25" r="1.75"/><path d="M6 5.75 13.25 11.5M6 10.25 13.25 4.5"/>',
  'shield-check': '<path d="M8 2.25 3 4.25v3.6c0 3.1 2.15 5.25 5 6.15 2.85-.9 5-3.05 5-6.15v-3.6L8 2.25Z"/><path d="m5.75 8.25 1.5 1.5 3-3.25"/>',
  'shield-alert': '<path d="M8 2.25 3 4.25v3.6c0 3.1 2.15 5.25 5 6.15 2.85-.9 5-3.05 5-6.15v-3.6L8 2.25Z"/><path d="M8 5.5v2.75"/><circle cx="8" cy="10.4" r="0.6" fill="currentColor" stroke="none"/>',
  'pause': '<rect x="4" y="3.25" width="2.75" height="9.5" rx="0.75"/><rect x="9.25" y="3.25" width="2.75" height="9.5" rx="0.75"/>',
  'play': '<path d="M4.75 3.5 12.5 8l-7.75 4.5V3.5Z"/>'
};

module.exports = {
  ICON_PATHS
};
