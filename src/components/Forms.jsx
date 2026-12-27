const FIELD = "w-full rounded-[10px] border border-edge bg-raised px-3 py-2 text-[15px] text-ink outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent-soft";

export const Input = (props) => <input {...props} className={`${FIELD} ${props.className || ""}`} />;
export const Select = (props) => <select {...props} className={`${FIELD} [&>option]:bg-raised ${props.className || ""}`} />;
export const Label = ({ children }) => <label className="mb-1.5 block text-sm text-muted">{children}</label>;
