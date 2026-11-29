export function initNotes() {
  try {
    mountNotes();
  } catch (error) {
    console.error(error);
  }
}

function mountNotes() {
  const list = document.querySelector("#notes-list");
  if (!list) return;

  const cards = [...document.querySelectorAll("article.note-card")].map((card) => ({
    card,
    kind: card.dataset.kind || "",
    confidence: card.dataset.confidence || "",
    tags: JSON.parse(card.dataset.tags || "[]"),
    search: (card.dataset.search || "").toLowerCase(),
  }));

  let state = readState();

  const morePanel = document.querySelector("#more-filters");
  const moreToggle = document.querySelector("#more-filters-toggle");
  const mobileOpen = document.querySelector("#mobile-filter-open");
  const filterDone = document.querySelector("#filter-done");

  if (hasAdvanced(state) && morePanel) {
    setMoreOpen(true);
  }

  document.querySelector(".toolbar")?.addEventListener("click", (event) => {
    const choice = event.target.closest("button[data-group]");
    if (choice) {
      const group = choice.dataset.group;
      const value = choice.dataset.value;
      if (group === "tag") {
        state = {
          ...state,
          tags: value === "all" ? [] : toggleValue(state.tags, value),
        };
      } else {
        state = { ...state, [group]: value };
      }
      apply();
      return;
    }
    if (event.target.closest("#clear")) {
      state = { kind: "all", confidence: "all", tags: [], q: "" };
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

  list.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-note-toggle]");
    if (toggle) {
      const card = toggle.closest("article.note-card");
      if (!card) return;
      const body = card.querySelector(".note-card-body");
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      const label = toggle.querySelector(".note-toggle-label");
      if (label) label.textContent = open ? "收起" : "展开";
      if (body) body.hidden = !open;
      card.classList.toggle("is-open", open);
      return;
    }

    const copyBtn = event.target.closest(".note-copy-link");
    if (copyBtn) {
      const id = copyBtn.dataset.noteId;
      const url = `${location.origin}/notes/#${id}`;
      copyText(url).then(
        () => flashCopy(copyBtn, "已复制"),
        () => flashCopy(copyBtn, "复制失败"),
      );
    }
  });

  // Open target note from hash
  if (location.hash.length > 1) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target?.classList.contains("note-card")) {
      openCard(target);
    }
  }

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
    let shown = 0;
    for (const item of cards) {
      const visible = isVisible(item, state);
      item.card.hidden = !visible;
      if (visible) shown += 1;
    }

    const empty = document.querySelector("#empty");
    if (empty) empty.hidden = shown > 0;

    const summary = document.querySelector("#summary");
    if (summary) {
      summary.textContent = isDefault(state)
        ? `共 ${cards.length} 条笔记`
        : `显示 ${shown} / ${cards.length} 条`;
    }

    for (const button of document.querySelectorAll("button[data-group]")) {
      const group = button.dataset.group;
      const value = button.dataset.value;
      const pressed =
        group === "tag"
          ? value === "all"
            ? state.tags.length === 0
            : state.tags.includes(value)
          : state[group] === value;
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

function openCard(card) {
  const toggle = card.querySelector("[data-note-toggle]");
  const body = card.querySelector(".note-card-body");
  if (toggle) {
    toggle.setAttribute("aria-expanded", "true");
    const label = toggle.querySelector(".note-toggle-label");
    if (label) label.textContent = "收起";
  }
  if (body) body.hidden = false;
  card.classList.add("is-open");
}

function updateFilterBadges(state) {
  const advanced = state.tags.length;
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
    moreToggle.textContent = advanced > 0 ? `更多 · ${advanced}` : "更多";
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
  return state.tags.length > 0;
}

function readState() {
  const params = new URLSearchParams(location.search);
  const kindChoices = choiceValues("kind");
  const confidenceChoices = choiceValues("confidence");
  const tagChoices = choiceValues("tag").filter((value) => value !== "all");
  const kind = params.get("kind");
  const confidence = params.get("confidence");
  return {
    kind: kindChoices.includes(kind) ? kind : "all",
    confidence: confidenceChoices.includes(confidence) ? confidence : "all",
    tags: params.getAll("tag").filter((tag) => tagChoices.includes(tag)),
    q: params.get("q") || "",
  };
}

function choiceValues(group) {
  return [...document.querySelectorAll(`button[data-group="${group}"]`)].map((button) => button.dataset.value);
}

function isDefault(state) {
  return state.kind === "all" && state.confidence === "all" && state.tags.length === 0 && state.q.trim() === "";
}

function isVisible(item, state) {
  if (state.kind !== "all" && item.kind !== state.kind) return false;
  if (state.confidence !== "all" && item.confidence !== state.confidence) return false;
  if (state.tags.length > 0 && !state.tags.every((tag) => item.tags.includes(tag))) return false;
  const q = state.q.trim().toLowerCase();
  if (q && !item.search.includes(q)) return false;
  return true;
}

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function writeState(state) {
  const params = new URLSearchParams();
  if (state.kind !== "all") params.set("kind", state.kind);
  if (state.confidence !== "all") params.set("confidence", state.confidence);
  for (const tag of state.tags) params.append("tag", tag);
  if (state.q.trim()) params.set("q", state.q.trim());
  const query = params.toString();
  const next = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (next !== current) history.replaceState(null, "", next);
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
}

function flashCopy(button, label) {
  const previous = button.textContent;
  button.textContent = label;
  window.setTimeout(() => {
    button.textContent = previous;
  }, 1400);
}
