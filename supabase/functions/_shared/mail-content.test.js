import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { buildMimeMessage, buildReminderBatchContent, encodeGmailRaw, gmailSenderEmail, validEmail, verifiedGoogleEmail } from "./mail-content.js";

test("builds UTF-8 RFC 2822 MIME that Gmail accepts as base64url", () => {
  const mime = buildMimeMessage({
    fromName: "C.A.R.O.L. (tramite Simón)",
    fromEmail: "simone@example.com",
    to: "debtor@example.net",
    subject: "Promemoria rimborso · cena",
    text: "Ciao, importo residuo: 12,50 €.",
    date: new Date("2026-12-04T11:00:00.000Z"),
  });
  const raw = encodeGmailRaw(mime);
  const decoded = Buffer.from(raw, "base64url").toString("utf8");
  const encodedBody = decoded.split("\r\n\r\n").at(-1).replace(/\r\n/g, "");

  assert.match(decoded, /^From: =\?UTF-8\?B\?/);
  assert.match(decoded, /^To: debtor@example\.net\r$/m);
  assert.match(decoded, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(decoded, /Content-Transfer-Encoding: base64\r\n/);
  assert.equal(Buffer.from(encodedBody, "base64").toString("utf8"), "Ciao, importo residuo: 12,50 €.");
  assert.doesNotMatch(raw, /[+/=]/);
});

test("builds one reminder email with the per-credit balances and IBANs", () => {
  const message = buildReminderBatchContent({
    person: "Simone Rossi",
    credits: [
      { description: "Cena condivisa", remaining: 12.5, iban: "IT00 0000 0000 0000 0000 0000 000" },
      { description: "Viaggio", remaining: 20, iban: "IT11 1111 1111 1111 1111 1111 111" },
    ],
  });

  assert.equal(message.subject, "Promemoria rimborsi · 2 crediti");
  // si saluta per nome, senza cognome
  assert.match(message.text, /^Ciao Simone,/);
  assert.match(message.text, /Cena condivisa: 12,50/);
  assert.match(message.text, /Viaggio: 20,00/);
  assert.match(message.text, /IT00 0000/);
  assert.match(message.text, /IT11 1111/);
  assert.match(message.text, /Totale da rimborsare: 32,50/);
});

test("rejects malformed addresses and prevents header injection", () => {
  assert.equal(validEmail("persona@example.com"), true);
  assert.equal(validEmail("persona@example.com\r\nBcc: attacker@example.com"), false);
  assert.throws(() => buildMimeMessage({
    fromName: "Utente\r\nBcc: attacker@example.com",
    fromEmail: "utente@example.com",
    to: "not-an-email",
    subject: "Promemoria",
    text: "Test",
  }), /Invalid email address/);

  const mime = buildMimeMessage({
    fromName: "Utente\r\nBcc: attacker@example.com",
    fromEmail: "utente@example.com",
    to: "debitore@example.com",
    subject: "Promemoria\r\nBcc: attacker@example.com",
    text: "Test",
  });
  assert.doesNotMatch(mime, /\r\nBcc:/);
});

test("uses a verified Google sender address even when it differs from the app account email", () => {
  const accountEmail = "testcarol@mailinator.com";
  const senderEmail = verifiedGoogleEmail({
    email: "Personal.Google@Example.com",
    email_verified: true,
  });
  const connectedSender = gmailSenderEmail({ gmail_email: senderEmail });
  const mime = buildMimeMessage({
    fromName: "C.A.R.O.L.",
    fromEmail: connectedSender,
    to: "debtor@example.net",
    subject: "Promemoria rimborso",
    text: "Test",
  });

  assert.notEqual(senderEmail, accountEmail);
  assert.match(mime, /^From: C\.A\.R\.O\.L\. <personal\.google@example\.com>\r$/m);
});

test("rejects unverified Google sender addresses", () => {
  assert.throws(
    () => verifiedGoogleEmail({ email: "persona@example.com", email_verified: false }),
    /verified email/
  );
});

test("rejects invalid Google sender addresses", () => {
  assert.throws(
    () => verifiedGoogleEmail({ email: "not-an-email", email_verified: true }),
    /valid sender address/
  );
});

test("rejects a malformed sender address stored on a Gmail connection", () => {
  assert.throws(
    () => gmailSenderEmail({ gmail_email: "not-an-email" }),
    /valid sender address/
  );
});

test("raggruppa per conto su cui rimborsare, con i contanti in fondo", () => {
  const { text } = buildReminderBatchContent({
    person: "Marco",
    credits: [
      { description: "Caffè", remaining: 5, iban: null, account: "Portafoglio", contanti: true },
      { description: "Cena", remaining: 10, iban: "IT00 AAA", account: "Fineco" },
      { description: "Spesa", remaining: 15, iban: "IT11 BBB", account: "BBVA" },
      { description: "Biglietti", remaining: 20, iban: "it00aaa", account: "Fineco" },
    ],
  });
  const righe = text.split("\r\n").map((r) => r.replace(/\u00a0/g, " "));
  assert.deepEqual(righe.slice(4, -3), [
    "Fineco, IBAN IT00 AAA: 30,00 €",
    "  - Cena: 10,00 €",
    "  - Biglietti: 20,00 €",
    "",
    "BBVA, IBAN IT11 BBB: 15,00 €",
    "  - Spesa: 15,00 €",
    "",
    "In contanti: 5,00 €",
    "  - Caffè: 5,00 €",
    "",
  ]);
  assert.equal(righe.at(-3), "Totale da rimborsare: 50,00 €");
});
