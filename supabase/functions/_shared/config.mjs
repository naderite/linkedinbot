export function getEnv() {
  const env = globalThis.Deno?.env?.toObject
    ? globalThis.Deno.env.toObject()
    : (globalThis.process?.env ?? {});

  // Keep backward compatibility with local setups that use SUPABASE_KEY.
  if (!env.SUPABASE_SERVICE_ROLE_KEY && env.SUPABASE_KEY) {
    env.SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_KEY;
  }

  return env;
}

export function getGeminiModel(env) {
  return env.GEMINI_MODEL?.trim() || "gemini-2.5-flash-lite";
}

export function requiredEnv(env, names) {
  const missing = names.filter((name) => !env[name]);
  if (missing.length > 0) {
    const error = new Error(`Missing required environment variables: ${missing.join(", ")}`);
    error.status = 500;
    throw error;
  }
}

export function parseRepos(value = "") {
  return value
    .split(",")
    .map((repo) => repo.trim())
    .filter(Boolean);
}
