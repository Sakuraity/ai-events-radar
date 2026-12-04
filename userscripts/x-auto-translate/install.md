# X 自动显示翻译 — 安装说明

油猴脚本：自动点击 X 原生「显示翻译 / Show translation」，不调用外部翻译 API。

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) / Violentmonkey / Greasemonkey。
2. 打开仓库文件  
   `userscripts/x-auto-translate/x-auto-translate.user.js`  
   （GitHub 点 Raw），或使用 Project Context `docs/x-auto-translate/` 同名文件。
3. 确认安装 → 打开 x.com / twitter.com 并刷新。
4. 建议将 X 界面语言设为**简体/繁体中文**，以便译文目标为中文。

详细行为、调试与局限见同目录 [README.md](./README.md)。

## 路径一览

| 位置 | 路径 |
| --- | --- |
| 仓库脚本 | `userscripts/x-auto-translate/x-auto-translate.user.js` |
| 仓库说明 | `userscripts/x-auto-translate/README.md` |
| Project 文档副本 | Context → `docs/x-auto-translate/` |

## 已知局限（摘要）

- 依赖文案 / aria，不跟 class 哈希；X A/B 改文案时需更新标签表。
- 译文语言跟随 X UI，非脚本强制中文。
- 无翻译控件的帖无法处理。