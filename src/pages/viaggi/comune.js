

export function travelExpenseCategory(transaction, categoriesById) {
  const category = categoriesById[transaction.categoria];
  return {
    nome: transaction.sottocategoria || category?.nome || "Viaggi",
    colore: category?.colore || "#FDBA74",
  };
}

export const CONTINENT_COLORS = { Europa: "#38BDF8", Asia: "#FB7185", Africa: "#A78BFA", "Nord America": "#FB923C", "Sud America": "#4ADE80", Oceania: "#F472B6", Antartide: "#94A3B8" };

export const CONTINENTS = ["Europa", "Asia", "Africa", "Nord America", "Sud America", "Oceania"];

export const CONTINENT_VIEW = { Europa: { lat: 50, lng: 15 }, Asia: { lat: 30, lng: 95 }, Africa: { lat: 5, lng: 20 }, "Nord America": { lat: 40, lng: -100 }, "Sud America": { lat: -18, lng: -60 }, Oceania: { lat: -20, lng: 150 } };

/* tinte terra: ogni continente ha una sua sfumatura, così la mappa si legge a colpo d'occhio */
export const CONTINENT_LAND = { Europa: "#1C2A3E", Asia: "#31212D", "Nord America": "#312A1E", "Sud America": "#1E3127", Africa: "#28213A", Oceania: "#301D2F", Antartide: "#1C222E" };

export const PIN_PATH = "M0 0c-4.6-6-6.7-8.6-6.7-11.5a6.7 6.7 0 1 1 13.4 0C6.7-8.6 4.6-6 0 0z";
