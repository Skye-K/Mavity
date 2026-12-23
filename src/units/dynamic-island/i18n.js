'use strict';

const MESSAGES = {
  en: {
    idlePill: 'Tasks · Idle',
    runningSingle: (title) => title,
    runningMulti: (n) => n + ' tasks running',
    waitingSingle: (title) => 'Needs Approval · ' + title,
    blockedSingle: (title) => 'Task Blocked · ' + title,
    completedSingle: (title) => 'Done · ' + title,
    cardTitle: 'Live Tasks',
    statusRunning: 'Running',
    statusWaiting: 'Needs Approval',
    statusBlocked: 'Blocked (Quota / Error)',
    statusDone: 'Completed',
    empty: 'No background tasks running right now.',
    demoBtn: 'Preview Demo',
    hideBtn: 'Disable',
    rotateOn: 'Rotate: ON',
    rotateOff: 'Rotate: OFF',
    satTooltip: (title) => 'Click to swap: ' + title,
    jumpTooltip: 'Jump to conversation',
    clearDone: 'Clear'
  },
  zh: {
    idlePill: '任务监控 · 空闲',
    runningSingle: (title) => title,
    runningMulti: (n) => n + ' 个任务运行中',
    waitingSingle: (title) => '待确认 · ' + title,
    blockedSingle: (title) => '任务受阻 · ' + title,
    completedSingle: (title) => '已完成 · ' + title,
    cardTitle: '后台任务灵动岛',
    statusRunning: '运行中',
    statusWaiting: '等待确认',
    statusBlocked: '已阻断（额度/异常）',
    statusDone: '刚完成',
    empty: '当前没有正在运行的后台任务。',
    demoBtn: '演示动画',
    hideBtn: '关闭灵动岛',
    rotateOn: '自动轮播: 开',
    rotateOff: '自动轮播: 关',
    satTooltip: (title) => '点击切换至主岛：' + title,
    jumpTooltip: '点击跳转至该对话',
    clearDone: '清空'
  }
};

module.exports = { MESSAGES };
