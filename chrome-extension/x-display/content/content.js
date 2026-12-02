/* global XDisplayLanguage */

const TWEET_ROOT_SELECTOR = 'article[data-testid="tweet"]';
const TWEET_TEXT_SELECTOR = '[data-testid="tweetText"]';
const PROCESSED_ATTR = 'data-x-display-processed';
const HIDDEN_ATTR = 'data-x-display-hidden';
const RESCAN_MS = 4000;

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

let settings = { ...DEFAULT_SETTINGS };

function getTweetText(article) {
  const nodes = article.querySelectorAll(TWEET_TEXT_SELECTOR);
  if (!nodes.length) return '';
  return Array.from(nodes)
    .map((n) => n.innerText || '')
    .join('\n')
    .trim();
}

function applyVisibility(article, hide) {
  if (hide) {
    article.style.display = 'none';
    article.setAttribute(HIDDEN_ATTR, 'true');
  } else {
    article.style.display = '';
    article.removeAttribute(HIDDEN_ATTR);
  }
}

function settingsVersion() {
  return `${settings.filterEnabled}|${settings.showSimplified}|${settings.showTraditional}|${settings.showEnglish}`;
}

function processTweet(article) {
  const text = getTweetText(article);

  if (!settings.filterEnabled) {
    applyVisibility(article, false);
    article.setAttribute(PROCESSED_ATTR, settingsVersion());
    return;
  }

  const analysis = XDisplayLanguage.analyze(text);
  const show = {
    simplified: settings.showSimplified,
    traditional: settings.showTraditional,
    english: settings.showEnglish,
  };

  const visible = XDisplayLanguage.matchesWhitelist(analysis, show);
  applyVisibility(article, !visible);
  article.setAttribute(PROCESSED_ATTR, settingsVersion());
}

function scanAll() {
  const version = settingsVersion();
  document.querySelectorAll(TWEET_ROOT_SELECTOR).forEach((article) => {
    if (article.getAttribute(PROCESSED_ATTR) !== version) {
      processTweet(article);
    }
  });
}

function scanRoot(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.matches?.(TWEET_ROOT_SELECTOR)) {
    processTweet(root);
  }
  root.querySelectorAll?.(TWEET_ROOT_SELECTOR).forEach(processTweet);
}

function loadSettings(cb) {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
    settings = { ...DEFAULT_SETTINGS, ...stored };
    if (stored.lastValidSelection) {
      settings.lastValidSelection = {
        ...DEFAULT_SETTINGS.lastValidSelection,
        ...stored.lastValidSelection,
      };
    }
    cb();
  });
}

function startObserver() {
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType === 1) scanRoot(node);
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(scanAll, RESCAN_MS);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  loadSettings(() => {
    document.querySelectorAll(TWEET_ROOT_SELECTOR).forEach((el) => {
      el.removeAttribute(PROCESSED_ATTR);
    });
    scanAll();
  });
});

loadSettings(() => {
  scanAll();
  startObserver();
});