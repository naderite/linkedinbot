import { errorResponse, handleOptions, jsonResponse, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";

async function callFunction(env: Record<string, string>, name: string, body: Record<string, unknown>) {
  const url = `${env.SUPABASE_URL.replace(/\/$/, "")}/functions/v1/${name}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-function-secret": env.FUNCTION_SHARED_SECRET ?? "",
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, payload };
}

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  try {
    const env = getEnv();
    requireSecret(request, env);

    const sync = await callFunction(env, "sync-github", { source: "scheduled-runner" });
    const generated = await callFunction(env, "generate-post", { source: "scheduled-runner" });
    const draftId = generated.payload?.draft?.id;
    const reminder = draftId
      ? await callFunction(env, "send-reminder", { source: "scheduled-runner", draft_id: draftId })
      : { ok: false, status: 0, skipped: true, reason: "No draft generated." };

    return jsonResponse({
      ok: generated.ok && reminder.status < 500,
      steps: { sync, generated, reminder },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
