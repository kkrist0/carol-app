import { MailError } from "./mail-http.ts";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function decodeBase64(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < value.length; offset += 0x8000) {
    binary += String.fromCharCode(...value.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function encryptionKey() {
  const secret = Deno.env.get("MAIL_ENCRYPTION_KEY");
  if (!secret) throw new MailError("MAIL_ENCRYPTION_KEY_MISSING", "Chiave di cifratura email non configurata.", 500);

  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = decodeBase64(secret);
  } catch {
    throw new MailError("MAIL_ENCRYPTION_KEY_INVALID", "Chiave di cifratura email non valida.", 500);
  }
  if (raw.length !== 32) {
    throw new MailError("MAIL_ENCRYPTION_KEY_INVALID", "La chiave di cifratura deve contenere 32 byte in formato Base64.", 500);
  }
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function associatedData(userId: string, purpose: string) {
  return textEncoder.encode(`carol-mail:v1:${userId}:${purpose}`);
}

export async function encryptMailSecret(userId: string, purpose: string, plaintext: string) {
  const key = await encryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: associatedData(userId, purpose), tagLength: 128 },
    key,
    textEncoder.encode(plaintext)
  );
  return `v1.${encodeBase64Url(iv)}.${encodeBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptMailSecret(userId: string, purpose: string, value: string) {
  const [version, encodedIv, encodedCiphertext, extra] = value.split(".");
  if (version !== "v1" || !encodedIv || !encodedCiphertext || extra) {
    throw new MailError("MAIL_CREDENTIALS_UNREADABLE", "Credenziali email cifrate non valide.", 500);
  }

  try {
    const key = await encryptionKey();
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: decodeBase64(encodedIv),
        additionalData: associatedData(userId, purpose),
        tagLength: 128,
      },
      key,
      decodeBase64(encodedCiphertext)
    );
    return textDecoder.decode(plaintext);
  } catch (error) {
    if (error instanceof MailError) throw error;
    throw new MailError("MAIL_CREDENTIALS_UNREADABLE", "Impossibile decifrare le credenziali email. Riconfigura il metodo di invio.", 500);
  }
}
