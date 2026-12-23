// What a UI dictionary holds (doc 09): the keys, and one language's strings.

export type UiKey =
  | "loading"
  | "errorTitle"
  | "retry"
  | "back"
  | "hint"
  | "localTime"
  | "composition"
  | "radius"
  | "orbitalPeriod"
  | "dayLength"
  | "distanceFromSun"
  | "distanceFromParent"
  | "moons"
  | "minutes"
  | "hours"
  | "days"
  | "years"
  | "meters"
  | "typeStar"
  | "typePlanet"
  | "typeDwarfPlanet"
  | "typeMoon"
  | "typeSatellite"
  | "madeBy"
  | "widgetLoading"
  | "widgetError"
  | "openInSite"
  | "issMapError"
  | "issLive"
  | "compassN"
  | "compassS"
  | "compassE"
  | "compassW";

/** One language's UI strings: a missing key is a type error. */
export type Dict = Record<UiKey, string>;
