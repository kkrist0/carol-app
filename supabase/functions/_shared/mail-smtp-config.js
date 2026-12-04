import { validEmail } from "./mail-content.js";

export class SmtpConfigError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "SmtpConfigError";
    this.code = code;
    this.status = status;
  }
}

function invalid(code, message) {
  throw new SmtpConfigError(code, message);
}

function stripControlCharacters(value) {
  return [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint < 32 || codePoint === 127 ? " " : character;
    })
    .join("");
}

export function normalizeSmtpConfig(value, userEmail, savedPassword = "") {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    invalid("INVALID_SMTP_CONFIG", "Completa tutti i campi SMTP richiesti.");
  }
  const hostValue = value.host;
  const portValue = value.port;
  const secure = value.secure;
  const usernameValue = value.username;
  const passwordValue = value.password;
  const fromNameValue = value.fromName;
  const fromEmailValue = value.fromEmail;

  const host = typeof hostValue === "string" ? hostValue.trim().toLowerCase().replace(/\.$/, "") : "";
  const port = Number(portValue);
  const username = typeof usernameValue === "string" ? usernameValue.trim() : "";
  const password = typeof passwordValue === "string" && passwordValue ? passwordValue : savedPassword;
  const fromName = typeof fromNameValue === "string"
    ? stripControlCharacters(fromNameValue).replace(/\s+/g, " ").trim().slice(0, 100)
    : "";
  const fromEmail = typeof fromEmailValue === "string" ? fromEmailValue.trim().toLowerCase() : "";
  const ipv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);

  if (!host || host.length > 253 || ipv4 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/.test(host)) {
    invalid("INVALID_SMTP_HOST", "Inserisci un hostname SMTP pubblico valido.");
  }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
    host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".example") ||
    host.endsWith(".invalid")) {
    invalid("INVALID_SMTP_HOST", "Hostname SMTP non consentito.");
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    invalid("INVALID_SMTP_PORT", "La porta SMTP deve essere compresa tra 1 e 65535.");
  }
  if (port === 25 || port === 587) {
    invalid("SMTP_PORT_BLOCKED", "Supabase Edge Functions non consentono connessioni in uscita sulle porte SMTP 25 e 587. Usa una porta supportata come 465.");
  }
  if (typeof secure !== "boolean") {
    invalid("INVALID_SMTP_SECURITY", "Specifica se il server richiede SSL/TLS diretto.");
  }
  if (!username || !password) {
    invalid("SMTP_CREDENTIALS_REQUIRED", "Inserisci username e password SMTP.");
  }
  if (!validEmail(fromEmail) || !validEmail(userEmail) || fromEmail !== userEmail.trim().toLowerCase()) {
    invalid("SMTP_SENDER_MISMATCH", "L’email mittente deve coincidere con quella del tuo account C.A.R.O.L.");
  }
  if (!fromName) {
    invalid("INVALID_SMTP_SENDER", "Inserisci il nome del mittente.");
  }

  return { host, port, secure, username, password, fromName, fromEmail };
}
