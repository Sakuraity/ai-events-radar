# notes.json schema（/notes/ 页面数据）

顶层字段
- `updated_at` string，ISO 8601，带 +08:00。
- `intro` string，页首导语。
- `sample` object：`event_count`、`session_count`（与 events.json 一致）、`source`。
- `kinds` string[]，页面筛选用的类型顺序：观察 / 脑洞 / 反常识 / 缺席信号 / 词汇信号。
- `notes` Note[]，12–18 条。
- `questions` string[]，5–8 个值得继续盯的问题。

Note
- `id` string，kebab-case，唯一，可作锚点 `/notes/#<id>`。
- `title` string，短标题。
- `kind` string，取值见 `kinds`。「脑洞」表示推测，页面上需显著标出。
- `hook` string，一句话钩子，卡片默认展示。
- `body` string，150–400 字正文，纯文本，无 Markdown。
- `evidence` Evidence[]，至少 2 条。
- `confidence` "高" | "中" | "低"。
- `falsify` string，什么情况能推翻这条判断。
- `tags` string[]。

Evidence
- `event_id` string | null。有值时必须是 data/events.json 中存在的 id，页面可链到首页对应活动卡；null 表示站外来源（主办方官网、定价页、社区日历等）。
- `title` string，来源标题。
- `url` string，仅 https。
- `fact` string，从该来源取出的具体事实。

公开站点规则
- 不出现任何公司内部规划、邮箱、密码、报名或代报信息。
- 推测必须标 kind=脑洞 或在正文写明「假设」，并填 falsify。
- 旧的 data/insights.json 暂时保留不动。
