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

1. 确保 Antigravity 已开启远程调试端口启动：
   ```powershell
   Antigravity.exe --remote-debugging-port=9222 --remote-allow-origins=*
   ```
2. 安装依赖：
   ```powershell
   npm install
   ```
3. 启动 Mavity 并挂载到 Antigravity 主窗口：
   ```powershell
   # 常驻运行（支持 Antigravity 重启后自动重连）
   npm start

   # 开发模式（修改 units 或 config.json 自动热重载）
   npm run dev

   # 单次注入后退出
   node scripts/launch.js --once
   ```

## 内置单元

- **`sidebar-tree`**：在侧边栏 `Projects` 视图中提供纯视觉层二级可折叠目录（支持 Project 级分隔符分组及对话级 `[分类名]` / `《书名》` 前缀分组），切回 `Idle` 视图自动还原。详情见 [src/units/sidebar-tree/README.md](src/units/sidebar-tree/README.md)。

## 控制台 API

注入后可在 Antigravity DevTools 控制台直接控制：

```js
window.__MAVITY__.list()                    // 查看所有单元及启用状态
window.__MAVITY__.disable('sidebar-tree')   // 禁用指定单元并立即还原原生视图
window.__MAVITY__.enable('sidebar-tree')    // 重新启用指定单元
window.__MAVITY__.disableAll()              // 禁用全部单元
window.__MAVITY__.debug(true)               // 开启调试日志
```
