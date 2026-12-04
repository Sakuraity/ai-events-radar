# X Auto Show Translation（油猴脚本）

自动点击 X（twitter.com / x.com）自带的 **「显示翻译」/「Show translation」** 控件，把非中文帖文展开成平台原生翻译。

**不会**调用 Google / DeepL 等外部翻译 API；只模拟用户点击 X 自己的翻译入口。

## 安装步骤

1. 安装浏览器扩展（任选其一）  
   - [Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox / Safari）  
   - [Violentmonkey](https://violentmonkey.github.io/)  
   - [Greasemonkey](https://www.greasespot.net/)（Firefox）
2. 打开本目录中的 [`x-auto-translate.user.js`](./x-auto-translate.user.js) 原始文件（GitHub 上可点 **Raw**）。
3. 扩展会提示「安装用户脚本」→ 确认安装。
4. 打开 [x.com](https://x.com) 或 [twitter.com](https://twitter.com)，刷新一次。
5. **建议**：在 X **设置 → 语言** 中把显示语言设为 **简体中文**（或繁体），这样原生控件文案为「显示翻译」，译文目标语为中文。

本地安装：把 `.user.js` 拖进 Tampermonkey 仪表盘，或在仪表盘选「添加新脚本」后粘贴文件内容并保存。

## 行为说明

| 场景 | 行为 |
| --- | --- |
| 时间线帖、回复、引用推、侧栏等出现翻译控件 | 自动点击 |
| 控件文案为「显示翻译 / 翻譯…」等中文 | **优先**点击（视为译向中文） |
| 控件文案为 `Show translation` / `Translate post` 等 | 仅当帖文 **看起来不像中文** 时点击 |
| 已是「隐藏翻译 / Hide translation / 查看原文」 | 跳过 |
| 无限滚动、SPA 路由切换 | `MutationObserver` + history 监听，防抖后扫描 |
| 虚拟列表漏检 | 每 **2 秒** 轻量全页兜底扫描（标签页可见时） |

已点击的控件会打上 `data-x-auto-tr`，并按推文 `status` id 记内存，避免重复点击。

## 排错（不生效时）

1. **确认油猴已启用该脚本**  
   Tampermonkey 图标 → 仪表盘 → 列表里脚本为「已启用」，且 `@match` 包含当前地址（`https://x.com/*`、`https://*.x.com/*` 等）。
2. **确认 X 上确实出现翻译控件**  
   鼠标悬停或滚动到外语帖：若没有原生「显示翻译」，脚本无法凭空翻译（回复串、部分实验组无按钮）。
3. **更新到最新版**  
   重新从仓库或 Project **Context** 中的 `docs/x-auto-translate/x-auto-translate.user.js` 复制全文，在 Tampermonkey 中**覆盖保存**（版本号应为 **1.1.0+**）。
4. **开启调试**  
   在 x.com 控制台执行后刷新，查看 `[x-auto-tr]` 日志：

```js
localStorage.setItem("x-auto-tr-debug", "1");
location.reload();
```

应能看到 `initialized v1.1.0`，外语帖出现控件时有 `click` / `queued clicks`。若没有 `click` 而页面有按钮，请把按钮上可见文案反馈以便扩展标签表。

关闭调试：`localStorage.removeItem("x-auto-tr-debug")`。

## 已知局限（X A/B / DOM）

- X 经常改 class 哈希与部分 `data-testid`；本脚本 **刻意不依赖** 易变 class，主要靠 **可见文案 / aria-label**，并用 **TreeWalker** 匹配 `span` 内短文案再向上找 `cursor: pointer` 的容器。
- 若某实验组把「显示翻译」改成图标-only、或改文案且未更新脚本内标签列表，自动点击会失效——扩展 `PREFERRED_LABELS` / `GENERIC_LABELS` 即可。
- 翻译目标语言跟随 **账号/界面语言**，不是脚本强制「永远中文」。要中文译文请把 X UI 设为中文。
- 部分广告、旧版嵌入、或无翻译资格的帖不会出现控件，脚本无法凭空翻译。
- 极快滚动时受 `maxClicksPerScan` / `clickGapMs` 节流，可能稍晚一拍才点上（兜底扫描会补上）。

## 文件

- `x-auto-translate.user.js` — 可安装的用户脚本（含 `==UserScript==` 头）
- `README.md` — 本说明

## 与仓库的关系

本目录是独立工具，不参与站点 `npm run build`。仅作版本管理与分发。