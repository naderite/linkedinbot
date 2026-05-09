import { buildDraftInsert, buildRevisionDraftInsert } from "./core.mjs";
import { generateDraftWithGemini, generateRevisedDraftWithGemini } from "./llm_gemini.mjs";

export async function markSourceUsed(client, source, usedAt = new Date().toISOString()) {
  if (source.type === "manual" && source.record.id) {
    await client.update("content_inputs", { id: `eq.${source.record.id}` }, {
      used_for_post: true,
      used_at: usedAt,
    });
  }

  if (source.type === "github" && source.record.id) {
    await client.update("github_activity", { id: `eq.${source.record.id}` }, {
      used_for_post: true,
      used_at: usedAt,
    });
  }

  if (source.type === "fallback" && source.record.id) {
    await client.update("fallback_topics", { id: `eq.${source.record.id}` }, {
      used_count: Number(source.record.used_count ?? 0) + 1,
      last_used_at: usedAt,
    });
  }

  if (source.type === "idea" && source.record.id) {
    await client.update("idea_options", { id: `eq.${source.record.id}` }, {
      used_for_draft: true,
      used_at: usedAt,
    });
  }
}

export async function createDraftFromSource({ client, env, source, chatId = null, fetchImpl = fetch }) {
  const generated = await generateDraftWithGemini(source, env, fetchImpl);
  const [draft] = await client.insert("content_drafts", [buildDraftInsert(source, generated, { chatId })]);
  await markSourceUsed(client, source);
  return draft;
}

export async function createDraftRevision({ client, env, previousDraft, revisionInstruction, chatId = null, fetchImpl = fetch }) {
  const generated = await generateRevisedDraftWithGemini(previousDraft, revisionInstruction, env, fetchImpl);
  const [draft] = await client.insert("content_drafts", [buildRevisionDraftInsert(previousDraft, generated, {
    chatId,
    parentDraftId: previousDraft.id,
    revisionNote: revisionInstruction,
  })]);
  return draft;
}
