import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { MailError } from "./mail-http.ts";

export async function getMailConnection(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin
    .from("user_mail_connections")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new MailError("MAIL_SETTINGS_READ_FAILED", "Impossibile leggere le impostazioni email.", 500);
  return data;
}

export async function updateMailConnection(admin: SupabaseClient, userId: string, changes: Record<string, unknown>) {
  const update = { ...changes, updated_at: new Date().toISOString() };
  const { data: existing, error: readError } = await admin
    .from("user_mail_connections")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw new MailError("MAIL_SETTINGS_READ_FAILED", "Impossibile leggere le impostazioni email.", 500);

  if (existing) {
    const { data, error } = await admin
      .from("user_mail_connections")
      .update(update)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw new MailError("MAIL_SETTINGS_SAVE_FAILED", "Impossibile salvare le impostazioni email.", 500);
    return data;
  }

  const { data, error } = await admin
    .from("user_mail_connections")
    .insert({ user_id: userId, ...update })
    .select("*")
    .single();
  if (!error) return data;
  if (error.code !== "23505") {
    throw new MailError("MAIL_SETTINGS_SAVE_FAILED", "Impossibile salvare le impostazioni email.", 500);
  }

  const { data: concurrentData, error: concurrentError } = await admin
    .from("user_mail_connections")
    .update(update)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (concurrentError) throw new MailError("MAIL_SETTINGS_SAVE_FAILED", "Impossibile salvare le impostazioni email.", 500);
  return concurrentData;
}
