const DEFAULT_SETTINGS = {
  filterEnabled: true,
  showSimplified: true,
  showTraditional: true,
  showEnglish: true,
  lastValidSelection: {
    showSimplified: true,
    showTraditional: true,
    showEnglish: true,
  },
};

const els = {
  filterEnabled: document.getElementById('filterEnabled'),
  showSimplified: document.getElementById('showSimplified'),
  showTraditional: document.getElementById('showTraditional'),
  showEnglish: document.getElementById('showEnglish'),
  warning: document.getElementById('warning'),
  langFieldset: document.getElementById('langFieldset'),
};

function currentLangSelection() {
  return {
    showSimplified: els.showSimplified.checked,
    showTraditional: els.showTraditional.checked,
    showEnglish: els.showEnglish.checked,
  };
}

function atLeastOne(sel) {
  return sel.showSimplified || sel.showTraditional || sel.showEnglish;
}

function applyLangToForm(sel) {
  els.showSimplified.checked = sel.showSimplified;
  els.showTraditional.checked = sel.showTraditional;
  els.showEnglish.checked = sel.showEnglish;
}

function setFieldsetDisabled(disabled) {
  els.langFieldset.classList.toggle('disabled', disabled);
}

function persist(partial) {
  return new Promise((resolve) => {
    chrome.storage.sync.set(partial, resolve);
  });
}

function load() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
    const merged = { ...DEFAULT_SETTINGS, ...stored };
    els.filterEnabled.checked = merged.filterEnabled;
    applyLangToForm({
      showSimplified: merged.showSimplified,
      showTraditional: merged.showTraditional,
      showEnglish: merged.showEnglish,
    });
    setFieldsetDisabled(!merged.filterEnabled);
  });
}

function showWarning() {
  els.warning.classList.remove('hidden');
  window.setTimeout(() => els.warning.classList.add('hidden'), 4000);
}

async function onLangChange() {
  const sel = currentLangSelection();
  if (!atLeastOne(sel)) {
    const { lastValidSelection } = await new Promise((resolve) => {
      chrome.storage.sync.get(['lastValidSelection'], resolve);
    });
    const restore = {
      ...DEFAULT_SETTINGS.lastValidSelection,
      ...lastValidSelection,
    };
    applyLangToForm(restore);
    showWarning();
    return;
  }

  const payload = {
    ...sel,
    lastValidSelection: { ...sel },
  };
  await persist(payload);
}

els.filterEnabled.addEventListener('change', async () => {
  const enabled = els.filterEnabled.checked;
  setFieldsetDisabled(!enabled);
  await persist({ filterEnabled: enabled });
});

for (const el of [els.showSimplified, els.showTraditional, els.showEnglish]) {
  el.addEventListener('change', onLangChange);
}

load();