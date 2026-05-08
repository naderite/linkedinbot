import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { fetchRecentGithubActivity } from "../_shared/github.mjs";
import { errorResponse, handleOptions, jsonResponse, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  try {
    const env = getEnv();
    requireSecret(request, env);

    const activity = await fetchRecentGithubActivity(env);
    if (activity.skipped) {
      return jsonResponse({ ok: true, skipped: true, reason: activity.reason, inserted: 0 });
    }

    const client = createPostgrestClient(env);
    const inserted = activity.rows.length === 0
      ? []
      : await client.upsert("github_activity", activity.rows, "commit_sha");

    return jsonResponse({ ok: true, skipped: false, inserted: inserted.length });
  } catch (error) {
    return errorResponse(error);
  }
});

