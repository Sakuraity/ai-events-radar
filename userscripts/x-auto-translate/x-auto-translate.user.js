// ==UserScript==
// @name         X Auto Show Translation (中文优先)
// @namespace    https://github.com/sakuraity/ai-events-radar
// @version      1.0.0
// @description  自动点击 X 原生「显示翻译 / Show translation」，仅针对非中文内容；不调用外部翻译 API
// @author       ai-events-radar
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.twitter.com/*
// @match        https://mobile.x.com/*
// @icon         https://x.com/favicon.ico
// @run-at       document-idle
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
   *  1. 可见文案匹配（显示翻译 / Show translation / Translate post …）
   *  2. aria-label / title 匹配上述文案
   *  3. 祖先 article[data-testid="tweet"] / [data-testid="cellInnerDiv"] 内就近查找
   *  4. 兜底：整页扫描 role="button" / button / a / [tabindex="0"]
   *
   * 已知局限：X 会 A/B 改 DOM；class 哈希不可靠，故刻意不依赖。若文案或
   * data-testid 变更，优先扩展 LABEL 列表，而不是追 class。
   */

  const CONFIG = {
    /** MutationObserver / 扫描防抖 (ms) */
    debounceMs: 400,
    /** 两次点击之间的最小间隔，降低突刺点击 */
    clickGapMs: 120,
    /** 单次扫描最多点击数，避免一次刷屏 */
    maxClicksPerScan: 12,
    /** 中文汉字占比达到此阈值则视为中文帖，跳过英文 UI 下的 Translate */
    chineseRatioThreshold: 0.28,
    /** 已处理标记属性 */
    processedAttr: "data-x-auto-tr",
    /** debug：localStorage.setItem('x-auto-tr-debug','1') 后刷新 */
    debug: () => localStorage.getItem("x-auto-tr-debug") === "1",
  };

  /** 优先点击：明确指向「译成中文 / 显示翻译」的控件文案 */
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
  ];

  /** 通用「显示翻译」类文案（UI 语言非中文时也会出现；点击前再做中文内容检测） */
  const GENERIC_LABELS = [
    "Show translation",
    "Show Translation",
    "Translate post",
    "Translate Post",
    "Translate Tweet",
    "Translate this post",
    "Translate",
    "Mostrar traducción",
    "Afficher la traduction",
    "Übersetzung anzeigen",
    "翻訳を表示",
    "번역 보기",
    "Показать перевод",
  ];

  /** 已展开 / 还原原文：绝不可再点 */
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
  ];

  const CLICKABLE_SELECTOR = [
    '[role="button"]',
    "button",
    "a[role='link']",
    "a",
    '[tabindex="0"]',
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

  function log(...args) {
    if (CONFIG.debug()) console.log("[x-auto-tr]", ...args);
  }

  function normalizeText(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  function labelMatches(text, labels) {
    const t = normalizeText(text);
    if (!t) return false;
    return labels.some((l) => t === l || t.startsWith(l + " ") || t.includes(l));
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

  /** 汉字（含扩展 A）占比 */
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
    return normalizeText(
      [el.getAttribute("aria-label"), el.getAttribute("title"), el.textContent]
        .filter(Boolean)
        .join(" ")
    );
  }

  function markProcessed(el, reason) {
    el.setAttribute(CONFIG.processedAttr, reason || "1");
  }

  function isProcessed(el) {
    return el.hasAttribute(CONFIG.processedAttr);
  }

  function findTweetRoot(el) {
    return el.closest(TWEET_ROOT_SELECTOR) || el.parentElement;
  }

  function tweetBodyText(root) {
    if (!root) return "";
    const nodes = root.querySelectorAll(TWEET_TEXT_SELECTOR);
    if (nodes.length) {
      return Array.from(nodes)
        .map((n) => n.textContent || "")
        .join("\n");
    }
    // fallback：去掉按钮文案后的 article 文本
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
   * 是否应点击该控件：
   * - 优先标签（显示翻译等）→ 直接点（X 已判定目标语为中文或 UI 为中文）
   * - 通用标签 → 仅当帖文看起来非中文时点
   */
  function shouldClick(el) {
    if (!el || isProcessed(el) || !isVisible(el)) return false;
    const text = controlText(el);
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

  function collectCandidates(root) {
    const scope = root || document;
    const nodes = scope.querySelectorAll(CLICKABLE_SELECTOR);
    const found = [];
    const seen = new Set();

    for (const el of nodes) {
      if (seen.has(el) || isProcessed(el)) continue;
      const text = controlText(el);
      if (!isTranslateLabel(text) || isSkipLabel(text)) continue;
      // 取最内层可点元素，避免父子重复
      let leaf = el;
      for (const child of el.querySelectorAll(CLICKABLE_SELECTOR)) {
        const ct = controlText(child);
        if (isTranslateLabel(ct) && !isSkipLabel(ct)) leaf = child;
      }
      if (seen.has(leaf)) continue;
      seen.add(leaf);
      seen.add(el);
      found.push(leaf);
    }

    // 文案优先：中文标签排前
    found.sort((a, b) => {
      const ap = isPreferredLabel(controlText(a)) ? 0 : 1;
      const bp = isPreferredLabel(controlText(b)) ? 0 : 1;
      return ap - bp;
    });

    return found;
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
            // 同步标记同帖其他翻译控件，避免重复
            const root = findTweetRoot(el);
            if (root) {
              for (const other of collectCandidates(root)) {
                if (other !== el) markProcessed(other, "sibling");
              }
            }
            log("click", controlText(el));
            el.click();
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
    // 已处理节点内部的子树变化（翻译结果插入）不再触发重扫整页的激进逻辑；
    // 但仍 schedule，靠 processedAttr 防重入。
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
    // 包装 pushState / replaceState
    const wrap = (fn) =>
      function (...args) {
        const ret = fn.apply(this, args);
        check();
        return ret;
      };
    history.pushState = wrap(history.pushState.bind(history));
    history.replaceState = wrap(history.replaceState.bind(history));
  }

  function init() {
    scheduleScan(document);
    const obs = new MutationObserver(onMutations);
    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    watchSpaNavigation();
    log("initialized");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
