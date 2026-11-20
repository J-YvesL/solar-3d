import type { Locale } from "@solar/contracts";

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

type Dict = Record<UiKey, string>;

const dicts: Record<Locale, Dict> = {
  en: {
    loading: "Loading the solar system…",
    errorTitle: "Could not load the solar system.",
    retry: "Retry",
    back: "Back",
    hint: "Click a planet to explore — drag to rotate, scroll to zoom",
    localTime: "Your local time",
    composition: "Composition",
    radius: "Radius",
    orbitalPeriod: "Orbital period",
    dayLength: "Day length (rotation)",
    distanceFromSun: "Distance from Sun",
    distanceFromParent: "Distance from {parent}",
    moons: "Moons",
    minutes: "min",
    hours: "hours",
    days: "days",
    years: "years",
    meters: "m",
    typeStar: "star",
    typePlanet: "planet",
    typeDwarfPlanet: "dwarf planet",
    typeMoon: "moon",
    typeSatellite: "satellite",
    madeBy: "Made by {author} with ❤️",
    widgetLoading: "Loading…",
    widgetError: "This body couldn't be shown.",
    openInSite: "Open in solar-3d",
    issMapError: "The ISS position couldn't be shown.",
    issLive: "Live",
    compassN: "N",
    compassS: "S",
    compassE: "E",
    compassW: "W",
  },
  fr: {
    loading: "Chargement du système solaire…",
    errorTitle: "Impossible de charger le système solaire.",
    retry: "Réessayer",
    back: "Retour",
    hint: "Cliquez sur une planète pour l’explorer — glissez pour pivoter, molette pour zoomer",
    localTime: "Votre heure locale",
    composition: "Composition",
    radius: "Rayon",
    orbitalPeriod: "Période orbitale",
    dayLength: "Durée du jour (rotation)",
    distanceFromSun: "Distance au Soleil",
    distanceFromParent: "Distance à {parent}",
    moons: "Lunes",
    minutes: "min",
    hours: "heures",
    days: "jours",
    years: "ans",
    meters: "m",
    typeStar: "étoile",
    typePlanet: "planète",
    typeDwarfPlanet: "planète naine",
    typeMoon: "lune",
    typeSatellite: "satellite",
    madeBy: "Réalisé par {author} avec ❤️",
    widgetLoading: "Chargement…",
    widgetError: "Impossible d’afficher cet astre.",
    openInSite: "Ouvrir dans solar-3d",
    issMapError: "Impossible d’afficher la position de l’ISS.",
    issLive: "En direct",
    compassN: "N",
    compassS: "S",
    compassE: "E",
    compassW: "O",
  },
  es: {
    loading: "Cargando el sistema solar…",
    errorTitle: "No se pudo cargar el sistema solar.",
    retry: "Reintentar",
    back: "Volver",
    hint: "Haz clic en un planeta para explorarlo — arrastra para rotar, rueda para hacer zoom",
    localTime: "Tu hora local",
    composition: "Composición",
    radius: "Radio",
    orbitalPeriod: "Período orbital",
    dayLength: "Duración del día (rotación)",
    distanceFromSun: "Distancia al Sol",
    distanceFromParent: "Distancia a {parent}",
    moons: "Lunas",
    minutes: "min",
    hours: "horas",
    days: "días",
    years: "años",
    meters: "m",
    typeStar: "estrella",
    typePlanet: "planeta",
    typeDwarfPlanet: "planeta enano",
    typeMoon: "luna",
    typeSatellite: "satélite",
    madeBy: "Hecho por {author} con ❤️",
    widgetLoading: "Cargando…",
    widgetError: "No se pudo mostrar este astro.",
    openInSite: "Abrir en solar-3d",
    issMapError: "No se pudo mostrar la posición de la ISS.",
    issLive: "En directo",
    compassN: "N",
    compassS: "S",
    compassE: "E",
    compassW: "O",
  },
  it: {
    loading: "Caricamento del sistema solare…",
    errorTitle: "Impossibile caricare il sistema solare.",
    retry: "Riprova",
    back: "Indietro",
    hint: "Clicca su un pianeta per esplorarlo — trascina per ruotare, rotella per zoomare",
    localTime: "La tua ora locale",
    composition: "Composizione",
    radius: "Raggio",
    orbitalPeriod: "Periodo orbitale",
    dayLength: "Durata del giorno (rotazione)",
    distanceFromSun: "Distanza dal Sole",
    distanceFromParent: "Distanza da {parent}",
    moons: "Lune",
    minutes: "min",
    hours: "ore",
    days: "giorni",
    years: "anni",
    meters: "m",
    typeStar: "stella",
    typePlanet: "pianeta",
    typeDwarfPlanet: "pianeta nano",
    typeMoon: "luna",
    typeSatellite: "satellite",
    madeBy: "Realizzato da {author} con ❤️",
    widgetLoading: "Caricamento…",
    widgetError: "Impossibile mostrare questo corpo celeste.",
    openInSite: "Apri in solar-3d",
    issMapError: "Impossibile mostrare la posizione della ISS.",
    issLive: "In diretta",
    compassN: "N",
    compassS: "S",
    compassE: "E",
    compassW: "O",
  },
  de: {
    loading: "Sonnensystem wird geladen…",
    errorTitle: "Das Sonnensystem konnte nicht geladen werden.",
    retry: "Erneut versuchen",
    back: "Zurück",
    hint: "Klicke auf einen Planeten — ziehen zum Drehen, scrollen zum Zoomen",
    localTime: "Deine Ortszeit",
    composition: "Zusammensetzung",
    radius: "Radius",
    orbitalPeriod: "Umlaufzeit",
    dayLength: "Tageslänge (Rotation)",
    distanceFromSun: "Abstand zur Sonne",
    distanceFromParent: "Abstand zu {parent}",
    moons: "Monde",
    minutes: "min",
    hours: "Stunden",
    days: "Tage",
    years: "Jahre",
    meters: "m",
    typeStar: "Stern",
    typePlanet: "Planet",
    typeDwarfPlanet: "Zwergplanet",
    typeMoon: "Mond",
    typeSatellite: "Satellit",
    madeBy: "Erstellt von {author} mit ❤️",
    widgetLoading: "Wird geladen…",
    widgetError: "Dieser Himmelskörper konnte nicht angezeigt werden.",
    openInSite: "In solar-3d öffnen",
    issMapError: "Die Position der ISS konnte nicht angezeigt werden.",
    issLive: "Live",
    compassN: "N",
    compassS: "S",
    compassE: "O",
    compassW: "W",
  },
};

/** Returns the localized string for `key`, replacing `{placeholder}` tokens from `params`. */
export function t(locale: Locale, key: UiKey, params?: Record<string, string>): string {
  let s = dicts[locale][key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      s = s.replace(`{${k}}`, v);
    }
  }
  return s;
}
