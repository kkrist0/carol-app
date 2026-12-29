import { TxRow } from "./TxRow";
import { eur, fmtDate } from "../../utils/helpers";

export function TxList({ txs, catById, accById, onEdit, selected }) {
  return (
    <div>
      {txs.map((t, i) => {
        const date = fmtDate(t.data);
        const showDate = i === 0 || date !== fmtDate(txs[i - 1].data);

        return (
          <div key={t.id}>
            {showDate && <h3 className={`pb-1 text-sm font-semibold text-muted ${i === 0 ? "" : "mt-2 border-t border-line pt-4"}`}>{date}</h3>}
            <TxRow t={t} c={catById[t.categoria]} conto={accById[t.conto]} contoDest={accById[t.contoDest]} onEdit={onEdit} importo={eur(t.importo)} selected={selected?.has(t.id) ?? (selected ? false : undefined)} />
          </div>
        );
      })}
    </div>
  );
}
