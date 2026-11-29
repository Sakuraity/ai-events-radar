/** Short display date: `11/29` from `YYYY-MM-DD` or ISO datetime. */
export function formatNotesDate(value) {
  if (typeof value !== "string" || value.length < 10) return value ?? "";
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!Number.isFinite(month) || !Number.isFinite(day)) return value.slice(0, 10);
  return `${month}/${day}`;
}

/**
 * One most-recent non-retired card from each of up to `limit` themes.
 * Themes are ranked by that card's `updated` (desc), then by theme order.
 */
export function pickTeaserInsights(notesData, limit = 3) {
  const themes = Array.isArray(notesData?.themes) ? notesData.themes : [];
  const themeOrder = new Map(themes.map((theme, index) => [theme.id, index]));
  const byTheme = new Map(themes.map((theme) => [theme.id, []]));

  for (const insight of notesData?.insights ?? []) {
    if (!insight || insight.status === "retired") continue;
    const list = byTheme.get(insight.theme_id);
    if (!list) continue;
    list.push(insight);
  }

  const reps = [];
  for (const theme of themes) {
    const list = byTheme.get(theme.id) ?? [];
    if (list.length === 0) continue;
    list.sort(
      (a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id),
    );
    reps.push(list[0]);
  }

  reps.sort(
    (a, b) =>
      b.updated.localeCompare(a.updated) ||
      (themeOrder.get(a.theme_id) ?? 0) - (themeOrder.get(b.theme_id) ?? 0),
  );

  return reps.slice(0, limit);
}

/** Earliest first_seen among insights; used as the 「新」 baseline. */
export function notesFreshBaseline(notesData) {
  const dates = (notesData?.insights ?? [])
    .map((insight) => insight?.first_seen)
    .filter((value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value));
  if (dates.length === 0) return "2026-11-29";
  return dates.sort()[0];
}
