const encoder = new TextEncoder();

function bytesToBase64(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function safeHeader(value) {
  return [...String(value ?? "")]
    .map((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint < 32 || codePoint === 127 ? " " : character;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function encodedHeader(value) {
  const clean = safeHeader(value);
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${bytesToBase64(encoder.encode(clean))}?=`;
}

export function validEmail(value) {
  return typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value);
}

export function verifiedGoogleEmail(profile) {
  if (profile?.email_verified !== true) {
    throw new TypeError("Google profile must contain a verified email address.");
  }
  return gmailSenderEmail({ gmail_email: profile.email });
}

export function gmailSenderEmail(connection) {
  const email = typeof connection?.gmail_email === "string"
    ? connection.gmail_email.trim().toLowerCase()
    : "";
  if (!validEmail(email)) {
    throw new TypeError("Gmail connection must contain a valid sender address.");
  }
  return email;
}

export function buildReminderContent({ person, description, remaining, iban }) {
  const safePerson = String(person || "Ciao").trim() || "Ciao";
  const safeDescription = String(description || "").trim();
  const amount = new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(remaining);
  const subject = `Promemoria rimborso${safeDescription ? ` · ${safeDescription}` : ""}`;
  const text = [
    `Ciao ${safePerson},`,
    "",
    `ti scrivo per ricordarti l'importo ancora da rimborsare${safeDescription ? ` per ${safeDescription}` : ""}: ${amount}.`,
    "",
    `Puoi effettuare il bonifico a questo IBAN: ${iban}`,
    "",
    "Grazie!",
  ].join("\r\n");
  return { subject, text };
}

export function buildReminderBatchContent({ person, credits }) {
  const safePerson = String(person || "Ciao").trim() || "Ciao";
  const formatAmount = (amount) => new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
  const total = credits.reduce((sum, credit) => sum + Number(credit.remaining), 0);
  const creditLines = credits.flatMap((credit, index) => {
    const description = String(credit.description || "Credito personale")
      .trim()
      .replace(/\s+/g, " ");
    const iban = String(credit.iban || "").trim().replace(/\s+/g, " ");
    return [
      `${index + 1}. ${description}: ${formatAmount(credit.remaining)}`,
      `   IBAN: ${iban}`,
    ];
  });
  const subject = `Promemoria rimborsi · ${credits.length} ${credits.length === 1 ? "credito" : "crediti"}`;
  const text = [
    `Ciao ${safePerson},`,
    "",
    "ecco il riepilogo degli importi ancora da rimborsare:",
    "",
    ...creditLines,
    "",
    `Totale da rimborsare: ${formatAmount(total)}`,
    "",
    "Grazie!",
  ].join("\r\n");
  return { subject, text };
}

export function buildMimeMessage({ fromName, fromEmail, to, subject, text, date = new Date() }) {
  const safeFromEmail = safeHeader(fromEmail);
  const safeTo = safeHeader(to);
  if (!validEmail(safeFromEmail) || !validEmail(safeTo)) {
    throw new TypeError("Invalid email address in MIME headers.");
  }
  const body = bytesToBase64(encoder.encode(String(text))).match(/.{1,76}/g)?.join("\r\n") || "";
  return [
    `From: ${encodedHeader(fromName)} <${safeFromEmail}>`,
    `To: ${safeTo}`,
    `Subject: ${encodedHeader(subject)}`,
    `Date: ${date.toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
}

export function encodeGmailRaw(mimeMessage) {
  return bytesToBase64(encoder.encode(mimeMessage))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function buildMailSubject(value) {
  return safeHeader(value);
}
