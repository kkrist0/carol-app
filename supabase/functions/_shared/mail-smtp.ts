import nodemailer from "npm:nodemailer@6.9.10";
import { MailError } from "./mail-http.ts";
import { normalizeSmtpConfig, SmtpConfigError } from "./mail-smtp-config.js";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  fromEmail: string;
};

export function validateSmtpConfig(value: unknown, userEmail: string, savedPassword = ""): SmtpConfig {
  try {
    return normalizeSmtpConfig(value, userEmail, savedPassword) as SmtpConfig;
  } catch (error) {
    if (error instanceof SmtpConfigError) {
      throw new MailError(error.code, error.message, error.status);
    }
    throw error;
  }
}

export async function sendSmtpEmail(config: SmtpConfig, message: { to: string; subject: string; text: string }) {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.username, pass: config.password },
    requireTLS: !config.secure,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  try {
    const result = await transport.sendMail({
      from: { name: config.fromName, address: config.fromEmail },
      to: message.to,
      subject: message.subject,
      text: message.text,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return { messageId: result.messageId || null };
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    const responseCode = error && typeof error === "object" && "responseCode" in error
      ? Number(error.responseCode)
      : 0;
    if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
      throw new MailError("SMTP_AUTH_FAILED", "Autenticazione SMTP rifiutata. Verifica username e password o App Password.", 502);
    }
    throw new MailError("SMTP_SEND_FAILED", "Il server SMTP non è raggiungibile o ha rifiutato il messaggio.", 502);
  } finally {
    transport.close();
  }
}
