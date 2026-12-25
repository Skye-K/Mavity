# SponsorModal — 独立通用赞赏页组件

零依赖、单文件、自适应浅色 / 深色主题与中英文的赞赏弹窗组件，可直接复制到任意 **网页、Electron、浏览器扩展、React、Vue** 项目中使用。

## 1. 快速接入

### 方式 A：纯 HTML / 原生 JS（直接复制 `sponsor-modal.js`）
```html
<script src="./sponsor-modal.js"></script>
<script>
  const sponsor = window.SponsorModal.create({
    projectName: '你的项目名',
    authorName: '凯风',
    locale: 'zh',                  // 'zh' | 'en'
    theme: 'auto',                 // 'auto' | 'light' | 'dark'
    accentColor: '#3d7a5a',        // 主题强调色
    kofiUrl: 'https://ko-fi.com/skyekai',
    wechatQr: './assets/wechat-sponsor-qr.jpg',
    supportersUrl: 'https://your-domain.com/supporters.json'
  });

  // 绑定任意按钮点击打开
  document.getElementById('support-btn').addEventListener('click', () => sponsor.open());
</script>
```

### 方式 B：Node / Electron / React / Vue（模块化引入）
```js
import SponsorModal from './sponsor-modal.js';

const sponsor = SponsorModal.create({
  enabled: process.env.NODE_ENV === 'production', // 可按环境开关
  projectName: 'MyApp',
  authorName: '凯风',
  kofiUrl: 'https://ko-fi.com/skyekai',
  wechatQr: '/wechat-sponsor-qr.jpg'
});

sponsor.open();
```

## 2. 配置项说明

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | 为 `false` 时调用 `open()` 不会弹出（适合区分内测/正式环境） |
| `projectName` | `string` | `'Project'` | 显示在标题与致谢文案中的项目名称 |
| `authorName` | `string` | `'凯风'` | 标题旁的作者小徽章（传空字符串隐藏） |
| `locale` | `'zh' \| 'en'` | `'zh'` | 界面语言 |
| `theme` | `'auto' \| 'light' \| 'dark'` | `'auto'` | 浅色 / 深色 / 跟随系统 |
| `accentColor` | `string` | `'#3d7a5a'` | 主题强调色（自动联动图标、边框与悬停光晕） |
| `kofiUrl` | `string` | `''` | Ko-fi 主页链接 |
| `afdianUrl` | `string` | `''` | 爱发电链接（可选） |
| `wechatQr` | `string` | `''` | 微信赞赏码图片路径或 URL（点击自动放大灯箱） |
| `supportersUrl` | `string` | `''` | 远程支持者名单 JSON 地址（点击刷新按钮实时同步） |
| `supporters` | `Array` | `[]` | 本地初始支持者名单 |

## 3. 远程支持者名单 JSON 格式
```json
[
  {
    "date": "2026-12-25",
    "name": "昵称",
    "message": "很好用，继续加油！",
    "amount": 66,
    "currency": "¥"
  }
]
```

## 4. 实例方法
- `sponsor.open()` — 打开赞赏弹窗
- `sponsor.close()` — 关闭赞赏弹窗
- `sponsor.toggle()` — 切换开关
- `sponsor.refresh()` — 立即拉取远程 `supportersUrl`
- `sponsor.update(nextOptions)` — 动态更新主题、语言、名单或链接
- `sponsor.destroy()` — 销毁 DOM 与事件监听
