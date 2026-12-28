<div align="center">

# Mavity

**A modular enhancement toolkit for Antigravity**

[![Version](https://img.shields.io/badge/version-1.8.0-3d7a5a?style=flat-square)](CHANGELOG.md)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.0.0-4c8bf5?style=flat-square)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-64748b?style=flat-square)](#-快速开始)
[![License](https://img.shields.io/badge/license-Personal%20Non--Commercial-d97706?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Sponsor-Ko--fi-ff5e5b?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/skyekai)

[官网与功能预览](https://skye-k.github.io/Mavity/) · [快速开始](#-快速开始) · [20 个内置单元](#-内置单元20-个模块化单元) · [更新日志](CHANGELOG.md) · [支持作者](#-支持作者)

</div>

---

面向 **Antigravity 桌面客户端**（非 IDE 独立 Agent 界面）的纯显示层 / 交互层前端增强插件套件。通过 Chrome DevTools Protocol (CDP) 向主窗口非破坏式注入自定义 JS/CSS，**零篡改原生数据库与对话引用**，采用 **Core + Units** 模块化架构，支持零参数自动发现端口、切号重启无感重连与一键还原。

## 目录结构

```text
Mavity/
├── package.json
├── config.json                 # 全局默认配置
├── assets/                     # 内置静态资源（如微信赞赏码）
├── src/
│   ├── core/
│   │   ├── cdp-client.js       # 自动发现 DevToolsActivePort 并精准连接 Antigravity 主窗口
│   │   ├── injector.js         # 幂等注入运行时、只读 Redux 内存桥接、统一图标/浮标容器与热重载
│   │   ├── local-bridge.js     # 零依赖本地桥接服务（日历/壁纸流/浏览器缩放/对话目录/日志/更新）
│   │   ├── logger.js           # 生产级日志系统（按日轮转、脱敏、全局异常捕获）
│   │   ├── updater.js          # 正式版自动更新检测与一键自升级（Git / ZIP）
│   │   ├── vault-store.js      # Windows DPAPI 本机系统级加密存储（密码箱）
│   │   └── unit-loader.js      # 自动发现并打包 src/units/ 下的功能单元
│   └── units/                  # 20 个可独立启停的功能单元
└── scripts/
    ├── launch.js               # 常驻启动与断线自愈重连入口
    ├── desktop-island.ps1      # Windows 原生无边框置顶桌面灵动岛
    └── install-autostart.ps1   # Windows 一键开机自启与桌面快捷方式安装
```

## 快速开始

### 方式一：普通用户一键无感使用（推荐，无需命令行）

1. 首次使用双击 **`install-mavity.bat`**（Windows）：
   - 自动在桌面创建带原生图标的 **`Antigravity (Mavity)`** 快捷方式；
   - 自动注册后台静默守护进程，开机后无黑框静默常驻；
   - 支持读取 `DevToolsActivePort` 零参数自动发现端口，切号重启或 Antigravity 更新后均自动重连；
   - 如需卸载，双击 **`uninstall-mavity.bat`** 即可一键清理。
2. 也可以直接双击 **`start-mavity.vbs`**（Windows 静默启动）或 **`start-mavity.command`**（macOS 一键启动）。

### 方式二：开发者命令行启动

```powershell
npm install
npm start        # 常驻运行（自动发现端口 + 断线重连 + 本地桥接服务）
npm run dev      # 开发热重载模式（监听源码与配置变更）
```

> 个人配置（如监听的本地待办 Markdown、iCloud 凭据、自定义项目路径、本地开关覆写）请放在 `config.local.json`（参考 [config.local.example.json](config.local.example.json)），该文件已自动被 `.gitignore` 忽略。  
> 欢迎参考 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [src/units/_template/](src/units/_template/) 扩展自定义单元。

## 内置单元（20 个模块化单元）

- **`quota-monitor`**：常驻多模型池额度仪表盘与重置倒计时，直接读取 Antigravity Redux 内存中的 `Gemini (5h/周)` 与 `Claude & GPT (5h/周)` 真实余量、精确重置倒计时与燃烧速率，切换账号自动隔离同步。
- **`context-guard`**：上下文健康度与防失忆/省流守卫，实时监测当前对话真实 Token 占用与噪点比例（`Fresh / Warm / Polluted`），支持一键填入 `/compact`、自动提取并生成 **Smart Handoff 会话交接卡**（一键复制或新建对话填入），以及大文本/长日志粘贴省流预警与智能裁剪。
- **`auto-guard`**：安全白名单自动审批护栏（默认暂停防误触），仅自动放行安全的只读/构建/测试命令，内置不可绕过的高危命令红线（`rm`/`del`/`git --force`/敏感网络外发/跨目录等）强制拦截并红灯提醒，附可视化规则编辑器与沙盒测试。
- **`projects-hub`**：原生项目列表总览，实时同步 Antigravity 全部项目，支持秒搜查重、显示当前项目标记与真实对话数、一键新建项目与打开本地目录。
- **`browser-vault`**（实验功能，默认关闭）：面向内置浏览器的本机 OS 加密密码箱（Windows DPAPI），支持站点账密自动填充与交互式两步手动点选输入框填充。
- **`dynamic-island`**：类 iPhone 灵动岛任务监控（支持 Redux 实时状态订阅、页面内智能居中对齐、主岛 + 分离副气泡、多任务轮播、额度阻断红灯识别、IDE `ConversationService` 跨端接入，以及 **Windows 原生无边框桌面级悬浮岛** 60fps 切屏无缝接力、点击直达目标对话、微信/Snipaste 截图自动避让）。详情见 [src/units/dynamic-island/README.md](src/units/dynamic-island/README.md)。
- **`theme-studio`**：配色主题与动态壁纸工作室（内置抹茶宣纸、樱雾浅粉、薰衣草奶霜、午夜紫罗兰、北欧极光、暗金黑曜、玄铁深蓝等主题，支持浅/深/自动模式切换、本地图片/MP4/WebM/GIF 动态壁纸上传、流光动态预设、对话生图一键设为壁纸，以及**内置浏览器视口精准镂空防遮挡**）。详情见 [src/units/theme-studio/README.md](src/units/theme-studio/README.md)。
- **`browser-zoom`**：内置浏览器网页缩放增强，支持一键「自适应」随窗口宽度实时缩放，以及网页内 **`Ctrl + 滚轮` 鼠标指针锚定缩放**、`Ctrl + 0 / + / -` 快捷键与右上角实时比例浮标。详情见 [src/units/browser-zoom/README.md](src/units/browser-zoom/README.md)。
- **`sidebar-tree`**：侧边栏 `Projects` 视图纯视觉层二级可折叠目录（支持分隔符分组、`[分类]` / `《书名》` 前缀分组、`@` 目录引用自动归类、智能过滤噪点目录，以及文件夹置顶与多种排序），切回 `Idle` 自动还原。详情见 [src/units/sidebar-tree/README.md](src/units/sidebar-tree/README.md)。
- **`quick-capture`**：全局 `Alt+N` 随手记悬浮框，支持绑定专属提醒对话实现 **静默后台投递（发送后自动留在当前页，不打断上下文）**，也支持直接规范写入监听的待办 Markdown 并触发日历同步。详情见 [src/units/quick-capture/README.md](src/units/quick-capture/README.md)。
- **`calendar-sync`**：自动扫描对话待办与时间提示，启动自动连接本地桥接服务，支持导出 Apple 日历 / 提醒事项 `.ics`、iPhone 局域网实时订阅、iCloud CalDAV 推送及**手机回到局域网自动检测补推**。详情见 [src/units/calendar-sync/README.md](src/units/calendar-sync/README.md)。
- **`chat-outline`**：聊天区右侧悬浮可收起的长对话目录大纲，支持每轮提问快速滚动定位、高亮提示与单轮书签收藏。详情见 [src/units/chat-outline/README.md](src/units/chat-outline/README.md)。
- **`chat-exporter`**：一键将当前对话导出为干净的 Markdown（`.md`）、复制到剪贴板，或离线渲染为高清分享长图（`.png`），自动过滤工具调用噪点。详情见 [src/units/chat-exporter/README.md](src/units/chat-exporter/README.md)。
- **`reading-enhancer`**：对话区宽度滑块（专注 / 默认 / 宽屏 / 铺满）、自定义正文字体（霞鹜文楷、思源宋体、思源黑体、等宽及本地字体）与字号行距调节、长代码块自动折叠与工具日志精简。详情见 [src/units/reading-enhancer/README.md](src/units/reading-enhancer/README.md)。
- **`project-files`**：自动定位当前对话所属本地项目目录，右下角一键展开抽屉浏览（新文件置顶）、原生标签页打开、系统默认程序打开与资源管理器定位。详情见 [src/units/project-files/README.md](src/units/project-files/README.md)。
- **`command-palette`**：全局 `Ctrl+K`（macOS `Cmd+K`）极客命令面板，纯键盘模糊搜索并执行指令、切换对话、打开项目文件、切换主题或启停任意单元。详情见 [src/units/command-palette/README.md](src/units/command-palette/README.md)。
- **`usage-dashboard`**：个人效率与对话统计看板，顶栏实时紧凑胶囊 + GitHub 风格 12 周热力图、7 天趋势图、项目活跃分布与 PNG 卡片导出。详情见 [src/units/usage-dashboard/README.md](src/units/usage-dashboard/README.md)。
- **`privacy-blur`**：全局 `Alt+P` 一键隐私打码 / 录屏模式，瞬间模糊侧边栏项目名、私人对话标题、顶栏面包屑与文件路径，再按一次还原。详情见 [src/units/privacy-blur/README.md](src/units/privacy-blur/README.md)。
- **`control-center`**：点击右下角 `Mavity` 胶囊唤起统一可视化控制中心，支持图形化开关全部单元、调整侧边栏与灵动岛设置、中英文切换，以及**实时健康诊断、可折叠日志预览与一键导出/复制日志**。详情见 [src/units/control-center/README.md](src/units/control-center/README.md)。
- **`sponsor`**：内置赞赏与云端同行者鸣谢榜（支持分页、按金额/时间筛选、微信赞赏码灯箱与 Ko-fi 直达）。

## 控制台 API

注入后可在 Antigravity DevTools 控制台直接控制：

```js
window.__MAVITY__.list()                    // 查看所有单元及启用状态
window.__MAVITY__.disable('sidebar-tree')   // 禁用指定单元并立即还原原生视图
window.__MAVITY__.enable('sidebar-tree')    // 重新启用指定单元
window.__MAVITY__.logs()                    // 查看当前页面运行时日志
window.__MAVITY__.debug(true)               // 开启调试日志
```

## 支持作者

Mavity 由个人在业余时间持续打磨与维护。如果这些小工具让你的日常工作流更顺手，欢迎随心投喂一点动力，助力后续新功能与长期迭代：

<table>
  <tr>
    <th align="center" width="50%">海外赞赏 · Ko-fi</th>
    <th align="center" width="50%">微信扫码赞赏</th>
  </tr>
  <tr>
    <td align="center" valign="middle">
      <br />
      <a href="https://ko-fi.com/skyekai" target="_blank" rel="noopener noreferrer">
        <img src="assets/kofi-pill-button.svg" alt="前往 Ko-fi 赞赏" width="204" />
      </a>
      <br /><br />
      <sub>支持 PayPal / 国际信用卡</sub>
      <br /><br />
    </td>
    <td align="center" valign="middle">
      <br />
      <img src="assets/wechat-sponsor-qr.jpg" alt="微信赞赏码 · 凯风" width="176" />
      <br />
      <sub>扫码可备注昵称与留言，确认后录入云端「同行者鸣谢榜」</sub>
      <br /><br />
    </td>
  </tr>
</table>

## 许可协议与商业授权

本项目采用自定义 **个人非商业使用协议（禁止二次分发）**，详情见 [LICENSE](LICENSE)：

- **允许**：个人免费下载、自用与本地修改；
- **必须署名**：任何基于本项目的修改，均须在软件界面、说明文档或展示名片等处保留原作者 **凯风**（英文 **kaifeng** 亦有效）的署名，并明确注明基于 **Mavity** 项目；
- **禁止商用**：任何形式的商业使用或牟利行为，均须事先获得作者书面授权；
- **禁止二次分发**：未经授权，禁止将原版或修改版重新打包、搬运、镜像或向第三方分发（允许个人学习与提交 Pull Request 目的的 GitHub Fork，但不得用于对外分发或商用）；
- **著作权、自主权与追索权**：原作者 **凯风** 保留本软件的全部法定著作权与完全自主权；任何违规行为将导致授权立即自动终止，作者保留依法追究侵权责任及索赔的权利。

**Copyright © 2026 凯风 / kaifeng (Skye-K)**  
商业授权联系：`skye-k1808@outlook.com`
