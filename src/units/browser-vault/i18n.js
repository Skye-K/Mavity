/**
 * Mavity — A modular enhancement toolkit for Antigravity
 * Copyright (c) 2026 凯风 / kaifeng (Skye-K). All Rights Reserved.
 * Licensed under Mavity Personal Non-Commercial License. See LICENSE file.
 */

'use strict';

const MESSAGES = {
  en: {
    fabLabel: 'Vault',
    fabTooltip: 'Browser Password Vault & Auto-Fill',
    title: 'Browser Vault',
    close: 'Close',
    currentSite: 'Current Site',
    noBrowser: 'Open an embedded browser login page to auto-fill.',
    noMatch: (host) => 'No saved account for ' + host,
    fillBtn: 'Auto Fill',
    pickBtn: 'Pick',
    pickHint: 'Click input boxes in the browser page (Esc to cancel)',
    filledOk: 'Filled',
    fillFail: 'Domain mismatch or no login box found',
    addTitle: 'Save Account',
    domainPh: 'Domain (e.g. write.qq.com)',
    labelPh: 'Note / Site name (optional)',
    userPh: 'Username / Phone / Email',
    passPh: 'Password (encrypted locally)',
    saveBtn: 'Save Encrypted',
    savedOk: 'Saved securely',
    savedList: 'Saved Accounts',
    emptyList: 'No accounts saved yet.',
    deleteTitle: 'Delete',
    securityHint: (eng) => eng + ' encrypted · Local only'
  },
  zh: {
    fabLabel: '密码箱',
    fabTooltip: '内置浏览器本地加密密码箱 · 一键自动填充',
    title: '浏览器密码箱',
    close: '关闭',
    currentSite: '当前站点',
    noBrowser: '打开内置浏览器登录页后即可一键自动填充。',
    noMatch: (host) => '当前站点 ' + host + ' 暂无已存账号',
    fillBtn: '自动填',
    pickBtn: '手动选',
    pickHint: '请在右侧浏览器页面中依次点击输入框（Esc 取消）',
    filledOk: '已填充',
    fillFail: '未找到登录框或域名不匹配',
    addTitle: '添加 / 更新账号',
    domainPh: '域名（如 write.qq.com）',
    labelPh: '备注名称（可选，如 阅文作家）',
    userPh: '账号 / 手机号 / 邮箱',
    passPh: '密码（本机加密保存）',
    saveBtn: '加密保存',
    savedOk: '已加密保存',
    savedList: '已保存账号',
    emptyList: '暂未保存任何站点账号。',
    deleteTitle: '删除',
    securityHint: (eng) => eng + ' 本机加密 · 永不联网'
  }
};

module.exports = { MESSAGES };
