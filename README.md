# Mavity

> **Mavity — A modular enhancement toolkit for Antigravity**

面向 Antigravity 桌面客户端（非 IDE 独立 Agent 界面）的纯显示层/交互层前端增强插件套件。通过 Chrome DevTools Protocol (CDP) 向主窗口非破坏式注入自定义 JS/CSS，不篡改本地数据与原生对话引用，采用 **Core + Units** 模块化架构，便于持续扩展。

## 目录结构

```text
Mavity/
├── package.json
├── config.json                 # 全局配置（CDP 端口、启用单元、分组规则等）
├── src/
│   ├── core/
│   │   ├── cdp-client.js       # 自动连接 Antigravity 调试端口并匹配主窗口
│   │   ├── injector.js         # 幂等注入运行时与样式，支持热重载与一键还原
│   │   └── unit-loader.js      # 自动发现并加载 src/units/ 下的功能单元
│   └── units/
│       └── sidebar-tree/       # [Unit 01] 侧边栏 Projects 视图二级可折叠目录
│           ├── index.js
│           ├── selectors.js
│           ├── styles.css
│           └── README.md
└── scripts/
    ├── launch.js               # 启动与挂载入口（支持断线重连与 --watch 热更新）
    └── inspect-dom.js          # 侧边栏 DOM 结构抓取辅助脚本
```

## 快速开始

### 方式一：普通用户一键无感使用（推荐，无需命令行）

1. 首次使用双击 **`install-mavity.bat`**（Windows）：
   - 自动在桌面创建带原生图标的 **`Antigravity (Mavity)`** 快捷方式（内置 `--remote-debugging-port=9222`）；
   - 自动注册后台静默守护进程，开机后无黑框静默常驻；
   - 以后直接点桌面 **`Antigravity (Mavity)`** 图标，打开页面即自动生效，且不受 Antigravity 自动更新影响。
   - 如需卸载，双击 **`uninstall-mavity.bat`** 即可一键清理。
2. 也可以直接双击 **`start-mavity.vbs`**（Windows 静默无黑框启动）或 **`start-mavity.command`**（macOS 一键启动）。

### 方式二：开发者命令行启动

1. 安装依赖：
   ```powershell
   npm install
   ```
2. 以调试端口启动 Antigravity 并挂载 Mavity：
   ```powershell
   Antigravity.exe --remote-debugging-port=9222 --remote-allow-origins=*
   npm start        # 常驻运行（含自动重连 + 本地桥接服务）
   npm run dev      # 开发热重载模式
   ```

> 个人配置（如监听的本地待办 Markdown、iCloud 凭据、自定义项目路径）请放在 `config.local.json`（参考 [config.local.example.json](config.local.example.json)），该文件已自动被 `.gitignore` 忽略。
> 欢迎开发者参考 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [src/units/_template/](src/units/_template/) 贡献新功能单元！

## 内置单元

