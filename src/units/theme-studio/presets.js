'use strict';

/**
 * Curated color theme presets & built-in wallpapers for Mavity Theme Studio.
 * Each theme defines Antigravity's semantic CSS custom properties plus RGB tuples
 * used to compute translucent glass surfaces when a wallpaper is active.
 */

const THEMES = [
  {
    id: 'native',
    name: '跟随原生',
    mode: 'auto',
    preview: ['#ffffff', '#2F75C3', '#f4f4f5'],
    vars: null
  },
  {
    id: 'midnight-violet',
    name: '午夜紫罗兰',
    mode: 'dark',
    preview: ['#141622', '#8b7cff', '#1d2033'],
    surfaceRgb: '18, 20, 32',
    sidebarRgb: '14, 16, 26',
    cardRgb: '26, 29, 46',
    vars: {
      '--background': '#141622',
      '--content': '#141622',
      '--shell': '#10121d',
      '--sidebar': '#10121d',
      '--sidebar-secondary': 'rgba(139, 124, 255, 0.14)',
      '--sidebar-muted': 'rgba(255, 255, 255, 0.05)',
      '--card': '#1b1e2e',
      '--card-border': 'rgba(255, 255, 255, 0.08)',
      '--border': 'rgba(255, 255, 255, 0.08)',
      '--foreground': '#eef0f8',
      '--secondary': 'rgba(255, 255, 255, 0.07)',
      '--secondary-foreground': '#c8cde0',
      '--muted': 'rgba(255, 255, 255, 0.05)',
      '--muted-foreground': '#8e95b0',
      '--placeholder': '#6f7692',
      '--primary': '#8b7cff',
      '--primary-foreground': '#ffffff',
      '--link': '#a79bff',
      '--glass': '#1b1e2e',
      '--glass-border': 'rgba(255, 255, 255, 0.09)',
      '--glass-highlight': 'rgba(255, 255, 255, 0.06)',
      '--onyx-frame': '#121420',
      '--onyx-well': 'rgba(255, 255, 255, 0.06)',
      '--onyx-raised': '#1f2336',
      '--onyx-key': '#1f2336',
      '--ag-host-chat-bg': '#141622'
    }
  },
  {
    id: 'nordic-frost',
    name: '北欧极光',
    mode: 'dark',
    preview: ['#1e2430', '#6fb1e4', '#262e3d'],
    surfaceRgb: '30, 36, 48',
    sidebarRgb: '24, 29, 39',
    cardRgb: '38, 46, 61',
    vars: {
      '--background': '#1e2430',
      '--content': '#1e2430',
      '--shell': '#181d27',
      '--sidebar': '#181d27',
      '--sidebar-secondary': 'rgba(111, 177, 228, 0.14)',
      '--sidebar-muted': 'rgba(255, 255, 255, 0.05)',
      '--card': '#262e3d',
      '--card-border': 'rgba(216, 222, 233, 0.1)',
      '--border': 'rgba(216, 222, 233, 0.09)',
      '--foreground': '#eceff4',
      '--secondary': 'rgba(216, 222, 233, 0.08)',
      '--secondary-foreground': '#d8dee9',
      '--muted': 'rgba(216, 222, 233, 0.05)',
      '--muted-foreground': '#9aa5b8',
      '--placeholder': '#7b879c',
      '--primary': '#6fb1e4',
      '--primary-foreground': '#141923',
      '--link': '#88c0d0',
      '--glass': '#262e3d',
      '--glass-border': 'rgba(216, 222, 233, 0.1)',
      '--glass-highlight': 'rgba(255, 255, 255, 0.06)',
      '--onyx-frame': '#1b202b',
      '--onyx-well': 'rgba(216, 222, 233, 0.06)',
      '--onyx-raised': '#2b3445',
      '--onyx-key': '#2b3445',
      '--ag-host-chat-bg': '#1e2430'
    }
  },
  {
    id: 'cyber-amber',
    name: '暗金黑曜',
    mode: 'dark',
    preview: ['#141316', '#e5a93c', '#201e24'],
    surfaceRgb: '20, 19, 22',
    sidebarRgb: '16, 15, 18',
    cardRgb: '32, 30, 36',
    vars: {
      '--background': '#141316',
      '--content': '#141316',
      '--shell': '#100f12',
      '--sidebar': '#100f12',
      '--sidebar-secondary': 'rgba(229, 169, 60, 0.15)',
      '--sidebar-muted': 'rgba(255, 255, 255, 0.05)',
      '--card': '#1f1d23',
      '--card-border': 'rgba(255, 235, 200, 0.09)',
      '--border': 'rgba(255, 235, 200, 0.08)',
      '--foreground': '#f5f0e6',
      '--secondary': 'rgba(255, 235, 200, 0.07)',
      '--secondary-foreground': '#d6cbb8',
      '--muted': 'rgba(255, 235, 200, 0.045)',
      '--muted-foreground': '#9c9282',
      '--placeholder': '#7a7164',
      '--primary': '#e5a93c',
      '--primary-foreground': '#18140d',
      '--link': '#f0be5c',
      '--glass': '#1f1d23',
      '--glass-border': 'rgba(255, 235, 200, 0.1)',
      '--glass-highlight': 'rgba(255, 255, 255, 0.05)',
      '--onyx-frame': '#121114',
      '--onyx-well': 'rgba(255, 235, 200, 0.06)',
      '--onyx-raised': '#26232b',
      '--onyx-key': '#26232b',
      '--ag-host-chat-bg': '#141316'
    }
  },
  {
    id: 'matcha-paper',
    name: '抹茶宣纸',
    mode: 'light',
    preview: ['#f4f6f0', '#3d7a5a', '#e8ede1'],
    surfaceRgb: '244, 246, 240',
    sidebarRgb: '236, 240, 230',
    cardRgb: '252, 253, 250',
    vars: {
      '--background': '#f4f6f0',
      '--content': '#f4f6f0',
      '--shell': '#ecf0e6',
      '--sidebar': '#ecf0e6',
      '--sidebar-secondary': 'rgba(61, 122, 90, 0.11)',
      '--sidebar-muted': 'rgba(30, 45, 35, 0.045)',
      '--card': '#fcfdfa',
      '--card-border': 'rgba(30, 50, 38, 0.09)',
      '--border': 'rgba(30, 50, 38, 0.08)',
      '--foreground': '#1d2822',
      '--secondary': 'rgba(30, 50, 38, 0.06)',
      '--secondary-foreground': '#384a3f',
      '--muted': 'rgba(30, 50, 38, 0.04)',
      '--muted-foreground': '#617469',
      '--placeholder': '#7f9187',
      '--primary': '#3d7a5a',
      '--primary-foreground': '#ffffff',
      '--link': '#2e6649',
      '--glass': '#fcfdfa',
      '--glass-border': 'rgba(30, 50, 38, 0.08)',
      '--glass-highlight': 'rgba(255, 255, 255, 0.9)',
      '--onyx-frame': '#edf1e7',
      '--onyx-well': 'rgba(30, 50, 38, 0.05)',
      '--onyx-raised': '#ffffff',
      '--onyx-key': '#ffffff',
      '--ag-host-chat-bg': '#f4f6f0'
    }
  },
  {
    id: 'sakura-mist',
    name: '樱雾浅粉',
    mode: 'light',
    preview: ['#fdf7f8', '#d45d79', '#f6eaed'],
    surfaceRgb: '253, 247, 248',
    sidebarRgb: '248, 238, 241',
    cardRgb: '255, 252, 253',
    vars: {
      '--background': '#fdf7f8',
      '--content': '#fdf7f8',
      '--shell': '#f8eef1',
      '--sidebar': '#f8eef1',
      '--sidebar-secondary': 'rgba(212, 93, 121, 0.11)',
      '--sidebar-muted': 'rgba(60, 25, 35, 0.045)',
      '--card': '#fffcfd',
      '--card-border': 'rgba(90, 35, 50, 0.08)',
      '--border': 'rgba(90, 35, 50, 0.07)',
      '--foreground': '#2d1c22',
      '--secondary': 'rgba(90, 35, 50, 0.06)',
      '--secondary-foreground': '#523842',
      '--muted': 'rgba(90, 35, 50, 0.038)',
      '--muted-foreground': '#80646e',
      '--placeholder': '#9c828b',
      '--primary': '#d45d79',
      '--primary-foreground': '#ffffff',
      '--link': '#b84662',
      '--glass': '#fffcfd',
      '--glass-border': 'rgba(90, 35, 50, 0.08)',
      '--glass-highlight': 'rgba(255, 255, 255, 0.92)',
      '--onyx-frame': '#f7ecef',
      '--onyx-well': 'rgba(90, 35, 50, 0.05)',
      '--onyx-raised': '#ffffff',
      '--onyx-key': '#ffffff',
      '--ag-host-chat-bg': '#fdf7f8'
    }
  }
];

