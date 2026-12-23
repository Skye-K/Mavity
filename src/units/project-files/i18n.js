'use strict';

const MESSAGES = {
  en: {
    fabLabel: 'Files',
    fabTooltip: 'Mavity Project Files — Browse & open active project folder',
    panelTitle: 'Project Files',
    close: 'Close',
    refresh: 'Refresh',
    openInExplorer: 'Open in Explorer',
    revealInExplorer: 'Show in Explorer',
    openFile: 'System Open',
    openInApp: 'Open in App',
    filterPlaceholder: 'Filter files...',
    backToParent: 'Up one level',
    backToList: 'Back',
    emptyDir: 'This folder is empty.',
    noProject: 'No active project detected for this conversation.',
    bridgeOffline: 'Local bridge is offline. Run `npm start` or `npm run bridge` to browse local project files.',
    folderNotFound: (name) => 'Could not locate folder "' + name + '" automatically.',
    bindPlaceholder: 'Paste local folder path (e.g. D:\\Work\\MyProject)...',
    bindBtn: 'Bind Folder',
    binaryPreview: 'Binary file — click "Open File" to view in your system app.',
    truncatedHint: 'Preview truncated at 32 KB.'
  },
  zh: {
    fabLabel: '文件',
    fabTooltip: 'Mavity 项目文件速览 — 查看并快速打开当前对话的项目文件夹',
    panelTitle: '项目文件',
    close: '关闭',
    refresh: '刷新',
    openInExplorer: '在资源管理器中打开',
    revealInExplorer: '在资源管理器中定位',
    openFile: '系统打开',
    openInApp: '原生打开',
    filterPlaceholder: '筛选文件名...',
    backToParent: '返回上一级',
    backToList: '返回',
    emptyDir: '当前文件夹为空',
    noProject: '当前对话未关联具体项目文件夹',
    bridgeOffline: '本地桥接服务未启动，请运行 `npm start` 或 `npm run bridge` 开启本地文件浏览。',
    folderNotFound: (name) => '未能自动找到文件夹「' + name + '」的本地路径。',
    bindPlaceholder: '粘贴该项目的本地路径（如 D:\\Work\\MyProject）...',
    bindBtn: '绑定路径',
    binaryPreview: '非文本文件，请点击「用系统默认程序打开」查看。',
    truncatedHint: '预览已截断（仅展示前 32 KB）。'
  }
};

module.exports = { MESSAGES };
