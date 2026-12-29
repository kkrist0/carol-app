export const Card = ({ children, className = "", hover = false }) => (
  <div className={`rounded-2xl border border-line bg-card shadow-card ${hover ? "transition-colors hover:border-edge" : ""} ${className}`}>
    {children}
  </div>
);
