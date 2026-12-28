/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const { MESSAGES } = require('./i18n.js');

const DEFAULT_CONFIG = {
  storageKey: 'mavity:usage-dashboard:stats'
};

function todayKey(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function loadStats(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return {
        days: parsed.days || {},
        projects: parsed.projects || {},
        seenConvWordCounts: parsed.seenConvWordCounts || {}
      };
    }
  } catch (_) {}
  return { days: {}, projects: {}, seenConvWordCounts: {} };
}

function saveStats(storageKey, stats) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(stats));
  } catch (_) {}
}

function countWords(text) {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[a-zA-Z0-9_]+/g) || []).length;
  return cjk + latin;
}

function formatCompact(n) {
  if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function formatMinutes(mins) {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? h + 'h ' + m + 'm' : h + 'h';
  }
  return mins + 'm';
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function detectActiveProject() {
  const crumb = document.querySelector('[data-testid="breadcrumb-segment"][aria-label^="Project:"]');
  if (crumb) {
    const name = (crumb.textContent || '').trim();
    if (name && name.toLowerCase() !== 'outside of project') return name;
  }
  const parts = String(document.title || '').split(' - ');
  if (parts.length >= 3 && parts[parts.length - 1].toLowerCase() === 'antigravity') {
    const p = parts[parts.length - 2].trim();
    if (p && p.toLowerCase() !== 'outside of project') return p;
  }
  return 'General';
}

function getActiveConvId() {
  const m = (location.pathname || '').match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : null;
}

/**
 * Read real per-project conversation counts directly from Antigravity's Redux store
 * (immune to sidebar virtual-scroll truncation), falling back to DOM scan if store is unavailable.
 */
function scanSidebarProjectCounts() {
  const counts = {};
  const st = window.__MAVITY__ && typeof window.__MAVITY__.getHostState === 'function'
    ? window.__MAVITY__.getHostState()
    : null;
  if (st && st.sidebarProjects && Array.isArray(st.sidebarProjects.projects)) {
    const byProject = st.trajectorySummaries &&
      st.trajectorySummaries.indexes &&
      st.trajectorySummaries.indexes.byProject;
    for (const p of st.sidebarProjects.projects) {
      if (!p || !p.id || !p.name || p.id === 'outside-of-project' || p.id === 'default-cli-project') continue;
      const entry = byProject ? (byProject instanceof Map ? byProject.get(p.id) : byProject[p.id]) : null;
      const cnt = !entry
        ? 0
        : (Array.isArray(entry) ? entry.length : (entry instanceof Set || entry instanceof Map ? entry.size : (typeof entry === 'object' ? Object.keys(entry).length : 0)));
      if (cnt > 0) counts[p.name] = cnt;
    }
    if (Object.keys(counts).length > 0) return counts;
  }

  const sc = document.querySelector('[data-testid="conversation-list-sidebar"]');
  if (!sc || !sc.firstElementChild) return counts;
  const rows = Array.from(sc.firstElementChild.querySelectorAll(':scope > div[data-index]:not([data-mavity-node="true"])'));
  rows.sort((a, b) => Number(a.getAttribute('data-index')) - Number(b.getAttribute('data-index')));

  let currentProj = null;
  for (const r of rows) {
    const ph = r.querySelector('[data-testid="project-header"]');
    if (ph) {
      currentProj = (ph.getAttribute('data-project-label') || ph.textContent || '').trim();
      if (currentProj && !counts[currentProj]) counts[currentProj] = 0;
      continue;
    }
    if (currentProj && r.querySelector('[data-testid="conversation-row-sidebar"]')) {
      counts[currentProj] = (counts[currentProj] || 0) + 1;
    }
  }
  return counts;
}

let instance = null;

function mount(ctx) {
  const cfg = Object.assign({}, DEFAULT_CONFIG, ctx.config || {});
  const t = ctx.createTranslator(MESSAGES);
  let stats = loadStats(cfg.storageKey);
  let panelOpen = false;
  let lastInteractionAt = Date.now();

  function ensureDay(key) {
    if (!stats.days[key]) {
      stats.days[key] = { focusMinutes: 0, words: 0, messages: 0 };
    }
    return stats.days[key];
  }

  function ensureProject(name) {
    if (!stats.projects[name]) {
      stats.projects[name] = { focusMinutes: 0, words: 0, messages: 0, chats: 0 };
    }
    return stats.projects[name];
  }

  function sampleActiveConversation() {
    const cid = getActiveConvId();
    const proj = detectActiveProject();
    const today = ensureDay(todayKey());
    const pObj = ensureProject(proj);

    // Sync sidebar project counts if visible
    const sbCounts = scanSidebarProjectCounts();
    for (const [pName, c] of Object.entries(sbCounts)) {
      const target = ensureProject(pName);
      if (c > 0) target.chats = Math.max(target.chats || 0, c);
    }

    if (cid) {
      const msgEls = document.querySelectorAll('[data-testid="user-message-content"], [data-testid="planner-response-text"] [data-markdown-root]');
      let curWords = 0;
      msgEls.forEach((el) => { curWords += countWords(el.innerText || el.textContent || ''); });
      const curMsgs = msgEls.length;

      const prev = stats.seenConvWordCounts[cid] || { words: 0, msgs: 0 };
      const deltaWords = Math.max(0, curWords - prev.words);
      const deltaMsgs = Math.max(0, curMsgs - prev.msgs);

      if (deltaWords > 0 || deltaMsgs > 0) {
        today.words += deltaWords;
        today.messages += deltaMsgs;
        pObj.words += deltaWords;
        pObj.messages += deltaMsgs;
        stats.seenConvWordCounts[cid] = { words: Math.max(prev.words, curWords), msgs: Math.max(prev.msgs, curMsgs) };
        saveStats(cfg.storageKey, stats);
      }
    }
  }

  function markInteraction() {
    lastInteractionAt = Date.now();
  }
  window.addEventListener('pointerdown', markInteraction, { passive: true });
  window.addEventListener('keydown', markInteraction, { passive: true });

  // Focus minute ticker (1 min intervals while tab visible & recently active)
  const focusTimer = setInterval(() => {
    sampleActiveConversation();
    if (document.visibilityState === 'visible' && Date.now() - lastInteractionAt < 180000) {
      const today = ensureDay(todayKey());
      const pObj = ensureProject(detectActiveProject());
      today.focusMinutes += 1;
      pObj.focusMinutes += 1;
      saveStats(cfg.storageKey, stats);
      updateTopPill();
      if (panelOpen) renderPanel();
    }
  }, 60000);

  // Initial sample shortly after mount
  setTimeout(() => {
    sampleActiveConversation();
    saveStats(cfg.storageKey, stats);
    updateTopPill();
  }, 1200);

  function computeSummary() {
    let totalMinutes = 0;
    let totalWords = 0;
    let totalMsgs = 0;
    for (const d of Object.values(stats.days)) {
      totalMinutes += d.focusMinutes || 0;
      totalWords += d.words || 0;
      totalMsgs += d.messages || 0;
    }

    // Streak calculation (consecutive days ending today or yesterday)
    let streak = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const rec = stats.days[todayKey(d)];
      const active = rec && ((rec.focusMinutes || 0) > 0 || (rec.words || 0) > 0 || (rec.messages || 0) > 0);
      if (active) streak++;
      else if (i > 0) break;
    }

    const projectEntries = Object.entries(stats.projects)
      .map(([name, data]) => ({
        name,
        chats: data.chats || 0,
        words: data.words || 0,
        focusMinutes: data.focusMinutes || 0,
        score: (data.chats || 0) * 10 + (data.focusMinutes || 0) * 2 + Math.round((data.words || 0) / 500)
      }))
      .filter((p) => p.score > 0 || p.chats > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return {
      totalMinutes,
      totalWords,
      totalMsgs,
      streak,
      projectCount: Object.keys(stats.projects).filter((k) => k !== 'General' || stats.projects[k].words > 0).length,
      projectEntries
    };
  }

  function getHeatmapDays() {
    const cells = [];
    const now = new Date();
    // 12 weeks = 84 days aligned to today
    let maxScore = 1;
    const raw = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = todayKey(d);
      const rec = stats.days[key] || { focusMinutes: 0, words: 0, messages: 0 };
      const score = (rec.focusMinutes || 0) * 5 + Math.round((rec.words || 0) / 200) + (rec.messages || 0) * 2;
      if (score > maxScore) maxScore = score;
      raw.push({ key, rec, score, dayLabel: (d.getMonth() + 1) + '/' + d.getDate() });
    }
    for (const item of raw) {
      let lvl = 0;
      if (item.score > 0) {
        const ratio = item.score / maxScore;
        lvl = ratio > 0.75 ? 4 : ratio > 0.45 ? 3 : ratio > 0.2 ? 2 : 1;
      }
      cells.push(Object.assign({}, item, { lvl }));
    }
    return cells;
  }

  function exportStatsPng() {
    const summary = computeSummary();
    const cells = getHeatmapDays();
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--background').trim() || '#ffffff';
    const fg = cs.getPropertyValue('--foreground').trim() || '#0a0a0c';
    const muted = cs.getPropertyValue('--muted-foreground').trim() || '#71717a';
    const primary = cs.getPropertyValue('--primary').trim() || '#2f75c3';

    const w = 680;
    const h = 340;
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const c = canvas.getContext('2d');
    c.scale(scale, scale);

    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    c.fillStyle = fg;
    c.font = 'bold 18px system-ui, -apple-system, "Microsoft YaHei", sans-serif';
    c.fillText('Mavity · ' + t('panelTitle'), 28, 38);

    c.fillStyle = muted;
    c.font = '12px system-ui, sans-serif';
    c.fillText(todayKey(), w - 105, 36);

    // KPI boxes
    const kpis = [
      [formatMinutes(summary.totalMinutes), t('kpiFocus')],
      [formatCompact(summary.totalWords), t('kpiWords')],
      [String(summary.projectCount), t('kpiProjects')],
      [summary.streak + t('dayUnit'), t('kpiStreak')]
    ];
    kpis.forEach(([val, lbl], idx) => {
      const bx = 28 + idx * 158;
      c.fillStyle = 'rgba(128,128,128,0.08)';
      c.fillRect(bx, 58, 146, 62);
      c.fillStyle = primary;
      c.font = 'bold 20px system-ui, sans-serif';
      c.fillText(val, bx + 14, 88);
      c.fillStyle = muted;
      c.font = '11px system-ui, "Microsoft YaHei", sans-serif';
      c.fillText(lbl, bx + 14, 108);
    });

    // Heatmap grid (12 cols x 7 rows)
    c.fillStyle = muted;
    c.font = '600 11px system-ui, "Microsoft YaHei", sans-serif';
    c.fillText(t('heatmapTitle'), 28, 148);

    const alphas = [0.08, 0.28, 0.52, 0.78, 1.0];
    cells.forEach((cell, i) => {
      const col = Math.floor(i / 7);
      const row = i % 7;
      const x = 28 + col * 20;
      const y = 160 + row * 20;
      c.globalAlpha = alphas[cell.lvl];
      c.fillStyle = cell.lvl === 0 ? muted : primary;
      c.fillRect(x, y, 15, 15);
    });
    c.globalAlpha = 1;

    // Top projects on right side
    c.fillStyle = muted;
    c.font = '600 11px system-ui, "Microsoft YaHei", sans-serif';
    c.fillText(t('projectsTitle'), 300, 148);
    summary.projectEntries.slice(0, 5).forEach((p, idx) => {
      const py = 172 + idx * 28;
      c.fillStyle = fg;
      c.font = '12px system-ui, "Microsoft YaHei", sans-serif';
      c.fillText(p.name.slice(0, 22), 300, py);
      c.fillStyle = muted;
      c.font = '11px system-ui, sans-serif';
      c.fillText(p.chats + ' ' + t('chatsUnit'), 585, py);
    });

    const a = document.createElement('a');
    a.download = 'mavity-stats-' + todayKey() + '.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const panel = document.createElement('div');
  panel.id = 'mavity-stats-panel';

  const topPill = document.createElement('button');
  topPill.id = 'mavity-stats-top-pill';
  topPill.type = 'button';
  topPill.title = t('panelTitle');

  function updateTopPill() {
    const today = ensureDay(todayKey());
    const summary = computeSummary();
    topPill.innerHTML =
      ctx.icon('bar-chart', { size: 13 }) +
      '<span class="mavity-ud-pill-val">' + formatMinutes(today.focusMinutes || 0) + '</span>' +
      '<span class="mavity-ud-pill-sep">·</span>' +
      '<span class="mavity-ud-pill-val">' + formatCompact(today.words || 0) + '</span>' +
      '<span class="mavity-ud-pill-sep">·</span>' +
      '<span class="mavity-ud-pill-val">' + summary.streak + t('dayUnit') + '</span>';
  }

  function mountTopPill() {
    const toolbar = document.querySelector('[data-testid="pane-titlebar-toolbar"]');
    if (!toolbar) return;
    if (topPill.parentElement !== toolbar) {
      toolbar.prepend(topPill);
    }
    updateTopPill();
  }

  topPill.addEventListener('click', (ev) => {
    ev.stopPropagation();
    setOpen(!panelOpen);
  });

  const pillAttachTimer = setInterval(mountTopPill, 2000);
  mountTopPill();

  function renderPanel() {
    sampleActiveConversation();
    const summary = computeSummary();
    const cells = getHeatmapDays();
    const last7 = cells.slice(-7);
    const maxWeekScore = Math.max(1, ...last7.map((c) => c.score));
    const maxProjScore = Math.max(1, ...summary.projectEntries.map((p) => p.score));

    const heatmapHtml = cells.map((c) =>
      '<div class="mavity-ud-cell" data-lvl="' + c.lvl + '" title="' +
        escapeHtml(t('dayTooltip', c.key, c.rec.focusMinutes || 0, c.rec.words || 0, c.rec.messages || 0)) +
      '"></div>'
    ).join('');

    const weekHtml = last7.map((c) => {
      const pct = Math.max(8, Math.round((c.score / maxWeekScore) * 100));
      return (
        '<div class="mavity-ud-bar-col" title="' + escapeHtml(t('dayTooltip', c.key, c.rec.focusMinutes || 0, c.rec.words || 0, c.rec.messages || 0)) + '">' +
          '<div class="mavity-ud-bar" style="height:' + (c.score > 0 ? pct : 6) + '%"></div>' +
          '<span class="mavity-ud-bar-day">' + c.dayLabel + '</span>' +
        '</div>'
      );
    }).join('');

    const projectsHtml = summary.projectEntries.length > 0
      ? summary.projectEntries.map((p) => {
          const pct = Math.max(6, Math.round((p.score / maxProjScore) * 100));
          const meta = (p.chats > 0 ? p.chats + ' ' + t('chatsUnit') : '') +
            (p.words > 0 ? (p.chats > 0 ? ' · ' : '') + formatCompact(p.words) : '');
          return (
            '<div class="mavity-ud-proj-row">' +
              '<div class="mavity-ud-proj-head">' +
                '<span class="mavity-ud-proj-name" title="' + escapeHtml(p.name) + '">' + escapeHtml(p.name) + '</span>' +
                '<span class="mavity-ud-proj-meta">' + escapeHtml(meta) + '</span>' +
              '</div>' +
              '<div class="mavity-ud-proj-track"><div class="mavity-ud-proj-fill" style="width:' + pct + '%"></div></div>' +
            '</div>'
          );
        }).join('')
      : '<div style="font-size:11px;color:var(--muted-foreground)">' + t('projectsEmpty') + '</div>';

    panel.innerHTML =
      '<div class="mavity-ud-header">' +
        '<div class="mavity-ud-title">' + ctx.icon('bar-chart', { size: 14 }) + '<span>' + t('panelTitle') + '</span></div>' +
        '<button type="button" class="mavity-ud-close" data-action="close" title="' + t('close') + '">' + ctx.icon('close', { size: 13 }) + '</button>' +
      '</div>' +
      '<div class="mavity-ud-kpis">' +
        '<div class="mavity-ud-kpi"><div class="mavity-ud-kpi-val">' + formatMinutes(summary.totalMinutes) + '</div><div class="mavity-ud-kpi-lbl">' + t('kpiFocus') + '</div></div>' +
        '<div class="mavity-ud-kpi"><div class="mavity-ud-kpi-val">' + formatCompact(summary.totalWords) + '</div><div class="mavity-ud-kpi-lbl">' + t('kpiWords') + '</div></div>' +
        '<div class="mavity-ud-kpi"><div class="mavity-ud-kpi-val">' + summary.projectCount + '</div><div class="mavity-ud-kpi-lbl">' + t('kpiProjects') + '</div></div>' +
        '<div class="mavity-ud-kpi"><div class="mavity-ud-kpi-val">' + summary.streak + t('dayUnit') + '</div><div class="mavity-ud-kpi-lbl">' + t('kpiStreak') + '</div></div>' +
      '</div>' +
      '<div class="mavity-ud-section">' +
        '<div class="mavity-ud-sec-head"><span class="mavity-ud-label">' + t('heatmapTitle') + '</span></div>' +
        '<div class="mavity-ud-heatmap-box">' +
          '<div class="mavity-ud-heatmap">' + heatmapHtml + '</div>' +
          '<div class="mavity-ud-legend">' +
            '<span>' + t('less') + '</span>' +
            '<div class="mavity-ud-cell" data-lvl="0"></div>' +
            '<div class="mavity-ud-cell" data-lvl="1"></div>' +
            '<div class="mavity-ud-cell" data-lvl="2"></div>' +
            '<div class="mavity-ud-cell" data-lvl="3"></div>' +
            '<div class="mavity-ud-cell" data-lvl="4"></div>' +
            '<span>' + t('more') + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="mavity-ud-section">' +
        '<div class="mavity-ud-sec-head"><span class="mavity-ud-label">' + t('weekTitle') + '</span></div>' +
        '<div class="mavity-ud-week">' + weekHtml + '</div>' +
      '</div>' +
      '<div class="mavity-ud-section">' +
        '<div class="mavity-ud-sec-head"><span class="mavity-ud-label">' + t('projectsTitle') + '</span></div>' +
        '<div class="mavity-ud-proj-list">' + projectsHtml + '</div>' +
      '</div>' +
      '<div class="mavity-ud-footer">' +
        '<span>' + t('savedHint') + '</span>' +
        '<div style="display:flex;gap:5px">' +
          '<button type="button" class="mavity-ud-btn" data-action="export-png">' + ctx.icon('image', { size: 12 }) + '<span>' + t('exportCard') + '</span></button>' +
          '<button type="button" class="mavity-ud-btn" data-action="reset">' + ctx.icon('reset', { size: 12 }) + '<span>' + t('reset') + '</span></button>' +
        '</div>' +
      '</div>';
  }

  function setOpen(open) {
    panelOpen = Boolean(open);
    panel.classList.toggle('mavity-panel-open', panelOpen);
    topPill.classList.toggle('mavity-open', panelOpen);
    if (panelOpen) {
      renderPanel();
      updateTopPill();
    }
  }

  panel.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'close') setOpen(false);
    else if (action === 'export-png') exportStatsPng();
    else if (action === 'reset') {
      stats = { days: {}, projects: {}, seenConvWordCounts: {} };
      saveStats(cfg.storageKey, stats);
      renderPanel();
    }
  });

  function onDocumentClick(ev) {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || topPill.contains(ev.target)) return;
    if (ev.target.closest('#mavity-control-center, #mavity-status-badge')) return;
    setOpen(false);
  }
  document.addEventListener('click', onDocumentClick);

  document.body.appendChild(panel);

  window.__MAVITY_STATS__ = {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!panelOpen),
    getStats: () => computeSummary(),
    exportPng: exportStatsPng
  };

  instance = {
    cleanup() {
      clearInterval(focusTimer);
      clearInterval(pillAttachTimer);
      window.removeEventListener('pointerdown', markInteraction);
      window.removeEventListener('keydown', markInteraction);
      document.removeEventListener('click', onDocumentClick);
      topPill.remove();
      panel.remove();
      delete window.__MAVITY_STATS__;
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
  name: 'usage-dashboard',
  mount,
  unmount
};
