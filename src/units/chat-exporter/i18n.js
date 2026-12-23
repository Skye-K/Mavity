'use strict';

const MESSAGES = {
  en: {
    panelTitle: 'Export Conversation',
    close: 'Close',
    downloadMd: 'Download Markdown (.md)',
    copyMd: 'Copy Markdown',
    copied: 'Copied to Clipboard',
    downloadPng: 'Export Share Image (.png)',
    exporting: 'Rendering...',
    exported: 'Downloaded',
    noMessages: 'No messages found in the current conversation.',
    userLabel: 'User',
    assistantLabel: 'Antigravity',
    stats: (u, a) => u + ' user · ' + a + ' assistant messages',
    footerBrand: 'Exported with Mavity'
  },
  zh: {
    panelTitle: '导出当前对话',
    close: '关闭',
    downloadMd: '下载 Markdown (.md)',
    copyMd: '复制 Markdown',
    copied: '已复制到剪贴板',
    downloadPng: '导出分享长图 (.png)',
    exporting: '正在渲染...',
    exported: '已开始下载',
    noMessages: '当前对话暂无可导出内容',
    userLabel: '用户',
    assistantLabel: 'Antigravity',
    stats: (u, a) => u + ' 条提问 · ' + a + ' 条回复',
    footerBrand: '由 Mavity 导出'
  }
};

module.exports = { MESSAGES };
