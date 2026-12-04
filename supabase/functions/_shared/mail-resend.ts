import { validEmail } from "./mail-content.js";
import { MailError } from "./mail-http.ts";

function configuredFromEmail() {
  const value = Deno.env.get("RESEND_FROM")?.trim();
  if (!value) {
    throw new MailError("RESEND_NOT_CONFIGURED", "Mittente Resend non configurato.", 503);
  }
  const match = value.match(/<\s*([^<>]+)\s*>/);
  const email = (match?.[1] || value).trim();
  if (!validEmail(email)) {
    throw new MailError("RESEND_FROM_INVALID", "Il mittente Resend non è un indirizzo email valido.", 500);
  }
  return email;
}

function displayName(value: string) {
  return value.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export function resendIsConfigured() {
  return Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("RESEND_FROM"));
}

export async function sendResendReminder(
  userEmail: string,
  userName: string,
  message: { to: string; subject: string; text: string }
) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) throw new MailError("RESEND_NOT_CONFIGURED", "Provider email di fallback non configurato.", 503);
  const fromEmail = configuredFromEmail();
  if (!validEmail(userEmail) || !validEmail(message.to)) {
    throw new MailError("MISSING_RECIPIENT_EMAIL", "L’email dell’account o del destinatario non è valida.", 422);
  }

  const name = displayName(userName) || userEmail.split("@")[0];
  const senderName = displayName(`${name} (tramite C.A.R.O.L.)`);
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${senderName} <${fromEmail}>`,
        to: [message.to],
        reply_to: userEmail,
        subject: message.subject,
        text: message.text,
      }),
    });
  } catch {
    throw new MailError("RESEND_NETWORK_ERROR", "Provider di fallback non raggiungibile. Riprova più tardi.", 502);
  }

  let result: { id?: unknown };
  try {
    result = await response.json();
  } catch {
    throw new MailError("RESEND_INVALID_RESPONSE", "Il provider di fallback ha restituito una risposta non valida.", 502);
  }
  if (!response.ok) {
    throw new MailError("RESEND_SEND_FAILED", "Il provider di fallback ha rifiutato l’invio.", 502);
  }
  if (typeof result.id !== "string" || !result.id) {
    throw new MailError("RESEND_INVALID_RESPONSE", "Il provider di fallback non ha confermato l’invio.", 502);
  }
  return { messageId: result.id };
}
