import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import data from "../data/events.json" with { type: "json" };
import schema from "../data/events.schema.json" with { type: "json" };
import { TAG_ORDER, TOPIC_ORDER } from "../src/lib/classify.mjs";
import {
  EVENT_KEYS,
  LINK_KEYS,
  LINK_TYPES,
  PRICE_KEYS,
  REPLAY_KEYS,
  REPLAY_STATUSES,
  ROOT_KEYS,
  SESSION_KEYS,
  SPEAKER_KEYS,
  validateEvents,
} from "./validate-events.mjs";

const SEED_TITLES = [
  "2 Hours to Freedom: Build Your Personal Brand with AI",
  "2026 Year in Review → 2027 Business Goals: Beginner Vibe Coding with Lovable",
  "2027 Marketing Readiness Workshop",
  "5 Steps to Make AI Search a Revenue Channel | Live Online Workshop",
  "A Mini-Masterclass for Brands Using AI for Content",
  "AEO Lunch & Learn: Get Your Tech Company Discovered in AI Search | US Edition",
  "AI Helps Everyone Argue Faster. Now What?（Fireside & Firefights: AI Edition）",
  "AI Magnet 2027 Workshop Series",
  "AI SEO & GEO Online Summit | January 27, 2027",
  "AI Slop vs Brand Gold: Protecting What Makes Your Brand Unique",
  "AI Video for Brand & Marketing",
  "AI for Brand Trust and Market Visibility",
  "AI for Growth Lab: Turn One Voice Note into Six Posts with AI",
  "AI for Growth Lab: Turn Website Visitors into Leads with AI",
  "AI for Growth Lab: Write Articles That ChatGPT and Google AI Will Quote",
  "Agentlar ile Viral Video Yapalım",
  "Automatic Lunch Webinar - Ep 0 - Let's Lunch with Nod (OSS Personal n8n AI Agent Assistant)",
  "Be the Answer: Winning B2B AI Search with LinkedIn and Webinars",
  "Before You Build: Portability and Exit in AI Workflows",
  "Brand Consistency AI Workshop: Your Brand, Powered by AI",
  "Brand Lab Live with Grace Walker, Creative Director at Spellbook",
  "Build Your 2027 Cult Brand: Blueprint with Alex Manderstam & Manus",
  "Build Your Best Year: Virtual Lovable Buildathon",
  "Build Your Personal Brand With AI in One Hour",
  "Build Your Resolution: Your New Era, by Intera × Lovable",
  "Build a personal brand so AI cannot replace you",
  "Build an AEO System for Your DTC Brand Using Claude",
  "Build with Lovable — Tabby x Lovable Builder Series",
  "Build your AI Content Machine + Q&A",
  "Building Your Marketing AI Operating System",
  "Building an AI Workflow - Live Session",
  "Building an AI-Assisted GTM Strategy for Smarter, Faster Acquisition",
  "Building an Agentic GTM Engine Workshop - Round 2",
  "Building an Agentic GTM Engine Workshop - Round 3",
  "Building brands in the age of AI sameness",
  "Codify your brand: how to market with AI in 2027",
  "Community Live Session: Your Agent, Working While You Sleep – Make × Supabase",
  "Content Mastery for Founders/business owners",
  "Create Your AI Growth Brief: Get People to Find and Use What You Built",
  "Create Your Own Claude Social Media Manager",
  "Deepline Deepdives: GTM + AI Office Hours",
  "Distinctiveness in AI search: How to stand out and get found",
  "Earn Authority, Win Visibility: GEO for Growing eCommerce Brands",
  "Every Workshops & All-Access Office Hours (December 2026)",
  "Figma AI for Brand & Marketing",
  "Figma Weave Office Hours",
  "Free Online Webinar: SEO, AEO & AI 101",
  "Free live webinar: Can you explain your business in one sentence?",
  "From AI Discovery to Checkout: The Agentic Commerce Playbook",
  "From Logline to Greenlight: Pitching Creative Projects with Gamma",
  "From One Idea to Multi-Platform Content with Manus",
  "From Vibe to Live, Lovable Virtual Office Hours｜Lovable 線上 Office Hour",
  "From clarity to confidence: the principles of good GEO",
  "From connector to system: getting the most out of Gamma inside ChatGPT",
  "GEO Experiments - December 2026 Edition",
  "GEO for B2B SaaS: What's working now",
  "Gamma Live: Gamma 5 livestreams (December)",
  "Get Ahead with ChatGPT Ads Using Prompt Data",
  "Get More Customers and Grow Revenue: Build Your AI Sales Agents Live",
  "Go-to-Market in the AI Era: How to Stand Out When Anyone Can Build",
  "Grok Bot × Grok Build Live Demo · Nairobi (Virtual)",
  "Gumloop Learning Cohort (December 2026)",
  "HeyGen Bootcamp 2026: Be your best self, every time",
  "HeyGen Christmas Special: Create your Christmas video",
  "How Gumloop Uses Gumloop: Sales Edition",
  "How Much of Your Next Product Launch Can AI Actually Handle?",
  "How to Build Your Personal Brand with AI in 2027",
  "How to Build an In-House Tool That Turns Your Catalog Into Campaigns",
  "How to Develop A Content Strategy You Can Sustain (and Where AI Can Actually Help You)",
  "How to Get Better AI Results by Teaching HubSpot About Your Business",
  "How to Get Your Business Recommended by AI — December 2026",
  "How to Run All of Digital Marketing with AI Agents (with Adam Treboutat, TNT Growth)",
  "How to make your company a source in AI answers",
  "How we took Lunar Strategy to $4M ARR (GTM Playbook)",
  "HubSpot AEO Office Hours: Build Your 2027 AEO Plan / Start 2027 Strong",
  "Learn With Manus: Master AI-Powered Presentations",
  "Make a Month of Content in 60 Minutes: AI Images, Video & Ads, Live",
  "Meet Manus 2.0 | Dubai | Online",
  "Meet Manus 2.0 | FRANÇAIS | Session en Ligne",
  "Meet Manus 2.0 | Turning an Idea into a First Venture Asset",
  "Midjourney Office Hours（David Holz）",
  "More Pipeline, Less Budget: 5 Practical AI Tactics for B2B Growth",
  "Notion Labs UAE: Build, Ask & Learn (online)",
  "Off Your Plate: Let AI Handle It (w/ The AI Collective)",
  "Office hours #3 - Selling to manufacturing & logistics",
  "OpenAIのForward Deployed Engineerが語る: 日本でのAI導入・展開の最前線",
  "PR's Seat at the GEO Table: How PR Can Take Ownership of AI Visibility",
  "Perplexity Enterprise Monthly Onboarding",
  "Personal Branding & Claude for Linkedin",
  "Plan Your 2027 Marketing in 60 Minutes",
  "Practical AI at Work: Stay on brand with AI Images",
  "Responsible AI for Social Media",
  "Roundtable around AEO - \"Your Buyer Asked ChatGPT, Claude, Gemini. It Named Your Competitor.\"",
  "Run Your Business with Manus",
  "SEJ Live: Headed into 2027 – Your AI Search Strategy for What's Next",
  "Ship It Weekend: Build an App with Lovable",
  "Sparks: Make AI Sound Like You (w/ The AI Collective)",
  "Stand out on LinkedIn: Personal branding in the age of AI",
  "Stop Being the Middleman: Become the Marketer-in-the-Loop.",
  "Swan Office Hours with Ariel",
  "The 2027 AI Growth Engine: Winning AI Search (GEO), Signal-Based Outreach & Decision Intelligence",
  "The 2027 Reset: You, Your Brand & AI with Kezia",
  "The AI Upgrade | Small Business Kick Off & Demo Day",
  "The AI Visibility Playbook: 4 Experts, 4 Strategies, One Goal",
  "The AI-Powered Marketing Team: Your 2027 Playbook",
  "The GEO Problem: Why AI Isn't Recommending You and How to Change That",
  "The Magic In Between: A Live Workshop to Write the Brand Story AI Can’t Write for You",
  "The Manus marketing webathon: A hands-on workshop in marketing",
  "The NEW 90-Day Growth Workflow for 12x More Leads & 23x More Sales Opportunities",
  "The New Playbook AMA: Go-to-Market & Marketing in the AI Era",
  "Trust at scale: How leading teams use AI without losing credibility",
  "Turn Claude Into Your AI Marketing Partner",
  "Turn LinkedIn Posts Into Pipeline: A Founder's Playbook with Hat Tip x Manus",
  "TwoSetAI Workshop Series",
  "Wellows Webinar, Session 3: Why AI Trusts Your Competitors",
  "Wellows Webinar, Session 4: Make AI Quote You",
  "Wellows Webinar, Session 5: Your 30-Day AI Visibility Plan, Built Live",
  "What 100+ Brands Taught Us About AI Search",
  "What We Know About AEO Now: Lessons From 2026",
  "Why Geo, Why Now?",
  "Workshop n8n Porto Alegre: prospecção com Google Maps na prática",
  "You Don't Need 50,000 Subscribers",
  "Your Story Is Your Brand: The Story Behind the Ask",
  "Zero Click Content System: Make One Idea Travel Further",
  "n8n Community Meetup Kanpur (online): Phase 1 & 2",
  "n8n Mumbai Community Agents Edition: Agent Builder & Nod",
  "n8n Online Workshop · Manila · End 2026 Smarter: Discover Automation with n8n",
  "【WACA主催】Genspark NOW vol.16",
];

