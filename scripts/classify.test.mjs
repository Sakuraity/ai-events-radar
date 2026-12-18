import assert from "node:assert/strict";
import test from "node:test";
import data from "../data/events.json" with { type: "json" };
import {
  classifyEvent,
  countByTopic,
  formatDuration,
  formatSession,
  formatTiming,
  groupEvents,
  isExactShanghaiIso,
  isSleepSession,
  matchesFilters,
  relativeWhen,
  searchBlob,
  selectedTopics,
  sleepCoverage,
  toggleTopic,
  writeTopicParams,
} from "../src/lib/classify.mjs";

const NOW = new Date("2026-11-12T11:26:00Z");

test("exact Shanghai timestamps round-trip, invalid dates do not", () => {
  assert.equal(isExactShanghaiIso("2026-11-14T02:00:00+08:00"), true);
  assert.equal(isExactShanghaiIso("2026-11-14T02:00:00Z"), false);
  assert.equal(isExactShanghaiIso("2026-02-31T00:00:00+08:00"), false);
});

test("sleep hours are 00:00 inclusive through 08:00 exclusive", () => {
  assert.equal(isSleepSession({ start: "2026-11-13T00:00:00+08:00", date: "2026-11-13", label: null }), true);
  assert.equal(isSleepSession({ start: "2026-11-13T00:30:00+08:00", date: "2026-11-13", label: null }), true);
  assert.equal(isSleepSession({ start: "2026-11-14T07:59:00+08:00", date: "2026-11-14", label: null }), true);
  assert.equal(isSleepSession({ start: "2026-11-12T08:00:00+08:00", date: "2026-11-12", label: null }), false);
  assert.equal(isSleepSession({ start: "2026-11-25T23:00:00+08:00", date: "2026-11-25", label: null }), false);
  assert.equal(isSleepSession({ start: null, date: "2026-11-12", label: "凌晨" }), true);
});

test("fuzzy early-morning text is not rendered as an invented clock time", () => {
  const formatted = formatSession({ start: null, date: "2026-10-29", label: "凌晨" });
  assert.match(formatted.dateLine, /2026年10月29日/);
  assert.match(formatted.dateLine, /星期/);
  assert.equal(formatted.timeLine, "凌晨");
  assert.equal(formatted.sleep, true);
  assert.equal(JSON.stringify(formatted).includes("08:00"), false);
});

test("relative labels use the Shanghai calendar", () => {
  const past = { start: "2026-11-12T08:00:00+08:00", date: "2026-11-12", label: null };
  const today = { start: "2026-11-12T23:00:00+08:00", date: "2026-11-12", label: null };
  const later = { start: "2026-11-14T02:00:00+08:00", date: "2026-11-14", label: null };
  assert.equal(relativeWhen(past, NOW), "已结束");
  assert.equal(relativeWhen(today, NOW), "今天");
  assert.equal(relativeWhen(later, NOW), "2 天后");
});

test("duration prefers hours and keeps an end time that crosses midnight", () => {
  assert.equal(formatDuration(30), "30 分钟");
  assert.equal(formatDuration(60), "1 小时");
  assert.equal(formatDuration(90), "1 小时 30 分钟");
  assert.equal(formatDuration(120), "2 小时");
  assert.equal(
    formatTiming({
      start: "2026-11-14T02:00:00+08:00",
      end: "2026-11-14T03:00:00+08:00",
      duration_minutes: 60,
      date: "2026-11-14",
    }),
    "1 小时 · 03:00 结束",
  );
  assert.equal(
    formatTiming({
      start: "2026-11-25T23:00:00+08:00",
      end: "2026-11-26T00:00:00+08:00",
      duration_minutes: 60,
      date: "2026-11-25",
    }),
    "1 小时 · 11月26日 00:00 结束",
  );
});

