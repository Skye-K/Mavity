/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const MESSAGES = {
  en: {
    title: 'Quota Monitor',
    subtitle: '5-hour rolling & weekly pool tracker',
    activeModel: 'Active Model',
    unknownModel: 'Auto / Detecting',
    planTier: 'Plan Tier',
    tierFree: 'Free',
    tierPro: 'Pro',
    tierUltra: 'Ultra',
    poolGemini: 'Gemini (5h)',
    poolGeminiWeekly: 'Gemini (Weekly)',
    poolClaude: 'Claude & GPT (5h)',
    poolClaudeWeekly: 'Claude & GPT (Weekly)',
    poolWeekly: 'Weekly Baseline (7d)',
    remaining: 'left',
    resetsIn: 'Resets in',
    burnRate: 'Burn rate',
    burnIdle: 'Idle',
    burnPerHr: (pct) => pct + '%/hr',
    estLeft: (t) => '~' + t + ' at current pace',
    statusOk: 'Healthy',
    statusWarn: 'Low Quota',
    statusCrit: 'Quota Critical',
    statusBlocked: 'Quota Reached',
    calibrateTitle: 'Quick Calibration',
    calibrateHint: 'Auto-syncs whenever you open Antigravity Usage menu, or drag to adjust',
    resetWindow: 'Reset 5h Window',
    resetDone: 'Window Reset',
    syncBannerHit: 'Quota limit reached (Antigravity notice)',
    syncedNative: 'Synced with Antigravity Usage',
    turnsRecorded: (n) => n + ' turns in window',
    fabTooltip: 'Mavity Quota Monitor — Click to inspect 5h / weekly pools & burn rate'
  },
  zh: {
    title: '额度与重置倒计时',
    subtitle: '5 小时滚动窗口与周配额实时监控',
    activeModel: '当前模型',
    unknownModel: '自动识别中',
    planTier: '订阅档位',
    tierFree: 'Free',
    tierPro: 'Pro',
    tierUltra: 'Ultra',
    poolGemini: 'Gemini (5h 限额)',
    poolGeminiWeekly: 'Gemini (周限额)',
    poolClaude: 'Claude & GPT (5h 限额)',
    poolClaudeWeekly: 'Claude & GPT (周限额)',
    poolWeekly: '周配额基线 (7天)',
    remaining: '剩余',
    resetsIn: '重置倒计时',
    burnRate: '燃烧速率',
    burnIdle: '空闲',
    burnPerHr: (pct) => pct + '%/小时',
    estLeft: (t) => '按当前速率约可撑 ' + t,
    statusOk: '充裕',
    statusWarn: '偏低预警',
    statusCrit: '即将耗尽',
    statusBlocked: '额度已达上限',
    calibrateTitle: '快速校准',
    calibrateHint: '打开原生「用量」菜单会自动同步真实数据，也可手动微调',
    resetWindow: '重置 5h 窗口',
    resetDone: '已重置窗口',
    syncBannerHit: 'Antigravity 提示当前模型池已达限额',
    syncedNative: '已同步 Antigravity 原生用量',
    turnsRecorded: (n) => '本窗口已记录 ' + n + ' 轮对话',
    fabTooltip: 'Mavity 额度监控 — 点击查看多模型池余量、燃烧速率与重置倒计时'
  }
};

module.exports = { MESSAGES };
