// Si esegue con Deno: `deno test --allow-env supabase/functions/_shared/debt-reminder.test.ts`
import { sendDebtReminderBatch } from "./debt-reminder.ts";
import { encryptMailSecret } from "./mail-crypto.ts";

const user = { id: "user-1", email: "owner@example.com" };

function assertEquals(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`atteso ${expected}, ottenuto ${actual}`);
}

/** Database finto: un credito da rimborsare e la connessione email passata. */
function fakeAdmin(
  connection: Record<string, unknown> | null,
  credits: Record<string, unknown>[] = [{ creditId: "credit-1", remaining: 12.5, iban: "IT00X" }]
) {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const admin = {
    rpc(name: string, args: Record<string, unknown>) {
      calls.push([name, args]);
      const data = name === "claim_debt_reminder_batch"
        ? { ok: true, claimed: true, batchId: "log-1", recipient: "debtor@example.com", person: "Ada", credits }
        : { ok: true };
      return Promise.resolve({ data, error: null });
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: connection, error: null }) }) }) }),
  };
  return { admin: admin as unknown as Parameters<typeof sendDebtReminderBatch>[0], calls };
}

Deno.test("senza un metodo di invio il tentativo è registrato come fallito", async () => {
  const { admin, calls } = fakeAdmin(null);
  let code = "";
  try {
    await sendDebtReminderBatch(admin, user, ["credit-1"], "request-1");
  } catch (error) {
    code = (error as { code: string }).code;
  }

  assertEquals(code, "NO_EMAIL_PROVIDER");
  assertEquals(calls.at(-1)?.[0], "fail_debt_reminder_batch");
  assertEquals(calls.at(-1)?.[1].p_error_code, "NO_EMAIL_PROVIDER");
});

Deno.test("un invio riuscito con Gmail chiude il registro con l'id del messaggio", async () => {
  Deno.env.set("MAIL_ENCRYPTION_KEY", btoa("k".repeat(32)));
  Deno.env.set("GOOGLE_CLIENT_ID", "client");
  Deno.env.set("GOOGLE_CLIENT_SECRET", "secret");
  const { admin, calls } = fakeAdmin({
    gmail_status: "connected",
    gmail_email: "owner@example.com",
    gmail_refresh_token_ciphertext: await encryptMailSecret(user.id, "gmail-refresh-token", "refresh-token"),
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string) =>
    Promise.resolve(Response.json(String(url).includes("/token") ? { access_token: "access" } : { id: "message-1" }))) as typeof fetch;

  try {
    const result = await sendDebtReminderBatch(admin, user, ["credit-1"], "request-2");
    assertEquals(result.messageId, "message-1");
    assertEquals(calls.at(-1)?.[0], "finish_debt_reminder_batch");
    assertEquals(calls.at(-1)?.[1].p_message_id, "message-1");
  } finally {
    globalThis.fetch = realFetch;
  }
});

Deno.test("un credito da saldare in contanti parte anche senza IBAN", async () => {
  Deno.env.set("MAIL_ENCRYPTION_KEY", btoa("k".repeat(32)));
  Deno.env.set("GOOGLE_CLIENT_ID", "client");
  Deno.env.set("GOOGLE_CLIENT_SECRET", "secret");
  const { admin } = fakeAdmin({
    gmail_status: "connected",
    gmail_email: "owner@example.com",
    gmail_refresh_token_ciphertext: await encryptMailSecret(user.id, "gmail-refresh-token", "refresh-token"),
  }, [{ creditId: "credit-1", remaining: 5, iban: null, account: "Portafoglio", contanti: true }]);
  const realFetch = globalThis.fetch;
  globalThis.fetch = ((url: string) =>
    Promise.resolve(Response.json(String(url).includes("/token") ? { access_token: "access" } : { id: "message-2" }))) as typeof fetch;

  try {
    const result = await sendDebtReminderBatch(admin, user, ["credit-1"], "request-3");
    assertEquals(result.messageId, "message-2");
  } finally {
    globalThis.fetch = realFetch;
  }
});
