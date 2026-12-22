# Mavity — 产品需求文档（PRD）

> **项目名称：** Mavity\
> **定位：** 面向 Antigravity 桌面客户端（非 IDE 独立 Agent 界面）的模块化前端增强插件套件\
> **核心理念：** 纯显示层/交互层增强，不篡改客户端底层数据与原有对话引用；采用模块化（Unit）架构，支持后续持续扩展新功能。

---

## 1. 背景与痛点

当前使用 Antigravity 桌面端（`v2.42.0` 及同类 Electron 客户端，主界面运行于本地动态端口，如 `http://127.0.0.1:61822/`）进行多项目协作时存在以下问题：

1. **对话列表层级不足：** 侧边栏虽支持切换到 `Projects` 视图按一级工作区（根文件夹）分组，但**不支持按子文件夹或业务子项目做二级折叠分组**。
2. **大型工作区依然混乱：** 例如 `小说创作总工作区`、`工作` 等大目录下存在多本小说或多个子任务，所有对话仍混在同一级里按时间排序，难以快速定位。
3. **官方插件机制不开放侧边栏 DOM：** 无法通过常规 Agent Skill 修改侧边栏 UI，但实测客户端支持通过 **Chrome DevTools Protocol (CDP) / 远程调试端口** 及前端注入挂载（类似 `AGY-Context` 的挂载方案）修改主窗口界面。

---

## 2. 项目目标与范围

### 2.1 短期目标（V1.0 MVP）

1. 搭建 **`Mavity`** 可扩展的插件底座（Core），支持通过 CDP 或启动注入向 Antigravity 主窗口挂载自定义 JS/CSS。
2. 完成第一个功能单元 **`sidebar-tree`**：在 `Projects` 侧边栏视图中，实现**纯粹的视觉层二级可折叠目录**。

### 2.2 长期目标（架构预留）

* 后续新增功能（如快捷键增强、对话批量整理、界面样式微调、状态监控等）均作为独立模块放入 `src/units/`，支持独立启用/禁用，互不耦合。

### 2.3 非目标（Non-Goals）

* 不修改 Antigravity 本地的数据库、对话历史文件或项目路径结构。
* 不影响原有的点击打开对话、新建对话、切换 `Idle / Projects` 视图等原生功能。

---

## 3. 核心架构设计

为方便后续持续扩展，项目采用 **Core + Units** 的目录结构：

```text
mavity/
├── PRD.md
├── package.json
├── config.json               # 全局配置（调试端口、启用单元列表、前缀分隔符等）
├── src/
│   ├── core/
│   │   ├── cdp-client.js     # 自动连接 Antigravity 调试端口 (9222/动态端口) 并找到主窗口
│   │   ├── injector.js       # 向主窗口注入 JS / CSS，支持热更新与防重复注入
│   │   └── unit-loader.js    # 统一管理各个 Unit 的注册、启动与销毁
│   └── units/
│       └── sidebar-tree/     # [Unit 01] 侧边栏二级目录折叠单元
│           ├── index.js
│           ├── selectors.js  # 集中管理侧边栏 DOM 选择器
│           ├── styles.css
│           └── README.md
└── scripts/
    └── launch.js             # 启动脚本 / 快捷挂载入口
```

---

## 4. 功能需求详解

### 4.1 底座模块：`core`（注入与挂载机制）

1. **调试连接（CDP）：**
   * 启动时请求 `http://127.0.0.1:{port}/json/list`（默认 `port` 为 `9222`，并支持在配置中指定或自动探测）。
   * 自动筛选目标窗口：匹配 `"title": "Antigravity"` 且 `"type": "page"` 的主窗口（排除 `iframe` 插件页及空白加载页）。
2. **安全注入：**
   * 在目标页面执行 `Runtime.evaluate` 注入 Mavity 运行时脚本与样式。
   * 需具备幂等性（如在 `window.__MAVITY__` 挂载全局实例，重复注入时不重复绑定监听器）。
3. **异常容错：**
   * 当 Antigravity 重启、端口变更或 WebSocket 断开时，支持自动重连或给出清晰终端提示。

