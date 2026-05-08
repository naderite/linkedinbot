export async function sendTelegramMessage(env, text, fetchImpl = fetch) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return {
      sent: false,
      status: "skipped_missing_config",
      recipient: env.TELEGRAM_CHAT_ID ?? null,
      error_message: "Telegram secrets are not configured.",
    };
  }

  const response = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return {
      sent: false,
      status: "failed",
      recipient: env.TELEGRAM_CHAT_ID,
      error_message: errorText,
    };
  }

  return {
    sent: true,
    status: "sent",
    recipient: env.TELEGRAM_CHAT_ID,
    error_message: null,
  };
}

