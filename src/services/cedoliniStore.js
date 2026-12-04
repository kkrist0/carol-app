import { CEDOLINO_PREFIX } from "../config/constants";
import { storage } from "./storage";

export const cedoliniStore = {
  async leggi(payslipId) {
    try {
      const saved = await storage.get(CEDOLINO_PREFIX + payslipId);
      return saved?.value ? JSON.parse(saved.value) : null;
    } catch {
      return null;
    }
  },
  async salva(payslipId, file) {
    const data = await this._prepara(file);
    await storage.set(CEDOLINO_PREFIX + payslipId, JSON.stringify(data));
    return { tipo: "file", nome: file.name, mime: data.mime, dimensione: data.dimensione };
  },
  async elimina(payslipId) {
    try {
      await storage.delete(CEDOLINO_PREFIX + payslipId);
    } catch {
      // Local attachment cleanup is best-effort if the browser storage is unavailable.
    }
  },
  async _prepara(file) {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error("Il file supera i 4 MB: riducilo o usa un link esterno.");
    }
    if (!file.type.startsWith("image/")) {
      const data = await this._base64(file);
      return { mime: file.type || "application/pdf", nome: file.name, dimensione: file.size, dati: data };
    }
    const data = await this._comprimiImmagine(file);
    return { mime: "image/jpeg", nome: file.name, dimensione: Math.round((data.length * 3) / 4), dati: data };
  },
  _base64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("Impossibile leggere il file."));
      reader.readAsDataURL(file);
    });
  },
  _comprimiImmagine(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const max = 1800;
          const scale = Math.min(1, max / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.78).split(",")[1]);
        };
        image.onerror = () => reject(new Error("Immagine non leggibile."));
        image.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error("Impossibile leggere il file."));
      reader.readAsDataURL(file);
    });
  },
  dataUrl(data) {
    return `data:${data.mime};base64,${data.dati}`;
  },
};
