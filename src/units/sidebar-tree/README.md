# sidebar-tree

Mavity 的首个功能单元：为 Antigravity 侧边栏 `Projects` 视图提供纯视觉层的**二级可折叠目录**。

## 特性

- **仅在 `Projects` 视图生效**：切换至 `Idle` 或其他平铺视图时自动还原原生显示。
- **双层级分组**：
  1. **Project 级二级分组**：如 `小说-01_认亲宴`、`小说-02_全网黑` 自动归类到虚拟父目录 `小说` 下（默认需至少 2 个同前缀项目才聚合，避免误拆单个带连字符的英文项目名；显式 `[分类]` / `《书名》` 前缀单个即可聚合）。
  2. **对话级二级分组**：在同一个 Project 内，将 `[认亲宴] 正文连载`、`[认亲宴] 检查漏洞` 或 `《书名》-正文连载`、`《书名》检查规则` 自动聚拢到对应虚拟子目录下。
- **非破坏式渲染**：绝不移动或重挂载 React 管理的原始 DOM 节点，通过 CSS 变量重排 `translateY` 与隐藏样式实现折叠，保证点击打开对话、置顶、归档、右键菜单等原生功能 100% 正常。
- **状态持久化**：展开/收起状态保存在 `localStorage`（默认 key：`mavity:sidebar-tree:collapsed`）。
- **一键还原**：在 Antigravity 控制台执行 `window.__MAVITY__.disable('sidebar-tree')` 即可立即恢复原生视图。

## 配置项（`config.json -> units["sidebar-tree"]`）

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `debounceMs` | `100` | `MutationObserver` 防抖延迟（毫秒） |
| `storageKey` | `mavity:sidebar-tree:collapsed` | 折叠状态在 `localStorage` 中的键名 |
| `defaultCollapsed` | `false` | 首次遇到新分组时是否默认折叠 |
| `projectSeparators` | `["-", "/", "_"]` | Project 名称分组分隔符 |
| `conversationPrefixPatterns` | `["^\\[([^\\]]+)\\]\\s*(.+)$", "^《([^》]+)》\\s*[-–—:：/]?\\s*(.+)$"]` | 对话标题显式分组正则 |
| `conversationSeparators` | `["/", " - "]` | 对话标题分隔符 |
| `enableProjectGrouping` | `true` | 是否开启 Project 级二级分组 |
| `enableConversationGrouping` | `true` | 是否开启对话级二级分组 |
| `minExplicitGroupSize` | `1` | 显式前缀（`[...]` / `《...》`）成组最小数量 |
| `minSeparatorGroupSize` | `2` | 分隔符拆分成组最小数量 |
| `folderPosition` | `"top"` | 虚拟文件夹相对普通对话的位置：`top`（置顶，默认）/ `bottom`（置底）/ `inline`（按首次出现位置） |
| `folderSort` | `"recent"` | 虚拟文件夹之间的排序：`recent`（最新在前，默认）/ `oldest`（最旧在前）/ `name-asc`（名称升序）/ `name-desc`（名称降序）/ `count-desc`（对话数多者在前） |
| `folderItemSort` | `"recent"` | 文件夹内部子项排序：`recent`（最新在前，默认）/ `oldest`（最旧在前）/ `name-asc`（名称升序）/ `name-desc`（名称降序） |
