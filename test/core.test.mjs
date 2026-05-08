import test from "node:test";
import assert from "node:assert/strict";

import {
  buildDraftInsert,
  classifyCommit,
  formatReminder,
  normalizeGithubCommit,
  selectSource,
} from "../supabase/functions/_shared/core.mjs";
import { createStubDraft } from "../supabase/functions/_shared/llm_stub.mjs";
import { parseRepos } from "../supabase/functions/_shared/config.mjs";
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

test("stub draft returns valid draft fields for manual input", () => {
  const source = {
    type: "manual",
    record: {
      id: "input-1",
      raw_input: "Built a lead qualification automation",
      category: "AI automation",
      tools_used: "n8n",
    },
  };
  const draft = createStubDraft(source);
  const insert = buildDraftInsert(source, draft);

  assert.equal(insert.source_type, "manual");
  assert.equal(insert.source_input_id, "input-1");
  assert.equal(insert.quality_score, 7);
  assert.ok(insert.draft.includes("Built a lead qualification automation"));
  assert.ok(Array.isArray(insert.hashtags));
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

