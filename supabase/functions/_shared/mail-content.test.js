import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { buildMimeMessage, encodeGmailRaw, validEmail } from "./mail-content.js";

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
