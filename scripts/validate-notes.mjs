import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isExactShanghaiIso } from "../src/lib/classify.mjs";
import { blockedTerms, containsBlockedTerm } from "./validate-inspiration.mjs";

export { blockedTerms, containsBlockedTerm };

export const ROOT_KEYS = ["schema_version", "updated_at", "intro", "sample", "themes", "insights"];
export const SAMPLE_KEYS = ["event_count", "session_count", "source"];
export const THEME_KEYS = ["id", "title", "watch", "open_questions"];
export const INSIGHT_KEYS = [
  "id",
  "theme_id",
  "title",
  "summary",
  "body",
  "confidence",
  "status",
  "first_seen",
  "updated",
  "evidence",
  "next",
  "history",
];
export const EVIDENCE_KEYS = ["event_id", "title", "url", "fact"];
export const HISTORY_KEYS = ["date", "change"];
export const CONFIDENCE_VALUES = ["高", "中", "低"];
export const STATUS_VALUES = ["active", "watching", "retired"];
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const EMAIL = /[^@\s]+@[^@\s]+\.[^@\s]+/;

const TITLE_NOT_RATHER = /不是.+而是/;
const BODY_HYPOTHESIS = /假设：/;
const BODY_TO_VERIFY = /要验证/;

function charLen(value) {
  return typeof value === "string" ? [...value].length : 0;
}

export function validateNotes(data, eventsData, rawText = null) {
  const errors = [];
  const warnings = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);
  const warn = (path, message) => warnings.push(`${path}: ${message}`);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { errors: ["根节点: 必须是对象"], warnings };
  }
  if (!eventsData || typeof eventsData !== "object" || !Array.isArray(eventsData.events)) {
    return { errors: ["events: 必须提供含 events 数组的活动数据以便交叉校验"], warnings };
  }

  if (rawText !== null) {
    checkSafetyText(rawText, "文件文本", fail);
  } else {
    checkSafetyText(JSON.stringify(data), "序列化文本", fail);
  }

  for (const key of ROOT_KEYS) {
    if (!(key in data)) fail("根节点", `缺少字段 ${key}`);
  }
  for (const key of Object.keys(data)) {
    if (!ROOT_KEYS.includes(key)) fail("根节点", `有多余字段 ${key}`);
  }

  if (data.schema_version !== 3) {
    fail("schema_version", "必须是 3");
  }

  if (!isExactShanghaiIso(data.updated_at)) {
    fail("updated_at", "必须是带 +08:00 的 ISO 8601 日期时间");
  }
  checkNonEmptyString(data.intro, "intro", fail);

  validateSample(data.sample, eventsData, fail);

  const themeIds = new Set();
  if (!Array.isArray(data.themes) || data.themes.length < 4 || data.themes.length > 6) {
    fail("themes", "必须是 4 到 6 个的数组");
  } else {
    for (let index = 0; index < data.themes.length; index += 1) {
      validateTheme(data.themes[index], `themes[${index}]`, themeIds, fail);
    }
  }

  const insightIds = new Set();
  const activeByTheme = Object.fromEntries([...themeIds].map((id) => [id, 0]));

  if (!Array.isArray(data.insights) || data.insights.length < 12 || data.insights.length > 30) {
    fail("insights", "必须是 12 到 30 张的数组");
  } else {
    const eventIds = new Set(eventsData.events.map((event) => event.id));
    for (let index = 0; index < data.insights.length; index += 1) {
      validateInsight(
        data.insights[index],
        `insights[${index}]`,
        themeIds,
        eventIds,
        insightIds,
        activeByTheme,
        fail,
        warn,
      );
    }
  }

  for (const themeId of themeIds) {
    const count = activeByTheme[themeId] ?? 0;
    if (count < 2 || count > 5) {
      fail("insights", `主题 ${themeId} 需要 2–5 张 status != retired 的卡（当前 ${count}）`);
    }
  }

  return { errors, warnings };
}

function validateSample(sample, eventsData, fail) {
  if (!sample || typeof sample !== "object" || Array.isArray(sample)) {
    fail("sample", "必须是对象");
    return;
  }
  for (const key of SAMPLE_KEYS) {
    if (!(key in sample)) fail("sample", `缺少字段 ${key}`);
  }
  for (const key of Object.keys(sample)) {
    if (!SAMPLE_KEYS.includes(key)) fail("sample", `有多余字段 ${key}`);
  }

  if (!Number.isInteger(sample.event_count) || sample.event_count < 0) {
    fail("sample.event_count", "必须是非负整数");
  } else if (sample.event_count !== eventsData.events.length) {
    fail(
      "sample.event_count",
      `必须等于 events.json 的活动条数（当前 ${eventsData.events.length}，写的是 ${sample.event_count}）`,
    );
  }

  if (!Number.isInteger(sample.session_count) || sample.session_count < 0) {
    fail("sample.session_count", "必须是非负整数");
  } else {
    const sessions = eventsData.events.reduce(
      (sum, event) => sum + (Array.isArray(event.schedule) ? event.schedule.length : 0),
      0,
    );
    if (sample.session_count !== sessions) {
      fail(
        "sample.session_count",
        `必须等于全部 schedule 长度之和（当前 ${sessions}，写的是 ${sample.session_count}）`,
      );
    }
  }

  checkNonEmptyString(sample.source, "sample.source", fail);
}

