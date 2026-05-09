import test from "node:test";
import assert from "node:assert/strict";

import {
  buildDraftInsert,
  buildRevisionDraftInsert,
  classifyCommit,
  formatDraftMessage,
  formatGenerationErrorNotice,
  formatHelpMessage,
  formatIdeaOptionsMessage,
  formatReminder,
  normalizeGithubCommit,
  parseBotCommand,
  parseDraftRequest,
  selectSource,
} from "../supabase/functions/_shared/core.mjs";
import exampleBotConfig from "../.botconfig.example.mjs";
import { getGeminiModel, mergeBotPromptConfig, parseRepos } from "../supabase/functions/_shared/config.mjs";
import {
  buildGeminiIdeasPrompt,
  buildGeminiPrompt,
  buildGeminiRevisionPrompt,
  extractGeminiText,
  generateIdeasWithGemini,
  generateDraftWithGemini,
  generateRevisedDraftWithGemini,
  normalizeGeneratedIdeas,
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

test("buildDraftInsert links idea-backed drafts to the selected idea option", () => {
  const source = { type: "idea", record: { id: "idea-1" } };
  const insert = buildDraftInsert(source, {
    detected_activity: "Idea seed",
    pillar: "AI automation",
    angle: "Idea angle",
    draft: "Draft body",
    short_version: "Short",
    cta: "CTA",
    hashtags: [],
    quality_score: 7,
  });

  assert.equal(insert.idea_option_id, "idea-1");
  assert.equal(insert.source_input_id, null);
});

test("buildDraftInsert stores optional chat and revision metadata", () => {
  const source = { type: "manual", record: { id: "input-1" } };
  const insert = buildDraftInsert(source, {
    detected_activity: "Activity",
    pillar: "AI automation",
    angle: "Angle",
    draft: "Draft body",
    short_version: "Short",
    cta: "CTA",
    hashtags: [],
    quality_score: 7,
  }, {
    chatId: "chat-1",
    parentDraftId: "draft-1",
    revisionNote: "make it shorter",
  });

  assert.equal(insert.chat_id, "chat-1");
  assert.equal(insert.parent_draft_id, "draft-1");
  assert.equal(insert.revision_note, "make it shorter");
});

test("buildRevisionDraftInsert preserves source links and parent draft lineage", () => {
  const insert = buildRevisionDraftInsert({
    id: "draft-1",
    source_type: "idea",
    source_input_id: null,
    github_activity_id: null,
    fallback_topic_id: null,
    idea_option_id: "idea-1",
    chat_id: "chat-1",
  }, {
    detected_activity: "Updated activity",
    pillar: "AI automation",
    angle: "Updated angle",
    draft: "Updated draft",
    short_version: "Short",
    cta: "CTA",
    hashtags: ["AIautomation"],
    quality_score: 8,
  }, {
    revisionNote: "make it punchier",
  });

  assert.equal(insert.parent_draft_id, "draft-1");
  assert.equal(insert.idea_option_id, "idea-1");
  assert.equal(insert.chat_id, "chat-1");
  assert.equal(insert.revision_note, "make it punchier");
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

test("mergeBotPromptConfig lets local branding override public defaults", () => {
  const merged = mergeBotPromptConfig(exampleBotConfig, {
    prompts: {
      draft: {
        intro: ["You are a private assistant."],
      },
    },
  });

  assert.deepEqual(merged.prompts.draft.intro, ["You are a private assistant."]);
  assert.equal(merged.prompts.ideas.task, exampleBotConfig.prompts.ideas.task);
});

test("buildGeminiPrompt uses configurable branding and runtime source fields", () => {
  const prompt = buildGeminiPrompt({
    type: "manual",
    record: {
      raw_input: "Built an approval workflow",
      category: "Automation",
      tools_used: "n8n",
      public_ok: true,
    },
  }, exampleBotConfig);

  assert.match(prompt, /LinkedIn content automation assistant/);
  assert.match(prompt, /Built an approval workflow/);
  assert.match(prompt, /Tools: n8n/);
});

test("buildGeminiIdeasPrompt uses configured generic default seed text", () => {
  const prompt = buildGeminiIdeasPrompt("", exampleBotConfig);
  assert.match(prompt, /Generate ideas from the configured positioning only/);
});

test("buildGeminiRevisionPrompt uses configurable assistant text", () => {
  const prompt = buildGeminiRevisionPrompt({
    pillar: "Automation",
    angle: "A lesson",
    draft: "Current draft",
    cta: "CTA",
    hashtags: ["One", "Two"],
  }, "Make it shorter", exampleBotConfig);

  assert.match(prompt, /LinkedIn content automation assistant/);
  assert.match(prompt, /Make it shorter/);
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

test("formatDraftMessage returns copy-paste-ready post content with hashtags only", () => {
  const message = formatDraftMessage({
    source_type: "idea",
    pillar: "AI automation",
    angle: "A business lesson",
    draft: "Draft body",
    cta: "CTA body",
    hashtags: ["AIautomation", "BusinessProductivity"],
  });

  assert.equal(message, "Draft body\n\n#AIautomation #BusinessProductivity");
});

test("formatIdeaOptionsMessage lists numbered ideas and drafting instructions", () => {
  const message = formatIdeaOptionsMessage({
    seedText: "automation",
    ideas: [
      { option_number: 1, title: "Idea one", angle: "Angle one" },
      { option_number: 2, title: "Idea two", angle: "Angle two" },
    ],
  });

  assert.match(message, /1\. Idea one/);
  assert.match(message, /Use \/draft <number>/);
});

test("formatHelpMessage shows supported commands", () => {
  const message = formatHelpMessage();
  assert.match(message, /\/idea <topic>/);
  assert.match(message, /\/draft <number>/);
  assert.match(message, /reply with plain text feedback/i);
});

test("parseBotCommand handles bot mentions and arguments", () => {
  const command = parseBotCommand("/draft@mybot 2");
  assert.deepEqual(command, { command: "draft", args: "2" });
});

test("parseDraftRequest distinguishes text, selection, and missing values", () => {
  assert.deepEqual(parseDraftRequest(""), { kind: "missing" });
  assert.deepEqual(parseDraftRequest("2"), { kind: "selection", optionNumber: 2 });
  assert.deepEqual(parseDraftRequest("build a post about ETL"), { kind: "text", text: "build a post about ETL" });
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

test("normalizeGeneratedIdeas keeps valid numbered idea options", () => {
  const ideas = normalizeGeneratedIdeas({
    ideas: [
      { title: "Idea one", pillar: "AI automation", angle: "Angle one", prompt_text: "Prompt one" },
      { title: "Idea two", angle: "Angle two", prompt_text: "Prompt two" },
    ],
  });

  assert.equal(ideas.length, 2);
  assert.equal(ideas[0].option_number, 1);
  assert.equal(ideas[1].pillar, "Business productivity");
});

test("normalizeGeneratedIdeas rejects empty idea payloads", () => {
  assert.throws(
    () => normalizeGeneratedIdeas({ ideas: [] }),
    /usable idea options/,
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

test("generateIdeasWithGemini parses a successful ideation response", async () => {
  const ideas = await generateIdeasWithGemini("automation", { GEMINI_API_KEY: "test-key" }, async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              ideas: [
                {
                  title: "Idea one",
                  pillar: "AI automation",
                  angle: "Angle one",
                  prompt_text: "Prompt one",
                },
                {
                  title: "Idea two",
                  pillar: "Data engineering",
                  angle: "Angle two",
                  prompt_text: "Prompt two",
                },
              ],
            }),
          }],
        },
      }],
    }),
  }));

  assert.equal(ideas.length, 2);
  assert.equal(ideas[0].option_number, 1);
  assert.equal(ideas[1].title, "Idea two");
});

