async function postTelegramMessage(env, chatId, text, fetchImpl = fetch) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) {
    return {
      sent: false,
      status: "skipped_missing_config",
      recipient: chatId ?? null,
      error_message: "Telegram secrets are not configured.",
    };
  }

  const response = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return {
      sent: false,
      status: "failed",
      recipient: chatId,
      error_message: errorText,
    };
  }

  return {
    sent: true,
    status: "sent",
    recipient: chatId,
    error_message: null,
  };
}

export async function sendTelegramMessage(env, text, fetchImpl = fetch) {
  return postTelegramMessage(env, env.TELEGRAM_CHAT_ID, text, fetchImpl);
}

export async function sendTelegramChatMessage(env, chatId, text, fetchImpl = fetch) {
  return postTelegramMessage(env, chatId, text, fetchImpl);
}
