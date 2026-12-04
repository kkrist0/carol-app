import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getMailConnection } from "./mail-db.ts";
import { decryptMailSecret } from "./mail-crypto.ts";
import { MailError } from "./mail-http.ts";
import { buildReminderBatchContent, buildReminderContent, validEmail } from "./mail-content.js";
import { sendGmailReminder } from "./mail-gmail.ts";
import { sendSmtpEmail, validateSmtpConfig } from "./mail-smtp.ts";

type UserIdentity = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

type ClaimResult = {
  ok: boolean;
  claimed?: boolean;
  code?: string;
  status?: string;
  provider?: string | null;
  sentAt?: string | null;
  messageId?: string | null;
  errorCode?: string | null;
  logId?: string;
  recipient?: string;
  remaining?: number;
  iban?: string;
  credit?: Record<string, unknown>;
  batchId?: string;
  creditIds?: string[];
  person?: string;
  credits?: Array<{
    creditId?: string;
    description?: string | null;
    remaining?: number;
    iban?: string;
  }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function userName(user: UserIdentity) {
  const metadata = user.user_metadata || {};
  const name = metadata.full_name || metadata.name;
  return typeof name === "string" && name.trim()
    ? name.trim()
    : user.email?.split("@")[0] || "Utente";
}

function claimError(code: string) {
  const errors: Record<string, { status: number; message: string }> = {
    CREDIT_NOT_FOUND: { status: 404, message: "Il credito selezionato non esiste più." },
    MISSING_RECIPIENT_EMAIL: { status: 422, message: "Aggiungi un indirizzo email valido al credito." },
    INVALID_CREDIT_AMOUNT: { status: 422, message: "Importo del credito non valido." },
    CREDIT_CLOSED: { status: 409, message: "Il credito è già stato saldato." },
    MISSING_REIMBURSEMENT_IBAN: { status: 422, message: "Aggiungi un IBAN ai conti prima di inviare il promemoria." },
    MIXED_RECIPIENTS: { status: 422, message: "I crediti selezionati non hanno tutti lo stesso indirizzo email." },
    MIXED_PERSON_IDENTITIES: { status: 422, message: "I crediti selezionati non appartengono alla stessa persona." },
    INVALID_CREDIT_PERSON: { status: 422, message: "Il nome di una persona non è valido." },
    IDEMPOTENCY_CONFLICT: { status: 409, message: "La richiesta di promemoria è già stata usata per un altro gruppo di crediti." },
    USER_STATE_NOT_FOUND: { status: 409, message: "Dati dell’account non disponibili. Sincronizza e riprova." },
  };
  const detail = errors[code] || { status: 422, message: "Impossibile preparare il promemoria per questo credito." };
  return new MailError(code, detail.message, detail.status);
}

function parseClaim(value: unknown): ClaimResult {
  if (!isRecord(value) || typeof value.ok !== "boolean") {
    throw new MailError("REMINDER_CLAIM_FAILED", "Impossibile registrare la richiesta di invio.", 500);
  }
  return value as ClaimResult;
}

async function selectProvider(admin: SupabaseClient, userId: string) {
  const connection = await getMailConnection(admin, userId);
  if (connection?.gmail_status === "expired") {
    throw new MailError("GMAIL_TOKEN_EXPIRED", "Accesso Gmail scaduto. Ricollega l’account Google o configura SMTP.", 401);
  }
  if (connection?.gmail_status === "connected") {
    if (!connection.gmail_refresh_token_ciphertext) {
      throw new MailError("GMAIL_CONFIGURATION_INVALID", "Configurazione Gmail incompleta. Ricollega l’account Google.", 500);
    }
    return { provider: "gmail" as const, connection };
  }
  if (connection?.smtp_status === "connected") {
    if (!connection.smtp_config_ciphertext) {
      throw new MailError("SMTP_CONFIGURATION_INVALID", "Configurazione SMTP incompleta. Salvala di nuovo dalle Impostazioni.", 500);
    }
    return { provider: "smtp" as const, connection };
  }
  throw new MailError("NO_EMAIL_PROVIDER", "Configura un account Google o SMTP nelle Impostazioni per inviare i promemoria.", 503);
}

async function sendWithProvider(
  admin: SupabaseClient,
  user: UserIdentity,
  provider: "gmail" | "smtp",
  connection: Record<string, unknown> | null,
  message: { to: string; subject: string; text: string }
) {
  const email = user.email;
  if (!email || !validEmail(email)) {
    throw new MailError("MISSING_ACCOUNT_EMAIL", "L’account C.A.R.O.L. non ha un indirizzo email valido.", 422);
  }
  const name = userName(user);

  if (provider === "gmail") {
    return sendGmailReminder(admin, user.id, name, message);
  }
  if (provider === "smtp") {
    const encrypted = connection?.smtp_config_ciphertext;
    if (typeof encrypted !== "string") {
      throw new MailError("SMTP_CONFIGURATION_INVALID", "Configurazione SMTP incompleta.", 500);
    }
    const decrypted = await decryptMailSecret(user.id, "smtp-config", encrypted);
    let savedConfig: unknown;
    try {
      savedConfig = JSON.parse(decrypted);
    } catch {
      throw new MailError("SMTP_CONFIG_UNREADABLE", "Configurazione SMTP non leggibile. Riconfigura l’account.", 500);
    }
    const config = validateSmtpConfig(savedConfig, email);
    return sendSmtpEmail(config, message);
  }
  throw new MailError("INVALID_PROVIDER", "Metodo email non supportato.", 500);
}

export async function sendDebtReminder(
  admin: SupabaseClient,
  user: UserIdentity,
  creditId: string,
  requestId: string,
  source: "manual" | "scheduled" = "manual"
) {
  if (!user.email || !validEmail(user.email)) {
    throw new MailError("MISSING_ACCOUNT_EMAIL", "L’account C.A.R.O.L. non ha un indirizzo email valido.", 422);
  }

  const { data: rawClaim, error: claimRpcError } = await admin.rpc("claim_debt_reminder", {
    p_user_id: user.id,
    p_credit_id: creditId,
    p_idempotency_key: requestId,
    p_source: source,
  });
  if (claimRpcError) {
    throw new MailError("REMINDER_CLAIM_FAILED", "Impossibile registrare la richiesta di invio.", 500);
  }
  const claim = parseClaim(rawClaim);
  if (!claim.ok) throw claimError(claim.code || "REMINDER_CLAIM_FAILED");
  if (!claim.claimed) {
    if (claim.status === "sent") {
      return {
        ok: true,
        historyId: claim.logId,
        providerUsed: claim.provider,
        sentAt: claim.sentAt,
        messageId: claim.messageId,
        recipient: claim.recipient,
        duplicate: true,
      };
    }
    if (claim.status === "pending") {
      throw new MailError("SEND_IN_PROGRESS", "Questo promemoria è già in fase di invio. Attendi prima di riprovare.", 409);
    }
    throw new MailError(
      claim.errorCode || "PREVIOUS_SEND_FAILED",
      "Il tentativo precedente non è riuscito. Riprova con una nuova richiesta dopo aver verificato la posta.",
      409
    );
  }
  if (!claim.logId) throw new MailError("REMINDER_CLAIM_FAILED", "Richiesta di invio incompleta.", 500);

  try {
    const credit = claim.credit || {};
    const recipient = typeof claim.recipient === "string" ? claim.recipient.trim() : "";
    if (!validEmail(recipient)) {
      throw new MailError("MISSING_RECIPIENT_EMAIL", "Aggiungi un indirizzo email valido al credito.", 422);
    }
    const remaining = Number(claim.remaining);
    const iban = typeof claim.iban === "string" ? claim.iban.trim() : "";
    if (!Number.isFinite(remaining) || remaining <= 0) {
      throw new MailError("CREDIT_CLOSED", "Il credito è già stato saldato.", 409);
    }
    if (!iban) {
      throw new MailError("MISSING_REIMBURSEMENT_IBAN", "Aggiungi un IBAN ai conti prima di inviare il promemoria.", 422);
    }

    const message = buildReminderContent({
      person: typeof credit.persona === "string" ? credit.persona : "",
      description: typeof credit.descrizione === "string" ? credit.descrizione : "",
      remaining,
      iban,
    });
    const { provider, connection } = await selectProvider(admin, user.id);
    const result = await sendWithProvider(admin, user, provider, connection, {
      to: recipient,
      subject: message.subject,
      text: message.text,
    });
    const sentAt = new Date().toISOString();
    const { data: finished, error: finishError } = await admin.rpc("finish_debt_reminder", {
      p_user_id: user.id,
      p_log_id: claim.logId,
      p_provider: provider,
      p_message_id: result.messageId,
      p_sent_at: sentAt,
    });
    if (finishError || !isRecord(finished) || finished.ok !== true) {
      throw new MailError(
        "REMINDER_STATE_UPDATE_FAILED",
        "L’email potrebbe essere stata inviata, ma non è stato possibile aggiornare lo storico. Controlla la posta prima di riprovare.",
        500
      );
    }
    return {
      ok: true,
      historyId: claim.logId,
      providerUsed: provider,
      sentAt: finished.sentAt || sentAt,
      messageId: finished.messageId || result.messageId,
      recipient,
    };
  } catch (error) {
    const errorCode = error instanceof MailError ? error.code : "MAIL_SERVICE_UNAVAILABLE";
    const { error: logError } = await admin.rpc("fail_debt_reminder", {
      p_user_id: user.id,
      p_log_id: claim.logId,
      p_error_code: errorCode,
    });
    if (logError) {
      throw new MailError(
        "REMINDER_LOG_UPDATE_FAILED",
        "L’invio non è riuscito e non è stato possibile aggiornare il registro dei promemoria.",
        500
      );
    }
    throw error;
  }
}

export async function sendDebtReminderBatch(
  admin: SupabaseClient,
  user: UserIdentity,
  creditIds: string[],
  requestId: string
) {
  if (!user.email || !validEmail(user.email)) {
    throw new MailError("MISSING_ACCOUNT_EMAIL", "L’account C.A.R.O.L. non ha un indirizzo email valido.", 422);
  }

  const { data: rawClaim, error: claimRpcError } = await admin.rpc("claim_debt_reminder_batch", {
    p_user_id: user.id,
    p_credit_ids: creditIds,
    p_idempotency_key: requestId,
  });
  if (claimRpcError) {
    throw new MailError("REMINDER_CLAIM_FAILED", "Impossibile registrare la richiesta di invio.", 500);
  }
  const claim = parseClaim(rawClaim);
  if (!claim.ok) throw claimError(claim.code || "REMINDER_CLAIM_FAILED");
  if (!claim.claimed) {
    if (claim.status === "sent") {
      return {
        ok: true,
        historyId: claim.batchId,
        providerUsed: claim.provider,
        sentAt: claim.sentAt,
        messageId: claim.messageId,
        recipient: claim.recipient,
        duplicate: true,
      };
    }
    if (claim.status === "pending") {
      throw new MailError("SEND_IN_PROGRESS", "Questo riepilogo è già in fase di invio. Attendi prima di riprovare.", 409);
    }
    throw new MailError(
      claim.errorCode || "PREVIOUS_SEND_FAILED",
      "Il tentativo precedente non è riuscito. Riprova dopo aver verificato la posta.",
      409
    );
  }
  if (!claim.batchId || !Array.isArray(claim.credits) || claim.credits.length === 0) {
    throw new MailError("REMINDER_CLAIM_FAILED", "Richiesta di invio incompleta.", 500);
  }

  try {
    const recipient = typeof claim.recipient === "string" ? claim.recipient.trim() : "";
    if (!validEmail(recipient)) {
      throw new MailError("MISSING_RECIPIENT_EMAIL", "Aggiungi un indirizzo email valido ai crediti.", 422);
    }
    const credits = claim.credits.map((credit) => {
      const remaining = Number(credit.remaining);
      if (
        typeof credit.creditId !== "string"
        || !Number.isFinite(remaining)
        || remaining <= 0
        || typeof credit.iban !== "string"
        || !credit.iban.trim()
      ) {
        throw new MailError("REMINDER_CLAIM_FAILED", "I dati di uno dei crediti non sono validi.", 500);
      }
      return {
        description: typeof credit.description === "string" ? credit.description : "",
        remaining,
        iban: credit.iban.trim(),
      };
    });
    const message = buildReminderBatchContent({
      person: typeof claim.person === "string" ? claim.person : "",
      credits,
    });
    const { provider, connection } = await selectProvider(admin, user.id);
    const result = await sendWithProvider(admin, user, provider, connection, {
      to: recipient,
      subject: message.subject,
      text: message.text,
    });
    const sentAt = new Date().toISOString();
    const { data: finished, error: finishError } = await admin.rpc("finish_debt_reminder_batch", {
      p_user_id: user.id,
      p_batch_id: claim.batchId,
      p_provider: provider,
      p_message_id: result.messageId,
      p_sent_at: sentAt,
    });
    if (finishError || !isRecord(finished) || finished.ok !== true) {
      throw new MailError(
        "REMINDER_STATE_UPDATE_FAILED",
        "L’email potrebbe essere stata inviata, ma non è stato possibile aggiornare lo storico. Controlla la posta prima di riprovare.",
        500
      );
    }
    return {
      ok: true,
      historyId: claim.batchId,
      providerUsed: provider,
      sentAt: finished.sentAt || sentAt,
      messageId: finished.messageId || result.messageId,
      recipient,
      creditIds: claim.creditIds || creditIds,
    };
  } catch (error) {
    const errorCode = error instanceof MailError ? error.code : "MAIL_SERVICE_UNAVAILABLE";
    const { error: logError } = await admin.rpc("fail_debt_reminder_batch", {
      p_user_id: user.id,
      p_batch_id: claim.batchId,
      p_error_code: errorCode,
    });
    if (logError) {
      throw new MailError(
        "REMINDER_LOG_UPDATE_FAILED",
        "L’invio non è riuscito e non è stato possibile aggiornare il registro dei promemoria.",
        500
      );
    }
    throw error;
  }
}