- **`sidebar-tree`**：在侧边栏 `Projects` 视图中提供纯视觉层二级可折叠目录（支持 Project 级分隔符分组、对话级 `[分类名]` / `《书名》` 前缀分组、对话内 `@` 文件夹引用自动归类，以及文件夹置顶与排序配置），切回 `Idle` 视图自动还原。详情见 [src/units/sidebar-tree/README.md](src/units/sidebar-tree/README.md)。
- **`theme-studio`**：提供一键切换配色主题与自定义壁纸（内置渐变壁纸、自动检测对话中生成的图片、CLI 命令行壁纸设置、本地图片上传、自定义 URL，以及面板不透明度、壁纸模糊度与护眼遮罩实时调节）。详情见 [src/units/theme-studio/README.md](src/units/theme-studio/README.md)。
- **`chat-outline`**：聊天区右侧悬浮可收起的长对话目录大纲，支持每轮提问快速滚动定位、高亮提示与单轮书签收藏。详情见 [src/units/chat-outline/README.md](src/units/chat-outline/README.md)。
- **`chat-exporter`**：一键将当前对话导出为干净的 Markdown（`.md`）、复制到剪贴板，或离线渲染为高清分享长图（`.png`），自动跳过工具调用噪点。详情见 [src/units/chat-exporter/README.md](src/units/chat-exporter/README.md)。
- **`reading-enhancer`**：对话区宽度滑块（专注 / 默认 / 宽屏 / 铺满）、自定义正文字体（内置霞鹜文楷、思源宋体、思源黑体、等宽及本地任意字体）与字号行距调节、长代码块自动折叠与工具日志精简。详情见 [src/units/reading-enhancer/README.md](src/units/reading-enhancer/README.md)。
- **`calendar-sync`**：自动扫描当前对话中的待办与时间提示（或手动添加），支持一键导出 Apple 日历（`VEVENT`）/ 提醒事项（`VTODO`）`.ics` 文件，以及通过本地桥接服务提供 iPhone 实时日历订阅源与 iCloud CalDAV 定时/实时推送。详情见 [src/units/calendar-sync/README.md](src/units/calendar-sync/README.md)。
- **`project-files`**：自动识别当前对话所属的本地项目文件夹，右下角一键展开抽屉浏览目录（新生成文件按修改时间置顶），点击即以 Antigravity 原生标签页打开，悬停支持系统程序打开与资源管理器定位。详情见 [src/units/project-files/README.md](src/units/project-files/README.md)。
- **`command-palette`**：全局 `Ctrl+K`（macOS `Cmd+K`）极客命令面板，纯键盘模糊搜索并执行指令、切换对话、打开当前项目文件、切换主题或启停任意功能单元。详情见 [src/units/command-palette/README.md](src/units/command-palette/README.md)。
- **`usage-dashboard`**：个人效率与对话统计看板，顶部标题栏集成实时紧凑胶囊，内置 GitHub 风格 12 周贡献热力图、近 7 天趋势柱图、项目活跃分布、专注时长与产出字数统计，支持一键导出 PNG 统计卡片。详情见 [src/units/usage-dashboard/README.md](src/units/usage-dashboard/README.md)。
- **`quick-capture`**：全局 `Alt+N` 随手记悬浮框，回车直接按规范格式追加到监听的待办 Markdown 文件，并自动触发 iOS 日历同步。详情见 [src/units/quick-capture/README.md](src/units/quick-capture/README.md)。
- **`privacy-blur`**：全局 `Alt+P` 一键隐私打码/录屏模式，瞬间模糊侧边栏项目名、私人对话标题、顶栏面包屑与文件路径，再按一次还原。详情见 [src/units/privacy-blur/README.md](src/units/privacy-blur/README.md)。
- **`dynamic-island`**：类 iPhone 灵动岛的顶部居中实时任务监控胶囊（支持苹果主岛 + 分离副气泡、多任务轮播与点击互换、IDE `ConversationService` 跨端接入）。详情见 [src/units/dynamic-island/README.md](src/units/dynamic-island/README.md)。
- **`browser-zoom`**：内置浏览器网页缩放条，打开内置浏览器标签时自动浮现，支持一键「自适应」完整展示宽屏网页或按 10% 步进自由缩放。详情见 [src/units/browser-zoom/README.md](src/units/browser-zoom/README.md)。
- **`control-center`**：点击右下角 `Mavity` 胶囊即可唤起统一可视化控制中心，图形化开关各功能单元、实时调整侧边栏排序与切换语言。详情见 [src/units/control-center/README.md](src/units/control-center/README.md)。

## 控制台 API

注入后可在 Antigravity DevTools 控制台直接控制：

```js
window.__MAVITY__.list()                    // 查看所有单元及启用状态
window.__MAVITY__.disable('sidebar-tree')   // 禁用指定单元并立即还原原生视图
window.__MAVITY__.enable('sidebar-tree')    // 重新启用指定单元
window.__MAVITY__.disableAll()              // 禁用全部单元
window.__MAVITY__.debug(true)               // 开启调试日志
```

## 许可协议与商业授权

本项目采用自定义 **个人非商业使用协议（禁止二次分发）**，详情见 [LICENSE](LICENSE)：

- **允许**：个人免费下载、自用与本地修改；
- **必须署名**：任何基于本项目的修改，均须在软件界面、说明文档或展示名片等处保留原作者 **凯风**（英文 **kaifeng** 亦有效）的署名，并明确注明基于 **Mavity** 项目；
- **禁止商用**：任何形式的商业使用或牟利行为，均须事先获得作者书面授权；
- **禁止二次分发**：未经授权，禁止将原版或修改版重新打包、搬运、镜像或向第三方分发（允许个人学习与提交 Pull Request 目的的 GitHub Fork，但不得用于对外分发或商用）；
- **著作权、自主权与追索权**：原作者 **凯风** 保留本软件的全部法定著作权与完全自主权；任何违规行为将导致授权立即自动终止，作者保留依法追究侵权责任及索赔的权利。

**Copyright © 2026 凯风 / kaifeng (Skye-K)**  
商业授权联系：`skye-k1808@outlook.com`
