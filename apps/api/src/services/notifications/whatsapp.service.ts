import { env } from '../../config/env';

// WhatsApp Cloud API — client already has a Meta Business account, so this
// is built against the Cloud API directly (see docs/schema-decisions.md
// item 8), not a third-party free-tier proxy like CallMeBot.
export async function sendWhatsAppMessage(toPhoneE164: string, message: string): Promise<void> {
  if (!env.WHATSAPP_CLOUD_API_TOKEN || !env.WHATSAPP_CLOUD_API_PHONE_ID) {
    console.warn(`[whatsapp] Cloud API not configured — skipping send to ${toPhoneE164}: "${message}"`);
    return;
  }

  const url = `https://graph.facebook.com/v20.0/${env.WHATSAPP_CLOUD_API_PHONE_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_CLOUD_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhoneE164,
      type: 'text',
      text: { body: message },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`WhatsApp Cloud API send failed (${res.status}): ${body}`);
  }
}

// Convenience for the Eye Test Request flow — notifies both owner numbers.
export async function notifyOwnerWhatsApp(message: string): Promise<void> {
  const numbers = [env.OWNER_WHATSAPP_NUMBER_1, env.OWNER_WHATSAPP_NUMBER_2].filter(
    (n): n is string => Boolean(n)
  );
  await Promise.all(numbers.map((n) => sendWhatsAppMessage(n, message)));
}
