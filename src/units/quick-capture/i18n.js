'use strict';

const MESSAGES = {
  en: {
    title: 'Quick Capture',
    placeholder: 'Type a reminder or idea...',
    modeChat: 'Send to Chat (AI Organize)',
    modeDirect: 'Write to Markdown Directly',
    dueLabel: 'Remind on',
    priorityLabel: 'Priority',
    priHigh: 'High',
    priMed: 'Medium',
    priLow: 'Low',
    autoSendLabel: 'Auto-send',
    silentLabel: 'Silent (stay here)',
    targetLabel: 'Target chat',
    targetCurrent: 'Current conversation',
    bindCurrentBtn: 'Use Current',
    switchingStatus: 'Delivering silently to target chat...',
    sentSilentOk: (name) => 'Sent silently to ' + name + ' (running in background)',
    switchFailedErr: 'Could not reach target chat. Cancelled to protect current context.',
    noTargetErr: 'Please select or bind a dedicated reminder chat first.',
    saveChatBtn: 'Send to Chat',
    saveDirectBtn: 'Save to Markdown',
    insertedOk: 'Inserted into chat composer',
    noComposerErr: 'Chat input box not found on current page.',
    savedOk: (file) => 'Saved to ' + file + ' & synced',
    bridgeErr: 'Local bridge offline or no Markdown file configured.',
    hint: 'Enter Submit · Esc Close',
    buildPrompt: (title) =>
      'Please normalize the following reminder (infer priority, reminder schedule/date, and action checklist) and append it to my todo Markdown file:\n' +
      title
  },
  zh: {
    title: '随手记 · 提醒事项',
    placeholder: '输入待办或灵感，默认交由对话规范化后写入待办...',
    modeChat: '发送到对话规范化',
    modeDirect: '直接写入 MD',
    dueLabel: '提醒日期',
    priorityLabel: '优先级',
    priHigh: '高',
    priMed: '中',
    priLow: '低',
    autoSendLabel: '自动发送',
    silentLabel: '静默投递（留在当前页）',
    targetLabel: '目标对话',
    targetCurrent: '当前所在对话',
    bindCurrentBtn: '设为当前',
    switchingStatus: '正在静默投递至目标对话...',
    sentSilentOk: (name) => '已静默发送至「' + name + '」（后台处理中）',
    switchFailedErr: '未切换到指定目标对话，已中止发送以保护当前上下文',
    noTargetErr: '请先选择或绑定一个专门记录提醒的目标对话',
    saveChatBtn: '发送到对话',
    saveDirectBtn: '直写待办',
    insertedOk: '已填入对话输入框，等待 AI 规范化写入',
    noComposerErr: '当前页面未找到对话输入框',
    savedOk: (file) => '已直接追加至 ' + file + ' 并同步',
    bridgeErr: '本地桥接未启动或未配置待办 Markdown 文件',
    hint: 'Enter 提交 · Esc 关闭',
    buildPrompt: (title) =>
      '请帮我把以下事项规范化（自动判断优先级、提醒日期/节奏、补充状态并拆解跟进清单）并追加到待办事项 Markdown 文件中：\n' +
      title
  }
};

module.exports = { MESSAGES };
