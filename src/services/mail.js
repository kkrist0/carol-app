import { supabase } from "./supabase";
import { errorBody } from "./functionError";

export class MailServiceError extends Error {
  constructor(code, message) {
    super(message || "Operazione email non riuscita.");
    this.name = "MailServiceError";
    this.code = code || "MAIL_REQUEST_FAILED";
  }
}

async function invoke(functionName, body) {
  if (!supabase) {
    throw new MailServiceError("AUTH_REQUIRED", "Accedi a un account Supabase per usare l’invio email.");
  }

  const { data, error } = await supabase.functions.invoke(functionName, { body });
  if (error) {
    const payload = await errorBody(error);
    throw new MailServiceError(
      payload?.code || payload?.errorCode,
      payload?.message || payload?.error || error.message
    );
  }
  if (!data || typeof data !== "object") {
    throw new MailServiceError("INVALID_MAIL_RESPONSE", "Risposta del servizio email non valida.");
  }
  if (data.ok === false || data.error) {
    throw new MailServiceError(data.code || data.errorCode, data.message || data.error);
  }
  return data;
}

export const mailService = {
  getSettings() {
    return invoke("mail-settings", { action: "status" });
  },
  saveGoogleRefreshToken(refreshToken) {
    return invoke("mail-settings", { action: "save-google-token", refreshToken });
  },
  testSmtp(config) {
    return invoke("mail-settings", { action: "test-smtp", config });
  },
  saveSmtp(config) {
    return invoke("mail-settings", { action: "save-smtp", config });
  },
  disconnect(provider) {
    return invoke("mail-settings", { action: "disconnect", provider });
  },
  sendReminder(creditId, requestId) {
    return invoke("send-debt-reminder", { creditId, requestId });
  },
  sendReminderBatch(creditIds, requestId) {
    return invoke("send-debt-reminder", { creditIds, requestId });
  },
};
