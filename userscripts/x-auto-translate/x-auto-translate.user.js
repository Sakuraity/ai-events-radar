// ==UserScript==
// @name         X Auto Show Translation (中文优先)
// @namespace    https://github.com/sakuraity/ai-events-radar
// @version      1.1.0
// @description  自动点击 X 原生「显示翻译 / Show translation」，仅针对非中文内容；不调用外部翻译 API
// @author       ai-events-radar
// @match        https://x.com/*
// @match        https://*.x.com/*
// @match        https://twitter.com/*
// @match        https://*.twitter.com/*
// @match        https://mobile.twitter.com/*
// @match        https://mobile.x.com/*
// @icon         https://x.com/favicon.ico
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  /**
   * X Auto Show Translation
   *
   * 策略：只点击 X 自带的翻译控件，不请求任何第三方翻译 API。
   *
   * 选择器优先级（由稳到脆）：
   *  1. TreeWalker 按文案匹配（span 内「显示翻译」等，父级为 div[cursor:pointer]）
   *  2. 可见文案匹配（role=button / button 上的 text / aria-label）
   *  3. aria-label / title 匹配上述文案
   *  4. 祖先 article 内合并去重
   *  5. 定时兜底扫描（时间线每 2s）
   */

  const CONFIG = {
    debounceMs: 400,
    clickGapMs: 120,
    maxClicksPerScan: 12,
    chineseRatioThreshold: 0.28,
    processedAttr: "data-x-auto-tr",
    /** 时间线轻量兜底扫描间隔 (ms) */
    intervalScanMs: 2000,
    /** TreeWalker 命中文案最大长度，避免误匹配推文正文 */
    maxLabelTextLen: 64,
    debug: () => localStorage.getItem("x-auto-tr-debug") === "1",
  };

  const PREFERRED_LABELS = [
    "显示翻译",
    "顯示翻譯",
    "翻译帖子",
    "翻譯貼文",
    "翻译推文",
    "翻譯推文",
    "翻译成中文",
    "翻譯成中文",
    "译成中文",
    "譯成中文",
    "查看翻译",
    "檢視翻譯",
  ];

  const GENERIC_LABELS = [
    "Show translation",
    "Show Translation",
    "Translate post",
    "Translate Post",
    "Translate Tweet",
    "Translate this post",
    "Translate",
    "View translation",
    "See translation",
    "Mostrar traducción",
    "Afficher la traduction",
    "Übersetzung anzeigen",
    "翻訳を表示",
    "번역 보기",
    "Показать перевод",
    "Voir la traduction",
    "Mostra traduzione",
    "แสดงคำแปล",
    "Terjemahan",
    "Lihat terjemahan",
    "Tampilkan terjemahan",
    "çeviriyi göster",
    "Gösteri çevirisi",
  ];

  const SKIP_LABELS = [
    "隐藏翻译",
    "隱藏翻譯",
    "Hide translation",
    "Hide Translation",
    "See original",
    "View original",
    "查看原文",
    "檢視原文",
    "显示原文",
    "顯示原文",
    "Show original",
    "Translated from",
    "翻译自",
    "翻譯自",
  ];

  const CLICKABLE_SELECTOR = [
    '[role="button"]',
    "button",
    'a[role="link"]',
    "a",
    '[tabindex="0"]',
    '[data-testid="translateTweet"]',
  ].join(",");

  const TWEET_ROOT_SELECTOR = [
    'article[data-testid="tweet"]',
    'article[role="article"]',
    '[data-testid="cellInnerDiv"]',
  ].join(",");

  const TWEET_TEXT_SELECTOR = '[data-testid="tweetText"]';

  let debounceTimer = null;
  let clickQueue = Promise.resolve();
  let lastHref = location.href;
  /** 虚拟列表回收 DOM 时仍避免重复点同一推文 */
  const processedTweetIds = new Set();

  function log(...args) {
    if (CONFIG.debug()) console.log("[x-auto-tr]", ...args);
  }

  function normalizeText(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function labelMatches(text, labels) {
    const t = normalizeText(text);
    if (!t) return false;
    return labels.some((l) => {
      if (t === l) return true;
      if (t.length <= CONFIG.maxLabelTextLen && (t.startsWith(l + " ") || t.endsWith(" " + l)))
        return true;
      if (t.length <= l.length + 4 && t.includes(l)) return true;
      return false;
    });
  }

  function isSkipLabel(text) {
    return labelMatches(text, SKIP_LABELS);
  }

  function isPreferredLabel(text) {
    return labelMatches(text, PREFERRED_LABELS);
  }

  function isGenericLabel(text) {
    return labelMatches(text, GENERIC_LABELS);
  }

  function isTranslateLabel(text) {
    return isPreferredLabel(text) || isGenericLabel(text);
  }

  function chineseRatio(text) {
    const cleaned = (text || "").replace(/[\s\d\p{P}\p{S}]/gu, "");
    if (!cleaned.length) return 0;
    const cjk = cleaned.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g);
    return (cjk ? cjk.join("").length : 0) / cleaned.length;
  }

  function looksChinese(text) {
    return chineseRatio(text) >= CONFIG.chineseRatioThreshold;
  }

  function controlText(el) {
    if (!(el instanceof Element)) return "";
    const parts = [];
    if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));
    if (el.getAttribute("title")) parts.push(el.getAttribute("title"));
    const direct = normalizeText(el.textContent);
    if (direct && direct.length <= CONFIG.maxLabelTextLen) parts.push(direct);
    return normalizeText(parts.join(" "));
  }

  function markProcessed(el, reason) {
    el.setAttribute(CONFIG.processedAttr, reason || "1");
    const root = findTweetRoot(el);
    const id = tweetId(root);
    if (id) processedTweetIds.add(id);
  }

  function isProcessed(el) {
    if (el.hasAttribute(CONFIG.processedAttr)) return true;
    const root = findTweetRoot(el);
    const id = tweetId(root);
    return id != null && processedTweetIds.has(id);
  }

  function findTweetRoot(el) {
    if (!el) return null;
    return el.closest(TWEET_ROOT_SELECTOR) || el.parentElement;
  }

  function tweetId(root) {
    if (!root) return null;
    const links = root.querySelectorAll('a[href*="/status/"]');
    for (const link of links) {
      const href = link.getAttribute("href") || "";
      const m = href.match(/status\/(\d+)/);
      if (m) return m[1];
    }
    return null;
  }

  function tweetBodyText(root) {
    if (!root) return "";
    const nodes = root.querySelectorAll(TWEET_TEXT_SELECTOR);
    if (nodes.length) {
      return Array.from(nodes)
        .map((n) => n.textContent || "")
        .join("\n");
    }
    return root.textContent || "";
  }

  function isVisible(el) {
    if (!(el instanceof Element)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * 从含翻译文案的节点向上找可点击祖先（X 常用 span + div[cursor:pointer]，未必带 role=button）。
   */
  function findClickableAncestor(start) {
    let el = start instanceof Element ? start : start?.parentElement;
    let pointerCandidate = null;

    while (el && el !== document.documentElement) {
      if (el.matches(CLICKABLE_SELECTOR)) return el;

      const role = (el.getAttribute("role") || "").toLowerCase();
      if (role === "button" || role === "link") return el;

      if (el.tagName === "BUTTON" || el.tagName === "A") return el;

      const tab = el.getAttribute("tabindex");
      if (tab != null && tab !== "-1") return el;

      try {
        const style = window.getComputedStyle(el);
        if (style.cursor === "pointer" && !pointerCandidate) {
          const rect = el.getBoundingClientRect();
          if (rect.height > 0 && rect.height < 120 && rect.width < 600) {
            pointerCandidate = el;
          }
        }
      } catch (_) {
        /* ignore */
      }

      el = el.parentElement;
    }
    return pointerCandidate;
  }

  function textNodeLooksLikeLabel(node) {
    const text = normalizeText(node.textContent);
    if (!text || text.length > CONFIG.maxLabelTextLen) return false;
    if (isSkipLabel(text)) return false;
    if (!isTranslateLabel(text)) return false;

    const parent = node.parentElement;
    if (parent && parent.closest(TWEET_TEXT_SELECTOR)) {
      return PREFERRED_LABELS.concat(GENERIC_LABELS).some(
        (l) => text === l || text === normalizeText(l)
      );
    }
    return true;
  }

  function collectCandidatesByTextWalker(root) {
    const scope = root instanceof Element ? root : document.body;
    if (!scope) return [];

    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!textNodeLooksLikeLabel(node)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const found = [];
    const seen = new Set();
    let node;
    while ((node = walker.nextNode())) {
      const anchor = node.parentElement;
      if (!anchor) continue;
      const clickable = findClickableAncestor(anchor);
      if (!clickable || seen.has(clickable) || isProcessed(clickable)) continue;
      seen.add(clickable);
      found.push(clickable);
    }
    return found;
  }

  function shouldClick(el) {
    if (!el || isProcessed(el) || !isVisible(el)) return false;

    const text =
      controlText(el) ||
      normalizeText(el.textContent).slice(0, CONFIG.maxLabelTextLen);

    if (!text || isSkipLabel(text)) return false;
    if (!isTranslateLabel(text)) return false;

    if (isPreferredLabel(text)) return true;

    const root = findTweetRoot(el);
    const body = tweetBodyText(root);
    if (looksChinese(body)) {
      log("skip generic translate on Chinese-looking post", body.slice(0, 40));
      markProcessed(el, "zh-skip");
      return false;
    }
    return true;
  }

  function collectCandidatesFromSelector(root) {
    const scope = root || document;
    const nodes = scope.querySelectorAll(CLICKABLE_SELECTOR);
    const found = [];
    const seen = new Set();

    for (const el of nodes) {
      if (seen.has(el) || isProcessed(el)) continue;
      const text = controlText(el);
      if (!isTranslateLabel(text) || isSkipLabel(text)) continue;

      let leaf = el;
      for (const child of el.querySelectorAll(CLICKABLE_SELECTOR)) {
        const ct = controlText(child);
        if (isTranslateLabel(ct) && !isSkipLabel(ct)) leaf = child;
      }
      for (const span of el.querySelectorAll("span")) {
        const st = normalizeText(span.textContent);
        if (st.length <= CONFIG.maxLabelTextLen && isTranslateLabel(st) && !isSkipLabel(st)) {
          const up = findClickableAncestor(span);
          if (up) leaf = up;
        }
      }

      if (seen.has(leaf)) continue;
      seen.add(leaf);
      seen.add(el);
      found.push(leaf);
    }
    return found;
  }

  function collectCandidates(root) {
    const merged = new Map();
    for (const el of collectCandidatesByTextWalker(root)) merged.set(el, el);
    for (const el of collectCandidatesFromSelector(root)) merged.set(el, el);

    const found = Array.from(merged.keys());
    found.sort((a, b) => {
      const ap = isPreferredLabel(controlText(a) || a.textContent) ? 0 : 1;
      const bp = isPreferredLabel(controlText(b) || b.textContent) ? 0 : 1;
      return ap - bp;
    });
    return found;
  }

  function dispatchClick(el) {
    try {
      el.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, view: window })
      );
    } catch (_) {
      el.click();
    }
  }

  function enqueueClick(el) {
    clickQueue = clickQueue.then(
      () =>
        new Promise((resolve) => {
          try {
            if (!shouldClick(el)) {
              resolve();
              return;
            }
            markProcessed(el, "clicked");
            const root = findTweetRoot(el);
            if (root) {
              for (const other of collectCandidates(root)) {
                if (other !== el) markProcessed(other, "sibling");
              }
            }
            log("click", controlText(el) || el.textContent?.slice(0, 40));
            dispatchClick(el);
          } catch (err) {
            log("click error", err);
          }
          setTimeout(resolve, CONFIG.clickGapMs);
        })
    );
    return clickQueue;
  }

  function scan(root) {
    const candidates = collectCandidates(root);
    let n = 0;
    for (const el of candidates) {
      if (n >= CONFIG.maxClicksPerScan) break;
      if (!shouldClick(el)) continue;
      enqueueClick(el);
      n += 1;
    }
    if (n) log("queued clicks", n);
  }

  function scheduleScan(root) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        scan(root || document);
      } catch (err) {
        log("scan error", err);
      }
    }, CONFIG.debounceMs);
  }

  function onMutations(mutations) {
    let relevant = false;
    for (const m of mutations) {
      if (m.type === "childList" && (m.addedNodes.length || m.removedNodes.length)) {
        relevant = true;
        break;
      }
      if (m.type === "characterData" || m.type === "attributes") {
        relevant = true;
        break;
      }
    }
    if (relevant) scheduleScan(document);
  }

  function watchSpaNavigation() {
    const check = () => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        log("spa navigate", lastHref);
        scheduleScan(document);
      }
    };
    setInterval(check, 800);
    window.addEventListener("popstate", check);
    const wrap = (fn) =>
      function (...args) {
        const ret = fn.apply(this, args);
        check();
        return ret;
      };
    history.pushState = wrap(history.pushState.bind(history));
    history.replaceState = wrap(history.replaceState.bind(history));
  }

  function startIntervalFallback() {
    setInterval(() => {
      try {
        if (document.hidden) return;
        scan(document);
      } catch (err) {
        log("interval scan error", err);
      }
    }, CONFIG.intervalScanMs);
  }

  function init() {
    const target = document.body || document.documentElement;
    scheduleScan(document);
    const obs = new MutationObserver(onMutations);
    obs.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    watchSpaNavigation();
    startIntervalFallback();
    log("initialized v1.1.0");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();