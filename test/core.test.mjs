import test from "node:test";
import assert from "node:assert/strict";

import {
  buildDraftInsert,
  classifyCommit,
  formatGenerationErrorNotice,
  formatReminder,
  normalizeGithubCommit,
  selectSource,
} from "../supabase/functions/_shared/core.mjs";
import { getGeminiModel, parseRepos } from "../supabase/functions/_shared/config.mjs";
import {
  extractGeminiText,
  generateDraftWithGemini,
  normalizeGeneratedDraft,
} from "../supabase/functions/_shared/llm_gemini.mjs";
import { sendTelegramMessage } from "../supabase/functions/_shared/telegram.mjs";

test("selectSource prioritizes manual input over GitHub and fallback content", () => {
  const source = selectSource({
    manualInputs: [{ id: "input-1", raw_input: "Built an n8n workflow" }],
    githubActivities: [{ id: "gh-1", commit_message: "Add dashboard" }],
    fallbackTopics: [{ id: "topic-1", topic: "Fallback" }],
  });

  assert.equal(source.type, "manual");
  assert.equal(source.record.id, "input-1");
});

test("selectSource uses meaningful GitHub activity when no manual input exists", () => {
  const source = selectSource({
    githubActivities: [{ id: "gh-1", commit_message: "Add data pipeline" }],
    fallbackTopics: [{ id: "topic-1", topic: "Fallback" }],
  });

  assert.equal(source.type, "github");
});

test("selectSource falls back to configured fallback topic", () => {
  const source = selectSource({
    fallbackTopics: [{ id: "topic-1", pillar: "Dashboards", topic: "Track decisions", angle: "KPI context" }],
  });

  assert.equal(source.type, "fallback");
  assert.equal(source.record.pillar, "Dashboards");
});

test("normalized Gemini draft returns valid draft fields for manual input", () => {
  const source = { type: "manual", record: { id: "input-1" } };
  const draft = normalizeGeneratedDraft({
    detected_activity: "Built a lead qualification automation",
    pillar: "AI automation",
    angle: "A practical lesson from shipping automation",
    draft: "Draft body",
    short_version: "Short version",
    cta: "CTA",
    hashtags: ["AIautomation", "#DataEngineering"],
    quality_score: 14,
  });
  const insert = buildDraftInsert(source, draft);

  assert.equal(insert.source_type, "manual");
  assert.equal(insert.source_input_id, "input-1");
  assert.equal(insert.quality_score, 10);
  assert.deepEqual(insert.hashtags, ["AIautomation", "DataEngineering"]);
});

test("commit classification marks practical work as meaningful and maintenance as trivial", () => {
  assert.equal(classifyCommit("Add automation workflow for reports").is_meaningful, true);
  assert.equal(classifyCommit("chore: format files").is_meaningful, false);
});

test("normalizes GitHub commit payloads for storage", () => {
  const row = normalizeGithubCommit("naderite/example", {
    sha: "abc123",
    html_url: "https://github.com/naderite/example/commit/abc123",
    commit: {
      message: "Add dashboard export\n\nDetails",
      author: { date: "2026-05-08T10:00:00Z" },
    },
  });

  assert.equal(row.repo_name, "naderite/example");
  assert.equal(row.commit_sha, "abc123");
  assert.equal(row.commit_message, "Add dashboard export");
  assert.equal(row.is_meaningful, true);
});

test("parseRepos trims and drops empty values", () => {
  assert.deepEqual(parseRepos(" naderite/a, ,naderite/b "), ["naderite/a", "naderite/b"]);
});

test("getGeminiModel defaults to gemini-2.5-flash-lite", () => {
  assert.equal(getGeminiModel({}), "gemini-2.5-flash-lite");
  assert.equal(getGeminiModel({ GEMINI_MODEL: "gemini-2.5-flash" }), "gemini-2.5-flash");
});

test("Telegram delivery skips cleanly when secrets are missing", async () => {
  const result = await sendTelegramMessage({}, "hello", async () => {
    throw new Error("fetch should not run");
  });

  assert.equal(result.sent, false);
  assert.equal(result.status, "skipped_missing_config");
});

test("formatReminder contains required manual posting sections", () => {
  const message = formatReminder({
    source_type: "fallback",
    pillar: "Business productivity",
    angle: "Tools vs systems",
    draft: "Draft body",
    cta: "CTA body",
  });

  assert.match(message, /LinkedIn reminder/);
  assert.match(message, /Source used:/);
  assert.match(message, /Review, edit, and post manually\./);
});

test("extractGeminiText reads the first candidate text", () => {
  const text = extractGeminiText({
    candidates: [{
      content: {
        parts: [{ text: "{\"draft\":\"hello\"}" }],
      },
    }],
  });

  assert.equal(text, "{\"draft\":\"hello\"}");
});

test("normalizeGeneratedDraft rejects responses without a draft", () => {
  assert.throws(
    () => normalizeGeneratedDraft({ pillar: "AI automation" }),
    /missing the draft field/,
  );
});

test("generateDraftWithGemini parses a successful provider response", async () => {
  const source = {
    type: "fallback",
    record: { topic: "Automate reporting", pillar: "AI automation", angle: "Ops efficiency" },
  };

  const draft = await generateDraftWithGemini(source, { GEMINI_API_KEY: "test-key" }, async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              detected_activity: "No recent activity detected. Fallback topic used.",
              pillar: "AI automation",
              angle: "Ops efficiency",
              draft: "Automate the reporting workflow before adding more dashboards.",
              short_version: "Automate reporting first.",
              cta: "What reporting step still wastes time every week?",
              hashtags: ["AIautomation", "BusinessProductivity"],
              quality_score: 8,
            }),
          }],
        },
      }],
    }),
  }));

  assert.equal(draft.pillar, "AI automation");
  assert.equal(draft.quality_score, 8);
  assert.deepEqual(draft.hashtags, ["AIautomation", "BusinessProductivity"]);
});

test("generateDraftWithGemini surfaces invalid JSON clearly", async () => {
  const source = {
    type: "fallback",
    record: { topic: "Automate reporting", pillar: "AI automation", angle: "Ops efficiency" },
  };

  await assert.rejects(
    () => generateDraftWithGemini(source, { GEMINI_API_KEY: "test-key" }, async () => ({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ text: "not-json" }],
          },
        }],
      }),
    })),
    /valid JSON/,
  );
});

test("formatGenerationErrorNotice includes concise provider context", () => {
  const message = formatGenerationErrorNotice({
    sourceType: "github",
    message: "Gemini request failed with status 429.",
    details: "rate limit exceeded for project test-project",
  });

  assert.match(message, /Source type: github/);
  assert.match(message, /Provider: Gemini/);
  assert.match(message, /429/);
});
