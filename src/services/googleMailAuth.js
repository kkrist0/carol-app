import { supabase } from "./supabase";

const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

export function googleMailRedirectUrl() {
  const redirect = new URL(window.location.href);
  redirect.searchParams.set("page", "impostazioni");
  redirect.hash = "";
  return redirect.toString();
}

// solo per attivare i promemoria: l'accesso con Google chiede nome ed email e nient'altro
function googleMailOAuthOptions({ loginHint, forceConsent = false, selectAccount = false } = {}) {
  const prompt = [
    selectAccount ? "select_account" : "",
    forceConsent ? "consent" : "",
  ].filter(Boolean).join(" ");
  return {
    redirectTo: googleMailRedirectUrl(),
    scopes: GMAIL_SEND_SCOPE,
    queryParams: {
      access_type: "offline",
      include_granted_scopes: "true",
      ...(prompt ? { prompt } : {}),
      ...(loginHint ? { login_hint: loginHint } : {}),
    },
  };
}

export function hasGoogleIdentity(user) {
  return Boolean(user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google") ||
    user?.identities?.some((identity) => identity.provider === "google"));
}

export async function beginGoogleMailConnection(user, { preferredGoogleEmail } = {}) {
  if (!supabase || !user?.id) {
    throw new Error("Accedi a un account Supabase prima di collegare Google.");
  }
  const googleIdentity = hasGoogleIdentity(user);
  const linkedGoogleEmail = user.identities?.find((identity) => identity.provider === "google")?.identity_data?.email;
  const loginHint = googleIdentity
    ? (preferredGoogleEmail || linkedGoogleEmail || undefined)
    : undefined;
  const options = googleMailOAuthOptions({
    loginHint,
    forceConsent: true,
    selectAccount: !googleIdentity,
  });
  const { error } = googleIdentity
    ? await supabase.auth.signInWithOAuth({ provider: "google", options })
    : await supabase.auth.linkIdentity({ provider: "google", options });
  if (error) throw error;
}
