# x-display（Chrome 扩展）

在 [X](https://x.com) 时间线、回复串与信息流中的引用推文上，按**语言白名单**显示帖子。翻译请使用 X 自带「显示翻译」，本扩展不做翻译。

## 功能

- 弹窗总开关：启用 / 关闭语言筛选
- 三种语言可多选（白名单）：**简体中文**、**繁體中文**、**English**
- 只显示正文语言符合至少一种已选语言的帖子；其余 `article[data-testid="tweet"]` 隐藏（`display: none`）
- 若尝试取消全部语言勾选：弹窗提示，并恢复上一次有效选择
- 设置通过 `chrome.storage.sync` 同步；内容脚本监听变更并重新扫描

## 语言判定（启发式）

读取 `[data-testid="tweetText"]` 文本：

- 汉字占比与简繁特征字计数 → 简体 / 繁体
- 拉丁字母占比 → 英文
- 混合帖：任一所选语言达到阈值即显示
- 难以判定且信息量极低（emoji 等）：默认**保留显示**，减少误伤

## 开发

本目录即为「加载已解压」扩展根目录，无需构建。

```
chrome-extension/x-display/
  manifest.json
  lib/language.js
  content/content.js
  popup/
  icons/
```

## 安装

- **推荐**：从本机仓库或 Cursor Project 文档目录加载，见 Project 文档  
  `/cursor/stores/bc-a8f3e8d6-d389-42a5-9d90-09ae12070330/docs/x-display-chrome/install.md`
- **可选**：克隆 `ai-events-radar` 后加载 `chrome-extension/x-display/`

## 权限

- `storage`
- `https://x.com/*`、`https://twitter.com/*`