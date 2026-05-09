import exampleBotConfig from "../../../.botconfig.example.mjs";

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

const LOCAL_BOT_CONFIG_URL = new URL("../../../.botconfig.mjs", import.meta.url);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function cloneValue(value) {
  if (Array.isArray(value)) {
    return value.map(cloneValue);
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, cloneValue(nested)]));
  }
  return value;
}

export function mergeBotPromptConfig(base, override) {
  if (!isPlainObject(override)) {
    return cloneValue(base);
  }

  const merged = cloneValue(base);
  for (const [key, value] of Object.entries(override)) {
    if (Array.isArray(value)) {
      merged[key] = [...value];
      continue;
    }

    if (isPlainObject(value) && isPlainObject(merged[key])) {
      merged[key] = mergeBotPromptConfig(merged[key], value);
      continue;
    }

    merged[key] = cloneValue(value);
  }

  return merged;
}

function isMissingOptionalModule(error) {
  const message = String(error?.message ?? "");
  return error?.code === "ERR_MODULE_NOT_FOUND"
    || error?.code === "MODULE_NOT_FOUND"
    || /Cannot find module/i.test(message)
    || /Module not found/i.test(message)
    || /No such file/i.test(message);
}

let cachedBotPromptConfig;

export async function loadBotPromptConfig() {
  if (cachedBotPromptConfig) {
    return cachedBotPromptConfig;
  }

  let localOverride = null;
  try {
    const module = await import(LOCAL_BOT_CONFIG_URL.href);
    localOverride = module?.default ?? null;
  } catch (error) {
    if (!isMissingOptionalModule(error)) {
      throw error;
    }
  }

  cachedBotPromptConfig = mergeBotPromptConfig(exampleBotConfig, localOverride);
  return cachedBotPromptConfig;
}