function sample() {
  return {
    schema_version: 2,
    timezone: "Asia/Shanghai",
    last_updated: "2026-11-12T21:30:00+08:00",
    events: [
      {
        id: "sample-event",
        title: "Sample Event",
        summary: "一场示例活动。",
        host: "Sample Host",
        speakers: [{ name: "Ada Example", title: "Host" }],
        format: "Workshop",
        platform: "Zoom",
        schedule: [
          {
            start: "2026-12-01T02:00:00+08:00",
            end: "2026-12-01T03:00:00+08:00",
            duration_minutes: 60,
            date: "2026-12-01",
            label: "Opening session",
            url: "https://example.com/event",
          },
        ],
        links: [{ type: "event", label: "活动页", url: "https://example.com/event" }],
        price: { type: "free", amount: null, currency: null, note: null },
        replay: { channel: "Example", status: "upcoming", url: null },
        tags: ["growth"],
        topics: ["内容策略"],
        notes: null,
        missing: [],
        last_updated: "2026-11-12T21:30:00+08:00",
      },
    ],
  };
}

test("schema keys stay aligned with the validator", () => {
  assert.equal(schema.properties.schema_version.const, 2);
  assert.deepEqual(schema.required, ROOT_KEYS);
  assert.deepEqual(Object.keys(schema.properties), ROOT_KEYS);
  assert.deepEqual(schema.$defs.event.required, EVENT_KEYS);
  assert.deepEqual(Object.keys(schema.$defs.event.properties), EVENT_KEYS);
  assert.deepEqual(schema.$defs.session.required, SESSION_KEYS);
  assert.deepEqual(Object.keys(schema.$defs.session.properties), SESSION_KEYS);
  assert.deepEqual(schema.$defs.speaker.required, SPEAKER_KEYS);
  assert.deepEqual(Object.keys(schema.$defs.speaker.properties), SPEAKER_KEYS);
  assert.deepEqual(schema.$defs.link.required, LINK_KEYS);
  assert.deepEqual(Object.keys(schema.$defs.link.properties), LINK_KEYS);
  assert.deepEqual(schema.$defs.linkType.enum, LINK_TYPES);
  assert.deepEqual(schema.$defs.price.required, PRICE_KEYS);
  assert.deepEqual(schema.$defs.replay.required, REPLAY_KEYS);
  assert.deepEqual(schema.$defs.tag.enum, TAG_ORDER);
  assert.deepEqual(schema.$defs.topic.enum, TOPIC_ORDER);
  assert.equal(schema.$defs.event.properties.topics.minItems, 1);
  assert.equal(schema.$defs.event.properties.topics.maxItems, 3);
  assert.equal(schema.$defs.event.properties.topics.uniqueItems, true);
  assert.equal(EVENT_KEYS.at(-1), "topics");
  assert.equal(EVENT_KEYS.includes("tags"), true);
  assert.deepEqual(schema.$defs.replayStatus.enum, REPLAY_STATUSES);
  assert.equal(schema.$defs.event.additionalProperties, false);
  assert.equal(EVENT_KEYS.includes("urls"), false);
});

