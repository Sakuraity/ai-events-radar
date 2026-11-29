import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import notes from "../data/notes.json" with { type: "json" };
import events from "../data/events.json" with { type: "json" };
import { blockedTerms, CONFIDENCE_VALUES, DEFAULT_KINDS, validateNotes } from "./validate-notes.mjs";

function sample() {
  return structuredClone({
    updated_at: "2026-11-29T16:30:00+08:00",
    intro: "观察笔记本导语，说明这不是统计页。",
    sample: {
      event_count: events.events.length,
      session_count: events.events.reduce(
        (sum, event) => sum + (Array.isArray(event.schedule) ? event.schedule.length : 0),
        0,
      ),
      source: "data/events.json",
    },
    kinds: [...DEFAULT_KINDS],
    notes: Array.from({ length: 12 }, (_, index) => ({
      id: `sample-note-${index + 1}`,
      title: `标题 ${index + 1}`,
      kind: DEFAULT_KINDS[index % DEFAULT_KINDS.length],
      hook: "一句话钩子，说明值得展开看。",
      body: "甲".repeat(160),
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
      confidence: CONFIDENCE_VALUES[index % CONFIDENCE_VALUES.length],
      falsify: "什么情况会推翻它。",
      tags: ["测试", "样本"],
    })),
    questions: [
      "问题一？",
      "问题二？",
      "问题三？",
      "问题四？",
      "问题五？",
    ],
  });
}

test("seed notes file passes every schema rule", () => {
  assert.deepEqual(validateNotes(notes, events, JSON.stringify(notes)), []);
  assert.equal(notes.notes.length >= 12 && notes.notes.length <= 18, true);
  assert.equal(notes.questions.length >= 5 && notes.questions.length <= 8, true);
  assert.deepEqual(notes.kinds, DEFAULT_KINDS);
  assert.equal(notes.sample.event_count, events.events.length);
  const sessions = events.events.reduce(
    (sum, event) => sum + (Array.isArray(event.schedule) ? event.schedule.length : 0),
    0,
  );
  assert.equal(notes.sample.session_count, sessions);
  const eventIds = new Set(events.events.map((event) => event.id));
  for (const note of notes.notes) {
    assert.match(note.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(DEFAULT_KINDS.includes(note.kind));
    assert.ok(CONFIDENCE_VALUES.includes(note.confidence));
    assert.ok(note.evidence.length >= 2);
    assert.ok(note.body.length >= 150 && note.body.length <= 400);
    for (const item of note.evidence) {
      assert.ok(item.url.startsWith("https://"));
      if (item.event_id !== null) assert.ok(eventIds.has(item.event_id));
    }
  }
});

test("rejects blocked terms anywhere in the file text", () => {
  const [latin, cjk] = blockedTerms();
  const branded = sample();
  branded.notes[0].body = `${"甲".repeat(140)} compare with ${latin} later`;
  assert.match(validateNotes(branded, events).join("\n"), /禁用词表|blocked terms/i);

  const mixedCase = sample();
  mixedCase.intro = latin[0].toUpperCase() + latin.slice(1);
  assert.match(validateNotes(mixedCase, events).join("\n"), /禁用词表|blocked terms/i);

  const chinese = sample();
  chinese.questions[0] = `不要写${cjk}`;
  assert.match(validateNotes(chinese, events).join("\n"), /禁用词表|blocked terms/i);
});

test("rejects an email address and password terms", () => {
  const mailed = sample();
  mailed.notes[0].falsify = "contact person@example.com";
  assert.match(validateNotes(mailed, events).join("\n"), /邮箱/);

  const english = sample();
  english.notes[0].body = `${"甲".repeat(140)} the password is elsewhere`;
  assert.match(validateNotes(english, events).join("\n"), /密码/);
});

test("rejects missing event_id, non-https urls, and bad kinds", () => {
  const badEvent = sample();
  badEvent.notes[0].evidence[0].event_id = "missing-event";
  assert.match(validateNotes(badEvent, events).join("\n"), /找不到 id/);

  const http = sample();
  http.notes[0].evidence[0].url = "http://example.com/one";
  assert.match(validateNotes(http, events).join("\n"), /https/);

  const kind = sample();
  kind.notes[0].kind = "随笔";
  assert.match(validateNotes(kind, events).join("\n"), /kinds/);
});

test("rejects duplicate ids, short body, and wrong sample counts", () => {
  const dup = sample();
  dup.notes[1].id = dup.notes[0].id;
  assert.match(validateNotes(dup, events).join("\n"), /id 重复/);

  const short = sample();
  short.notes[0].body = "太短了";
  assert.match(validateNotes(short, events).join("\n"), /150 到 400/);

  const count = sample();
  count.sample.event_count = 1;
  assert.match(validateNotes(count, events).join("\n"), /活动条数/);
});

test("rejects non-kebab ids and too few notes or questions", () => {
  const id = sample();
  id.notes[0].id = "Bad_Id";
  assert.match(validateNotes(id, events).join("\n"), /kebab-case/);

  const few = sample();
  few.notes = few.notes.slice(0, 5);
  assert.match(validateNotes(few, events).join("\n"), /12 到 18/);

  const questions = sample();
  questions.questions = ["只有一个？"];
  assert.match(validateNotes(questions, events).join("\n"), /5 到 8/);
});

test("sample and cli both follow the contract", () => {
  assert.deepEqual(validateNotes(sample(), events), []);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const ok = spawnSync(process.execPath, ["scripts/validate-notes.mjs"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stderr);

  const dir = mkdtempSync(join(tmpdir(), "notes-"));
  const file = join(dir, "notes.json");
  const bad = sample();
  bad.notes[0].falsify = "person@example.com";
  writeFileSync(file, JSON.stringify(bad));
  const failed = spawnSync(process.execPath, ["scripts/validate-notes.mjs", file], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /邮箱/);
});
