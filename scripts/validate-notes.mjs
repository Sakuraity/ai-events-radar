import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isExactShanghaiIso } from "../src/lib/classify.mjs";
import { blockedTerms, containsBlockedTerm } from "./validate-inspiration.mjs";

export { blockedTerms, containsBlockedTerm };

export const ROOT_KEYS = ["updated_at", "intro", "sample", "kinds", "notes", "questions"];
export const SAMPLE_KEYS = ["event_count", "session_count", "source"];
export const NOTE_KEYS = [
  "id",
  "title",
  "kind",
  "hook",
  "body",
  "evidence",
  "confidence",
  "falsify",
  "tags",
];
export const EVIDENCE_KEYS = ["event_id", "title", "url", "fact"];
export const CONFIDENCE_VALUES = ["高", "中", "低"];
export const DEFAULT_KINDS = ["观察", "脑洞", "反常识", "缺席信号", "词汇信号"];
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const EMAIL = /[^@\s]+@[^@\s]+\.[^@\s]+/;

export function validateNotes(data, eventsData, rawText = null) {
  const errors = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return ["根节点: 必须是对象"];
  }
  if (!eventsData || typeof eventsData !== "object" || !Array.isArray(eventsData.events)) {
    return ["events: 必须提供含 events 数组的活动数据以便交叉校验"];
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

  if (!isExactShanghaiIso(data.updated_at)) {
    fail("updated_at", "必须是带 +08:00 的 ISO 8601 日期时间");
  }
  checkNonEmptyString(data.intro, "intro", fail);

  validateSample(data.sample, eventsData, fail);

  if (!Array.isArray(data.kinds) || data.kinds.length === 0) {
    fail("kinds", "必须是非空数组");
  } else {
    for (let index = 0; index < data.kinds.length; index += 1) {
      checkNonEmptyString(data.kinds[index], `kinds[${index}]`, fail);
    }
    for (const expected of DEFAULT_KINDS) {
      if (!data.kinds.includes(expected)) {
        fail("kinds", `缺少类型 ${expected}`);
      }
    }
  }

  if (!Array.isArray(data.notes) || data.notes.length < 12 || data.notes.length > 18) {
    fail("notes", "必须是 12 到 18 条的数组");
  }

  if (!Array.isArray(data.questions) || data.questions.length < 5 || data.questions.length > 8) {
    fail("questions", "必须是 5 到 8 项的数组");
  } else {
    for (let index = 0; index < data.questions.length; index += 1) {
      checkNonEmptyString(data.questions[index], `questions[${index}]`, fail);
    }
  }

  const eventIds = new Set(eventsData.events.map((event) => event.id));
  const noteIds = new Set();
  const kinds = Array.isArray(data.kinds) ? data.kinds : [];

  if (Array.isArray(data.notes)) {
    for (let index = 0; index < data.notes.length; index += 1) {
      validateNote(data.notes[index], `notes[${index}]`, kinds, eventIds, noteIds, fail);
    }
  }

  return errors;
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

function validateNote(note, path, kinds, eventIds, noteIds, fail) {
  if (!note || typeof note !== "object" || Array.isArray(note)) {
    fail(path, "必须是对象");
    return;
  }
  for (const key of NOTE_KEYS) {
    if (!(key in note)) fail(path, `缺少字段 ${key}`);
  }
  for (const key of Object.keys(note)) {
    if (!NOTE_KEYS.includes(key)) fail(path, `有多余字段 ${key}`);
  }

  if (typeof note.id !== "string" || !ID_PATTERN.test(note.id)) {
    fail(`${path}.id`, "必须是 kebab-case（小写字母、数字和连字符）");
  } else if (noteIds.has(note.id)) {
    fail(`${path}.id`, `id 重复：${note.id}`);
  } else {
    noteIds.add(note.id);
  }

  checkNonEmptyString(note.title, `${path}.title`, fail);
  checkNonEmptyString(note.hook, `${path}.hook`, fail);
  checkNonEmptyString(note.falsify, `${path}.falsify`, fail);

  if (typeof note.kind !== "string" || !kinds.includes(note.kind)) {
    fail(`${path}.kind`, `必须是 kinds 中的值（当前 kinds：${kinds.join(" / ")}）`);
  }

  if (typeof note.body !== "string") {
    fail(`${path}.body`, "必须是字符串");
  } else if (note.body.trim() !== note.body || note.body.length < 150 || note.body.length > 400) {
    fail(`${path}.body`, "必须是 150 到 400 字的纯文本");
  } else if (/[*_`#\[\]]/.test(note.body)) {
    fail(`${path}.body`, "不得包含 Markdown 标记");
  }

  if (!CONFIDENCE_VALUES.includes(note.confidence)) {
    fail(`${path}.confidence`, '只能是 "高"、"中"、"低"');
  }

  if (!Array.isArray(note.tags) || note.tags.length === 0) {
    fail(`${path}.tags`, "必须是非空字符串数组");
  } else {
    for (let index = 0; index < note.tags.length; index += 1) {
      checkNonEmptyString(note.tags[index], `${path}.tags[${index}]`, fail);
    }
  }

  if (!Array.isArray(note.evidence) || note.evidence.length < 2) {
    fail(`${path}.evidence`, "必须至少有 2 条");
  } else {
    for (let index = 0; index < note.evidence.length; index += 1) {
      validateEvidence(note.evidence[index], `${path}.evidence[${index}]`, eventIds, fail);
    }
  }

  if (note.kind === "脑洞" && typeof note.falsify === "string" && note.falsify.trim() === "") {
    fail(`${path}.falsify`, "脑洞类笔记必须填写 falsify");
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

  const errors = validateNotes(data, eventsData, raw);
  if (errors.length > 0) {
    console.error(`notes 校验失败（${errors.length}）`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log(
    `notes 校验通过：${data.notes.length} 条 · 样本 ${data.sample.event_count} 场 / ${data.sample.session_count} 场次`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
