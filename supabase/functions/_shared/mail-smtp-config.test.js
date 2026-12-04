import assert from "node:assert/strict";
import test from "node:test";
import { normalizeSmtpConfig, SmtpConfigError } from "./mail-smtp-config.js";

const config = {
  host: "smtp.gmail.com",
  port: "465",
  secure: true,
  username: "utente@example.com",
  password: "app-password",
  fromName: "Nome Utente",
  fromEmail: "utente@example.com",
};

test("accepts a TLS SMTP config and reuses a saved password when omitted", () => {
  const result = normalizeSmtpConfig({ ...config, password: "" }, "Utente@example.com", "saved-app-password");
  assert.equal(result.port, 465);
  assert.equal(result.secure, true);
  assert.equal(result.password, "saved-app-password");
});

test("rejects SMTP ports blocked by Supabase Edge Functions", () => {
  for (const port of [25, 587]) {
    assert.throws(
      () => normalizeSmtpConfig({ ...config, port }, "utente@example.com"),
      (error) => error instanceof SmtpConfigError && error.code === "SMTP_PORT_BLOCKED"
    );
  }
});

test("rejects private hosts and senders that differ from the authenticated account", () => {
  assert.throws(
    () => normalizeSmtpConfig({ ...config, host: "192.168.1.10" }, "utente@example.com"),
    (error) => error instanceof SmtpConfigError && error.code === "INVALID_SMTP_HOST"
  );
  assert.throws(
    () => normalizeSmtpConfig({ ...config, host: "metadata.google.internal" }, "utente@example.com"),
    (error) => error instanceof SmtpConfigError && error.code === "INVALID_SMTP_HOST"
  );
  assert.throws(
    () => normalizeSmtpConfig({ ...config, fromEmail: "altro@example.com" }, "utente@example.com"),
    (error) => error instanceof SmtpConfigError && error.code === "SMTP_SENDER_MISMATCH"
  );
});
