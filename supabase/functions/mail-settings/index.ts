import { authenticateRequest } from "../_shared/mail-auth.ts";
import { decryptMailSecret, encryptMailSecret } from "../_shared/mail-crypto.ts";
import { connectGoogleRefreshToken } from "../_shared/mail-gmail.ts";
import { getMailConnection, updateMailConnection } from "../_shared/mail-db.ts";
import { errorResponse, MailError, parseJson, respond, respondOptions } from "../_shared/mail-http.ts";
import { resendIsConfigured } from "../_shared/mail-resend.ts";
import { sendSmtpEmail, validateSmtpConfig } from "../_shared/mail-smtp.ts";

type SettingsPayload = Record<string, unknown> & { action?: string };

function requireRecord(value: unknown): SettingsPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MailError("INVALID_REQUEST", "Richiesta non valida.");
  }
  return value as SettingsPayload;
}

function userName(user: { email?: string; user_metadata?: Record<string, unknown> }) {
  const metadata = user.user_metadata || {};
  const name = metadata.full_name || metadata.name;
  return typeof name === "string" && name.trim()
    ? name.trim()
    : user.email?.split("@")[0] || "Utente";
}

async function savedSmtpConfig(admin: Parameters<typeof getMailConnection>[0], userId: string) {
  const connection = await getMailConnection(admin, userId);
  if (!connection?.smtp_config_ciphertext) return null;
  const decrypted = await decryptMailSecret(userId, "smtp-config", connection.smtp_config_ciphertext);
  try {
    const config = JSON.parse(decrypted);
    if (!config || typeof config !== "object" || typeof config.password !== "string") {
      throw new Error("Invalid SMTP config");
    }
    return config as { password: string; host?: string; port?: number; secure?: boolean; username?: string; fromName?: string; fromEmail?: string };
  } catch {
    throw new MailError("SMTP_CONFIG_UNREADABLE", "Configurazione SMTP non leggibile. Riconfigura l’account.", 500);
  }
}

async function statusResponse(admin: Parameters<typeof getMailConnection>[0], userId: string) {
  const connection = await getMailConnection(admin, userId);
  const smtp = connection?.smtp_config_ciphertext
    ? await savedSmtpConfig(admin, userId)
    : null;
  return {
    ok: true,
    gmail: {
      status: connection?.gmail_status || "disconnected",
      email: connection?.gmail_email || null,
    },
    smtp: {
      configured: Boolean(smtp),
      host: smtp?.host || "",
      port: smtp?.port || null,
      secure: smtp?.secure ?? null,
      username: smtp?.username || "",
      fromName: smtp?.fromName || "",
      fromEmail: smtp?.fromEmail || "",
    },
    fallback: { available: resendIsConfigured() },
  };
}

async function handleSettings(request: Request) {
  if (request.method === "OPTIONS") return respondOptions();
  if (request.method !== "POST") {
    return respond({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Metodo non supportato." }, 405);
  }

  const { user, admin } = await authenticateRequest(request);
  if (!user.email) throw new MailError("MISSING_ACCOUNT_EMAIL", "L’account Supabase non ha un indirizzo email verificato.", 422);
  const payload = requireRecord(await parseJson(request));
  const action = payload.action;

  if (action === "status") {
    return respond(await statusResponse(admin, user.id));
  }

  if (action === "save-google-token") {
    const result = await connectGoogleRefreshToken(admin, user.id, user.email, payload.refreshToken);
    const status = await statusResponse(admin, user.id);
    return respond({ ...status, google: result });
  }

  if (action === "test-smtp" || action === "save-smtp") {
    const stored = await savedSmtpConfig(admin, user.id);
    const smtp = validateSmtpConfig(payload.config, user.email, stored?.password || "");

    if (action === "test-smtp") {
      const result = await sendSmtpEmail(smtp, {
        to: user.email,
        subject: "Test configurazione email C.A.R.O.L.",
        text: "Questa è un’email di test della configurazione SMTP. Non è un promemoria per un credito.",
      });
      return respond({ ok: true, messageId: result.messageId, testRecipient: user.email });
    }

    const encryptedConfig = await encryptMailSecret(user.id, "smtp-config", JSON.stringify(smtp));
    await updateMailConnection(admin, user.id, {
      smtp_config_ciphertext: encryptedConfig,
      smtp_status: "connected",
      smtp_connected_at: new Date().toISOString(),
    });
    return respond(await statusResponse(admin, user.id));
  }

  if (action === "disconnect") {
    if (payload.provider === "gmail") {
      await updateMailConnection(admin, user.id, {
        gmail_email: null,
        gmail_refresh_token_ciphertext: null,
        gmail_status: "disconnected",
        gmail_connected_at: null,
      });
    } else if (payload.provider === "smtp") {
      await updateMailConnection(admin, user.id, {
        smtp_config_ciphertext: null,
        smtp_status: "disconnected",
        smtp_connected_at: null,
      });
    } else {
      throw new MailError("INVALID_PROVIDER", "Metodo email non valido.");
    }
    return respond(await statusResponse(admin, user.id));
  }

  throw new MailError("INVALID_ACTION", "Operazione email non supportata.");
}

Deno.serve(async (request) => {
  try {
    return await handleSettings(request);
  } catch (error) {
    return errorResponse(error);
  }
});
