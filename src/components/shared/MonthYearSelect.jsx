import { MESI, YEAR_MAX, YEAR_MIN } from "../../config/constants";
import { parseMk, mkOf } from "../../utils/helpers";
import { Select } from "../ui/Forms";

export function MonthYearSelect({ value, onChange, minYear = YEAR_MIN }) {
  const { y, m } = parseMk(value);
  return (
    <div className="flex gap-1.5">
      <Select value={m} onChange={(e) => onChange(mkOf(y, Number(e.target.value)))} className="!w-auto">{MESI.map((l, i) => <option key={i} value={i}>{l}</option>)}</Select>
      <Select value={y} onChange={(e) => onChange(mkOf(Number(e.target.value), m))} className="!w-auto">{Array.from({ length: YEAR_MAX - minYear + 1 }, (_, i) => minYear + i).map((yy) => <option key={yy} value={yy}>{yy}</option>)}</Select>
    </div>
  );
}