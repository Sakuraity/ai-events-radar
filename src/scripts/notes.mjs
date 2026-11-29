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
      const next = themeId === "all" ? `${location.pathname}${location.search}` : `${location.pathname}${location.search}#${themeId}`;
      const current = `${location.pathname}${location.search}${location.hash}`;
      if (next !== current) history.pushState(null, "", next);
    }

    if (scroll && themeId !== "all") {
      const target = document.getElementById(themeId);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
}

function openCard(card) {
  const details = card.querySelector("details.note-details");
  if (details) details.open = true;
}
