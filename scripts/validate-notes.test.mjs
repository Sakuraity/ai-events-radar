import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import notes from "../data/notes.json" with { type: "json" };
import events from "../data/events.json" with { type: "json" };
import { blockedTerms, CONFIDENCE_VALUES, STATUS_VALUES, validateNotes } from "./validate-notes.mjs";

function sample() {
  const themes = [
    {
      id: "theme-one",
      title: "主题一",
      watch: "盯方向一。",
      open_questions: ["问题一？"],
    },
    {
      id: "theme-two",
      title: "主题二",
      watch: "盯方向二。",
      open_questions: [],
    },
    {
      id: "theme-three",
      title: "主题三",
      watch: "盯方向三。",
      open_questions: ["问题三？"],
    },
    {
      id: "theme-four",
      title: "主题四",
      watch: "盯方向四。",
      open_questions: [],
    },
  ];

  const insights = [];
  for (let themeIndex = 0; themeIndex < themes.length; themeIndex += 1) {
    for (let card = 0; card < 3; card += 1) {
      const index = insights.length;
      insights.push({
        id: `sample-insight-${index + 1}`,
        theme_id: themes[themeIndex].id,
        title: `判断标题 ${index + 1}`,
        summary: "一两句摘要，说明这张卡在说什么。",
        body: "甲".repeat(120),
        confidence: CONFIDENCE_VALUES[index % CONFIDENCE_VALUES.length],
        status: "active",
        first_seen: "2026-11-20",
        updated: "2026-11-29",
        evidence: [
          {
            event_id: events.events[0].id,
            title: "来源一",
            url: "https://example.com/one",
            fact: "具体事实一",
          },
          {
            event_id: null,
            title: "来源二",
            url: "https://example.com/two",
            fact: "具体事实二",
          },
        ],
        next: "接下来看什么会改变这张卡。",
        history: [
          { date: "2026-11-20", change: "首版。" },
          { date: "2026-11-29", change: "补依据。" },
        ],
      });
    }
  }

  return structuredClone({
    schema_version: 3,
    updated_at: "2026-11-29T18:00:00+08:00",
    intro: "按主题记观察笔记。",
    sample: {
      event_count: events.events.length,
      session_count: events.events.reduce(
        (sum, event) => sum + (Array.isArray(event.schedule) ? event.schedule.length : 0),
        0,
      ),
      source: "data/events.json",
    },
    themes,
    insights,
  });
}

function errorsOf(result) {
  return result.errors.join("\n");
}

