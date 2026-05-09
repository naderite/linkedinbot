import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { formatReminder } from "../_shared/core.mjs";
import { sendTelegramMessage } from "../_shared/telegram.mjs";
import { errorResponse, handleOptions, jsonResponse, readJson, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  try {
    const env = getEnv();
    requireSecret(request, env);

    const body = await readJson(request);
    const client = createPostgrestClient(env);
    const drafts = body.draft_id
      ? await client.select("content_drafts", { id: `eq.${body.draft_id}`, limit: "1" })
      : await client.select("content_drafts", { status: "eq.draft", order: "created_at.desc", limit: "1" });

    if (drafts.length === 0) {
      return jsonResponse({ ok: false, error: "No draft found to send." }, 404);
    }

    const draft = drafts[0];
    const message = formatReminder(draft);
    const delivery = await sendTelegramMessage(env, message);
    const [log] = await client.insert("delivery_logs", [{
      draft_id: draft.id,
      channel: "telegram",
      recipient: delivery.recipient,
      status: delivery.status,
      error_message: delivery.error_message,
    }]);

    return jsonResponse({ ok: delivery.sent, draft_id: draft.id, delivery_log: log, status: delivery.status });
  } catch (error) {
    return errorResponse(error);
  }
});

