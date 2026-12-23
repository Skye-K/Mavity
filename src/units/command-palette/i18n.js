'use strict';

const MESSAGES = {
  en: {
    placeholder: 'Search commands, files, chats, themes...',
    empty: 'No matching commands or items.',
    'cat.action': 'Commands',
    'cat.file': 'Project Files',
    'cat.chat': 'Conversations',
    'cat.theme': 'Themes',
    'cat.unit': 'Units',
    'cmd.theme': 'Open Theme & Wallpaper Studio',
    'cmd.files': 'Open Project Files Drawer',
    'cmd.outline': 'Toggle Chat Outline',
    'cmd.exportMd': 'Export Conversation as Markdown (.md)',
    'cmd.copyMd': 'Copy Conversation Markdown',
    'cmd.exportPng': 'Export Conversation as Share Image (.png)',
    'cmd.reading': 'Open Reading & Typography',
    'cmd.calendar': 'Open Calendar & Reminders Sync',
    'cmd.stats': 'Open Usage & Efficiency Dashboard',
    'cmd.control': 'Open Mavity Control Center',
    'cmd.langAuto': 'Language: Auto (Follow Antigravity)',
    'cmd.langEn': 'Language: English',
    'cmd.langZh': 'Language: 中文',
    themePrefix: 'Switch Theme: ',
    unitEnable: 'Enable Unit: ',
    unitDisable: 'Disable Unit: ',
    footerHint: '↑↓ Navigate  ·  ↵ Run  ·  Esc Close'
  },
  zh: {
    placeholder: '搜索指令、当前项目文件、对话、主题...',
    empty: '未找到匹配项',
    'cat.action': '快捷指令',
    'cat.file': '项目文件',
    'cat.chat': '切换对话',
    'cat.theme': '切换主题',
    'cat.unit': '功能单元',
    'cmd.theme': '打开主题与壁纸工坊',
    'cmd.files': '打开当前项目文件速览',
    'cmd.outline': '打开 / 收起对话大纲',
    'cmd.exportMd': '导出当前对话为 Markdown (.md)',
    'cmd.copyMd': '复制当前对话 Markdown',
    'cmd.exportPng': '导出当前对话为分享长图 (.png)',
    'cmd.reading': '打开阅读与排版微调',
    'cmd.calendar': '打开日历与提醒事项同步',
    'cmd.stats': '打开个人效率与对话统计看板',
    'cmd.control': '打开 Mavity 控制中心',
    'cmd.langAuto': '切换语言：跟随客户端',
    'cmd.langEn': '切换语言：English',
    'cmd.langZh': '切换语言：中文',
    themePrefix: '切换主题：',
    unitEnable: '启用单元：',
    unitDisable: '禁用单元：',
    footerHint: '↑↓ 选择  ·  ↵ 执行  ·  Esc 关闭'
  }
};

module.exports = { MESSAGES };
