export function getSharedLogoDevKey() {
  return (import.meta.env.VITE_LOGODEV_TOKEN || "").trim();
}

export function getGlobalLogoDevKey() {
  return getSharedLogoDevKey();
}

export function hasLogoDevKey() {
  return Boolean(getSharedLogoDevKey());
}

/**
 * Genera l'URL per il logo dell'azienda tramite Logo.dev
 * Supporta sia nomi di aziende (es. "Netflix") che domini (es. "netflix.com")
 */
export function getCompanyLogoUrl(name, { size = 128, format = "jpg", retina = true, fallback = "monogram" } = {}) {
  if (!name || typeof name !== "string" || !name.trim()) return "";
  const apiKey = getSharedLogoDevKey();
  if (!apiKey) return "";

  const cleanName = name.trim();
  const isDomain = cleanName.includes(".") && !cleanName.includes(" ") && !cleanName.startsWith("@");
  const path = isDomain ? encodeURIComponent(cleanName) : `name/${encodeURIComponent(cleanName)}`;
  
  const params = new URLSearchParams({
    token: apiKey,
    size: String(Math.min(size, 800)),
    format,
    fallback,
  });
  if (retina) params.set("retina", "true");
  
  return `https://img.logo.dev/${path}?${params.toString()}`;
}
