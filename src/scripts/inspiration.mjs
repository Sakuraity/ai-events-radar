export function initInspiration() {
  try {
    mountInspiration();
  } catch (error) {
    console.error(error);
  }
}

function mountInspiration() {
  const groups = document.querySelector("#product-groups");
  if (!groups) return;

  const cards = [...document.querySelectorAll("article.product-card")].map((card) => ({
    card,
    group: card.dataset.group || "",
    status: card.dataset.status || "",
    name: card.dataset.name || "",
    search: (card.dataset.search || "").toLowerCase(),
  }));

  let state = readState();
  let changelogExpanded = false;

  const morePanel = document.querySelector("#more-filters");
  const moreToggle = document.querySelector("#more-filters-toggle");
  const mobileOpen = document.querySelector("#mobile-filter-open");
  const showAllChangelog = document.querySelector("#show-all-changelog");
  const patternsFold = document.querySelector("#patterns-fold");

  if (!isDefault(state) && morePanel) {
    setMoreOpen(true);
  }

  // Mobile: collapse patterns so products sit higher; desktop keeps [open]
  if (patternsFold && window.matchMedia("(max-width: 767px)").matches) {
    patternsFold.open = false;
  }

  document.querySelector(".toolbar")?.addEventListener("click", (event) => {
    const choice = event.target.closest("button[data-group]");
    if (choice) {
      state = { ...state, [choice.dataset.group]: choice.dataset.value };
      apply();
      return;
    }
    if (event.target.closest("#clear")) {
      state = { group: "all", status: "all", q: "" };
      apply();
      return;
    }
    if (event.target.closest("#more-filters-toggle")) {
      setMoreOpen(!(moreToggle?.getAttribute("aria-expanded") === "true"));
      return;
    }
    if (event.target.closest("#filter-done")) {
      setMoreOpen(false);
    }
  });

  mobileOpen?.addEventListener("click", () => {
    const open = !(mobileOpen.getAttribute("aria-expanded") === "true");
    setMoreOpen(open, { scroll: open });
  });

  document.querySelector("#q")?.addEventListener("input", (event) => {
    state = { ...state, q: event.target.value };
    apply();
    if (state.q.trim()) {
      const rect = groups.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.6 || rect.bottom < 0) {
        groups.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });

  showAllChangelog?.addEventListener("click", () => {
    changelogExpanded = true;
    for (const item of document.querySelectorAll(".changelog-overflow, .changelog-md-only")) {
      item.classList.remove("changelog-overflow", "changelog-md-only");
    }
    showAllChangelog.hidden = true;
  });

  apply();

  function setMoreOpen(open, options = {}) {
    if (!morePanel) return;
    morePanel.hidden = !open;
    morePanel.classList.toggle("is-open", open);
    if (moreToggle) moreToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (mobileOpen) mobileOpen.setAttribute("aria-expanded", open ? "true" : "false");
    if (options.scroll && open) {
      document.querySelector("#filters")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function apply() {
    const counts = new Map();
    let shown = 0;

    for (const item of cards) {
      const visible = isVisible(item, state);
      item.card.hidden = !visible;
      if (!visible) continue;
      shown += 1;
      counts.set(item.group, (counts.get(item.group) || 0) + 1);
    }

    for (const section of document.querySelectorAll(".product-group")) {
      const id = section.dataset.groupId;
      const count = counts.get(id) || 0;
      section.hidden = count === 0;
      const badge = section.querySelector(".count");
      if (badge) badge.textContent = String(count);
    }

    const empty = document.querySelector("#empty");
    if (empty) empty.hidden = shown > 0;

    const summary = document.querySelector("#summary");
    if (summary) {
      summary.textContent = isDefault(state)
        ? `共 ${cards.length} 个产品`
        : `显示 ${shown} / ${cards.length} 个产品`;
    }

    for (const button of document.querySelectorAll("button[data-group]")) {
      const pressed = state[button.dataset.group] === button.dataset.value;
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    }
    const input = document.querySelector("#q");
    if (input && input.value !== state.q) input.value = state.q;
    const clear = document.querySelector("#clear");
    if (clear) clear.hidden = isDefault(state);

    updateFilterBadges(state);
    writeState(state);
  }
}

function updateFilterBadges(state) {
  let n = 0;
  if (state.group !== "all") n += 1;
  if (state.status !== "all") n += 1;
  const badge = document.getElementById("more-filters-badge");
  const mobileBadge = document.getElementById("mobile-filter-badge");
  for (const el of [badge, mobileBadge]) {
    if (!el) continue;
    if (n > 0) {
      el.hidden = false;
      el.textContent = String(n);
    } else {
      el.hidden = true;
    }
  }
  const moreToggle = document.getElementById("more-filters-toggle");
  if (moreToggle) {
    const label = n > 0 ? `分组 / 状态 · ${n}` : "分组 / 状态";
    moreToggle.childNodes[0].textContent = label;
  }
}

function readState() {
  const params = new URLSearchParams(location.search);
  return {
    group: pick("group", params.get("group")),
    status: pick("status", params.get("status")),
    q: params.get("q") || "",
  };
}

function pick(group, value) {
  const choices =
    group === "group"
      ? [...document.querySelectorAll('button[data-group="group"]')].map((button) => button.dataset.value)
      : ["all", "active", "unreachable", "changed"];
  return choices.includes(value) ? value : "all";
}

function isDefault(state) {
  return state.group === "all" && state.status === "all" && state.q.trim() === "";
}

function isVisible(item, state) {
  if (state.group !== "all" && item.group !== state.group) return false;
  if (state.status !== "all" && item.status !== state.status) return false;
  const query = state.q.trim().toLowerCase();
  if (!query) return true;
  return query.split(/\s+/).every((token) => item.search.includes(token));
}

function writeState(state) {
  const params = new URLSearchParams();
  if (state.group !== "all") params.set("group", state.group);
  if (state.status !== "all") params.set("status", state.status);
  if (state.q.trim()) params.set("q", state.q.trim());
  const query = params.toString();
  const next = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (next !== current) history.replaceState(null, "", next);
}