const WALLPAPERS = [
  {
    id: 'none',
    name: '无壁纸',
    type: 'none',
    css: 'none',
    preview: 'linear-gradient(135deg, #e5e7eb 25%, #f3f4f6 25%, #f3f4f6 50%, #e5e7eb 50%, #e5e7eb 75%, #f3f4f6 75%)'
  },
  {
    id: 'aurora',
    name: '极光流影',
    type: 'gradient',
    css: 'radial-gradient(circle at 18% 22%, rgba(124, 108, 255, 0.55) 0%, transparent 48%), radial-gradient(circle at 82% 28%, rgba(56, 189, 248, 0.45) 0%, transparent 50%), radial-gradient(circle at 52% 84%, rgba(52, 211, 153, 0.35) 0%, transparent 52%), linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #0f2942 100%)'
  },
  {
    id: 'sunset-dune',
    name: '落日沙丘',
    type: 'gradient',
    css: 'radial-gradient(circle at 75% 22%, rgba(251, 146, 60, 0.55) 0%, transparent 48%), radial-gradient(circle at 22% 76%, rgba(192, 132, 252, 0.45) 0%, transparent 52%), linear-gradient(145deg, #1f1428 0%, #431c38 48%, #7c3a2d 100%)'
  },
  {
    id: 'sakura-breeze',
    name: '樱落柔光',
    type: 'gradient',
    css: 'radial-gradient(circle at 20% 25%, rgba(251, 207, 232, 0.85) 0%, transparent 50%), radial-gradient(circle at 80% 75%, rgba(191, 219, 254, 0.8) 0%, transparent 52%), linear-gradient(135deg, #fff5f7 0%, #fdf2f8 45%, #eff6ff 100%)'
  },
  {
    id: 'deep-ocean',
    name: '深海微光',
    type: 'gradient',
    css: 'radial-gradient(circle at 30% 20%, rgba(14, 165, 233, 0.42) 0%, transparent 50%), radial-gradient(circle at 78% 78%, rgba(20, 184, 166, 0.38) 0%, transparent 50%), linear-gradient(160deg, #07131f 0%, #0b2239 55%, #0d3b4c 100%)'
  },
  {
    id: 'ink-wash',
    name: '水墨留白',
    type: 'gradient',
    css: 'radial-gradient(ellipse at 20% 85%, rgba(71, 85, 105, 0.28) 0%, transparent 55%), radial-gradient(ellipse at 82% 18%, rgba(148, 163, 184, 0.26) 0%, transparent 52%), linear-gradient(180deg, #f8fafc 0%, #eef2f6 52%, #e2e8f0 100%)'
  },
  {
    id: 'live-aurora',
    name: '动态极光',
    type: 'live',
    css: 'linear-gradient(-45deg, #0f172a, #1e1b4b, #0e7490, #065f46, #312e81)'
  },
  {
    id: 'live-matcha',
    name: '青岚流云',
    type: 'live',
    css: 'linear-gradient(-45deg, #e8f0e4, #cde0cc, #e6efe8, #b8d8c4, #f2f6ee)'
  }
];

module.exports = {
  THEMES,
  WALLPAPERS
};
