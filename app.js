(() => {
  'use strict';

  const I18N = {
    zh: {
      'nav.showcase': '实机界面',
      'nav.island': '灵动岛',
      'nav.themes': '主题工作室',
      'nav.privacy': '隐私打码',
      'nav.workflow': '工作流',
      'nav.units': '14 个单元',
      'nav.install': '快速开始',
      'nav.get': '获取 Mavity',

      'showcase.kicker': 'REAL INTERFACE · CAPTURED IN ANTIGRAVITY',
      'showcase.title': '所见即所得，与原生界面<br />浑然一体。',
      'showcase.lead': '以下均为 Mavity 在 Antigravity 桌面端（抹茶宣纸 + 青岚流云主题）下的真实运行画面。顶栏效率胶囊、居中灵动岛、右侧大纲与右下角统一停靠栏自然融入，不破坏任何原生交互。',
      'showcase.tag1': '顶部居中 · 灵动岛',
      'showcase.tag2': '顶栏右侧 · 效率胶囊',
      'showcase.tag3': '右侧悬浮 · 对话大纲',
      'showcase.tag4': '右下角 · 统一停靠栏',
      'showcase.panelKicker': 'PLUGIN PANELS · POLISHED PREVIEW',
      'showcase.pControl': '控制中心',
      'showcase.pTheme': '主题与壁纸',
      'showcase.pUsage': '效率统计看板',
      'showcase.pCalendar': '日历与提醒同步',
      'showcase.pReading': '阅读排版与导出',
      'showcase.pFiles': '项目文件速览',

      'hero.kicker': 'MAVITY 1.5 · 专为 ANTIGRAVITY 桌面客户端打造',
      'hero.line1': '为 Antigravity 装上',
      'hero.line2': '灵动岛、主题与 14 项增强。',
      'hero.lead': 'Mavity 是面向 Antigravity 桌面端的模块化插件套件——零启动参数自动挂载，原生融入灵动岛任务监控、动态壁纸换肤、侧边栏二级目录、一键隐私打码与 iCloud 日历同步。',
      'hero.ctaPrimary': '一分钟安装使用',
      'hero.ctaSecondary': '浏览全部 14 个单元',
      'hero.f1': '独立可插拔单元',
      'hero.f2': 'DevToolsActivePort 自动发现',
      'hero.f3': '本地数据库与记录篡改',
      'hero.f4': '一键静默常驻守护',

      'island.kicker': 'DYNAMIC ISLAND · IN-APP & WINDOWS WPF',
      'island.title': '让每一次任务，悬浮于视野中心。',
      'island.lead': '基于 WWDC 2023 弹簧动效打造。窗口内主岛与分离副气泡实时轮播多任务；切到其他应用时，Windows 无边框 WPF 桌面灵动岛无缝接力，点击直达对应对话。',
      'island.task1': '重构 Mavity 官网宽幅海报排版',
      'island.task2': 'iCloud CalDAV 待办增量同步',
      'island.liveHeader': '实时运行中的任务 (2)',
      'island.waitingSub': '等待确认 · 点击立即跳转对话',
      'island.hint': '点击上方灵动岛或副气泡，体验实时展开与收起',
      'island.p1Title': '前后台无缝接力',
      'island.p1Desc': 'Win32 遮挡感知防双岛重影，最小化客户端瞬间切换至桌面顶栏。',
      'island.p2Title': 'IDE 跨端任务聚合',
      'island.p2Desc': '通过 <code>ide-task-reporter</code> 接入代码编辑器任务，一处纵览全局进度。',
      'island.p3Title': '配额与异常即时感知',
      'island.p3Desc': '自动识别模型配额上限与中断报错，立刻停表并给出清晰状态提示。',

      'themes.kicker': 'THEME STUDIO · 8 PALETTES & LIVE WALLPAPERS',
      'themes.title': '一种氛围，一整个工作空间。',
      'themes.lead': '内置 8 套克制打磨的深浅色主题与 9 款内置壁纸，并支持本地 MP4 / WebM 硬件解码动态视频壁纸、GIF、对话生成图一键设为壁纸，以及毛玻璃不透明度与护眼遮罩实时微调。',
      'themes.currentLabel': '当前预览主题',
      'themes.videoLabel': '动态壁纸引擎',
      'themes.videoVal': 'MP4 / WebM Range 流式解码',
      'themes.samplePrompt': '把背景调成柔和的宣纸质感，代码块保持高对比度可读。',
      'themes.sampleReply': '已应用实时 CSS 变量同步至主窗口与第三方 <code>plugin://</code> 面板，窗口最小化时自动暂停视频壁纸解码以节省功耗。',
      'themes.sOpacity': '玻璃通透',
      'themes.sScrim': '护眼遮罩',

      'privacy.kicker': 'PRIVACY BLUR · SCREEN-SHARE READY',
      'privacy.title': '一键隐去敏感信息。放心投屏与录屏。',
      'privacy.lead': '开会演示、录制教程或共享桌面时，只需按下 <code>Alt+P</code>。侧边栏所有已固定对话、项目名称与嵌套文件夹瞬间进入柔和磨砂打码状态，顶部弹出醒目的绿色「隐私打码中 (Alt+P)」状态胶囊，再次按下毫秒级还原。',
      'privacy.keyLabel': '全局快捷键',
      'privacy.p1Title': '顶栏醒目状态胶囊',
      'privacy.p1Desc': '开启后顶部居中常驻绿色 <code>隐私打码中 (Alt+P)</code> 胶囊，随时确认当前处于安全录屏状态，点击即可退出。',
      'privacy.p2Title': '侧边栏全量磨砂遮蔽',
      'privacy.p2Desc': '自动覆盖已固定对话、项目列表、二级文件夹与路径面包屑，只留清爽工作区给观众。',
      'privacy.p3Title': '纯 CSS 零延迟还原',
      'privacy.p3Desc': '不修改任何 DOM 文本内容，不影响正常切换对话或发送消息，按一下立刻恢复高清原貌。',

      'split.leftKicker': 'SIDEBAR TREE & COMMAND PALETTE',
      'split.leftTitle': '再庞杂的多项目对话，也能井井有条。',
      'split.leftDesc': '在 Projects 视图中自动按分隔符、<code>[分类名]</code> / <code>《书名》</code> 或 <code>@文件夹</code> 归类为二级可折叠目录；随时按下 <code>Ctrl+K</code> 模糊搜索对话、项目文件与全部指令。',
      'split.f1': 'Mavity 插件套件',
      'split.f2': 'Design System · 交互规范',
      'split.c1': '[官网] 宽幅产品宣传页重构',
      'split.c2': '[灵动岛] WPF 桌面顶栏接力',
      'split.c3': '[浏览器] Ctrl+滚轮锚点缩放',
      'split.c4': '[规范] 色彩与毛玻璃层级体系',
      'split.c5': '[组件] 弹窗动效与无障碍焦距校验',

      'split.rightKicker': 'PRIVACY BLUR & ICLOUD SYNC',
      'split.rightTitle': '投屏安心打码，灵感直达 iPhone。',
      'split.rightDesc': '<code>Alt+P</code> 一键模糊私人对话标题与本地路径，开会录屏零负担；<code>Alt+N</code> 随手记直达绑定对话并自动推送 Apple 日历（iCloud CalDAV），iPhone 回家连上 Wi-Fi 自动补推。',
      'split.tryBlur': '试一下打码',
      'split.unBlur': '取消打码',
      'split.pRow1': '当前项目',
      'split.pRow2': '私人对话',
      'split.pVal2': '[商业合作] Q1 预算与授权方案草稿',
      'split.pRow3': '日历同步',
      'split.pVal3': '今晚 20:30 · 评审 Mavity v1.5 发布清单',

      'units.kicker': 'MODULAR ARCHITECTURE · 14 UNITS',
      'units.title': '14 个独立功能单元，按需组合。',
      'units.fAll': '全部 (14)',
      'units.fWorkflow': '效率与工作流',
      'units.fVisual': '视觉与阅读',
      'units.fSync': '跨端与同步',
      'units.fSystem': '系统与控制',

      'install.kicker': 'GET STARTED · CORE + UNITS',
      'install.title': '一分钟上手，无感常驻。',
      'install.lead': '普通用户双击脚本即可一键注册开机静默守护，不受客户端更新影响；开发者可通过热重载模式 5 分钟扩展新单元。',
      'install.tUser': '一键安装',
      'install.tDev': '开发者 CLI',
      'install.tApi': '控制台 API',
      'install.u1t': '准备 Node.js 18+',
      'install.u1d': '克隆或下载 Mavity 到本地目录，确保本机已安装 Node.js ≥ 18（唯一运行时依赖仅 <code>ws</code>）。',
      'install.u2t': '运行一键启动脚本',
      'install.u2d': 'Windows 双击 <code>install-mavity.bat</code> 创建原生快捷方式并注册开机静默守护；macOS 双击 <code>start-mavity.command</code>。',
      'install.u3t': '打开即生效，随时可还原',
      'install.u3d': '正常启动 Antigravity 即可自动挂载，右下角点击 <strong>Mavity</strong> 打开控制中心；卸载双击 <code>uninstall-mavity.bat</code>。',
      'install.devNote': '个人配置（待办 Markdown 路径、iCloud CalDAV 凭据、项目路径映射）请放在 <code>config.local.json</code>，已自动忽略不被提交。',

      'arch.label': 'RUNTIME PIPELINE',
      'arch.relLabel': 'LATEST RELEASE',
      'arch.relDesc': '<strong>v1.5.0</strong> — Windows WPF 桌面灵动岛、动态视频壁纸、随手记目标路由、iPhone 回家自动补推与生产级日志诊断中心。',

      'license.kicker': 'LICENSE & ATTRIBUTION',
      'license.summary': 'Mavity 采用自定义 <strong>个人非商业使用协议（禁止二次分发）</strong>：允许自然人免费下载、自用与本地修改；任何修改版本均须保留原作者 <strong>凯风 / kaifeng</strong> 署名并注明基于 Mavity；未经书面授权禁止商用、变相牟利及二次打包分发。',
      'license.thirdParty': '独立第三方声明：Mavity 与 Google 或 Antigravity 官方无任何隶属、合作、赞助或背书关系。',
      'license.contactKicker': 'COMMERCIAL LICENSING',
      'footer.top': '返回顶部 ↑',
      'common.copy': '复制',
      'common.copied': '已复制 ✓'
    },
    en: {
      'nav.showcase': 'Real UI',
      'nav.island': 'Dynamic Island',
      'nav.themes': 'Theme Studio',
      'nav.privacy': 'Privacy Blur',
      'nav.workflow': 'Workflow',
      'nav.units': '14 Units',
      'nav.install': 'Quick Start',
      'nav.get': 'Get Mavity',

      'showcase.kicker': 'REAL INTERFACE · CAPTURED IN ANTIGRAVITY',
      'showcase.title': 'What you see is native-grade harmony.',
      'showcase.lead': 'Real captures of Mavity running inside Antigravity Desktop (Matcha Paper + Live Matcha). The titlebar usage pill, top-center Dynamic Island, right-side outline, and bottom-right flex dock blend seamlessly.',
      'showcase.tag1': 'Top Center · Dynamic Island',
      'showcase.tag2': 'Titlebar · Usage Pill',
      'showcase.tag3': 'Right Edge · Chat Outline',
      'showcase.tag4': 'Bottom Right · Flex Dock',
      'showcase.panelKicker': 'PLUGIN PANELS · POLISHED PREVIEW',
      'showcase.pControl': 'Control Center',
      'showcase.pTheme': 'Theme Studio',
      'showcase.pUsage': 'Usage Dashboard',
      'showcase.pCalendar': 'Calendar Sync',
      'showcase.pReading': 'Reading & Export',
      'showcase.pFiles': 'Project Files',

      'hero.kicker': 'MAVITY 1.5 · BUILT FOR ANTIGRAVITY DESKTOP',
      'hero.line1': 'Built for Antigravity.',
      'hero.line2': 'Dynamic Island, Themes & 14 Modular Units.',
      'hero.lead': 'Mavity is a modular enhancement toolkit made exclusively for the Antigravity desktop client — auto-attaching with zero flags to add Dynamic Island, live wallpapers, nested sidebar folders, instant privacy blur, and iCloud Calendar sync.',
      'hero.ctaPrimary': 'Install in 60 Seconds',
      'hero.ctaSecondary': 'Explore All 14 Units',
      'hero.f1': 'Independent Units',
      'hero.f2': 'DevToolsActivePort Discovery',
      'hero.f3': 'Local Data Mutation',
      'hero.f4': 'Silent Background Daemon',

      'island.kicker': 'DYNAMIC ISLAND · IN-APP & WINDOWS WPF',
      'island.title': 'Every live task, suspended in view.',
      'island.lead': 'Crafted with WWDC 2023 spring physics. An in-app island with detached satellite bubble rotates multi-task progress, handing off seamlessly to a frameless Windows WPF desktop overlay when you switch apps.',
      'island.task1': 'Redesign Mavity widescreen product poster',
      'island.task2': 'iCloud CalDAV incremental todo sync',
      'island.liveHeader': 'Live Activities (2)',
      'island.waitingSub': 'Waiting for input · Click to jump',
      'island.hint': 'Click the Dynamic Island or satellite pill above to expand',
      'island.p1Title': 'Seamless Desktop Hand-Off',
      'island.p1Desc': 'Win32 occlusion detection prevents double islands and hands off instantly on minimize.',
      'island.p2Title': 'Cross-IDE Task Bridge',
      'island.p2Desc': 'Streams live IDE tasks via <code>ide-task-reporter</code> into one unified top-center pill.',
      'island.p3Title': 'Instant Quota Detection',
      'island.p3Desc': 'Detects model quota limits and errors immediately, halting timers with a clear alert.',

      'themes.kicker': 'THEME STUDIO · 8 PALETTES & LIVE WALLPAPERS',
      'themes.title': 'One atmosphere. Your entire workspace.',
      'themes.lead': 'Eight curated light & dark palettes and nine built-in wallpapers, plus hardware-decoded local MP4/WebM video wallpapers, animated GIFs, AI-generated image detection, and live glass opacity tuning.',
      'themes.currentLabel': 'Active Preview',
      'themes.videoLabel': 'Live Wallpaper Engine',
      'themes.videoVal': 'MP4 / WebM Range Streaming',
      'themes.samplePrompt': 'Switch the canvas to tactile matcha paper with high-contrast code blocks.',
      'themes.sampleReply': 'Synchronized live CSS variables across the main window and third-party <code>plugin://</code> frames. Video playback pauses automatically on minimize.',
      'themes.sOpacity': 'Glass Opacity',
      'themes.sScrim': 'Eye Scrim',

      'privacy.kicker': 'PRIVACY BLUR · SCREEN-SHARE READY',
      'privacy.title': 'Hide private context in one keystroke.',
      'privacy.lead': 'Press <code>Alt+P</code> before sharing your screen or recording a demo. Pinned chats, project names, and nested folders blur out immediately while a crisp green status pill appears in the titlebar — press again for instant restore.',
      'privacy.keyLabel': 'GLOBAL SHORTCUT',
      'privacy.p1Title': 'Live Titlebar Indicator',
      'privacy.p1Desc': 'A green <code>Privacy Blur (Alt+P)</code> pill stays centered in the titlebar so you always know screen-share mode is active.',
      'privacy.p2Title': 'Full Sidebar Frosting',
      'privacy.p2Desc': 'Blurs pinned conversations, project names, nested folders, and path breadcrumbs while keeping your active canvas clean.',
      'privacy.p3Title': 'Instant Pure-CSS Toggle',
      'privacy.p3Desc': 'Zero DOM text mutation and zero latency — toggle off anytime to restore razor-sharp clarity.',

      'split.leftKicker': 'SIDEBAR TREE & COMMAND PALETTE',
      'split.leftTitle': 'Complex multi-project chats, finally structured.',
      'split.leftDesc': 'Automatically nests conversations in Projects view by separators, <code>[Tag]</code> / <code>《Title》</code> prefixes, or <code>@folder</code> mentions. Press <code>Ctrl+K</code> anytime to fuzzy-jump across chats, files, and units.',
      'split.f1': 'Mavity Toolkit',
      'split.f2': 'Design System · Guidelines',
      'split.c1': '[Web] Widescreen launch poster',
      'split.c2': '[Island] WPF desktop hand-off',
      'split.c3': '[Browser] Pointer-anchored zoom',
      'split.c4': '[Spec] Color & glass elevation tokens',
      'split.c5': '[UI] Motion & focus-ring audit',

      'split.rightKicker': 'PRIVACY BLUR & ICLOUD SYNC',
      'split.rightTitle': 'Present with confidence. Sync straight to iPhone.',
      'split.rightDesc': '<code>Alt+P</code> blurs private titles and local paths in one keystroke for screen sharing. <code>Alt+N</code> Quick Capture routes notes to a bound chat and pushes straight to Apple Calendar via iCloud CalDAV.',
      'split.tryBlur': 'Try Privacy Blur',
      'split.unBlur': 'Restore Clarity',
      'split.pRow1': 'Workspace',
      'split.pRow2': 'Private Chat',
      'split.pVal2': '[Commercial] Q1 Licensing & Budget Draft',
      'split.pRow3': 'Calendar Sync',
      'split.pVal3': 'Tonight 20:30 · Review Mavity v1.5 checklist',

      'units.kicker': 'MODULAR ARCHITECTURE · 14 UNITS',
      'units.title': '14 independent units, built to compose.',
      'units.fAll': 'All (14)',
      'units.fWorkflow': 'Workflow',
      'units.fVisual': 'Visual & Reading',
      'units.fSync': 'Sync',
      'units.fSystem': 'System',

      'install.kicker': 'GET STARTED · CORE + UNITS',
      'install.title': 'Up and running in sixty seconds.',
      'install.lead': 'Double-click the launcher for silent background persistence across updates, or enter watch mode to author a new unit in 5 minutes.',
      'install.tUser': 'One-Click Install',
      'install.tDev': 'Developer CLI',
      'install.tApi': 'Console API',
      'install.u1t': 'Node.js 18+ Ready',
      'install.u1d': 'Download Mavity locally with Node.js ≥ 18 installed (its only runtime dependency is <code>ws</code>).',
      'install.u2t': 'Run the Launcher',
      'install.u2d': 'On Windows, double-click <code>install-mavity.bat</code> for a native shortcut & silent daemon; on macOS, run <code>start-mavity.command</code>.',
      'install.u3t': 'Instant Attach, Clean Teardown',
      'install.u3d': 'Open Antigravity normally to attach automatically. Click the bottom-right <strong>Mavity</strong> pill for settings, or run <code>uninstall-mavity.bat</code> anytime.',
      'install.devNote': 'Store personal settings (Markdown paths, iCloud CalDAV credentials, folder maps) in <code>config.local.json</code> (git-ignored).',

      'arch.label': 'RUNTIME PIPELINE',
      'arch.relLabel': 'LATEST RELEASE',
      'arch.relDesc': '<strong>v1.5.0</strong> — Windows WPF Desktop Island, MP4/WebM live wallpapers, Quick Capture target routing, LAN-return sync watchdog, and live diagnostics.',

      'license.kicker': 'LICENSE & ATTRIBUTION',
      'license.summary': 'Mavity is released under a custom <strong>Personal Non-Commercial License (No Redistribution)</strong>: free for personal download, use, and local modification; modified versions must retain attribution to <strong>凯风 / kaifeng</strong> and Mavity; commercial use and redistribution require written authorization.',
      'license.thirdParty': 'Independent Third-Party Notice: Mavity is not affiliated with, sponsored by, or endorsed by Google or Antigravity.',
      'license.contactKicker': 'COMMERCIAL LICENSING',
      'footer.top': 'Back to Top ↑',
      'common.copy': 'Copy',
      'common.copied': 'Copied ✓'
    }
  };

  // Real Mavity Theme Studio presets
  const THEMES = [
    {
      id: 'matcha-paper',
      name: { zh: '抹茶宣纸', en: 'Matcha Paper' },
      mode: 'LIGHT',
      dot: '#3d7a5a',
      vars: {
        '--ts-bg': '#eef2e8',
        '--ts-fg': '#1d2822',
        '--ts-muted': '#55665c',
        '--ts-accent': '#3d7a5a',
        '--ts-border': 'rgba(29, 40, 34, 0.12)',
        '--ts-slab-glass': 'rgba(252, 253, 250, 0.88)'
      },
      wallpaper: 'linear-gradient(-45deg, #e8f0e4, #cde0cc, #e6efe8, #b8d8c4, #f2f6ee)'
    },
    {
      id: 'sakura-mist',
      name: { zh: '樱雾浅粉', en: 'Sakura Mist' },
      mode: 'LIGHT',
      dot: '#d45d79',
      vars: {
        '--ts-bg': '#faf1f3',
        '--ts-fg': '#2d1c22',
        '--ts-muted': '#7a5c66',
        '--ts-accent': '#d45d79',
        '--ts-border': 'rgba(90, 35, 50, 0.11)',
        '--ts-slab-glass': 'rgba(255, 252, 253, 0.9)'
      },
      wallpaper: 'radial-gradient(circle at 20% 25%, rgba(251, 207, 232, 0.85) 0%, transparent 50%), linear-gradient(135deg, #fff5f7 0%, #fdf2f8 50%, #eff6ff 100%)'
    },
    {
      id: 'obsidian-cobalt',
      name: { zh: '玄铁深蓝', en: 'Obsidian Cobalt' },
      mode: 'DARK',
      dot: '#3b82f6',
      vars: {
        '--ts-bg': '#0e141d',
        '--ts-fg': '#e8eef5',
        '--ts-muted': '#8ca0b8',
        '--ts-accent': '#3b82f6',
        '--ts-border': 'rgba(148, 184, 228, 0.15)',
        '--ts-slab-glass': 'rgba(16, 22, 31, 0.86)'
      },
      wallpaper: 'linear-gradient(-45deg, #060b16, #0d1f3c, #153e75, #0c4a6e, #0a1428)'
    },
    {
      id: 'cyber-amber',
      name: { zh: '暗金黑曜', en: 'Cyber Amber' },
      mode: 'DARK',
      dot: '#e5a93c',
      vars: {
        '--ts-bg': '#141316',
        '--ts-fg': '#f5f0e6',
        '--ts-muted': '#a39785',
        '--ts-accent': '#d99b2e',
        '--ts-border': 'rgba(255, 235, 200, 0.13)',
        '--ts-slab-glass': 'rgba(22, 20, 25, 0.88)'
      },
      wallpaper: 'radial-gradient(circle at 75% 22%, rgba(251, 146, 60, 0.45) 0%, transparent 52%), linear-gradient(145deg, #1a121b 0%, #361c24 55%, #5c2e20 100%)'
    },
    {
      id: 'nordic-frost',
      name: { zh: '北欧极光', en: 'Nordic Frost' },
      mode: 'DARK',
      dot: '#6fb1e4',
      vars: {
        '--ts-bg': '#1a202c',
        '--ts-fg': '#eceff4',
        '--ts-muted': '#9aa5b8',
        '--ts-accent': '#6fb1e4',
        '--ts-border': 'rgba(216, 222, 233, 0.14)',
        '--ts-slab-glass': 'rgba(26, 32, 44, 0.86)'
      },
      wallpaper: 'radial-gradient(circle at 30% 20%, rgba(14, 165, 233, 0.35) 0%, transparent 50%), linear-gradient(160deg, #07131f 0%, #0b2239 55%, #0d3b4c 100%)'
    },
    {
      id: 'lavender-cream',
      name: { zh: '香芋奶霜', en: 'Lavender Cream' },
      mode: 'LIGHT',
      dot: '#8b5cf6',
      vars: {
        '--ts-bg': '#f4effa',
        '--ts-fg': '#261e33',
        '--ts-muted': '#70628a',
        '--ts-accent': '#7c4dff',
        '--ts-border': 'rgba(85, 55, 130, 0.12)',
        '--ts-slab-glass': 'rgba(254, 252, 255, 0.9)'
      },
      wallpaper: 'linear-gradient(-45deg, #fdf3f6, #f5e6fa, #fdece4, #eee4fb, #fdf6f8)'
    }
  ];

  // All 14 Built-in Units
  const UNITS = [
    { id: 'dynamic-island', cat: 'system', key: 'WPF + App', name: { zh: '灵动岛任务监控', en: 'Dynamic Island' }, desc: { zh: 'WWDC 2023 弹簧动效顶部实时监控胶囊，支持主岛 + 副气泡多任务轮播、IDE 跨端任务接入与 Windows WPF 桌面级无缝接力。', en: 'WWDC 2023 spring-animated Live Activities pill with satellite bubble, IDE task bridge, and native Windows WPF desktop hand-off.' } },
    { id: 'theme-studio', cat: 'visual', name: { zh: '主题与动态壁纸工作室', en: 'Theme Studio' }, desc: { zh: '8 套精选深浅色主题与 9 款内置壁纸，支持 MP4/WebM 硬件解码动态视频壁纸、GIF、对话生图自动识别与毛玻璃透明度调节。', en: '8 curated palettes, 9 built-in wallpapers, hardware-decoded MP4/WebM video wallpapers, AI image detection, and live glass tuning.' } },
    { id: 'sidebar-tree', cat: 'workflow', name: { zh: '侧边栏二级可折叠目录', en: 'Sidebar Tree' }, desc: { zh: '在 Projects 视图中提供纯视觉层二级目录，支持分隔符、[分类名]/《书名》前缀与 @ 文件夹引用自动归类，切回 Idle 自动还原。', en: 'Pure visual nested collapsible folders in Projects view supporting separators, [Tag]/《Title》 prefixes, and @folder mentions.' } },
    { id: 'command-palette', cat: 'workflow', key: 'Ctrl+K', name: { zh: '极客全局命令面板', en: 'Command Palette' }, desc: { zh: '纯键盘模糊搜索并执行全部指令：快速切换对话、打开当前项目文件、切换主题或即时启停任意功能单元。', en: 'Keyboard-first fuzzy launcher to switch conversations, open active workspace files, change themes, or toggle any unit.' } },
    { id: 'project-files', cat: 'workflow', name: { zh: '项目文件快捷抽屉', en: 'Project Files' }, desc: { zh: '自动识别当前对话所属本地项目文件夹，右下角一键展开目录浏览（新生成文件按修改时间置顶），点击即以原生标签页打开。', en: 'Auto-detects the active workspace folder with recently modified files pinned first and native Antigravity tab opening.' } },
    { id: 'calendar-sync', cat: 'sync', name: { zh: 'Apple 日历与 iCloud 同步', en: 'Calendar Sync' }, desc: { zh: '自动提取对话或 Markdown 待办，支持 .ics 导出、局域网实时订阅源、零依赖 iCloud CalDAV 推送及 iPhone 回家自动补推。', en: 'Extracts todos from chats or Markdown with .ics export, LAN feed, zero-dependency iCloud CalDAV push, and LAN-return auto-flush.' } },
    { id: 'quick-capture', cat: 'sync', key: 'Alt+N', name: { zh: '随手记悬浮框', en: 'Quick Capture' }, desc: { zh: '全局 Alt+N 极速记录框，支持严格绑定专属目标对话防污染当前工作聊天，回车追加待办 Markdown 并触发 iOS 日历同步。', en: 'Global Alt+N floating capture modal with strict target conversation binding, Markdown todo append, and iOS calendar sync.' } },
    { id: 'reading-enhancer', cat: 'visual', name: { zh: '长文阅读与排版增强', en: 'Reading Enhancer' }, desc: { zh: '对话区宽度四档滑块、自定义正文字体（内置霞鹜文楷/思源宋体/黑体/本地字体）、字号行距微调、长代码块自动折叠与日志精简。', en: 'Chat width slider, custom fonts & line-height controls, automatic long code block folding, and compact tool call logs.' } },
    { id: 'chat-outline', cat: 'workflow', name: { zh: '长对话大纲与书签', en: 'Chat Outline' }, desc: { zh: '聊天区右侧悬浮可收起的对话目录大纲，支持每轮提问快速滚动定位、当前位置高亮与单轮重点书签收藏。', en: 'Collapsible right-side floating table of contents for long chats with quick turn navigation and per-turn bookmarks.' } },
    { id: 'chat-exporter', cat: 'workflow', name: { zh: '对话导出与高清长图', en: 'Chat Exporter' }, desc: { zh: '一键将当前对话导出为干净的 Markdown (.md)、复制到剪贴板，或离线渲染为 2x 高清分享长图 (.png)，自动过滤工具噪点。', en: 'Export clean Markdown (.md), copy to clipboard, or render offline 2x PNG share cards while stripping noisy tool calls.' } },
    { id: 'usage-dashboard', cat: 'system', name: { zh: '效率与贡献统计看板', en: 'Usage Dashboard' }, desc: { zh: '顶栏紧凑实时胶囊 + GitHub 风格 12 周贡献热力图、近 7 天趋势柱图、项目活跃分布与产出字数统计，支持导出 PNG 统计卡片。', en: 'Titlebar efficiency pill plus a 12-week activity heatmap, 7-day trend chart, focus time metrics, and PNG card export.' } },
    { id: 'browser-zoom', cat: 'visual', key: 'Ctrl+Wheel', name: { zh: '内置浏览器自适应缩放', en: 'Browser Zoom' }, desc: { zh: '打开内置浏览器标签时自动浮现缩放条，支持一键「自适应」完整展示宽屏网页，以及 Ctrl+滚轮（以鼠标为锚点）自由缩放。', en: 'Auto-fit viewport scaling for embedded browser panes with pointer-anchored Ctrl+Wheel zoom and Ctrl+0/+/- shortcuts.' } },
    { id: 'privacy-blur', cat: 'visual', key: 'Alt+P', name: { zh: '一键隐私打码 / 录屏模式', en: 'Privacy Blur' }, desc: { zh: '全局 Alt+P 瞬间模糊侧边栏项目名、私人对话标题、顶栏面包屑与本地文件路径，开会投屏或录制演示视频更安心。', en: 'Instantly blurs project names, private chat titles, breadcrumbs, and local paths with Alt+P for screen sharing and demos.' } },
    { id: 'control-center', cat: 'system', name: { zh: '可视化统一控制中心', en: 'Control Center' }, desc: { zh: '点击右下角 Mavity 胶囊唤起主题自适应控制中心：图形化开关 14 个单元、调整排序、切换双语并查看与导出实时诊断日志。', en: 'Theme-adaptive settings hub from the bottom-right Mavity pill: toggle all 14 units, adjust sorting & locale, and export live logs.' } }
  ];

  // Real Plugin Panels Gallery Data
  const PANELS = {
    control: {
      img: './assets/screens/control-center.png',
      title: { zh: 'Mavity 统一控制中心', en: 'Mavity Control Center' },
      desc: {
        zh: '点击右下角 Mavity 胶囊即刻呼出：顶部 7 大高频快捷入口、下方 14 个功能单元独立开关，以及侧边栏排序、灵动岛模式、界面语言与生产级诊断日志一站式管理。',
        en: 'Summoned from the bottom-right Mavity pill: 7 quick-action tiles, independent toggles for all 14 units, sidebar sorting, Dynamic Island modes, locale switcher, and live diagnostic logs.'
      },
      points: {
        zh: ['主题自适应毛玻璃外观，自动跟随当前配色', '支持单独启停任意单元，禁用立即还原原生视图', '内置实时日志预览与一键导出诊断包'],
        en: ['Theme-adaptive glass surface matching your active palette', 'Toggle any unit live with instant vanilla DOM teardown', 'Built-in live log viewer & 1-click diagnostic export']
      }
    },
    theme: {
      img: './assets/screens/theme-studio.png',
      title: { zh: '主题与动态壁纸工作室', en: 'Theme & Wallpaper Studio' },
      desc: {
        zh: '支持跟随主题/浅色/深色三模式切换、8 套精选配色、10 款内置渐变与动态壁纸，并可直接粘贴 URL 或上传本地 MP4 / WebM / GIF 动态壁纸。',
        en: 'Auto/Light/Dark switch, 8 curated palettes, 10 built-in static & live wallpapers, plus direct URL or local MP4/WebM/GIF hardware-decoded wallpaper upload.'
      },
      points: {
        zh: ['面板不透明度（82%）、壁纸模糊与护眼遮罩实时滑块调节', '内置浏览器区域自动镂空，不影响网页显示', '所有偏好自动保存本地，支持一键恢复原生'],
        en: ['Live sliders for glass opacity, wallpaper blur, and eye-care scrim', 'Auto-cuts embedded browser viewports for crisp web rendering', 'Local persistence with 1-click reset to native']
      }
    },
    usage: {
      img: './assets/screens/usage-dashboard.png',
      title: { zh: '个人效率与对话统计看板', en: 'Usage & Activity Dashboard' },
      desc: {
        zh: '纯本地离线统计，不上传任何数据。涵盖累计专注时长、产出字数、活跃项目数、连续活跃天数、GitHub 风格 12 周热力图、近 7 天趋势柱图与项目分布。',
        en: '100% local offline analytics — zero telemetry. Tracks focus hours, generated words, active projects, streaks, a 12-week heatmap, 7-day trend chart, and project breakdown.'
      },
      points: {
        zh: ['顶栏常驻极简效率胶囊，点击即展开完整看板', '支持一键导出高清 PNG 统计卡片用于复盘分享', '项目分布自动归类并实时更新（示例项目已脱敏）'],
        en: ['Compact titlebar pill expands the full dashboard in one click', 'Export crisp PNG summary cards for weekly reviews', 'Automatic per-project breakdown (demo projects shown)']
      }
    },
    calendar: {
      img: './assets/screens/calendar-sync.png',
      title: { zh: '日历与提醒事项同步', en: 'Calendar & Reminders Sync' },
      desc: {
        zh: '支持一键扫描当前对话提取待办，或监听本地待办 Markdown 文件，单向同步至 Apple 日历 / 提醒事项，提供 .ics 导出、局域网订阅源与 iCloud CalDAV 实时推送。',
        en: 'Scan the current conversation for todos or watch a local Markdown file, syncing to Apple Calendar & Reminders via .ics export, LAN feed, or zero-dependency iCloud CalDAV.'
      },
      points: {
        zh: ['启动自动连接本地同步服务，一键复制 iPhone 订阅地址', '支持 iPhone 回到家庭 Wi-Fi 时自动触发补推同步', '可配合 Alt+N 随手记实现秒级记录与日历落盘'],
        en: ['Auto-connects local sync bridge with 1-click iPhone feed URL', 'LAN-return watchdog automatically flushes pending syncs', 'Pairs with Alt+N Quick Capture for instant scheduling']
      }
    },
    reading: {
      img: './assets/screens/reading-enhancer.png',
      img2: './assets/screens/chat-exporter.png',
      title: { zh: '阅读排版微调 & 对话导出器', en: 'Reading Enhancer & Chat Exporter' },
      desc: {
        zh: '左侧自由微调对话宽度（专注/默认/宽屏/铺满）、自定义字体、字号与行距，并支持长代码块自动折叠；右侧一键导出干净 Markdown 或 2x 分享长图。',
        en: 'Fine-tune chat width, custom fonts, font size, line-height, and code folding — paired with 1-click clean Markdown download, clipboard copy, and 2x PNG share cards.'
      },
      points: {
        zh: ['四档宽度预设 + 像素级滑块（如 768px）实时生效', '支持本地任意已安装字体名称输入与精简工具日志', '导出对话自动剥离冗余工具调用噪点'],
        en: ['4 width presets plus pixel-accurate slider control', 'Use any locally installed font and compact tool logs', 'Exports strip noisy intermediate tool call blocks']
      }
    },
    files: {
      img: './assets/screens/project-files.png',
      title: { zh: '项目文件快捷抽屉', en: 'Project Files Drawer' },
      desc: {
        zh: '自动识别当前对话关联的本地项目目录，支持即时文件名筛选与按修改时间置顶，点击直接以 Antigravity 原生标签页打开，悬停可调用系统程序或定位文件夹。',
        en: 'Automatically locates the active conversation’s workspace folder with instant filename filtering, native Antigravity tab opening, and hover actions for Explorer/system open.'
      },
      points: {
        zh: ['从右下角「文件」胶囊一键展开，无需切离对话上下文', 'AI 新生成的文件自动置顶显示，快速审阅变更', '支持自定义项目路径映射与多根目录扫描'],
        en: ['Expands from the bottom-right Files pill without leaving chat', 'Recently modified AI-generated files pin automatically', 'Supports custom workspace maps and multiple search roots']
      }
    }
  };

  let lang = /^zh/i.test(navigator.language || 'zh') ? 'zh' : 'en';
  let activeFilter = 'all';
  let activeThemeId = 'matcha-paper';
  let activePanelId = 'control';
  let islandExpanded = false;
  let privacyOn = false;
  let seconds = 102;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key;
  }

  function applyI18n() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    $$('[data-i18n]').forEach((el) => {
      const val = t(el.getAttribute('data-i18n'));
      if (val.includes('<')) el.innerHTML = val;
      else el.textContent = val;
    });
    $$('.lang-opt').forEach((o) => o.classList.toggle('active', o.dataset.lang === lang));
    const blurBtn = $('#privacyDemoToggle');
    if (blurBtn) blurBtn.textContent = privacyOn ? t('split.unBlur') : t('split.tryBlur');
    renderThemes();
    renderUnits();
    renderPanelShowcase();
    updateThemeLabel();
  }

  function renderPanelShowcase() {
    const data = PANELS[activePanelId];
    if (!data) return;
    const titleEl = $('#panelTitle');
    const descEl = $('#panelDesc');
    const hlEl = $('#panelHighlights');
    const img1 = $('#panelImgPrimary');
    const img2 = $('#panelImgSecondary');
    if (titleEl) titleEl.textContent = data.title[lang];
    if (descEl) descEl.textContent = data.desc[lang];
    if (hlEl) {
      hlEl.innerHTML = data.points[lang]
        .map((pt) => `<div class="ph-item"><span class="ph-dot"></span><span>${pt}</span></div>`)
        .join('');
    }
    if (img1) {
      img1.src = data.img;
      img1.alt = data.title[lang];
    }
    if (img2) {
      if (data.img2) {
        img2.src = data.img2;
        img2.classList.remove('hidden');
      } else {
        img2.classList.add('hidden');
      }
    }
    $$('#panelSelector .ps-btn').forEach((b) => b.classList.toggle('active', b.dataset.panel === activePanelId));
  }

  function updateThemeLabel() {
    const theme = THEMES.find((x) => x.id === activeThemeId);
    const el = $('#activeThemeName');
    if (theme && el) {
      el.textContent = `${theme.name.zh} · ${theme.name.en}`;
    }
  }

  function applyTheme(id) {
    const theme = THEMES.find((x) => x.id === id);
    const sec = $('#themes');
    const wp = $('#slabWallpaper');
    const badge = $('#slabModeBadge');
    if (!theme || !sec) return;
    activeThemeId = id;
    Object.entries(theme.vars).forEach(([k, v]) => sec.style.setProperty(k, v));
    if (wp) wp.style.background = theme.wallpaper;
    if (badge) badge.textContent = theme.mode;
    updateThemeLabel();
    renderThemes();
  }

  function renderThemes() {
    const bar = $('#themePickerBar');
    if (!bar) return;
    bar.innerHTML = '';
    THEMES.forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tp-swatch' + (th.id === activeThemeId ? ' active' : '');
      btn.innerHTML = `<span class="tp-dot" style="background:${th.dot}"></span><span>${th.name[lang]}</span>`;
      btn.addEventListener('click', () => applyTheme(th.id));
      bar.appendChild(btn);
    });
  }

  function renderUnits() {
    const grid = $('#unitsGrid');
    if (!grid) return;
    const list = activeFilter === 'all' ? UNITS : UNITS.filter((u) => u.cat === activeFilter);
    grid.innerHTML = list
      .map((u, idx) => {
        const num = String(UNITS.indexOf(u) + 1).padStart(2, '0');
        return `
        <article class="cat-row">
          <div class="cat-num">${num}</div>
          <div>
            <div class="cat-head">
              <h3 class="cat-name">${u.name[lang]}</h3>
              <span class="cat-id">${u.id}</span>
              ${u.key ? `<span class="cat-key">${u.key}</span>` : ''}
            </div>
            <p class="cat-desc">${u.desc[lang]}</p>
          </div>
        </article>`;
      })
      .join('');
  }

  function setIsland(next) {
    islandExpanded = next;
    const el = $('#liveIsland');
    if (el) {
      el.classList.toggle('expanded', islandExpanded);
      el.setAttribute('aria-expanded', String(islandExpanded));
    }
  }

  function togglePrivacy() {
    privacyOn = !privacyOn;
    $('#privacyPanel')?.classList.toggle('blur-on', privacyOn);
    const btn = $('#privacyDemoToggle');
    if (btn) btn.textContent = privacyOn ? t('split.unBlur') : t('split.tryBlur');
  }

  function initEvents() {
    $$('a[href="#top"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    $('#langToggle')?.addEventListener('click', () => {
      lang = lang === 'zh' ? 'en' : 'zh';
      applyI18n();
    });

    $('#liveIsland')?.addEventListener('click', () => setIsland(!islandExpanded));
    $('#liveIsland')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsland(!islandExpanded);
      }
    });
    $('#liveSatellite')?.addEventListener('click', () => setIsland(true));

    $('#privacyDemoToggle')?.addEventListener('click', togglePrivacy);
    document.addEventListener('keydown', (e) => {
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePrivacy();
      }
      if (e.key === 'Escape') setIsland(false);
    });

    $$('[data-et-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('.et-folder')?.classList.toggle('open'));
    });

    $$('#panelSelector .ps-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePanelId = btn.dataset.panel || 'control';
        renderPanelShowcase();
      });
    });

    $$('#unitFilterBar .cat-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeFilter = tab.dataset.filter || 'all';
        $$('#unitFilterBar .cat-tab').forEach((x) => x.classList.toggle('active', x === tab));
        renderUnits();
      });
    });

    $$('.inst-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.instTab;
        $$('.inst-tab').forEach((x) => x.classList.toggle('active', x === tab));
        $$('.inst-panel').forEach((p) => p.classList.toggle('active', p.dataset.instPanel === target));
      });
    });

    $$('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.getAttribute('data-copy') || '';
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        btn.textContent = t('common.copied');
        setTimeout(() => { btn.textContent = t('common.copy'); }, 1500);
      });
    });
  }

  function startClock() {
    setInterval(() => {
      seconds += 1;
      const str = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
      const a = $('#islandTimer');
      const b = $('#islandTimer2');
      if (a) a.textContent = str;
      if (b) b.textContent = str;
    }, 1000);
  }

  applyTheme(activeThemeId);
  applyI18n();
  initEvents();
  startClock();
})();
