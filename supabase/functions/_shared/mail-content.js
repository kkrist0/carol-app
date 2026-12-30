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

export function buildReminderBatchContent({ person, credits }) {
  // shortcut: il nome è la prima parola, un doppio nome resta a metà; se serve, leggere "nome" dalla Rubrica nel database
  const nome = String(person || "").trim().split(/\s+/)[0];
  const formatAmount = (amount) => new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
  const clean = (value) => String(value || "").trim().replace(/\s+/g, " ");
  const somma = (voci) => voci.reduce((sum, credit) => sum + Number(credit.remaining), 0);
  // un blocco per conto, così basta un bonifico per ciascuno
  const gruppi = new Map();
  for (const credit of credits) {
    const iban = clean(credit.iban);
    const chiave = credit.contanti ? "" : iban.replace(/ /g, "").toUpperCase();
    const titolo = credit.contanti ? "In contanti" : [clean(credit.account), `IBAN ${iban}`].filter(Boolean).join(", ");
    const gruppo = gruppi.get(chiave) || { titolo, contanti: Boolean(credit.contanti), voci: [] };
    gruppo.voci.push(credit);
    gruppi.set(chiave, gruppo);
  }
  const creditLines = [...gruppi.values()]
    .sort((a, b) => a.contanti - b.contanti)
    .flatMap(({ titolo, voci }) => [
      `${titolo}: ${formatAmount(somma(voci))}`,
      ...voci.map((credit) => `  - ${clean(credit.description) || "Credito personale"}: ${formatAmount(credit.remaining)}`),
      "",
    ]);
  const subject = `Promemoria rimborsi · ${credits.length} ${credits.length === 1 ? "credito" : "crediti"}`;
  const text = [
    nome ? `Ciao ${nome},` : "Ciao,",
    "",
    "ecco cosa c'è ancora da rimborsare.",
    "",
    ...creditLines,
    `Totale da rimborsare: ${formatAmount(somma(credits))}`,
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