test("seed events are grouped with upcoming first at 2026-11-12 19:26 Shanghai", () => {
  const grouped = groupEvents(data.events, NOW);
      assert.deepEqual(
    grouped.upcoming.map((event) => event.id),
    [
    "figma-weave-office-hours",
    "wellows-s3-why-ai-trusts-your-competitors",
    "stop-being-the-middleman",
    "build-your-ai-content-machine",
    "twosetai-workshops",
    "agentic-gtm-engine-round-2",
    "the-ai-visibility-playbook",
    "claude-social-media-manager",
    "manus-hat-tip-linkedin-posts-into-pipeline",
    "midjourney-office-hours",
    "wellows-s4-make-ai-quote-you",
    "building-your-marketing-ai-operating-system",
    "go-to-market-in-the-ai-era",
    "manus-run-your-business-workshop",
    "why-geo-why-now",
    "wellows-s5-30-day-ai-visibility-plan",
    "learnmore-ai-slop-vs-brand-gold-2026-12",
    "gamma-live-gamma-5-december",
    "afp-office-hours-you-dont-need-50000-subscribers",
    "build-with-ai-club-website-visitors-into-leads",
    "narratist-explain-your-business-in-one-sentence",
    "gtm-club-office-hours-3-manufacturing-logistics",
    "perplexity-enterprise-monthly-onboarding",
    "building-an-ai-assisted-gtm-strategy",
    "gaingels-your-story-is-your-brand",
    "alknz-praxis-ai-for-brand-trust",
    "practical-ai-at-work-stay-on-brand-ai-images",
    "unitedads-geo-source-in-ai-answers",
    "gumloop-how-gumloop-uses-gumloop-sales",
    "ai-for-growth-n8n-before-you-build",
    "new-playbook-ama-gtm-marketing-ai-era",
    "perrill-what-100-brands-taught-us-about-ai-search",
    "prweek-unicepta-prs-seat-at-the-geo-table",
    "n8n-automatic-lunch-ep0-nod",
    "every-subscriber-workshops-2026-12",
    "n8n-kanpur-online-meetup-series",
    "lovable-virtual-office-hours-taipei-2026-12",
    "meet-manus-2-dubai-online",
    "heygen-bootcamp-2026",
    "deepline-deepdives-gtm-ai-office-hours",
    "gamma-live-logline-to-greenlight",
    "build-with-ai-club-articles-ai-will-quote",
    "notion-labs-uae-online",
    "ecomone-geo-for-growing-ecommerce-brands",
    "sej-live-2026-12-ai-search-strategy",
    "content-strategy-you-can-sustain-ai",
    "hug-phoenix-teach-hubspot-about-your-business",
    "digitalmarketersnyc-chatgpt-ads-prompt-data",
    "geo-for-b2b-saas-whats-working-now",
    "openai-forum-fde-japan-ai-deployment",
    "make-community-live-agent-working-while-you-sleep",
    "genspark-agentlar-ile-viral-video-yapalim",
    "gohvio-fireside-ai-helps-everyone-argue-faster",
    "n8n-porto-alegre-google-maps-prospecting",
    "learn-with-manus-ai-powered-presentations",
    "livestorm-be-the-answer-b2b-ai-search",
    "gumloop-learning-cohort-2026-12",
    "otterlyai-geo-experiments-december-2026",
    "strawberry-build-ai-sales-agents-live",
    "swan-office-hours-ai-native-gtm-2026-12",
    "manifest-aeo-system-dtc-claude",
    "gtm-full-throttle-aeo-roundtable-2026-12",
    "grok-bot-grok-build-live-demo-nairobi",
    "personize-more-pipeline-less-budget-b2b-ai",
    "manus-cult-brand-blueprint-2026-12",
    "marklo-ai-powered-marketing-team-2027-playbook",
    "heygen-trust-at-scale-panel",
    "build-with-ai-club-voice-note-into-six-posts",
    "fresh-egg-principles-of-good-geo",
    "uk-business-academy-distinctiveness-in-ai-search",
    "prohibition-the-geo-problem",
    "waca-genspark-now-vol16",
    "mighty-humans-building-brands-age-of-ai-sameness",
    "coalition-agentic-commerce-playbook",
    "renzo-claude-ai-marketing-partner",
    "female-founders-breakfast-personal-branding-claude-linkedin",
    "rysing-build-a-personal-brand-so-ai-cannot-replace-you",
    "agentic-gtm-engine-round-3",
    "mrs-seo-seo-aeo-ai-101-workshop",
    "manus-one-idea-multi-platform-content",
    "hubspot-aeo-office-hours-lessons-2026",
    "stand-out-on-linkedin-personal-branding-ai",
    "thrivestack-ai-search-revenue-channel",
    "her-ai-circle-2027-reset-personal-brand-ai",
    "manus-marketing-webathon-2026-12",
    "ai-collective-dubai-off-your-plate",
    "lunar-strategy-4m-arr-gtm-playbook",
    "make-it-obvious-aeo-lunch-learn-us",
    "heygen-christmas-special-2026",
    "runway-catalog-to-campaigns-webinar",
    "meet-manus-2-french-online",
    "gamma-brand-lab-live-grace-walker",
    "dataxgrowth-building-an-ai-workflow-live",
    "soulcraft-plan-your-2027-marketing-60-minutes",
    "synter-tnt-growth-ai-agents-digital-marketing",
    "mito-make-a-month-of-content-in-60-minutes",
    "alberts-list-2-hours-to-freedom-personal-brand-ai",
    "n8n-mumbai-agents-edition-online",
    "ascendra-2027-marketing-readiness-workshop",
    "n8n-manila-online-workshop-2026-12",
    "nawaz-basha-content-mastery-founders",
    "buildclub-ai-upgrade-small-business",
    "tenacious-marketing-recommended-by-ai-2026-12",
    "meet-manus-2-first-venture-asset",
    "lovable-tabby-builder-series-2026-12",
    "codify-your-brand-ai-builders-israel",
    "lovable-2026-review-2027-goals-vibe-coding",
    "alberts-list-personal-brand-ai-2027",
    "ai-magnet-2027-workshop-series",
    "lovable-ship-it-weekend-2027-01",
    "intera-lovable-build-your-resolution",
    "lovable-build-your-best-year-virtual-buildathon",
    "designlab-figma-ai-brand-marketing",
    "avocado-social-responsible-ai-social-media",
    "content-strategy-pdx-zero-click-content-system",
    "hubspot-aeo-office-hours-2027-01",
    "ai-collective-make-ai-sound-like-you",
    "build-your-personal-brand-with-ai",
    "mia-2027-ai-growth-engine",
    "brandification-brand-consistency-ai-workshop",
    "designlab-ai-video-brand-marketing",
    "jolanta-jas-90-day-growth-workflow",
    "ai-seo-geo-online-summit-2027-01",
    "launchpad-magic-in-between-brand-story"
  ],
  );
      assert.deepEqual(
    grouped.past.map((event) => event.id),
    [
    "a-mini-masterclass-for-brands-using-ai-for-content",
    "gamma-from-connector-to-system-chatgpt",
    "how-much-of-your-next-product-launch-can-ai-handle",
    "create-your-ai-growth-brief"
  ],
  );
});