test("seed notes file passes every schema rule", () => {
  const result = validateNotes(notes, events, JSON.stringify(notes));
  assert.deepEqual(result.errors, []);
  assert.equal(notes.schema_version, 3);
  assert.equal(notes.themes.length >= 4 && notes.themes.length <= 6, true);
  assert.equal(notes.insights.length >= 12 && notes.insights.length <= 30, true);
  assert.equal(notes.sample.event_count, events.events.length);
  const sessions = events.events.reduce(
    (sum, event) => sum + (Array.isArray(event.schedule) ? event.schedule.length : 0),
    0,
  );
  assert.equal(notes.sample.session_count, sessions);
  const themeIds = new Set(notes.themes.map((theme) => theme.id));
  const eventIds = new Set(events.events.map((event) => event.id));
  const activeByTheme = Object.fromEntries([...themeIds].map((id) => [id, 0]));
  for (const insight of notes.insights) {
    assert.match(insight.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(themeIds.has(insight.theme_id));
    assert.ok(CONFIDENCE_VALUES.includes(insight.confidence));
    assert.ok(STATUS_VALUES.includes(insight.status));
    assert.ok(insight.evidence.length >= 2);
    assert.ok([...insight.body].length >= 100 && [...insight.body].length <= 240);
    assert.equal(insight.updated, insight.history.at(-1).date);
    if (insight.status !== "retired") activeByTheme[insight.theme_id] += 1;
    for (const item of insight.evidence) {
      assert.ok(item.url.startsWith("https://"));
      if (item.event_id !== null) assert.ok(eventIds.has(item.event_id));
    }
  }
  for (const themeId of themeIds) {
    const count = activeByTheme[themeId];
    assert.ok(count >= 2 && count <= 5, `${themeId} active count ${count}`);
  }
});

test("rejects blocked terms anywhere in the file text", () => {
  const [latin, cjk] = blockedTerms();
  const branded = sample();
  branded.insights[0].body = `${"甲".repeat(100)} compare with ${latin} later`;
  assert.match(errorsOf(validateNotes(branded, events)), /禁用词表|blocked terms/i);

  const mixedCase = sample();
  mixedCase.intro = latin[0].toUpperCase() + latin.slice(1);
  assert.match(errorsOf(validateNotes(mixedCase, events)), /禁用词表|blocked terms/i);

  const chinese = sample();
  chinese.themes[0].open_questions[0] = `不要写${cjk}`;
  assert.match(errorsOf(validateNotes(chinese, events)), /禁用词表|blocked terms/i);
});

test("rejects an email address and password terms", () => {
  const mailed = sample();
  mailed.insights[0].next = "contact person@example.com";
  assert.match(errorsOf(validateNotes(mailed, events)), /邮箱/);

  const english = sample();
  english.insights[0].body = `${"甲".repeat(100)} the password is elsewhere`;
  assert.match(errorsOf(validateNotes(english, events)), /密码/);
});

test("rejects missing event_id, non-https urls, and unknown theme", () => {
  const badEvent = sample();
  badEvent.insights[0].evidence[0].event_id = "missing-event";
  assert.match(errorsOf(validateNotes(badEvent, events)), /找不到 id/);

  const http = sample();
  http.insights[0].evidence[0].url = "http://example.com/one";
  assert.match(errorsOf(validateNotes(http, events)), /https/);

  const theme = sample();
  theme.insights[0].theme_id = "missing-theme";
  assert.match(errorsOf(validateNotes(theme, events)), /themes\[\]\.id/);
});

test("rejects duplicate ids, short body, wrong updated, and sample counts", () => {
  const dup = sample();
  dup.insights[1].id = dup.insights[0].id;
  assert.match(errorsOf(validateNotes(dup, events)), /id 重复/);

  const short = sample();
  short.insights[0].body = "太短了";
  assert.match(errorsOf(validateNotes(short, events)), /100 到 240/);

  const updated = sample();
  updated.insights[0].updated = "2026-11-28";
  assert.match(errorsOf(validateNotes(updated, events)), /history 最后一条/);

  const count = sample();
  count.sample.event_count = 1;
  assert.match(errorsOf(validateNotes(count, events)), /活动条数/);
});

test("rejects non-kebab ids and too few themes or insights", () => {
  const id = sample();
  id.insights[0].id = "Bad_Id";
  assert.match(errorsOf(validateNotes(id, events)), /kebab-case/);

  const fewThemes = sample();
  fewThemes.themes = fewThemes.themes.slice(0, 2);
  assert.match(errorsOf(validateNotes(fewThemes, events)), /4 到 6/);

  const few = sample();
  few.insights = few.insights.slice(0, 5);
  assert.match(errorsOf(validateNotes(few, events)), /12 到 30/);
});

test("style warnings do not fail validation", () => {
  const styled = sample();
  styled.insights[0].title = "其实不是 A 而是 B";
  styled.insights[0].body = `${"甲".repeat(90)}假设：还要验证一下再下结论。`;
  const result = validateNotes(styled, events);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((item) => item.includes("文风")));
});

test("sample and cli both follow the contract", () => {
  assert.deepEqual(validateNotes(sample(), events).errors, []);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const ok = spawnSync(process.execPath, ["scripts/validate-notes.mjs"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stderr);

  const dir = mkdtempSync(join(tmpdir(), "notes-"));
  const file = join(dir, "notes.json");
  const bad = sample();
  bad.insights[0].next = "person@example.com";
  writeFileSync(file, JSON.stringify(bad));
  const failed = spawnSync(process.execPath, ["scripts/validate-notes.mjs", file], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /邮箱/);
});
