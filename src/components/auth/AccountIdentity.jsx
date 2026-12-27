import { GoogleMark } from "./GoogleMark";

export function AccountIdentity({ user }) {
  const isGoogleUser =
    user?.app_metadata?.provider === "google" ||
    user?.app_metadata?.providers?.includes("google");
  const email = user?.email || "Account personale";
  const initial = email.trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold ${
          isGoogleUser
            ? "bg-white"
            : "bg-field-muted text-ink"
        }`}
      >
        {isGoogleUser ? (
          <GoogleMark className="h-5 w-5" />
        ) : (
          initial
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted">Account</span>
        <span className="block truncate text-sm text-ink" title={email}>
          {email}
        </span>
      </span>
    </div>
  );
}