test("topic selection keeps vocabulary order and drops unknown values", () => {
  assert.deepEqual(
    selectedTopics(["销售获客", "不存在", "内容策略", "内容策略"]),
    ["内容策略", "销售获客"],
  );
  assert.deepEqual(selectedTopics([]), []);
  assert.deepEqual(selectedTopics("内容策略"), []);
  assert.deepEqual(toggleTopic(["内容策略"], "社媒运营"), ["内容策略", "社媒运营"]);
  assert.deepEqual(toggleTopic(["社媒运营"], "内容策略"), ["内容策略", "社媒运营"]);
  assert.deepEqual(toggleTopic(["内容策略", "社媒运营"], "内容策略"), ["社媒运营"]);
  assert.deepEqual(toggleTopic(["内容策略"], "all"), []);

  const params = new URLSearchParams();
  writeTopicParams(params, ["销售获客", "增长与 GTM", "内容策略"]);
  assert.equal(params.getAll("topic").join("|"), "内容策略|增长与 GTM|销售获客");
  assert.deepEqual(selectedTopics(params.getAll("topic")), ["内容策略", "增长与 GTM", "销售获客"]);
  assert.equal(new URLSearchParams("topic=内容策略").get("topic"), "内容策略");
});

test("topic counts use the fixed vocabulary", () => {
    assert.deepEqual(countByTopic(data.events), {
    "内容策略": 26,
    "社媒运营": 10,
    "个人品牌": 12,
    "品牌叙事": 29,
    "增长与 GTM": 30,
    "AI 搜索可见度": 30,
    "AI 工作流与智能体": 54,
    "销售获客": 13,
    "视觉与视频制作": 16
  });
});

