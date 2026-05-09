import { getGeminiModel, requiredEnv } from "./config.mjs";

const API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export function buildGeminiPrompt(source) {
  const sharedRules = [
    "You are Nader Ben Salah's LinkedIn personal brand assistant.",
    "",
    "Nader's positioning:",
    "He helps businesses improve productivity using AI automation and data engineering.",
    "",
    "Core topics:",
    "- AI automation",
    "- workflow automation",
    "- n8n",
    "- AI assistants",
    "- data engineering",
    "- ETL pipelines",
    "- dashboards",
    "- KPI tracking",
    "- business intelligence",
    "- founder/product lessons",
    "",
    "Rules:",
    "1. Do not invent details.",
    "2. Keep the tone practical, credible, clear, and business-focused.",
    "3. Avoid hype and generic AI influencer language.",
    "4. Return JSON only with these keys: detected_activity, pillar, angle, draft, short_version, cta, hashtags, quality_score.",
    "5. hashtags must be an array of short strings without #.",
    "6. quality_score must be an integer from 1 to 10.",
  ];

  if (source.type === "manual") {
    return [
      ...sharedRules,
      "7. If the activity is private, anonymize it.",
      "8. Connect the activity to a broader business or technical lesson.",
      "",
      "Manual input:",
      source.record.raw_input ?? "",
      "",
      `Category: ${source.record.category ?? ""}`,
      `Tools: ${source.record.tools_used ?? ""}`,
      `Public status: ${String(source.record.public_ok ?? true)}`,
    ].join("\n");
  }

  if (source.type === "github") {
    return [
      ...sharedRules,
      "7. Ignore trivial commits, formatting-only changes, typo fixes, dependency bumps, and vague updates.",
      "8. Explain technical work in business-friendly language without exposing sensitive code.",
      "",
      "Recent GitHub activity:",
      `Repository: ${source.record.repo_name ?? ""}`,
      `Commit message: ${source.record.commit_message ?? ""}`,
      `Commit URL: ${source.record.commit_url ?? ""}`,
      `Author date: ${source.record.author_date ?? ""}`,
    ].join("\n");
  }

  return [
    ...sharedRules,
    "7. Do not pretend this is based on a recent real event.",
    "8. Make the post educational and practical.",
    "",
    `Fallback topic: ${source.record.topic ?? ""}`,
    `Pillar: ${source.record.pillar ?? ""}`,
    `Angle: ${source.record.angle ?? ""}`,
  ].join("\n");
}

export function extractGeminiText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    const error = new Error("Gemini returned no text candidates.");
    error.code = "gemini_empty_response";
    error.details = JSON.stringify(payload ?? {}).slice(0, 400);
    throw error;
  }

  const text = parts
    .map((part) => typeof part?.text === "string" ? part.text : "")
    .join("")
    .trim();

  if (!text) {
    const error = new Error("Gemini returned an empty text response.");
    error.code = "gemini_empty_text";
    error.details = JSON.stringify(payload ?? {}).slice(0, 400);
    throw error;
  }

  return text;
}

function safeJsonParse(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const error = new Error("Gemini did not return valid JSON.");
    error.code = "gemini_invalid_json";
    error.details = candidate.slice(0, 400);
    throw error;
  }
}

export function normalizeGeneratedDraft(payload) {
  const value = payload && typeof payload === "object" ? payload : {};
  const textFields = ["detected_activity", "pillar", "angle", "draft", "short_version", "cta"];
  const normalized = {};

  for (const field of textFields) {
    const raw = value[field];
    normalized[field] = typeof raw === "string" ? raw.trim() : "";
  }

  if (!normalized.draft) {
    const error = new Error("Gemini response is missing the draft field.");
    error.code = "gemini_missing_draft";
    throw error;
  }

  if (!normalized.detected_activity) {
    normalized.detected_activity = "Activity summary not provided.";
  }

  normalized.hashtags = Array.isArray(value.hashtags)
    ? value.hashtags
      .map((tag) => typeof tag === "string" ? tag.replace(/^#+/, "").trim() : "")
      .filter(Boolean)
      .slice(0, 8)
    : [];

  const rawScore = Number(value.quality_score);
  const bounded = Number.isFinite(rawScore) ? Math.round(rawScore) : 0;
  normalized.quality_score = Math.min(10, Math.max(1, bounded || 1));

  return normalized;
}

export async function generateDraftWithGemini(source, env, fetchImpl = fetch) {
  requiredEnv(env, ["GEMINI_API_KEY"]);

  const model = getGeminiModel(env);
  const response = await fetchImpl(`${API_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{
        role: "user",
        parts: [{ text: buildGeminiPrompt(source) }],
      }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: "application/json",
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message ?? `Gemini request failed with status ${response.status}.`);
    error.status = response.status;
    error.code = payload?.error?.status ?? "gemini_request_failed";
    error.details = JSON.stringify(payload?.error ?? payload).slice(0, 400);
    throw error;
  }

  const text = extractGeminiText(payload);
  return normalizeGeneratedDraft(safeJsonParse(text));
}
