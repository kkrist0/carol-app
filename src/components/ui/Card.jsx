export const Card = ({ children, className = "", hover = false }) => (
  <div className={`rounded-2xl bg-card shadow-card ${hover ? "transition-shadow hover:shadow-raised" : ""} ${className}`}>
    {children}
  </div>
);
