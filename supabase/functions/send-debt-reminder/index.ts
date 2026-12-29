import { authenticateRequest } from "../_shared/mail-auth.ts";
import { sendDebtReminderBatch } from "../_shared/debt-reminder.ts";
import { errorResponse, MailError, parseJson, respond, respondOptions } from "../_shared/mail-http.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

async function handleReminder(request: Request) {
  if (request.method === "OPTIONS") return respondOptions();
  if (request.method !== "POST") {
    return respond({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Metodo non supportato." }, 405);
  }

  const { user, admin } = await authenticateRequest(request);
  const payload = await parseJson(request);
  if (!isRecord(payload)) throw new MailError("INVALID_REQUEST", "Richiesta non valida.");

  const requestId = typeof payload.requestId === "string" ? payload.requestId.trim() : "";
  if (!Array.isArray(payload.creditIds)) {
    throw new MailError("INVALID_CREDIT_IDS", "Elenco crediti non valido.");
  }
  const creditIds = payload.creditIds.map((creditId) => (
    typeof creditId === "string" ? creditId.trim() : ""
  ));
  if (
    !creditIds.length
    || creditIds.some((creditId) => !creditId || creditId.length > 200)
    || new Set(creditIds).size !== creditIds.length
  ) {
    throw new MailError("INVALID_CREDIT_IDS", "Elenco crediti non valido.");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    throw new MailError("INVALID_REQUEST_ID", "Identificativo richiesta non valido.");
  }
  return respond(await sendDebtReminderBatch(admin, user, creditIds, requestId));
}

Deno.serve(async (request) => {
  try {
    return await handleReminder(request);
  } catch (error) {
    return errorResponse(error);
  }
});
