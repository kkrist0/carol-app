import logo from "../../assets/tmdb.svg";

/** Attribuzione richiesta dai termini di TMDB: logo non modificato e frase in inglese, così com'è. */
export const CreditoTmdb = () => (
  <p className="flex items-center gap-3 text-xs text-muted">
    <img src={logo} alt="TMDB" className="h-3 w-auto shrink-0" />
    <span lang="en">This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</span>
  </p>
);