test("content topic filter is any-match and combines with the other filters", () => {
  const items = data.events.map((event) => ({
    id: event.id,
    group: classifyEvent(event.schedule, NOW).group,
    price: event.price.type,
    replay: event.replay.status,
    format: event.format ?? "",
    topics: event.topics,
    search: searchBlob(event),
  }));
  const ids = (state) =>
    items
      .filter((item) => matchesFilters(item, state))
      .map((item) => item.id)
      .sort();
  const base = { when: "all", price: "all", replay: "all", format: "all", topics: [], q: "" };

  assert.equal(ids(base).length, 128);
  assert.deepEqual(ids({ ...base, topics: ["内容策略", "社媒运营"] }), [
    "a-mini-masterclass-for-brands-using-ai-for-content",
    "afp-office-hours-you-dont-need-50000-subscribers",
    "ai-collective-dubai-off-your-plate",
    "alberts-list-personal-brand-ai-2027",
    "avocado-social-responsible-ai-social-media",
    "build-with-ai-club-articles-ai-will-quote",
    "build-with-ai-club-voice-note-into-six-posts",
    "build-your-ai-content-machine",
    "build-your-personal-brand-with-ai",
    "claude-social-media-manager",
    "content-strategy-pdx-zero-click-content-system",
    "content-strategy-you-can-sustain-ai",
    "female-founders-breakfast-personal-branding-claude-linkedin",
    "gamma-from-connector-to-system-chatgpt",
    "gamma-live-logline-to-greenlight",
    "go-to-market-in-the-ai-era",
    "her-ai-circle-2027-reset-personal-brand-ai",
    "heygen-trust-at-scale-panel",
    "hubspot-aeo-office-hours-2027-01",
    "learnmore-ai-slop-vs-brand-gold-2026-12",
    "livestorm-be-the-answer-b2b-ai-search",
    "lunar-strategy-4m-arr-gtm-playbook",
    "manus-cult-brand-blueprint-2026-12",
    "manus-hat-tip-linkedin-posts-into-pipeline",
    "manus-marketing-webathon-2026-12",
    "manus-one-idea-multi-platform-content",
    "mito-make-a-month-of-content-in-60-minutes",
    "nawaz-basha-content-mastery-founders",
    "sej-live-2026-12-ai-search-strategy",
    "stand-out-on-linkedin-personal-branding-ai",
    "unitedads-geo-source-in-ai-answers",
    "wellows-s4-make-ai-quote-you"
  ]);
  assert.deepEqual(ids({ ...base, when: "upcoming", price: "free", topics: ["内容策略", "社媒运营"] }), [
    "afp-office-hours-you-dont-need-50000-subscribers",
    "ai-collective-dubai-off-your-plate",
    "alberts-list-personal-brand-ai-2027",
    "build-your-ai-content-machine",
    "content-strategy-pdx-zero-click-content-system",
    "content-strategy-you-can-sustain-ai",
    "gamma-live-logline-to-greenlight",
    "go-to-market-in-the-ai-era",
    "her-ai-circle-2027-reset-personal-brand-ai",
    "heygen-trust-at-scale-panel",
    "hubspot-aeo-office-hours-2027-01",
    "learnmore-ai-slop-vs-brand-gold-2026-12",
    "livestorm-be-the-answer-b2b-ai-search",
    "lunar-strategy-4m-arr-gtm-playbook",
    "manus-cult-brand-blueprint-2026-12",
    "manus-hat-tip-linkedin-posts-into-pipeline",
    "manus-marketing-webathon-2026-12",
    "manus-one-idea-multi-platform-content",
    "mito-make-a-month-of-content-in-60-minutes",
    "nawaz-basha-content-mastery-founders",
    "sej-live-2026-12-ai-search-strategy",
    "stand-out-on-linkedin-personal-branding-ai",
    "unitedads-geo-source-in-ai-answers",
    "wellows-s4-make-ai-quote-you"
  ]);
  assert.deepEqual(ids({ ...base, topics: ["内容策略"], q: "wellows" }), ["wellows-s4-make-ai-quote-you"]);
  assert.deepEqual(ids({ ...base, topics: ["视觉与视频制作"], format: "Office Hours" }), [
    "figma-weave-office-hours",
    "midjourney-office-hours",
  ]);
});

