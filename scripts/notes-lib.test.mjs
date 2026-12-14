import assert from "node:assert/strict";
import test from "node:test";
import notes from "../data/notes.json" with { type: "json" };
import { formatNotesDate, notesFreshBaseline, pickTeaserInsights } from "../src/lib/notes.mjs";
import { applyFreshMarks } from "../src/scripts/notes.mjs";

test("pickTeaserInsights returns one card from each of three themes", () => {
  const picked = pickTeaserInsights(notes, 3);
  assert.equal(picked.length, 3);
  assert.equal(new Set(picked.map((item) => item.theme_id)).size, 3);
  // Newest theme reps first (2026-12-14 ai-visibility / gtm / ai-app-education), then theme order for ties.
  assert.deepEqual(
    picked.map((item) => item.theme_id),
    [
      "ai-visibility",
      "gtm",
      "ai-app-education",
    ],
  );
});

test("formatNotesDate drops time and leading zeros", () => {
  assert.equal(formatNotesDate("2026-11-29T18:00:00+08:00"), "11/29");
  assert.equal(formatNotesDate("2026-01-05"), "1/5");
});

test("fresh marks stay hidden when every card shares the same updated date", () => {
  const root = {
    dataset: { freshBaseline: notesFreshBaseline(notes) },
  };
  const sharedUpdated = notes.insights.find((insight) =>
    notes.insights.filter((other) => other.updated === insight.updated).length >= 3,
  ).updated;
  const cards = notes.insights
    .filter((insight) => insight.updated === sharedUpdated)
    .slice(0, 3)
    .map((insight) => {
      const mark = { hidden: true };
      const dateEl = { classList: { add() {}, remove() {} } };
      return {
        dataset: { updated: insight.updated },
        querySelector(sel) {
          if (sel === "[data-fresh-mark]") return mark;
          if (sel === ".note-updated") return dateEl;
          return null;
        },
        _mark: mark,
      };
    });
  applyFreshMarks(root, cards, Date.parse("2026-11-29T20:00:00+08:00"));
  assert.ok(cards.every((card) => card._mark.hidden));
});

test("fresh marks appear only after baseline when dates differ", () => {
  const root = { dataset: { freshBaseline: "2026-11-29" } };
  const makeCard = (updated) => {
    const mark = { hidden: true };
    const classes = new Set();
    const dateEl = {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
      _classes: classes,
    };
    return {
      dataset: { updated },
      querySelector(sel) {
        if (sel === "[data-fresh-mark]") return mark;
        if (sel === ".note-updated") return dateEl;
        return null;
      },
      _mark: mark,
      _classes: classes,
    };
  };
  const cards = [makeCard("2026-11-29"), makeCard("2026-12-01")];
  applyFreshMarks(root, cards, Date.parse("2026-12-02T12:00:00+08:00"));
  assert.equal(cards[0]._mark.hidden, true);
  assert.equal(cards[1]._mark.hidden, false);
  assert.ok(cards[1]._classes.has("is-fresh"));
});
