// @solar/ephemeris — where the bodies are at a given instant (docs 02 and 03), pure
// TypeScript with no runtime dependency: the body tables, Keplerian planets, circular moons,
// rotation, and the ISS from a TLE (J2 propagation, ground point). Fetching the live TLE is
// the Workers' job (@solar/worker-kit).
export type { StaticBody } from "./data/bodies";
export { BODIES } from "./data/bodies";
export { computeBodyStates } from "./state";
export type { ParsedTle, CircularElements } from "./tle";
export {
  parseTle,
  issTleProblem,
  snapshotTle,
  deriveCircularElements,
  raanRateDegPerDay,
  argLatJ2RateDegPerDay,
  EARTH_EQUATORIAL_RADIUS_KM,
} from "./tle";
export type { IssOrbitState } from "./issOrbit";
export { propagateIss } from "./issOrbit";
export type { GroundTrackPoint, IssGroundPoint } from "./issGroundPoint";
export { issGroundPoint, issGroundTrack } from "./issGroundPoint";
