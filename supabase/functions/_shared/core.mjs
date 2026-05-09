const MEANINGFUL_PATTERNS = [
  /feature/i,
  /automation/i,
  /pipeline/i,
  /dashboard/i,
  /integration/i,
  /architecture/i,
  /workflow/i,
  /\bfix(?:ed)?\b/i,
];

const TRIVIAL_PATTERNS = [
  /typo/i,
  /format/i,
  /prettier/i,
  /lint/i,
  /bump/i,
  /deps?/i,
  /cleanup/i,
  /readme/i,
];

export function sevenDaysAgo(now = new Date()) {
  return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
}

export function classifyCommit(message = "") {
  const normalized = message.trim();
  if (!normalized) {
    return { is_meaningful: false, meaning_reason: "Empty commit message." };
  }
  if (TRIVIAL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { is_meaningful: false, meaning_reason: "Likely trivial maintenance commit." };
  }
  if (MEANINGFUL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { is_meaningful: true, meaning_reason: "Commit message suggests useful product, automation, data, or architecture work." };
  }
  return { is_meaningful: false, meaning_reason: "No meaningful content signal detected from commit message." };
}

export function selectSource({ manualInputs = [], githubActivities = [], fallbackTopics = [] }) {
  if (manualInputs.length > 0) return { type: "manual", record: manualInputs[0] };
  if (githubActivities.length > 0) return { type: "github", record: githubActivities[0] };
  if (fallbackTopics.length > 0) return { type: "fallback", record: fallbackTopics[0] };
  return {
    type: "fallback",
    record: {
      pillar: "Business productivity",
      topic: "The difference between using AI tools and building AI workflows",
      angle: "Tools vs systems",
    },
  };
}

export function normalizeGithubCommit(repo, commit) {
  const message = commit?.commit?.message?.split("\n")[0]?.trim() ?? "";
  const classification = classifyCommit(message);

  return {
    repo_name: repo,
    commit_sha: commit.sha,
    commit_message: message,
    commit_url: commit.html_url,
    author_date: commit?.commit?.author?.date ?? null,
    ...classification,
  };
}

export function buildDraftInsert(source, generated, options = {}) {
  return {
    source_type: source.type,
    source_input_id: source.type === "manual" ? source.record.id : null,
    github_activity_id: source.type === "github" ? source.record.id : null,
    fallback_topic_id: source.type === "fallback" ? source.record.id ?? null : null,
    idea_option_id: source.type === "idea" ? source.record.id ?? null : null,
    chat_id: options.chatId ?? null,
    parent_draft_id: options.parentDraftId ?? null,
    revision_note: options.revisionNote ?? null,
    pillar: generated.pillar,
    angle: generated.angle,
    detected_activity: generated.detected_activity,
    draft: generated.draft,
    short_version: generated.short_version,
    cta: generated.cta,
    hashtags: generated.hashtags,
    quality_score: generated.quality_score,
  };
}

export function buildRevisionDraftInsert(previousDraft, generated, options = {}) {
  return {
    source_type: previousDraft.source_type,
    source_input_id: previousDraft.source_input_id ?? null,
    github_activity_id: previousDraft.github_activity_id ?? null,
    fallback_topic_id: previousDraft.fallback_topic_id ?? null,
    idea_option_id: previousDraft.idea_option_id ?? null,
    chat_id: options.chatId ?? previousDraft.chat_id ?? null,
    parent_draft_id: options.parentDraftId ?? previousDraft.id,
    revision_note: options.revisionNote ?? null,
    pillar: generated.pillar,
    angle: generated.angle,
    detected_activity: generated.detected_activity,
    draft: generated.draft,
    short_version: generated.short_version,
    cta: generated.cta,
    hashtags: generated.hashtags,
    quality_score: generated.quality_score,
  };
}

export function formatReminder(draft) {
  return [
    "LinkedIn reminder",
    "",
    "Source used:",
    draft.source_type,
    "",
    "Topic:",
    draft.pillar ?? "General",
    "",
    "Suggested angle:",
    draft.angle ?? "Practical lesson",
    "",
    "Draft:",
    draft.draft,
    "",
    "CTA:",
    draft.cta ?? "",
    "",
    "Action:",
    "Review, edit, and post manually.",
  ].join("\n");
}

export function formatDraftMessage(draft) {
  const hashtags = draft.hashtags?.length
    ? draft.hashtags.map((tag) => `#${tag}`).join(" ")
    : "";

  return hashtags
    ? `${draft.draft}\n\n${hashtags}`
    : draft.draft;
}

export function formatIdeaOptionsMessage({ seedText = "", ideas = [] }) {
  const lines = [
    "LinkedIn post ideas",
    seedText ? "" : null,
    seedText ? `Seed: ${seedText}` : null,
  ].filter(Boolean);

  for (const idea of ideas) {
    lines.push("");
    lines.push(`${idea.option_number}. ${idea.title}`);
    lines.push(`Angle: ${idea.angle}`);
  }

  lines.push("");
  lines.push("Use /draft <number> to turn one idea into a draft.");
  lines.push("Use /draft <text> to create a draft directly from a new topic.");

  return lines.join("\n");
}

export function formatHelpMessage() {
  return [
    "LinkedIn bot commands",
    "",
    "/idea <topic>",
    "Generate a numbered set of post ideas.",
    "",
    "/draft <text>",
    "Create a LinkedIn draft immediately from fresh input.",
    "",
    "/draft <number>",
    "Turn one of the latest saved idea options into a draft.",
    "",
    "After a draft is sent, reply with plain text feedback to revise it.",
    "",
    "/help",
    "Show this command list.",
  ].join("\n");
}

export function parseBotCommand(text = "") {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;

  const firstSpace = trimmed.indexOf(" ");
  const rawCommand = firstSpace === -1 ? trimmed.slice(1) : trimmed.slice(1, firstSpace);
  const command = rawCommand.split("@")[0].toLowerCase();
  const args = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();

  return { command, args };
}

export function parseDraftRequest(args = "") {
  const trimmed = args.trim();
  if (!trimmed) {
    return { kind: "missing" };
  }
  if (/^\d+$/.test(trimmed)) {
    return { kind: "selection", optionNumber: Number(trimmed) };
  }
  return { kind: "text", text: trimmed };
}

export function formatGenerationErrorNotice({ sourceType, message, details }) {
  const summary = message || "Unknown Gemini generation failure.";
  const detailText = String(details || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);

  return [
    "LinkedIn draft generation failed",
    "",
    `Source type: ${sourceType ?? "unknown"}`,
    `Provider: Gemini`,
    `Error: ${summary}`,
    detailText ? `Details: ${detailText}` : null,
    "",
    "Action:",
    "Review the provider configuration or retry generation manually.",
  ].filter(Boolean).join("\n");
}
