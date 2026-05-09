import { getGeminiModel, loadBotPromptConfig, requiredEnv } from "./config.mjs";

const API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

function joinPromptSections(sections) {
  return sections
    .flatMap((section, index) => {
      const lines = Array.isArray(section) ? section : [section];
      return index === 0 ? lines : ["", ...lines];
    })
    .filter((line) => line !== null && line !== undefined)
    .join("\n");
}

export function buildGeminiPrompt(source, promptConfig) {
  const draftConfig = promptConfig.prompts.draft;
  const sharedRules = [
    ...draftConfig.intro,
    "",
    "Rules:",
    ...draftConfig.sharedRules,
  ];

  if (source.type === "manual") {
    return joinPromptSections([
      ...sharedRules,
      ...draftConfig.manual.extraRules,
      draftConfig.manual.labels.title,
      source.record.raw_input ?? "",
      `${draftConfig.manual.labels.category}: ${source.record.category ?? ""}`,
      `${draftConfig.manual.labels.tools}: ${source.record.tools_used ?? ""}`,
      `${draftConfig.manual.labels.publicStatus}: ${String(source.record.public_ok ?? true)}`,
    ]);
  }

  if (source.type === "github") {
    return joinPromptSections([
      ...sharedRules,
      ...draftConfig.github.extraRules,
      draftConfig.github.labels.title,
      `${draftConfig.github.labels.repository}: ${source.record.repo_name ?? ""}`,
      `${draftConfig.github.labels.commitMessage}: ${source.record.commit_message ?? ""}`,
      `${draftConfig.github.labels.commitUrl}: ${source.record.commit_url ?? ""}`,
      `${draftConfig.github.labels.authorDate}: ${source.record.author_date ?? ""}`,
    ]);
  }

  if (source.type === "idea") {
    return joinPromptSections([
      ...sharedRules,
      ...draftConfig.idea.extraRules,
      draftConfig.idea.labels.title,
      `${draftConfig.idea.labels.ideaTitle}: ${source.record.title ?? ""}`,
      `${draftConfig.idea.labels.ideaPillar}: ${source.record.pillar ?? ""}`,
      `${draftConfig.idea.labels.ideaAngle}: ${source.record.angle ?? ""}`,
      `${draftConfig.idea.labels.ideaSeed}: ${source.record.prompt_text ?? ""}`,
    ]);
  }

  return joinPromptSections([
    ...sharedRules,
    ...draftConfig.fallback.extraRules,
    `${draftConfig.fallback.labels.title} ${source.record.topic ?? ""}`,
    `${draftConfig.fallback.labels.pillar}: ${source.record.pillar ?? ""}`,
    `${draftConfig.fallback.labels.angle}: ${source.record.angle ?? ""}`,
  ]);
}

export function buildGeminiIdeasPrompt(seedText = "", promptConfig) {
  const topicSeed = seedText.trim();
  const ideasConfig = promptConfig.prompts.ideas;
  return joinPromptSections([
    ...ideasConfig.intro,
    ideasConfig.labels.task,
    ideasConfig.task,
    ideasConfig.labels.rules,
    ...ideasConfig.rules,
    topicSeed
      ? `${ideasConfig.labels.seededTopic}: ${topicSeed}`
      : `${ideasConfig.labels.seededTopic}: ${ideasConfig.labels.defaultSeed}`,
  ]);
}

export function buildGeminiRevisionPrompt(previousDraft, revisionInstruction, promptConfig) {
  const revisionConfig = promptConfig.prompts.revision;
  return joinPromptSections([
    ...revisionConfig.intro,
    revisionConfig.labels.task,
    revisionConfig.task,
    revisionConfig.labels.rules,
    ...revisionConfig.rules,
    `${revisionConfig.labels.currentPillar}: ${previousDraft.pillar ?? ""}`,
    `${revisionConfig.labels.currentAngle}: ${previousDraft.angle ?? ""}`,
    revisionConfig.labels.currentDraft,
    previousDraft.draft ?? "",
    `${revisionConfig.labels.currentCta}: ${previousDraft.cta ?? ""}`,
    `${revisionConfig.labels.currentHashtags}: ${(previousDraft.hashtags ?? []).join(", ")}`,
    revisionConfig.labels.revisionRequest,
    revisionInstruction,
  ]);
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

export function normalizeGeneratedIdeas(payload, promptConfig = null) {
  const defaultIdeaPillar = promptConfig?.defaults?.ideaPillar ?? "Business productivity";
  const rawIdeas = Array.isArray(payload?.ideas) ? payload.ideas : [];
  const ideas = rawIdeas
    .map((idea, index) => {
      const value = idea && typeof idea === "object" ? idea : {};
      const title = typeof value.title === "string" ? value.title.trim() : "";
      const pillar = typeof value.pillar === "string" ? value.pillar.trim() : "";
      const angle = typeof value.angle === "string" ? value.angle.trim() : "";
      const promptText = typeof value.prompt_text === "string" ? value.prompt_text.trim() : "";

      if (!title || !angle || !promptText) return null;

      return {
        option_number: index + 1,
        title,
        pillar: pillar || defaultIdeaPillar,
        angle,
        prompt_text: promptText,
      };
    })
    .filter(Boolean)
    .slice(0, 5);

  if (ideas.length === 0) {
    const error = new Error("Gemini response is missing usable idea options.");
    error.code = "gemini_missing_ideas";
    throw error;
  }

  return ideas;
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

  const promptConfig = await loadBotPromptConfig();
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
        parts: [{ text: buildGeminiPrompt(source, promptConfig) }],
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

export async function generateIdeasWithGemini(seedText, env, fetchImpl = fetch) {
  requiredEnv(env, ["GEMINI_API_KEY"]);

  const promptConfig = await loadBotPromptConfig();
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
        parts: [{ text: buildGeminiIdeasPrompt(seedText, promptConfig) }],
      }],
      generationConfig: {
        temperature: 0.8,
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
  return normalizeGeneratedIdeas(safeJsonParse(text), promptConfig);
}

export async function generateRevisedDraftWithGemini(previousDraft, revisionInstruction, env, fetchImpl = fetch) {
  requiredEnv(env, ["GEMINI_API_KEY"]);

  const promptConfig = await loadBotPromptConfig();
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
        parts: [{ text: buildGeminiRevisionPrompt(previousDraft, revisionInstruction, promptConfig) }],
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
