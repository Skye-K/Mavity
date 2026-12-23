'use strict';

const MESSAGES = {
  en: {
    panelTitle: 'Usage & Efficiency Dashboard',
    close: 'Close',
    kpiFocus: 'Focus Time',
    kpiWords: 'Words Generated',
    kpiProjects: 'Projects',
    kpiStreak: 'Active Streak',
    heatmapTitle: 'Activity Heatmap (12 Weeks)',
    less: 'Less',
    more: 'More',
    projectsTitle: 'Project Distribution',
    projectsEmpty: 'Switch sidebar to Projects view to count conversations per project.',
    weekTitle: 'Last 7 Days',
    chatsUnit: 'chats',
    minUnit: 'm',
    dayUnit: 'd',
    exportCard: 'Export Card (.png)',
    reset: 'Reset',
    savedHint: 'Tracked locally in browser',
    dayTooltip: (date, mins, words, msgs) => date + ' · ' + mins + 'm · ' + words + ' words · ' + msgs + ' msgs'
  },
  zh: {
    panelTitle: '个人效率与对话统计',
    close: '关闭',
    kpiFocus: '累计专注',
    kpiWords: '产出字数',
    kpiProjects: '活跃项目',
    kpiStreak: '连续活跃',
    heatmapTitle: '活跃热力图（近 12 周）',
    less: '少',
    more: '多',
    projectsTitle: '项目分布',
    projectsEmpty: '侧边栏切至 Projects 视图后将自动统计各项目对话数。',
    weekTitle: '近 7 天趋势',
    chatsUnit: '个对话',
    minUnit: '分钟',
    dayUnit: '天',
    exportCard: '导出统计卡片 (.png)',
    reset: '重置统计',
    savedHint: '纯本地统计，不上传任何数据',
    dayTooltip: (date, mins, words, msgs) => date + ' · 专注 ' + mins + ' 分钟 · ' + words + ' 字 · ' + msgs + ' 条消息'
  }
};

module.exports = { MESSAGES };
