export function getEnv() {
  if (globalThis.Deno?.env?.toObject) {
    return globalThis.Deno.env.toObject();
  }
  return globalThis.process?.env ?? {};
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

