export function contactFullName(contact) {
  return [contact?.nome, contact?.cognome]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(" ");
}

export function creditPersonKey(name, email) {
  const normalizedName = String(name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("it-IT");
  const normalizedEmail = String(email || "").trim().toLocaleLowerCase("it-IT");
  return JSON.stringify([normalizedName, normalizedEmail]);
}
