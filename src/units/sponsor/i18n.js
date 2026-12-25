/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const MESSAGES = {
  en: {
    title: 'Back Mavity',
    authorTag: 'by kaifeng',
    refresh: 'Refresh wall',
    close: 'Close',
    intro: 'Mavity is crafted independently in spare time. If these tools make your Antigravity workflow smoother, feel free to fuel future updates and long-term maintenance.',
    coffeeTitle: 'Global Tip · Ko-fi',
    kofiCta: 'Tip on Ko-fi',
    kofiNote: 'PayPal & international cards',
    afdianLabel: 'Or support on Afdian',
    linkPending: 'Channel link coming soon',
    wechatTitle: 'WeChat Appreciation',
    wechatPlaceholder: 'WeChat QR\nComing Soon',
    wechatZoomHint: 'Click to enlarge & scan',
    listTitle: 'Hall of Backers',
    listSub: '· Every bit counts',
    sortDefault: 'Featured',
    sortAmount: 'Top Amount',
    sortRecent: 'Newest',
    amountAll: 'Any Amount',
    amount50: '≥ 50 ¥',
    amount100: '≥ 100 ¥',
    timeAll: 'All Time',
    time30d: '30 Days',
    time90d: '90 Days',
    emptyTitle: 'The wall awaits its first backer',
    emptyDesc: 'Your encouragement keeps Mavity evolving with new ideas and polish.',
    loading: 'Syncing backers…',
    noMatch: 'No entries match this filter.',
    prevPage: 'Prev',
    nextPage: 'Next',
    pageInfo: (total, page, pages) => total + ' total · Page ' + page + ' / ' + pages
  },
  zh: {
    title: '支持 Mavity 持续进化',
    authorTag: '独立开发 · 凯风',
    refresh: '刷新鸣谢榜',
    close: '关闭',
    intro: 'Mavity 由个人在业余时间独立打磨。如果这些小工具让你的日常工作流更顺手，欢迎随心投喂一点动力，助力后续新功能与长期维护。',
    coffeeTitle: '海外赞赏 · Ko-fi',
    kofiCta: '前往 Ko-fi 赞赏',
    kofiNote: '支持 PayPal / 国际信用卡',
    afdianLabel: '或通过爱发电支持',
    linkPending: '通道即将开放',
    wechatTitle: '微信扫码赞赏',
    wechatPlaceholder: '微信赞赏码\n待配置',
    wechatZoomHint: '点击放大扫码',
    listTitle: '同行者鸣谢榜',
    listSub: '· 感谢每一份鼓励',
    sortDefault: '综合',
    sortAmount: '按金额',
    sortRecent: '按最新',
    amountAll: '全额',
    amount50: '≥ 50 ¥',
    amount100: '≥ 100 ¥',
    timeAll: '全部',
    time30d: '30 天内',
    time90d: '90 天内',
    emptyTitle: '鸣谢榜虚位以待',
    emptyDesc: '你的鼓励将陪伴 Mavity 持续迭代、走得更远。',
    loading: '正在同步鸣谢榜…',
    noMatch: '当前筛选下暂无记录。',
    prevPage: '上一页',
    nextPage: '下一页',
    pageInfo: (total, page, pages) => '共 ' + total + ' 条 · 第 ' + page + ' / ' + pages + ' 页'
  }
};

module.exports = { MESSAGES };
