import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { buildDraftInsert, selectSource, sevenDaysAgo } from "../_shared/core.mjs";
import { createStubDraft } from "../_shared/llm_stub.mjs";
import { errorResponse, handleOptions, jsonResponse, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  try {
    const env = getEnv();
    requireSecret(request, env);

    const client = createPostgrestClient(env);
    const cutoff = sevenDaysAgo();

    const manualInputs = await client.select("content_inputs", {
      public_ok: "eq.true",
      used_for_post: "eq.false",
      created_at: `gte.${cutoff}`,
      order: "created_at.desc",
      limit: "1",
    });

    const githubActivities = manualInputs.length > 0 ? [] : await client.select("github_activity", {
      is_meaningful: "eq.true",
      used_for_post: "eq.false",
      created_at: `gte.${cutoff}`,
      order: "created_at.desc",
      limit: "1",
    });

    const fallbackTopics = manualInputs.length > 0 || githubActivities.length > 0 ? [] : await client.select("fallback_topics", {
      active: "eq.true",
      order: "last_used_at.asc.nullsfirst,used_count.asc",
      limit: "1",
    });

    const source = selectSource({ manualInputs, githubActivities, fallbackTopics });
    const generated = createStubDraft(source);
    const [draft] = await client.insert("content_drafts", [buildDraftInsert(source, generated)]);

    if (source.type === "manual" && source.record.id) {
      await client.update("content_inputs", { id: `eq.${source.record.id}` }, {
        used_for_post: true,
        used_at: new Date().toISOString(),
      });
    }

    if (source.type === "github" && source.record.id) {
      await client.update("github_activity", { id: `eq.${source.record.id}` }, {
        used_for_post: true,
        used_at: new Date().toISOString(),
      });
    }

    if (source.type === "fallback" && source.record.id) {
      await client.update("fallback_topics", { id: `eq.${source.record.id}` }, {
        used_count: Number(source.record.used_count ?? 0) + 1,
        last_used_at: new Date().toISOString(),
      });
    }

    return jsonResponse({ ok: true, source_type: source.type, draft });
  } catch (error) {
    return errorResponse(error);
  }
});

