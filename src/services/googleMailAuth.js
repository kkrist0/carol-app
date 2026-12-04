import { supabase } from "./supabase";

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const consentStorageKey = "carol-google-mail-consent";

export function googleMailRedirectUrl() {
  const redirect = new URL(window.location.href);
  redirect.searchParams.set("page", "impostazioni");
  redirect.hash = "";
  return redirect.toString();
}

export function googleMailOAuthOptions({ userEmail, forceConsent = false } = {}) {
  return {
    redirectTo: googleMailRedirectUrl(),
    scopes: GMAIL_SEND_SCOPE,
    queryParams: {
      access_type: "offline",
      include_granted_scopes: "true",
      ...(forceConsent ? { prompt: "consent" } : {}),
      ...(userEmail ? { login_hint: userEmail } : {}),
    },
  };
}

export function googleMailConsentNeeded() {
  try {
    return window.localStorage.getItem(consentStorageKey) !== "granted";
  } catch {
    return true;
  }
}

export function rememberGoogleMailConsent() {
  try {
    window.localStorage.setItem(consentStorageKey, "granted");
  } catch {
    return;
  }
}

export async function beginGoogleMailConnection(user) {
  if (!supabase || !user?.id) {
    throw new Error("Accedi a un account Supabase prima di collegare Google.");
  }
  const googleIdentity = user.app_metadata?.provider === "google" ||
    user.app_metadata?.providers?.includes("google") ||
    user.identities?.some((identity) => identity.provider === "google");
  const options = googleMailOAuthOptions({ userEmail: user.email, forceConsent: true });
  const { error } = googleIdentity
    ? await supabase.auth.signInWithOAuth({ provider: "google", options })
    : await supabase.auth.linkIdentity({ provider: "google", options });
  if (error) throw error;
}
