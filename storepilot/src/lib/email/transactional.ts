import "server-only";

export interface EmailSendResult {
  sent: boolean;
  messageId?: string;
  reason?: string;
}

export function isTransactionalEmailConfigured(): boolean {
  return Boolean(process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim());
}

/**
 * Provider-independent transactional email dispatch (separate from merchant mailbox hosting).
 * Uses Resend HTTP API when TRANSACTIONAL_EMAIL_API_KEY is configured.
 * Never claims an email was sent if no provider key is configured.
 */
export async function sendOrderNotificationEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  const apiKey = process.env.TRANSACTIONAL_EMAIL_API_KEY?.trim();
  const from = process.env.TRANSACTIONAL_EMAIL_FROM?.trim() || "noreply@mail.storepilot.com";

  if (!apiKey) {
    return { sent: false, reason: "Transactional email provider is not configured." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      return { sent: false, reason: "Email provider returned an error." };
    }
    const json = (await res.json().catch(() => ({}))) as { id?: string };
    return { sent: true, messageId: json.id };
  } catch {
    return { sent: false, reason: "Could not reach transactional email provider." };
  }
}
