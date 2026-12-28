import { authenticateRequest } from "../_shared/mail-auth.ts";
import { connectGoogleRefreshToken } from "../_shared/mail-gmail.ts";
import { getMailConnection, updateMailConnection } from "../_shared/mail-db.ts";
import { errorResponse, MailError, parseJson, respond, respondOptions } from "../_shared/mail-http.ts";

type SettingsPayload = Record<string, unknown> & { action?: string };

function requireRecord(value: unknown): SettingsPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new MailError("INVALID_REQUEST", "Richiesta non valida.");
  }
  return value as SettingsPayload;
}

async function statusResponse(admin: Parameters<typeof getMailConnection>[0], userId: string) {
  const connection = await getMailConnection(admin, userId);
  return {
    ok: true,
    gmail: {
      status: connection?.gmail_status || "disconnected",
      email: connection?.gmail_email || null,
    },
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
    const result = await connectGoogleRefreshToken(admin, user.id, payload.refreshToken);
    const status = await statusResponse(admin, user.id);
    return respond({ ...status, google: result });
  }

  if (action === "disconnect") {
    if (payload.provider !== "gmail") throw new MailError("INVALID_PROVIDER", "Metodo email non valido.");
    await updateMailConnection(admin, user.id, {
      gmail_email: null,
      gmail_refresh_token_ciphertext: null,
      gmail_status: "disconnected",
      gmail_connected_at: null,
    });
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
