import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

function stripProviderTokens(value) {
  const session = JSON.parse(value);
  if (!session || typeof session !== "object") return value;
  const changed = Object.hasOwn(session, "provider_token") || Object.hasOwn(session, "provider_refresh_token");
  if (!changed) return value;
  delete session.provider_token;
  delete session.provider_refresh_token;
  return JSON.stringify(session);
}

const authStorage = typeof window === "undefined"
  ? undefined
  : {
      getItem(key) {
        const value = window.localStorage.getItem(key);
        if (value == null) return null;
        try {
          const sanitized = stripProviderTokens(value);
          if (sanitized !== value) window.localStorage.setItem(key, sanitized);
          return sanitized;
        } catch {
          return value;
        }
      },
      setItem(key, value) {
        window.localStorage.setItem(key, stripProviderTokens(value));
      },
      removeItem(key) {
        window.localStorage.removeItem(key);
      },
    };

export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        ...(authStorage ? { storage: authStorage } : {}),
      },
    })
  : null;
