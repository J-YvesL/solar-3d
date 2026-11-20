/** The info-card content, as `show_body` returns it and the panel renders it (doc 06). */
export type FactKey =
  | "composition"
  | "radius"
  | "orbitalPeriod"
  | "dayLength"
  | "distance"
  | "moons";

export interface Fact {
  key: FactKey;
  label: string;
  value: string;
}

/** Everything the info panel shows about a body, already localized and formatted. */
export interface PanelContent {
  name: string;
  typeLabel: string;
  /** Badge color (the body's display color). */
  color: string;
  description: string;
  facts: Fact[];
  funFact: string;
  /** Earth only: the site appends a live "your local time" row after the facts. */
  showLocalTime: boolean;
}