test("seed file is public-safe schema v2 and matches the 128 source titles", () => {
  assert.deepEqual(validateEvents(data), []);
  assert.equal(data.schema_version, 2);
  assert.equal(data.events.length, 128);
  assert.deepEqual(
    data.events.map((event) => event.title).sort(),
    [...SEED_TITLES].sort(),
  );
  assert.ok(data.events.every((event) => event.tags.length >= 1 && event.topics.length >= 1 && event.topics.length <= 3));
  const raw = JSON.stringify(data);
  assert.equal(raw.includes('"urls"'), false);
  assert.doesNotMatch(raw, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  assert.doesNotMatch(raw, /密码|用户决定|会员库|mailto:|\bpassword\b/i);
});

test("rejects an email address", () => {
  const data = sample();
  data.events[0].notes = "write me at person@example.com";
  assert.match(validateEvents(data).join("\n"), /邮箱/);
});

test("rejects the word password and 密码", () => {
  const english = sample();
  english.events[0].notes = "the password is on the form";
  assert.match(validateEvents(english).join("\n"), /密码/);

  const chinese = sample();
  chinese.events[0].summary = "报名时不要填写密码";
  assert.match(validateEvents(chinese).join("\n"), /密码/);
});

test("rejects a sensitive field name", () => {
  const data = sample();
  data.events[0].password = "nope";
  assert.match(validateEvents(data).join("\n"), /不允许的字段名|多余字段/);
});

test("rejects the retired urls field", () => {
  const data = sample();
  data.events[0].urls = ["https://example.com/event"];
  assert.match(validateEvents(data).join("\n"), /多余字段 urls/);
});

test("rejects a fuzzy time with an invented clock time", () => {
  const data = sample();
  data.events[0].schedule[0] = {
    start: "2026-12-01T00:00:00+08:00",
    end: "2026-12-01T01:00:00+08:00",
    duration_minutes: 60,
    date: "2026-12-01",
    label: "凌晨",
    url: "https://example.com/event",
  };
  assert.match(validateEvents(data).join("\n"), /label/);
});

test("allows a session subtitle next to an exact start", () => {
  const data = sample();
  assert.deepEqual(validateEvents(data), []);
});

test("rejects a missing fuzzy label", () => {
  const data = sample();
  data.events[0].schedule[0] = {
    start: null,
    end: null,
    duration_minutes: null,
    date: "2026-12-01",
    label: null,
    url: null,
  };
  assert.match(validateEvents(data).join("\n"), /label/);
});

test("rejects an offset other than +08:00", () => {
  const data = sample();
  data.events[0].schedule[0].start = "2026-12-01T02:00:00Z";
  assert.match(validateEvents(data).join("\n"), /ISO 8601/);
});

test("rejects a non-https link", () => {
  const data = sample();
  data.events[0].links[0].url = "http://example.com/event";
  data.events[0].schedule[0].url = null;
  assert.match(validateEvents(data).join("\n"), /https/);
});

test("rejects paid events without an amount and free events with one", () => {
  const paid = sample();
  paid.events[0].price = { type: "paid", amount: null, currency: null, note: null };
  assert.match(validateEvents(paid).join("\n"), /金额/);

  const free = sample();
  free.events[0].price.amount = 0;
  assert.match(validateEvents(free).join("\n"), /免费/);
});

test("rejects replay urls unless the replay is published", () => {
  const early = sample();
  early.events[0].replay.url = "https://example.com/replay";
  assert.match(validateEvents(early).join("\n"), /只有已有回放/);

  const published = sample();
  published.events[0].schedule[0].start = "2026-11-01T02:00:00+08:00";
  published.events[0].schedule[0].end = "2026-11-01T03:00:00+08:00";
  published.events[0].schedule[0].date = "2026-11-01";
  published.events[0].replay = {
    channel: "YouTube",
    status: "replay_available",
    url: null,
  };
  assert.match(validateEvents(published).join("\n"), /https/);
});

test("rejects upcoming status after every session has started", () => {
  const data = sample();
  data.events[0].schedule[0].start = "2026-11-01T02:00:00+08:00";
  data.events[0].schedule[0].end = "2026-11-01T03:00:00+08:00";
  data.events[0].schedule[0].date = "2026-11-01";
  assert.match(validateEvents(data).join("\n"), /不能再标为 upcoming/);
});

test("topics are required, unique, and limited to the vocabulary", () => {
  const missing = sample();
  delete missing.events[0].topics;
  assert.match(validateEvents(missing).join("\n"), /缺少字段 topics/);

  const empty = sample();
  empty.events[0].topics = [];
  assert.match(validateEvents(empty).join("\n"), /1 到 3 个内容标签/);

  const none = sample();
  none.events[0].topics = null;
  assert.match(validateEvents(none).join("\n"), /1 到 3 个内容标签/);

  const four = sample();
  four.events[0].topics = ["内容策略", "社媒运营", "个人品牌", "品牌叙事"];
  assert.match(validateEvents(four).join("\n"), /1 到 3 个内容标签/);

  const duplicate = sample();
  duplicate.events[0].topics = ["内容策略", "内容策略"];
  assert.match(validateEvents(duplicate).join("\n"), /内容标签不能重复/);

  const unknown = sample();
  unknown.events[0].topics = ["增长"];
  assert.match(validateEvents(unknown).join("\n"), /内容标签不在允许列表/);

  const englishTag = sample();
  englishTag.events[0].topics = ["growth"];
  assert.match(validateEvents(englishTag).join("\n"), /内容标签不在允许列表/);

  const unordered = sample();
  unordered.events[0].topics = ["视觉与视频制作", "内容策略", "销售获客"];
  assert.deepEqual(validateEvents(unordered), []);
});

test("english tags stay on their own vocabulary", () => {
  const data = sample();
  data.events[0].tags = ["内容策略"];
  assert.match(validateEvents(data).join("\n"), /标签不在允许列表/);
  data.events[0].tags = ["growth"];
  data.events[0].topics = ["内容策略"];
  assert.deepEqual(validateEvents(data), []);
});

test("sample event and the cli both follow the contract", () => {
  assert.deepEqual(validateEvents(sample()), []);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const ok = spawnSync(process.execPath, ["scripts/validate-events.mjs"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stderr);

  const dir = mkdtempSync(join(tmpdir(), "events-"));
  const file = join(dir, "events.json");
  const bad = sample();
  bad.events[0].notes = "person@example.com";
  writeFileSync(file, JSON.stringify(bad));
  const failed = spawnSync(process.execPath, ["scripts/validate-events.mjs", file], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /邮箱/);
});
