import { requiredEnv } from "./config.mjs";

export function createPostgrestClient(env, fetchImpl = fetch) {
  requiredEnv(env, ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]);

  const baseUrl = env.SUPABASE_URL.replace(/\/$/, "");
  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  };

  async function request(path, init = {}) {
    const response = await fetchImpl(`${baseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        ...headers,
        "content-type": "application/json",
        ...init.headers,
      },
    });

    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const error = new Error(body?.message ?? body?.hint ?? `PostgREST request failed with ${response.status}`);
      error.status = response.status;
      error.details = body;
      throw error;
    }
    return body;
  }

  return {
    select(table, params = {}) {
      const query = new URLSearchParams({ select: "*", ...params });
      return request(`${table}?${query.toString()}`, { method: "GET" });
    },
    insert(table, rows) {
      return request(table, {
        method: "POST",
        headers: { prefer: "return=representation" },
        body: JSON.stringify(rows),
      });
    },
    upsert(table, rows, onConflict) {
      const suffix = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
      return request(`${table}${suffix}`, {
        method: "POST",
        headers: { prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(rows),
      });
    },
    update(table, params, values) {
      const query = new URLSearchParams(params);
      return request(`${table}?${query.toString()}`, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify(values),
      });
    },
  };
}

