import type { ReactNode } from "react";

/** One labelled row of the card's fact list. */
export function FactRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="fact-row">
      <span className="fact-label">{label}</span>
      <span className="fact-value">{value}</span>
    </div>
  );
}
