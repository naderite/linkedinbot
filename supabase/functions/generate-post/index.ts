import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { formatGenerationErrorNotice, selectSource, sevenDaysAgo } from "../_shared/core.mjs";
import { createDraftFromSource } from "../_shared/drafting.mjs";
import { errorResponse, handleOptions, jsonResponse, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";
import { sendTelegramMessage } from "../_shared/telegram.mjs";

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
    let draft;

    try {
      draft = await createDraftFromSource({ client, env, source });
    } catch (error) {
      const notice = formatGenerationErrorNotice({
        sourceType: source.type,
        message: error?.message,
        details: error?.details ?? error?.code,
      });
      await sendTelegramMessage(env, notice);
      return jsonResponse({
        ok: false,
        error: error?.message ?? "Gemini generation failed.",
        provider: "gemini",
        source_type: source.type,
      }, Number.isInteger(error?.status) ? error.status : 502);
    }

    return jsonResponse({ ok: true, source_type: source.type, draft });
  } catch (error) {
    return errorResponse(error);
  }
});
