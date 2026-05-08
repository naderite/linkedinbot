export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-function-secret",
      "access-control-allow-methods": "POST, OPTIONS",
    },
  });
}

export function handleOptions(request) {
  if (request.method === "OPTIONS") {
    return jsonResponse({ ok: true });
  }
  return null;
}

export async function readJson(request) {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.status = 400;
    throw error;
  }
}

export function requireSecret(request, env) {
  const expected = env.FUNCTION_SHARED_SECRET;
  if (!expected) {
    const error = new Error("FUNCTION_SHARED_SECRET is not configured.");
    error.status = 500;
    throw error;
  }

  const actual = request.headers.get("x-function-secret") ?? "";
  if (actual !== expected) {
    const error = new Error("Invalid function secret.");
    error.status = 401;
    throw error;
  }
}

export function errorResponse(error) {
  const status = Number.isInteger(error?.status) ? error.status : 500;
  return jsonResponse({ ok: false, error: error?.message ?? "Unexpected error." }, status);
}