### 4.2 首个功能单元：`units/sidebar-tree`（二级目录折叠）

1. **触发条件：**
   * 仅在侧边栏处于 **`Projects`** 视图时生效；若用户切换回 `Idle` 平铺视图，插件应自动退回原生显示，不破坏布局。
2. **分组解析规则（默认约定）：**
   * 支持读取项目分组名或对话标题中的层级分隔符（默认支持 `-`、`/`、`_` 或 `[分类名]` 前缀，可在 `config.json` 中自定义）。
   * **示例 A（Project 级二级分组）：** 将 `小说-01_认亲宴`、`小说-02_全网黑` 解析为父级 **`小说`** 下的两个子节点。
   * **示例 B（对话级二级分组）：** 在同一个 Project（如 `小说创作总工作区`）内，将 `[认亲宴] 正文连载`、`[认亲宴] 检查漏洞` 聚拢到虚拟子目录 **`认亲宴`** 下。
3. **UI 与交互：**
   * 生成的虚拟父级目录样式尽量贴合 Antigravity 原生暗色/亮色主题与字体。
   * 左侧带展开/收起小箭头（`▸` / `▾`），点击即可切换子项的显示/隐藏。
   * 折叠状态持久化：使用 `localStorage` 记录每个虚拟目录的展开/收起状态，刷新或重新渲染后保持记忆。
4. **动态响应：**
   * 使用 `MutationObserver` 监听侧边栏 DOM 变化（带防抖，如 `100ms`），确保新建对话、切换视图或列表刷新后自动重新应用分组，同时避免死循环触发自身监听。
5. **一键还原：**
   * 提供开关或控制台方法（如 `window.__MAVITY__.disable('sidebar-tree')`），禁用时立刻恢复原生列表显示。

---

## 5. 技术实现要点与已知约束

* **已知客户端环境：**
  * 可执行文件路径：`C:\Users\kaifeng\AppData\Local\Programs\antigravity\Antigravity.exe`
  * 推荐启动参数：`--remote-debugging-port=9222 --remote-allow-origins=*`（若不加 `--remote-allow-origins=*`，外部 DevTools/WebSocket 可能触发断连）。
* **DOM 适配策略：**
  * 由于不同版本的 Antigravity 类名可能变化，**严禁在核心逻辑中硬编码脆弱的随机哈希类名**。
  * 应优先通过语义化属性（如文本内容、层级结构、`role`、`aria-*`、`data-*`）定位侧边栏 `Projects` 容器，并将选择器集中抽离到 `units/sidebar-tree/selectors.js` 中，方便后续微调。

---

## 6. 验收标准（V1.0）

1. 运行 `node scripts/launch.js`（或对应启动命令）后，能够成功连接至已开启 `9222` 调试端口的 Antigravity 主窗口。
2. 在 Antigravity 侧边栏切换到 `Projects` 视图时，符合命名规则的项目或对话能自动归类到可折叠的二级目录中。
3. 点击二级目录标题可正常展开/收起，且**原有点击打开对话功能完全正常**。
4. 关闭/重启客户端或切换回 `Idle` 视图时，无报错、无页面卡死、无重复嵌套 DOM。
5. `src/units/` 结构清晰，新增一个空测试单元无需修改 `core` 代码即可被加载。

---

## 7. 下一步开发步骤（给 AI Agent 的执行指引）

1. 初始化 `package.json`（引入最小必要依赖，如 `ws` 用于 CDP 通信）并创建 `config.json` 与上述目录结构。
2. 实现 `src/core/cdp-client.js` 与 `src/core/injector.js`，先完成一个最小测试（在 Antigravity 控制台打印 `[Mavity] Connected` 并在界面角落挂载一个极简状态标记）。
3. 通过 CDP 抓取当前 Antigravity 侧边栏 `Projects` 区域的真实 DOM 结构，填入 `src/units/sidebar-tree/selectors.js`。
4. 实现 `src/units/sidebar-tree/index.js` 与 `styles.css`，完成二级折叠、状态记忆与 `MutationObserver` 防抖监听。