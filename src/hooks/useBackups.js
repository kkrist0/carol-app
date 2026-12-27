import { useCallback, useEffect, useState } from "react";
import { BACKUP_PREFIX, DATA_VERSION, freshData } from "../config/constants";
import { storage } from "../services/storage";
import { convertTripExpenses, todayISO, toCsv } from "../utils/helpers";
import { normalize } from "../utils/normalize";

/** Backup nel browser, esportazione e importazione. */
export function useBackups({ data, setData, page, txs, catById, accById, notify, setConfirmDlg, writeBackup }) {
  const [backups, setBackups] = useState([]);
  const loadBackups = useCallback(async () => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      try {
        const r = await storage?.get(BACKUP_PREFIX + i);
        if (r?.value) {
          const b = JSON.parse(r.value);
          out.push({
            slot: i,
            ts: b.ts,
            n: b.data.transactions.length,
          });
        }
      } catch {
        //ignore the exceptions
      }
    }
    setBackups(out.sort((a, b) => b.ts.localeCompare(a.ts)));
  }, []);

  useEffect(() => {
  if (page === "impostazioni") {
    const timer = setTimeout(() => {
      loadBackups();
    }, 0);

    return () => clearTimeout(timer);
  }
}, [page, loadBackups]);

  const manualBackup = async () => {
    try {
      await writeBackup(data);
      notify("Backup creato");
      loadBackups();
      return true;
    } catch {
      notify("Errore durante il backup");
      return false;
    }
  };

  /* ---------- Backup vecchi: completa i campi e converte le spese di viaggio ---------- */
  const fromBackup = (raw) =>
    normalize(convertTripExpenses({ ...freshData(false), ...raw, version: DATA_VERSION }));

  const restoreBackup = (slot) =>
    setConfirmDlg({
      msg: "Ripristinare questo backup? I dati attuali verranno sostituiti.",
      onOk: async () => {
        try {
          const r = await storage?.get(BACKUP_PREFIX + slot);
          const restored = fromBackup(JSON.parse(r.value).data);
          // prima si legge e poi si salva: la copia nuova può finire proprio in quel posto
          if (!(await manualBackup())) return;
          setData(restored);
          notify("Backup ripristinato");
        } catch {
          notify("Impossibile leggere il backup");
        }
      },
    });

  const download = (name, content, type) => {
    const blob =
      content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportJSON = () =>
    download(
      `C.A.R.O.L.-backup-${todayISO()}.json`,
      JSON.stringify(data, null, 2),
      "application/json"
    );

  const exportCSV = () => {
    const rows = [
      [
        "Data",
        "Tipo",
        "Categoria",
        "Conto",
        "Importo",
        "Metodo",
        "Note",
        "Tag",
        "Conto destinazione",
      ],
    ];
    txs.forEach((t) =>
      rows.push([
        t.data,
        t.tipo,
        catById[t.categoria]?.nome || "",
        accById[t.conto]?.nome || "",
        String(t.importo).replace(".", ","),
        t.metodo || "",
        t.note || "",
        (t.tags || []).join("|"),
        accById[t.contoDest]?.nome || "",
      ])
    );
    download(
      `C.A.R.O.L.-movimenti-${todayISO()}.csv`,
      "\uFEFF" + toCsv(rows),
      "text/csv"
    );
  };

  const importJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.transactions)) throw new Error();
        setConfirmDlg({
          msg: `Importare ${parsed.transactions.length} movimenti? I dati attuali verranno sostituiti (viene creato un backup automatico prima).`,
          onOk: async () => {
            if (!(await manualBackup())) return;
            setData(fromBackup(parsed));
            notify("Dati importati");
          },
        });
      } catch {
        notify("File non valido: atteso un backup JSON di C.A.R.O.L.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return { backups, manualBackup, restoreBackup, exportJSON, exportCSV, importJSON };
}
