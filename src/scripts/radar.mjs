import {
  classifyEvent,
  matchesFilters,
  relativeWhen,
  selectedTopics,
  toggleTopic,
  writeTopicParams,
} from "../lib/classify.mjs";

const ALLOWED = {
  when: ["all", "upcoming", "past"],
  price: ["all", "free", "paid"],
  replay: ["all", "upcoming", "awaiting_replay", "replay_available", "no_replay"],
};

export function initRadar() {
  try {
    mountRadar();
  } catch (error) {
    console.error(error);
  }
}

function mountRadar() {
  const groups = document.querySelector("#groups");
  if (!groups) return;

  const cards = [...document.querySelectorAll("article.card")].map((card) => ({
    card,
    price: card.dataset.price,
    replay: card.dataset.replay,
    format: card.dataset.format || "",
    topics: JSON.parse(card.dataset.topics || "[]"),
    search: (card.dataset.search || "").toLowerCase(),
    title: card.dataset.title || "",
    schedule: JSON.parse(card.dataset.schedule),
  }));

  let state = readState();
  let pastExpanded = false;

  const morePanel = document.querySelector("#more-filters");
  const moreToggle = document.querySelector("#more-filters-toggle");
  const mobileOpen = document.querySelector("#mobile-filter-open");
  const filterDone = document.querySelector("#filter-done");
  const showAllPast = document.querySelector("#show-all-past");

  // Expand advanced filters if URL already has advanced selections
  if (hasAdvanced(state) && morePanel) {
    setMoreOpen(true);
  }

  document.querySelector(".toolbar")?.addEventListener("click", (event) => {
    const choice = event.target.closest("button[data-group]");
    if (choice) {
      state =
        choice.dataset.group === "topic"
          ? { ...state, topics: toggleTopic(state.topics, choice.dataset.value) }
          : { ...state, [choice.dataset.group]: choice.dataset.value };
      apply();
      return;
    }
    if (event.target.closest("#clear")) {
      state = { when: "all", price: "all", replay: "all", format: "all", topics: [], q: "" };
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
  });

  showAllPast?.addEventListener("click", () => {
    pastExpanded = true;
    apply();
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
    const now = new Date();
    refreshSessionBadges(now);
    const buckets = { upcoming: [], past: [] };
    for (const item of cards) {
      const classified = classifyEvent(item.schedule, now);
      item.group = classified.group;
      item.sortKey = classified.sortKey;
      buckets[item.group].push(item);
    }
    buckets.upcoming.sort(compareUpcoming);
    buckets.past.sort(comparePast);
    document.querySelector("#upcoming-list")?.append(...buckets.upcoming.map((item) => item.card));
    document.querySelector("#past-list")?.append(...buckets.past.map((item) => item.card));

    const filtering = !isDefault(state);
    if (filtering) pastExpanded = true;

    let shownUpcoming = 0;
    let shownPast = 0;
    let pastVisibleIndex = 0;
    for (const item of buckets.upcoming) {
      const visible = isVisible(item, state);
      item.card.hidden = !visible;
      item.card.classList.toggle("is-upcoming", true);
      item.card.classList.toggle("is-past", false);
      item.card.classList.remove("past-overflow");
      if (visible) shownUpcoming += 1;
    }
    for (const item of buckets.past) {
      const visible = isVisible(item, state);
      item.card.classList.toggle("is-upcoming", false);
      item.card.classList.toggle("is-past", true);
      const overflow = !pastExpanded && pastVisibleIndex >= 8;
      item.card.classList.toggle("past-overflow", overflow);
      item.card.hidden = !visible || overflow;
      if (visible) {
        pastVisibleIndex += 1;
        if (!overflow) shownPast += 1;
      }
    }
    // When expanded or filtering, count all visible past
    if (pastExpanded || filtering) {
      shownPast = buckets.past.filter((item) => isVisible(item, state)).length;
      for (const item of buckets.past) {
        const visible = isVisible(item, state);
        item.card.hidden = !visible;
        item.card.classList.remove("past-overflow");
      }
    }

    const upcomingSection = document.querySelector("#upcoming");
    const pastSection = document.querySelector("#past");
    const empty = document.querySelector("#empty");
    if (upcomingSection) upcomingSection.hidden = shownUpcoming === 0;
    if (pastSection) pastSection.hidden = shownPast === 0 && buckets.past.filter((i) => isVisible(i, state)).length === 0;
    if (empty) empty.hidden = shownUpcoming + shownPast > 0;

    const upcomingCount = document.querySelector("#upcoming-count");
    const pastCount = document.querySelector("#past-count");
    const pastMatched = buckets.past.filter((item) => isVisible(item, state)).length;
    if (upcomingCount) upcomingCount.textContent = String(shownUpcoming);
    if (pastCount) pastCount.textContent = String(pastMatched);

    const summary = document.querySelector("#summary");
    if (summary) {
      const shown = shownUpcoming + pastMatched;
      summary.textContent = isDefault(state)
        ? `共 ${cards.length} 场 · 即将开始 ${shownUpcoming} · 已结束 ${pastMatched}`
        : `显示 ${shown} 场 · 即将开始 ${shownUpcoming} · 已结束 ${pastMatched}`;
    }

    // Sync all buttons including duplicates (desktop segmented + mobile panel)
    for (const button of document.querySelectorAll("button[data-group]")) {
      const pressed =
        button.dataset.group === "topic"
          ? button.dataset.value === "all"
            ? state.topics.length === 0
            : state.topics.includes(button.dataset.value)
          : state[button.dataset.group] === button.dataset.value;
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    }
    const input = document.querySelector("#q");
    if (input && input.value !== state.q) input.value = state.q;
    const clear = document.querySelector("#clear");
    if (clear) clear.hidden = isDefault(state);

    updateFilterBadges(state);
    if (showAllPast) {
      showAllPast.hidden = pastExpanded || pastMatched <= 8;
      if (!showAllPast.hidden) {
        showAllPast.textContent = `显示全部 ${pastMatched} 场 ↓`;
      }
    }
    writeState(state);
  }
}

function updateFilterBadges(state) {
  const advanced = countAdvanced(state);
  for (const id of ["more-filters-badge", "mobile-filter-badge"]) {
    const badge = document.getElementById(id);
    if (!badge) continue;
    if (advanced > 0) {
      badge.hidden = false;
      badge.textContent = String(advanced);
    } else {
      badge.hidden = true;
      badge.textContent = "";
    }
  }
  const moreToggle = document.getElementById("more-filters-toggle");
  if (moreToggle) {
    moreToggle.textContent = advanced > 0 ? `更多筛选 · ${advanced}` : "更多筛选";
    // re-append badge if textContent wiped children
    let badge = moreToggle.querySelector(".filter-badge");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "filter-badge";
      badge.id = "more-filters-badge";
      moreToggle.appendChild(badge);
    }
    if (advanced > 0) {
      badge.hidden = false;
      badge.textContent = String(advanced);
    } else {
      badge.hidden = true;
    }
  }
}

function hasAdvanced(state) {
  return countAdvanced(state) > 0;
}

function countAdvanced(state) {
  let n = 0;
  if (state.replay !== "all") n += 1;
  if (state.format !== "all") n += 1;
  if (state.topics.length > 0) n += 1;
  return n;
}

function refreshSessionBadges(now) {
  for (const badge of document.querySelectorAll(".rel[data-date]")) {
    const session = {
      start: badge.dataset.start || null,
      date: badge.dataset.date,
      label: badge.dataset.label || null,
    };
    const text = relativeWhen(session, now);
    badge.textContent = text;
    badge.classList.toggle("is-past", text === "已结束");
    badge.classList.toggle("is-today", text === "今天");
    badge.classList.toggle("is-future", text.endsWith("天后"));
    badge.closest(".session")?.classList.toggle("is-done", text === "已结束");
  }
}

function readState() {
  const params = new URLSearchParams(location.search);
  return {
    when: pick("when", params.get("when")),
    price: pick("price", params.get("price")),
    replay: pick("replay", params.get("replay")),
    format: pick("format", params.get("format")),
    topics: selectedTopics(params.getAll("topic")),
    q: params.get("q") || "",
  };
}

function pick(group, value) {
  const allowed = group === "format" ? formatChoices() : ALLOWED[group];
  return allowed.includes(value) ? value : "all";
}

function formatChoices() {
  return [...document.querySelectorAll('button[data-group="format"]')].map((button) => button.dataset.value);
}

function isDefault(state) {
  return (
    state.when === "all" &&
    state.price === "all" &&
    state.replay === "all" &&
    state.format === "all" &&
    state.topics.length === 0 &&
    state.q.trim() === ""
  );
}

function isVisible(item, state) {
  return matchesFilters(item, state);
}

function compareUpcoming(a, b) {
  return a.sortKey - b.sortKey || a.title.localeCompare(b.title, "en");
}

function comparePast(a, b) {
  const ar = a.replay === "replay_available" ? 0 : 1;
  const br = b.replay === "replay_available" ? 0 : 1;
  return ar - br || b.sortKey - a.sortKey || a.title.localeCompare(b.title, "en");
}

function writeState(state) {
  const params = new URLSearchParams();
  if (state.when !== "all") params.set("when", state.when);
  if (state.price !== "all") params.set("price", state.price);
  if (state.replay !== "all") params.set("replay", state.replay);
  if (state.format !== "all") params.set("format", state.format);
  writeTopicParams(params, state.topics);
  if (state.q.trim()) params.set("q", state.q.trim());
  const query = params.toString();
  const next = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (next !== current) history.replaceState(null, "", next);
}
