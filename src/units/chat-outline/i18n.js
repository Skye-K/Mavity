'use strict';

const MESSAGES = {
  en: {
    fabLabel: 'Outline',
    fabTooltip: 'Mavity Chat Outline — Navigate conversation turns & bookmarks',
    panelTitle: 'Chat Outline',
    close: 'Close',
    allTurns: 'All',
    bookmarkedOnly: 'Bookmarked',
    empty: 'No messages in this conversation yet.',
    emptyBookmarks: 'No bookmarked turns yet.',
    bookmarkTurn: 'Toggle bookmark',
    turnCount: (n) => n + (n === 1 ? ' turn' : ' turns')
  },
  zh: {
    fabLabel: '大纲',
    fabTooltip: 'Mavity 对话大纲 — 快速定位每轮提问与书签',
    panelTitle: '对话大纲',
    close: '关闭',
    allTurns: '全部',
    bookmarkedOnly: '仅看书签',
    empty: '当前对话暂无消息',
    emptyBookmarks: '暂未收藏任何节点',
    bookmarkTurn: '收藏 / 取消书签',
    turnCount: (n) => '共 ' + n + ' 轮对话'
  }
};

module.exports = { MESSAGES };
