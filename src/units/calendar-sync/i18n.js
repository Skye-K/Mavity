'use strict';

const MESSAGES = {
  en: {
    panelTitle: 'Calendar & Reminders Sync',
    close: 'Close',
    scanChat: 'Scan Chat',
    scannedAdded: (n) => n > 0 ? 'Added ' + n + ' item(s) from chat' : 'No new reminders found in chat',
    addPlaceholder: 'Add a reminder...',
    addBtn: 'Add',
    listSection: 'Reminders',
    empty: 'No reminders yet. Add one above or click "Scan Chat" to extract tasks from the current conversation.',
    exportSection: 'Apple Calendar / Reminders Sync',
    exportEvents: 'Export Calendar (.ics)',
    exportTodos: 'Export Reminders (.ics)',
    syncNow: 'Sync to Bridge',
    bridgeOnline: 'Sync Server Online',
    bridgeOffline: 'Start `npm run calendar-sync` for live iPhone/iCloud sync',
    syncedOk: (n) => 'Synced ' + n + ' item(s) to bridge',
    exportedOk: 'Downloaded .ics file',
    copyFeed: 'Copy Feed URL',
    feedCopied: 'Subscription URL copied',
    autoSyncLabel: 'Auto-sync on change',
    clearDone: 'Clear Done',
    watchedMdSection: 'Auto-Watched Markdown (One-Way → iOS)',
    watchedMdPlaceholder: 'Paste Markdown file path (e.g. 待办事项.md)...',
    addWatchBtn: 'Watch',
    mdSyncedBadge: 'MD'
  },
  zh: {
    panelTitle: '日历与提醒事项同步',
    close: '关闭',
    scanChat: '扫描当前对话',
    scannedAdded: (n) => n > 0 ? '已从对话提取 ' + n + ' 条提醒' : '当前对话未检测到新的待办/提醒',
    addPlaceholder: '输入提醒事项内容...',
    addBtn: '添加',
    listSection: '提醒列表',
    empty: '暂无提醒事项。可在上方手动添加，或点击「扫描当前对话」自动提取待办与时间。',
    exportSection: '同步至 Apple 日历 / 提醒事项',
    exportEvents: '导出日历日程 (.ics)',
    exportTodos: '导出提醒事项 (.ics)',
    syncNow: '立即同步',
    bridgeOnline: '本地同步服务已连接',
    bridgeOffline: '运行 `npm run calendar-sync` 开启 iPhone 订阅 / iCloud 实时同步',
    syncedOk: (n) => '已同步 ' + n + ' 条提醒到同步服务',
    exportedOk: '已下载 .ics 文件（可直接导入 Apple 日历/提醒事项）',
    copyFeed: '复制订阅地址',
    feedCopied: '已复制日历订阅 URL',
    autoSyncLabel: '变更时自动实时同步',
    clearDone: '清理已完成',
    watchedMdSection: '自动监听的待办 Markdown（单向 → iOS）',
    watchedMdPlaceholder: '粘贴待办 Markdown 文件路径（如 待办事项.md）...',
    addWatchBtn: '监听',
    mdSyncedBadge: 'MD'
  }
};

module.exports = { MESSAGES };
