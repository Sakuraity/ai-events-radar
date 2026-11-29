# notes.json schema（Notes v3 · /notes/ 页面数据）

`notes.json` 是主题化洞察卡片的数据源（schema_version = 3）。卡片样式沿用 kangyuan.me Notes 那种时间线和细线，不加框。

## 1. 数据结构

```jsonc
{
  "schema_version": 3,
  "updated_at": "2026-11-29T18:00:00+08:00",   // ISO 8601，带 +08:00
  "intro": "string",                            // 页首一两句
  "sample": { "event_count": 43, "session_count": 56, "source": "data/events.json" },  // 和 events.json 一致
  "themes": [
    {
      "id": "ai-visibility",                    // kebab-case，唯一，可作锚点 /notes/#ai-visibility
      "title": "AI 搜索可见度",
      "watch": "一句话：这个主题盯什么方向",
      "open_questions": ["string"]              // 0–3 个，挂在主题底部
    }
  ],
  "insights": [
    {
      "id": "offsite-consensus",                // kebab-case，全局唯一，锚点 /notes/#offsite-consensus
      "theme_id": "ai-visibility",              // 必须是某个 themes[].id
      "title": "一句平实的判断",                 // ≤ 32 字，不用金句
      "summary": "1–2 句",                       // ≤ 60 字，折叠时显示
      "body": "string",                         // 100–240 字符，纯文本，展开时显示
      "confidence": "高" | "中" | "低",          // 低 = 主要是我的猜测
      "status": "active" | "watching" | "retired",
      "first_seen": "YYYY-MM-DD",
      "updated": "YYYY-MM-DD",                  // = history 最后一条的 date
      "evidence": [                             // ≥ 2 条
        { "event_id": "string|null", "title": "string", "url": "https://…", "fact": "string" }
      ],
      "next": "一句：接下来看什么，什么情况会改这张卡",
      "history": [                              // 至少 1 条，按时间正序，只追加不改
        { "date": "YYYY-MM-DD", "change": "首版。从 11/29 的观察笔记里提炼。" }
      ]
    }
  ]
}
```

### 校验规则（`scripts/validate-notes.mjs`）

- 根节点只能有上面这些键。themes 4–6 个，insights 12–30 张，每个主题 2–5 张 `status != retired` 的卡。
- `theme_id` 必须存在。`event_id` 不为 null 时必须是 events.json 里的 id。`url` 只能是 https。
- `updated` 必须等于 `history` 最后一条的 `date`，`history` 按日期不降序排列。
- `first_seen <= updated`。
- 安全检查沿用现有的 `blockedTerms` 和 EMAIL 正则：不能出现公司内部规划、邮箱、密码、报名或代报信息。
- 文风检查（警告，不算失败）：`title` 里不出现「其实」「不是…而是」，正文里不出现「假设：」「要验证」。

### 卡片怎么更新

- **有新依据但判断不变**：在 `evidence` 里加一条，`history` 追加「补依据：xxx 活动」，同时更新 `updated`。
- **判断变了**：改 `title`/`summary`/`body`，`history` 写清楚改了什么，比如「从『正在往站外走』改成『已经以站外为主』」。置信度变了也写进去。
- **被推翻或者没意义了**：`status` 改成 `retired`，`history` 写原因。页面默认不显示，在主题底部折叠成「已撤下 N 张」。
- **发现新方向**：先用 `status: "watching"` 和低置信加一张卡，依据够了再改成 `active`。
- 例行流程：工作日查活动时只补依据。周一复盘一次，决定是否改写、新增或撤下卡片。

### Evidence

- `event_id` string | null。有值时必须是 `data/events.json` 中存在的 id，页面可链到首页对应活动卡；null 表示站外来源（主办方官网、定价页、社区日历等）。
- `title` string，来源标题。
- `url` string，仅 https。
- `fact` string，从该来源取出的具体事实。

### 公开站点规则

- 不出现任何公司内部规划、邮箱、密码、报名或代报信息。
- 旧的 `data/insights.json` 暂时保留不动。
