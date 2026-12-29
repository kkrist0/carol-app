const MESSAGGI = {
  invalid_credentials: "Email o password non corretti.",
  email_not_confirmed: "Conferma prima l’indirizzo dal link che ti abbiamo inviato.",
  user_already_exists: "Esiste già un account con questa email: accedi.",
  email_exists: "Esiste già un account con questa email: accedi.",
  email_address_invalid: "Indirizzo email non valido.",
  weak_password: "Password troppo debole: almeno 8 caratteri, non tra le più comuni.",
  same_password: "La nuova password deve essere diversa da quella attuale.",
  over_email_send_rate_limit: "Troppe email richieste: riprova tra qualche minuto.",
  over_request_rate_limit: "Troppi tentativi: riprova tra qualche minuto.",
  signup_disabled: "Le registrazioni sono chiuse.",
};

/** Il messaggio da mostrare al posto di quello del servizio di accesso, che è in inglese. */
export function authErrorMessage(error) {
  if (MESSAGGI[error?.code]) return MESSAGGI[error.code];
  if (/failed to fetch|network/i.test(error?.message || "")) return "Nessuna connessione: controlla la rete e riprova.";
  return "Operazione non riuscita. Riprova tra poco.";
}
