import { getEnv } from "../_shared/config.mjs";
import {
  formatDraftMessage,
  formatHelpMessage,
  formatIdeaOptionsMessage,
  parseBotCommand,
  parseDraftRequest,
} from "../_shared/core.mjs";
import { createDraftFromSource, createDraftRevision } from "../_shared/drafting.mjs";
import { errorResponse, handleOptions, jsonResponse, readJson } from "../_shared/http.mjs";
import { generateIdeasWithGemini } from "../_shared/llm_gemini.mjs";
import { createPostgrestClient } from "../_shared/postgrest.mjs";
import { sendTelegramChatMessage } from "../_shared/telegram.mjs";

function requireTelegramWebhookSecret(request, env) {
  const expected = env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected) return;

  const actual = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (actual !== expected) {
    const error = new Error("Invalid Telegram webhook secret.");
    error.status = 401;
    throw error;
  }
}

function getTelegramMessage(update) {
  return update?.message ?? update?.edited_message ?? null;
}

function requireAuthorizedChat(message, env) {
  const configuredChatId = String(env.TELEGRAM_CHAT_ID ?? "").trim();
  const actualChatId = String(message?.chat?.id ?? "").trim();

  if (!actualChatId) {
    const error = new Error("Telegram update is missing chat context.");
    error.status = 400;
    throw error;
  }

  if (configuredChatId && actualChatId !== configuredChatId) {
    const error = new Error("Telegram chat is not authorized for this bot.");
    error.status = 403;
    throw error;
  }

  return actualChatId;
}

function formatCommandErrorMessage(error) {
  return [
    "LinkedIn bot request failed",
    "",
    `Error: ${error?.message ?? "Unexpected error."}`,
    "",
    "Use /help to see the supported commands.",
  ].join("\n");
}

async function saveIdeaSession(client, chatId, seedText, ideas) {
  const [session] = await client.insert("idea_sessions", [{
    source: "telegram",
    chat_id: chatId,
    seed_text: seedText || null,
  }]);

  const rows = ideas.map((idea) => ({
    session_id: session.id,
    option_number: idea.option_number,
    title: idea.title,
    pillar: idea.pillar,
    angle: idea.angle,
    prompt_text: idea.prompt_text,
  }));

  const savedIdeas = await client.insert("idea_options", rows);
  return { session, ideas: savedIdeas };
}

async function loadIdeaSelection(client, chatId, optionNumber) {
  const [latestSession] = await client.select("idea_sessions", {
    chat_id: `eq.${chatId}`,
    order: "created_at.desc",
    limit: "1",
  });

  if (!latestSession) {
    const error = new Error("No saved idea set found. Run /idea first.");
    error.status = 404;
    throw error;
  }

  const [idea] = await client.select("idea_options", {
    session_id: `eq.${latestSession.id}`,
    option_number: `eq.${optionNumber}`,
    limit: "1",
  });

  if (!idea) {
    const error = new Error(`Idea ${optionNumber} was not found in the latest saved idea set.`);
    error.status = 404;
    throw error;
  }

  return idea;
}

async function handleIdeaCommand({ client, env, chatId, args }) {
  const ideas = await generateIdeasWithGemini(args, env);
  const saved = await saveIdeaSession(client, chatId, args, ideas);
  await sendTelegramChatMessage(env, chatId, formatIdeaOptionsMessage({ seedText: args, ideas: saved.ideas }));
  return jsonResponse({ ok: true, command: "idea", session_id: saved.session.id, ideas: saved.ideas });
}

async function handleDraftCommand({ client, env, chatId, args }) {
  const request = parseDraftRequest(args);

  if (request.kind === "missing") {
    return jsonResponse({
      ok: false,
      error: "Use /draft <text> or /draft <number>.",
    }, 400);
  }

  let source;
  if (request.kind === "selection") {
    const idea = await loadIdeaSelection(client, chatId, request.optionNumber);
    source = { type: "idea", record: idea };
  } else {
    const [input] = await client.insert("content_inputs", [{
      source: "telegram_draft",
      raw_input: request.text,
      public_ok: true,
    }]);
    source = { type: "manual", record: input };
  }

  const draft = await createDraftFromSource({ client, env, source, chatId });
  await sendTelegramChatMessage(env, chatId, formatDraftMessage(draft));
  return jsonResponse({ ok: true, command: "draft", draft });
}

async function loadLatestChatDraft(client, chatId) {
  const [draft] = await client.select("content_drafts", {
    chat_id: `eq.${chatId}`,
    order: "created_at.desc",
    limit: "1",
  });

  if (!draft) {
    const error = new Error("No recent draft found. Start with /draft <text> or /draft <number>.");
    error.status = 404;
    throw error;
  }

  return draft;
}

async function handleRevisionMessage({ client, env, chatId, text }) {
  const previousDraft = await loadLatestChatDraft(client, chatId);
  const revisedDraft = await createDraftRevision({
    client,
    env,
    previousDraft,
    revisionInstruction: text.trim(),
    chatId,
  });
  await sendTelegramChatMessage(env, chatId, formatDraftMessage(revisedDraft));
  return jsonResponse({ ok: true, command: "revise", draft: revisedDraft, parent_draft_id: previousDraft.id });
}

Deno.serve(async (request) => {
  const options = handleOptions(request);
  if (options) return options;

  const env = getEnv();
  let chatId = "";

  try {
    requireTelegramWebhookSecret(request, env);

    const update = await readJson(request);
    const message = getTelegramMessage(update);
    if (!message?.text) {
      return jsonResponse({ ok: true, ignored: true, reason: "No text message in update." });
    }

    chatId = requireAuthorizedChat(message, env);
    const parsed = parseBotCommand(message.text);

    const client = createPostgrestClient(env);

    if (!parsed) {
      return await handleRevisionMessage({ client, env, chatId, text: message.text });
    }

    if (parsed.command === "help") {
      await sendTelegramChatMessage(env, chatId, formatHelpMessage());
      return jsonResponse({ ok: true, command: "help" });
    }

    if (parsed.command === "idea") {
      return await handleIdeaCommand({ client, env, chatId, args: parsed.args });
    }

    if (parsed.command === "draft") {
      return await handleDraftCommand({ client, env, chatId, args: parsed.args });
    }

    await sendTelegramChatMessage(env, chatId, "Unknown command. Use /help to see supported commands.");
    return jsonResponse({ ok: false, error: "Unknown command." }, 400);
  } catch (error) {
    if (chatId && env.TELEGRAM_BOT_TOKEN) {
      await sendTelegramChatMessage(env, chatId, formatCommandErrorMessage(error)).catch(() => {});
    }
    return errorResponse(error);
  }
});