test("buildGeminiRevisionPrompt includes the current draft and revision request", () => {
  const prompt = buildGeminiRevisionPrompt({
    draft: "Current draft",
    cta: "Current CTA",
    hashtags: ["AIautomation"],
    pillar: "AI automation",
    angle: "Current angle",
  }, "make it shorter", exampleBotConfig);

  assert.match(prompt, /Current draft:/);
  assert.match(prompt, /make it shorter/);
});

test("generateRevisedDraftWithGemini parses a successful revision response", async () => {
  const draft = await generateRevisedDraftWithGemini({
    draft: "Current draft",
    cta: "Current CTA",
    hashtags: ["AIautomation"],
    pillar: "AI automation",
    angle: "Current angle",
  }, "make it shorter", { GEMINI_API_KEY: "test-key" }, async () => ({
    ok: true,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              detected_activity: "Refined draft based on feedback.",
              pillar: "AI automation",
              angle: "Shorter and sharper",
              draft: "Short revised draft",
              short_version: "Short revised draft",
              cta: "What would you automate first?",
              hashtags: ["AIautomation"],
              quality_score: 8,
            }),
          }],
        },
      }],
    }),
  }));

  assert.equal(draft.draft, "Short revised draft");
  assert.deepEqual(draft.hashtags, ["AIautomation"]);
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
