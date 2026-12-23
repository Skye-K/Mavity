# theme-studio

Mavity 的主题与壁纸增强单元：为 Antigravity 桌面端提供一键换肤、内置艺术壁纸、本地图片上传壁纸、URL 壁纸以及毛玻璃透明度 / 模糊度 / 护眼遮罩实时调节。

## 功能特性

- **6 套配色主题**：跟随原生、午夜紫罗兰、北欧极光、暗金黑曜、抹茶宣纸、樱雾浅粉（直接覆盖 Antigravity 原生 CSS 变量，卸载即 100% 还原）。
- **多种壁纸来源**：
  - 5 套内置渐变艺术壁纸（极光流影、落日沙丘、樱落柔光、深海微光、水墨留白）
  - **自动检测 Antigravity 对话中生成的图片**：鼠标悬停在对话内的大图上会出现「Set as Wallpaper / 设为壁纸」按钮，一键应用；同时在主题面板内也会自动列出「From Current Chat / 当前对话中检测到的图片」缩略图
  - **由 Antigravity Agent 直接命令行应用**：支持运行 `node scripts/set-wallpaper.js <本地图片路径|URL|预设名|--latest|--clear>`，可直接把刚生成的图片设为壁纸
  - **本地图片上传**（自动压缩并持久化至 `localStorage`，刷新不丢失）
  - **自定义图片 URL**
- **实时质感调节**：面板不透明度（毛玻璃透出程度）、壁纸模糊度（`0–24px`）、护眼遮罩浓度。
- **快捷入口**：点击界面右下角 `🎨 主题` 胶囊即可打开浮动设置面板。

## 控制台 API

```js
window.__MAVITY_THEME__.open()                      // 打开主题与壁纸面板
window.__MAVITY_THEME__.setTheme('midnight-violet') // 切换配色主题
window.__MAVITY_THEME__.setWallpaper('aurora')      // 切换内置壁纸或传入图片 URL
window.__MAVITY_THEME__.reset()                     // 恢复原生外观
```
