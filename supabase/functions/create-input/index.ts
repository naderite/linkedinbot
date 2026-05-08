import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { errorResponse, handleOptions, jsonResponse, readJson, requireSecret } from "../_shared/http.mjs";
import { getEnv } from "../_shared/config.mjs";

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  try {
    const env = getEnv();
    requireSecret(request, env);

    const body = await readJson(request);
    const rawInput = String(body.raw_input ?? body.text ?? body.message ?? "").trim();
    if (!rawInput) {
      return jsonResponse({ ok: false, error: "raw_input is required." }, 400);
    }

    const client = createPostgrestClient(env);
    const [input] = await client.insert("content_inputs", [{
      source: body.source ?? "manual",
      raw_input: rawInput,
      category: body.category ?? null,
      tools_used: body.tools_used ?? null,
      target_audience: body.target_audience ?? null,
      public_ok: body.public_ok ?? true,
    }]);

    return jsonResponse({
      ok: true,
      input,
      confirmation: "Saved your LinkedIn idea. I will use it in the next scheduled post if it fits your brand.",
    });
  } catch (error) {
    return errorResponse(error);
  }
});