test("only the daytime-or-evening seed events skip the sleep badge", () => {
  const awake = data.events
    .filter((event) => sleepCoverage(event.schedule) === "none")
    .map((event) => event.id)
    .sort();
  assert.deepEqual(awake, [
    "a-mini-masterclass-for-brands-using-ai-for-content",
    "ai-collective-dubai-off-your-plate",
    "avocado-social-responsible-ai-social-media",
    "brandification-brand-consistency-ai-workshop",
    "build-with-ai-club-articles-ai-will-quote",
    "build-with-ai-club-voice-note-into-six-posts",
    "build-with-ai-club-website-visitors-into-leads",
    "ecomone-geo-for-growing-ecommerce-brands",
    "fresh-egg-principles-of-good-geo",
    "geo-for-b2b-saas-whats-working-now",
    "gumloop-how-gumloop-uses-gumloop-sales",
    "her-ai-circle-2027-reset-personal-brand-ai",
    "heygen-bootcamp-2026",
    "how-much-of-your-next-product-launch-can-ai-handle",
    "intera-lovable-build-your-resolution",
    "jolanta-jas-90-day-growth-workflow",
    "launchpad-magic-in-between-brand-story",
    "learn-with-manus-ai-powered-presentations",
    "learnmore-ai-slop-vs-brand-gold-2026-12",
    "livestorm-be-the-answer-b2b-ai-search",
    "lovable-build-your-best-year-virtual-buildathon",
    "lovable-tabby-builder-series-2026-12",
    "lovable-virtual-office-hours-taipei-2026-12",
    "manus-marketing-webathon-2026-12",
    "manus-run-your-business-workshop",
    "meet-manus-2-dubai-online",
    "meet-manus-2-first-venture-asset",
    "mia-2027-ai-growth-engine",
    "n8n-automatic-lunch-ep0-nod",
    "n8n-kanpur-online-meetup-series",
    "n8n-manila-online-workshop-2026-12",
    "n8n-mumbai-agents-edition-online",
    "narratist-explain-your-business-in-one-sentence",
    "nawaz-basha-content-mastery-founders",
    "notion-labs-uae-online",
    "openai-forum-fde-japan-ai-deployment",
    "otterlyai-geo-experiments-december-2026",
    "practical-ai-at-work-stay-on-brand-ai-images",
    "prohibition-the-geo-problem",
    "strawberry-build-ai-sales-agents-live",
    "swan-office-hours-ai-native-gtm-2026-12",
    "tenacious-marketing-recommended-by-ai-2026-12",
    "thrivestack-ai-search-revenue-channel",
    "uk-business-academy-distinctiveness-in-ai-search",
    "unitedads-geo-source-in-ai-answers",
    "waca-genspark-now-vol16",
    "why-geo-why-now"
  ]);
});
