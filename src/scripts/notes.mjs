const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function initNotes() {
  try {
    mountNotes();
  } catch (error) {
    console.error(error);
  }
}

function mountNotes() {
  const root = document.querySelector("#notes-page");
  if (!root) return;

  const tabs = [...root.querySelectorAll("[data-theme-tab]")];
  const sections = [...root.querySelectorAll("[data-theme-section]")];
  const cards = [...root.querySelectorAll("article.note-card")];

  applyFreshMarks(root, cards);
  applyHash({ scroll: false });

  root.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-theme-tab]");
    if (!tab) return;
    event.preventDefault();
    const themeId = tab.dataset.themeTab || "all";
    setTheme(themeId, { push: true, scroll: themeId !== "all" });
  });

  window.addEventListener("hashchange", () => applyHash({ scroll: true }));

  function applyHash({ scroll }) {
    const raw = decodeURIComponent((location.hash || "").slice(1));
    if (!raw) {
      setTheme("all", { push: false, scroll: false });
      return;
    }

    const section = sections.find((node) => node.id === raw);
    if (section) {
      setTheme(raw, { push: false, scroll });
      return;
    }

    const card = cards.find((node) => node.id === raw);
    if (card) {
      const themeId = card.dataset.theme || "all";
      setTheme(themeId, { push: false, scroll: false });
      openCard(card);
      if (scroll) card.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    setTheme("all", { push: false, scroll: false });
  }

  function setTheme(themeId, { push, scroll }) {
    for (const tab of tabs) {
      const active = (tab.dataset.themeTab || "all") === themeId;
      tab.setAttribute("aria-pressed", active ? "true" : "false");
      tab.classList.toggle("is-active", active);
    }

    for (const section of sections) {
      const show = themeId === "all" || section.dataset.themeSection === themeId;
      section.hidden = !show;
    }

    if (push) {
      const next =
        themeId === "all"
          ? `${location.pathname}${location.search}`
          : `${location.pathname}${location.search}#${themeId}`;
      const current = `${location.pathname}${location.search}${location.hash}`;
      if (next !== current) history.pushState(null, "", next);
    }

    if (scroll && themeId !== "all") {
      const target = document.getElementById(themeId);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
}

/**
 * Show 「新」 only when:
 * - not every visible card shares the same `updated` date
 * - card.updated is strictly after the dataset baseline (earliest first_seen)
 * - card.updated is within the last 7 days at view time
 */
export function applyFreshMarks(root, cards, now = Date.now()) {
  const marks = cards.map((card) => ({
    card,
    updated: card.dataset.updated || "",
    mark: card.querySelector("[data-fresh-mark]"),
    dateEl: card.querySelector(".note-updated"),
  }));

  for (const item of marks) {
    if (item.mark) item.mark.hidden = true;
    item.dateEl?.classList.remove("is-fresh");
  }

  if (marks.length === 0) return;

  const dates = marks.map((item) => item.updated).filter(Boolean);
  if (dates.length === 0) return;
  if (dates.every((date) => date === dates[0])) return;

  const baseline = root.dataset.freshBaseline || "2026-11-29";

  for (const item of marks) {
    if (!item.updated || item.updated <= baseline) continue;
    const stamp = Date.parse(`${item.updated}T12:00:00+08:00`);
    if (Number.isNaN(stamp) || now - stamp > WEEK_MS) continue;
    if (item.mark) item.mark.hidden = false;
    item.dateEl?.classList.add("is-fresh");
  }
}

function openCard(card) {
  const details = card.querySelector("details.note-details");
  if (details) details.open = true;
}