function validateTheme(theme, path, themeIds, fail) {
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) {
    fail(path, "必须是对象");
    return;
  }
  for (const key of THEME_KEYS) {
    if (!(key in theme)) fail(path, `缺少字段 ${key}`);
  }
  for (const key of Object.keys(theme)) {
    if (!THEME_KEYS.includes(key)) fail(path, `有多余字段 ${key}`);
  }

  if (typeof theme.id !== "string" || !ID_PATTERN.test(theme.id)) {
    fail(`${path}.id`, "必须是 kebab-case（小写字母、数字和连字符）");
  } else if (themeIds.has(theme.id)) {
    fail(`${path}.id`, `id 重复：${theme.id}`);
  } else {
    themeIds.add(theme.id);
  }

  checkNonEmptyString(theme.title, `${path}.title`, fail);
  checkNonEmptyString(theme.watch, `${path}.watch`, fail);

  if (!Array.isArray(theme.open_questions) || theme.open_questions.length > 3) {
    fail(`${path}.open_questions`, "必须是 0–3 项的数组");
  } else {
    for (let index = 0; index < theme.open_questions.length; index += 1) {
      checkNonEmptyString(theme.open_questions[index], `${path}.open_questions[${index}]`, fail);
    }
  }
}

function validateInsight(insight, path, themeIds, eventIds, insightIds, activeByTheme, fail, warn) {
  if (!insight || typeof insight !== "object" || Array.isArray(insight)) {
    fail(path, "必须是对象");
    return;
  }
  for (const key of INSIGHT_KEYS) {
    if (!(key in insight)) fail(path, `缺少字段 ${key}`);
  }
  for (const key of Object.keys(insight)) {
    if (!INSIGHT_KEYS.includes(key)) fail(path, `有多余字段 ${key}`);
  }

  if (typeof insight.id !== "string" || !ID_PATTERN.test(insight.id)) {
    fail(`${path}.id`, "必须是 kebab-case（小写字母、数字和连字符）");
  } else if (insightIds.has(insight.id)) {
    fail(`${path}.id`, `id 重复：${insight.id}`);
  } else {
    insightIds.add(insight.id);
  }

  if (typeof insight.theme_id !== "string" || !themeIds.has(insight.theme_id)) {
    fail(`${path}.theme_id`, "必须是某个 themes[].id");
  }

  if (typeof insight.title !== "string" || insight.title.trim() === "") {
    fail(`${path}.title`, "必须是非空字符串");
  } else if (charLen(insight.title) > 32) {
    fail(`${path}.title`, "不能超过 32 字");
  } else {
    if (insight.title.includes("其实") || TITLE_NOT_RATHER.test(insight.title)) {
      warn(`${path}.title`, "文风：避免「其实」「不是…而是」");
    }
  }

  if (typeof insight.summary !== "string" || insight.summary.trim() === "") {
    fail(`${path}.summary`, "必须是非空字符串");
  } else if (charLen(insight.summary) > 60) {
    fail(`${path}.summary`, "不能超过 60 字");
  }

  if (typeof insight.body !== "string") {
    fail(`${path}.body`, "必须是字符串");
  } else if (insight.body.trim() !== insight.body || charLen(insight.body) < 100 || charLen(insight.body) > 240) {
    fail(`${path}.body`, "必须是 100 到 240 字符的纯文本");
  } else if (/[*_`#\[\]]/.test(insight.body)) {
    fail(`${path}.body`, "不得包含 Markdown 标记");
  } else {
    if (BODY_HYPOTHESIS.test(insight.body) || BODY_TO_VERIFY.test(insight.body)) {
      warn(`${path}.body`, "文风：避免「假设：」「要验证」");
    }
  }

  if (!CONFIDENCE_VALUES.includes(insight.confidence)) {
    fail(`${path}.confidence`, '只能是 "高"、"中"、"低"');
  }

  if (!STATUS_VALUES.includes(insight.status)) {
    fail(`${path}.status`, '只能是 "active"、"watching"、"retired"');
  } else if (insight.status !== "retired" && insight.theme_id && themeIds.has(insight.theme_id)) {
    activeByTheme[insight.theme_id] = (activeByTheme[insight.theme_id] ?? 0) + 1;
  }

  checkDate(insight.first_seen, `${path}.first_seen`, fail);
  checkDate(insight.updated, `${path}.updated`, fail);
  if (
    DATE_PATTERN.test(insight.first_seen) &&
    DATE_PATTERN.test(insight.updated) &&
    insight.first_seen > insight.updated
  ) {
    fail(`${path}.first_seen`, "必须 <= updated");
  }

  checkNonEmptyString(insight.next, `${path}.next`, fail);

  if (!Array.isArray(insight.evidence) || insight.evidence.length < 2) {
    fail(`${path}.evidence`, "必须至少有 2 条");
  } else {
    for (let index = 0; index < insight.evidence.length; index += 1) {
      validateEvidence(insight.evidence[index], `${path}.evidence[${index}]`, eventIds, fail);
    }
  }

  if (!Array.isArray(insight.history) || insight.history.length < 1) {
    fail(`${path}.history`, "必须至少有 1 条");
  } else {
    for (let index = 0; index < insight.history.length; index += 1) {
      validateHistory(insight.history[index], `${path}.history[${index}]`, fail);
    }
    for (let index = 1; index < insight.history.length; index += 1) {
      const prev = insight.history[index - 1];
      const curr = insight.history[index];
      if (DATE_PATTERN.test(prev?.date) && DATE_PATTERN.test(curr?.date) && prev.date > curr.date) {
        fail(`${path}.history`, "必须按日期不降序排列");
        break;
      }
    }
    const last = insight.history[insight.history.length - 1];
    if (last && DATE_PATTERN.test(last.date) && insight.updated !== last.date) {
      fail(`${path}.updated`, "必须等于 history 最后一条的 date");
    }
  }
}

function validateEvidence(evidence, path, eventIds, fail) {
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) {
    fail(path, "必须是对象");
    return;
  }
  for (const key of EVIDENCE_KEYS) {
    if (!(key in evidence)) fail(path, `缺少字段 ${key}`);
  }
  for (const key of Object.keys(evidence)) {
    if (!EVIDENCE_KEYS.includes(key)) fail(path, `有多余字段 ${key}`);
  }

  if (evidence.event_id !== null) {
    if (typeof evidence.event_id !== "string" || evidence.event_id.trim() === "") {
      fail(`${path}.event_id`, "必须是字符串或 null");
    } else if (!eventIds.has(evidence.event_id)) {
      fail(`${path}.event_id`, `在 events.json 中找不到 id：${evidence.event_id}`);
    }
  }

  checkNonEmptyString(evidence.title, `${path}.title`, fail);
  checkNonEmptyString(evidence.fact, `${path}.fact`, fail);
  checkHttpsUrl(evidence.url, `${path}.url`, fail);
}

function validateHistory(entry, path, fail) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    fail(path, "必须是对象");
    return;
  }
  for (const key of HISTORY_KEYS) {
    if (!(key in entry)) fail(path, `缺少字段 ${key}`);
  }
  for (const key of Object.keys(entry)) {
    if (!HISTORY_KEYS.includes(key)) fail(path, `有多余字段 ${key}`);
  }
  checkDate(entry.date, `${path}.date`, fail);
  checkNonEmptyString(entry.change, `${path}.change`, fail);
}

function checkDate(value, path, fail) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    fail(path, "必须是 YYYY-MM-DD");
    return;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
    fail(path, "必须是有效日期");
  }
}

function checkNonEmptyString(value, path, fail) {
  if (typeof value !== "string" || value.trim() === "") {
    fail(path, "必须是非空字符串");
  }
}

function checkHttpsUrl(value, path, fail) {
  if (typeof value !== "string" || !value.startsWith("https://")) {
    fail(path, "必须是以 https:// 开头的 URL");
    return;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname.includes(".")) {
      fail(path, "必须是带域名的 https URL");
    }
  } catch {
    fail(path, "必须是有效的 https URL");
  }
}

function checkSafetyText(text, path, fail) {
  if (typeof text !== "string") return;
  if (containsBlockedTerm(text)) {
    fail(path, "命中禁用词表（blocked terms）");
  }
  if (EMAIL.test(text) || /mailto:/i.test(text)) {
    fail(path, "不得出现邮箱地址");
  }
  if (/\bpassword\b/i.test(text) || text.includes("密码")) {
    fail(path, "不得出现密码相关内容");
  }
  if (/代报|报名资料|注册详情/.test(text)) {
    fail(path, "不得出现报名或注册细节");
  }
}

function loadJson(url) {
  return JSON.parse(readFileSync(url, "utf8"));
}

function main() {
  const notesFile = process.argv[2]
    ? new URL(process.argv[2], `file://${process.cwd()}/`)
    : new URL("../data/notes.json", import.meta.url);
  const eventsFile = process.argv[3]
    ? new URL(process.argv[3], `file://${process.cwd()}/`)
    : new URL("../data/events.json", import.meta.url);

  let raw;
  let data;
  let eventsData;
  try {
    raw = readFileSync(notesFile, "utf8");
    data = JSON.parse(raw);
    eventsData = loadJson(eventsFile);
  } catch (error) {
    console.error(`无法读取数据文件：${error.message}`);
    process.exit(1);
  }

  const { errors, warnings } = validateNotes(data, eventsData, raw);
  for (const warning of warnings) console.warn(`警告: ${warning}`);
  if (errors.length > 0) {
    console.error(`notes 校验失败（${errors.length}）`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log(
    `notes 校验通过：${data.themes.length} 主题 · ${data.insights.length} 张卡 · 样本 ${data.sample.event_count} 场 / ${data.sample.session_count} 场次`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
