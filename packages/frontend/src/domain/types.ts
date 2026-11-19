import type { BodyDto } from "@solar/shared";

// isPlanetLike lives in @solar/shared/text (also used by the info-panel content);
// re-exported here so the site's layers keep importing it from domain/.
export { isPlanetLike } from "@solar/shared/text";

export type ViewMode = "system" | "focused";

export interface Body extends BodyDto {
  /** Scaled display radius for Three.js scene (doc 05). */
  displayRadius: number;
  /** Scaled orbit radius for Three.js scene (doc 05). Null for the sun. */
  orbitDisplayRadius: number | null;
}
