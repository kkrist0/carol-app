import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getMailConnection, updateMailConnection } from "./mail-db.ts";
import { MailError } from "./mail-http.ts";
import { buildMimeMessage, encodeGmailRaw, validEmail } from "./mail-content.js";
import { decryptMailSecret, encryptMailSecret } from "./mail-crypto.ts";

const gmailSendScope = "https://www.googleapis.com/auth/gmail.send";

async function parseGoogleResponse(response: Response) {
  try {
    return await response.json();
  } catch {
    throw new MailError("GOOGLE_INVALID_RESPONSE", "Google ha restituito una risposta non valida.", 502);
  }
}

async function googleClientCredentials() {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new MailError("GOOGLE_OAUTH_NOT_CONFIGURED", "Configurazione OAuth Google non disponibile sul server.", 500);
  }
  return { clientId, clientSecret };
}

async function exchangeRefreshToken(refreshToken: string) {
  const { clientId, clientSecret } = await googleClientCredentials();
  let response: Response;
  try {
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
  } catch {
    throw new MailError("GOOGLE_NETWORK_ERROR", "Google OAuth non è raggiungibile. Riprova più tardi.", 502);
  }

  const payload = await parseGoogleResponse(response);
  if (!response.ok) {
    if (payload?.error === "invalid_grant") {
      throw new MailError("GMAIL_TOKEN_EXPIRED", "Accesso Gmail scaduto. Ricollega l’account Google o configura SMTP.", 401);
    }
    throw new MailError("GOOGLE_TOKEN_REFRESH_FAILED", "Impossibile rinnovare il token Google.", 502);
  }
  if (typeof payload?.access_token !== "string" || !payload.access_token) {
    throw new MailError("GOOGLE_INVALID_RESPONSE", "Google non ha restituito un token di accesso.", 502);
  }
  if (typeof payload.scope === "string" && !payload.scope.split(/\s+/).includes(gmailSendScope)) {
    throw new MailError("GMAIL_SCOPE_MISSING", "L’account Google non ha concesso il permesso di invio Gmail.", 403);
  }
  return {
    accessToken: payload.access_token as string,
    rotatedRefreshToken: typeof payload.refresh_token === "string" ? payload.refresh_token : null,
  };
}

async function getGoogleProfile(accessToken: string) {
  let response: Response;
  try {
    response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new MailError("GOOGLE_NETWORK_ERROR", "Google OAuth non è raggiungibile. Riprova più tardi.", 502);
  }
  const profile = await parseGoogleResponse(response);
  if (!response.ok || typeof profile?.email !== "string") {
    throw new MailError("GOOGLE_PROFILE_FAILED", "Impossibile verificare l’account Google collegato.", 502);
  }
  return profile as { email: string; email_verified?: boolean };
}

export async function connectGoogleRefreshToken(admin: SupabaseClient, userId: string, userEmail: string, refreshToken: unknown) {
  if (typeof refreshToken !== "string" || refreshToken.length < 20 || refreshToken.length > 8192) {
    throw new MailError("GMAIL_REFRESH_TOKEN_MISSING", "Google non ha restituito un refresh token. Ricollega l’account e accetta il consenso offline.", 400);
  }

  const tokenResult = await exchangeRefreshToken(refreshToken);
  const profile = await getGoogleProfile(tokenResult.accessToken);
  if (profile.email_verified !== true || profile.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new MailError("GOOGLE_ACCOUNT_MISMATCH", "L’account Google deve coincidere con l’email del tuo account C.A.R.O.L.", 403);
  }

  const ciphertext = await encryptMailSecret(userId, "gmail-refresh-token", tokenResult.rotatedRefreshToken || refreshToken);
  await updateMailConnection(admin, userId, {
    gmail_email: profile.email.toLowerCase(),
    gmail_refresh_token_ciphertext: ciphertext,
    gmail_status: "connected",
    gmail_connected_at: new Date().toISOString(),
  });
  return { email: profile.email.toLowerCase(), status: "connected" };
}

async function markGmailExpired(admin: SupabaseClient, userId: string) {
  await updateMailConnection(admin, userId, { gmail_status: "expired" });
}

export async function sendGmailReminder(admin: SupabaseClient, userId: string, userEmail: string, userName: string, message: { to: string; subject: string; text: string }) {
  const connection = await getMailConnection(admin, userId);
  if (!connection?.gmail_refresh_token_ciphertext || connection.gmail_status !== "connected") {
    throw new MailError(
      connection?.gmail_status === "expired" ? "GMAIL_TOKEN_EXPIRED" : "GMAIL_NOT_CONNECTED",
      connection?.gmail_status === "expired"
        ? "Accesso Gmail scaduto. Ricollega l’account Google o configura SMTP."
        : "Account Google non collegato.",
      connection?.gmail_status === "expired" ? 401 : 409
    );
  }
  if (!connection.gmail_email || connection.gmail_email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new MailError("GOOGLE_ACCOUNT_MISMATCH", "L’account Gmail collegato non coincide con l’email C.A.R.O.L.", 403);
  }

  const refreshToken = await decryptMailSecret(userId, "gmail-refresh-token", connection.gmail_refresh_token_ciphertext);
  let tokenResult: Awaited<ReturnType<typeof exchangeRefreshToken>>;
  try {
    tokenResult = await exchangeRefreshToken(refreshToken);
  } catch (error) {
    if (error instanceof MailError && error.code === "GMAIL_TOKEN_EXPIRED") {
      await markGmailExpired(admin, userId);
    }
    throw error;
  }
  if (tokenResult.rotatedRefreshToken) {
    await updateMailConnection(admin, userId, {
      gmail_refresh_token_ciphertext: await encryptMailSecret(userId, "gmail-refresh-token", tokenResult.rotatedRefreshToken),
      gmail_status: "connected",
    });
  }

  if (!validEmail(message.to)) {
    throw new MailError("MISSING_RECIPIENT_EMAIL", "L’email del destinatario non è valida.", 422);
  }
  const mime = buildMimeMessage({
    fromName: userName,
    fromEmail: userEmail,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });

  let response: Response;
  try {
    response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenResult.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encodeGmailRaw(mime) }),
    });
  } catch {
    throw new MailError("GMAIL_SEND_FAILED", "Gmail non è raggiungibile. Riprova più tardi.", 502);
  }

  const result = await parseGoogleResponse(response);
  if (!response.ok) {
    if (response.status === 401) {
      await markGmailExpired(admin, userId);
      throw new MailError("GMAIL_TOKEN_EXPIRED", "Accesso Gmail scaduto. Ricollega l’account Google o configura SMTP.", 401);
    }
    if (response.status === 403) {
      throw new MailError("GMAIL_SCOPE_MISSING", "Google non ha autorizzato l’invio Gmail. Ricollega l’account e concedi gmail.send.", 403);
    }
    if (response.status === 429) {
      throw new MailError("GMAIL_RATE_LIMITED", "Limite temporaneo Gmail raggiunto. Riprova più tardi.", 429);
    }
    throw new MailError("GMAIL_SEND_FAILED", "Gmail ha rifiutato l’invio del promemoria.", 502);
  }
  if (typeof result?.id !== "string") {
    throw new MailError("GMAIL_INVALID_RESPONSE", "Gmail non ha confermato l’invio.", 502);
  }
  return { messageId: result.id };
}
