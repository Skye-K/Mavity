/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const MESSAGES = {
  en: {
    title: 'Projects Directory',
    fabLabel: (n) => 'Projects · ' + n,
    fabTooltip: 'Mavity Projects Directory — Live sync of all Antigravity projects',
    liveSynced: (n) => 'Live · ' + n + ' projects',
    searchPlaceholder: 'Search project name or folder path…',
    newProjectBtn: 'New Project',
    sortName: 'Name',
    sortCount: 'Chats',
    sortNative: 'Default',
    activeBadge: 'Current',
    chatCount: (n) => n + ' chats',
    noFolder: 'No linked local folder',
    openFolderTitle: 'Open local folder',
    emptySearch: (q) => 'No project matching "' + q + '"',
    emptyCreateBtn: 'Create New Project in Antigravity',
    emptyAll: 'No projects found yet. Click New Project to create one.',
    waitingStore: 'Syncing native project list…'
  },
  zh: {
    title: '原生项目列表',
    fabLabel: (n) => '项目 · ' + n,
    fabTooltip: 'Mavity 原生项目列表 — 实时同步 Antigravity 全部项目，快速检索是否已创建',
    liveSynced: (n) => '实时同步 · 共 ' + n + ' 个项目',
    searchPlaceholder: '搜索项目名称或本地路径，快速确认是否已存在…',
    newProjectBtn: '新建项目',
    sortName: '按名称',
    sortCount: '按对话数',
    sortNative: '默认顺序',
    activeBadge: '当前',
    chatCount: (n) => n + ' 条对话',
    noFolder: '未绑定本地目录',
    openFolderTitle: '在资源管理器中打开目录',
    emptySearch: (q) => '未找到包含“' + q + '”的项目',
    emptyCreateBtn: '立即在 Antigravity 新建项目',
    emptyAll: '当前暂无项目，可点击右上角「新建项目」创建。',
    waitingStore: '正在同步原生项目列表…'
  }
};

module.exports = { MESSAGES };
