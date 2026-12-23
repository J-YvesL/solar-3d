# @solar/body-card

[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React 18](https://img.shields.io/badge/React-18-087EA4?logo=react&logoColor=white)](https://react.dev)
[![Vitest 4](https://img.shields.io/badge/tested_with-Vitest_4-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](../../LICENSE)

Everything the info card of a body says: texts, translations, value formats and the order of the facts. The site and the MCP widget show it as a React component, and the MCP tool `show_body` also writes it as plain text for agents.

## What it does

| Entry | What you get |
|---|---|
| `@solar/body-card` | Pure TypeScript: the card content (`buildPanelContent`, `panelContextFor`), the bodies' texts (`bodyInfo`, `localizeBodies`), the UI strings (`t`), the locales (`resolveLocale`, `isLocale`), rules about kinds of bodies (`moonsOf`, `isPlanetLike`, …) and the texture credit |
| `@solar/body-card/react` | `InfoPanel`, the card as a React component, with its CSS |

Five languages: `en`, `fr`, `es`, `it` and `de`.

```ts
import type { Body } from "@solar/types";
import { buildPanelContent, localizeBodies, panelContextFor } from "@solar/body-card";

/** `bodies`: all of them, as computeBodyStates() of @solar/ephemeris returns them. */
export function marsCard(bodies: Body[]) {
  const french = localizeBodies(bodies, "fr");
  const mars = french.find((b) => b.id === "mars");
  if (mars === undefined) throw new Error("No Mars");
  return buildPanelContent(mars, panelContextFor(mars, french), "fr");
}
```

```jsonc
{
  "name": "Mars",
  "typeLabel": "planète",
  "color": "#C1572D",
  "description": "La planète rouge, un monde désertique froid …", // shortened here
  "facts": [
    // … composition, then:
    { "key": "radius", "label": "Rayon", "value": "3 390 km" },
    { "key": "orbitalPeriod", "label": "Période orbitale", "value": "687 jours" },
    { "key": "dayLength", "label": "Durée du jour (rotation)", "value": "25 heures" },
    { "key": "distance", "label": "Distance au Soleil", "value": "227 939 366 km" },
    { "key": "moons", "label": "Lunes", "value": "Phobos, Déimos" }
  ],
  "funFact": "Olympus Mons sur Mars mesure environ 2,5 fois la hauteur du mont Everest.",
  "showLocalTime": false
}
```

## How it works

![The site and the MCP widget render InfoPanel, which calls buildPanelContent; the show_body tool calls buildPanelContent directly and writes the result as plain text](architecture.svg)

- **One source for the card.** A change here shows on the site, in the widget and in the `show_body` text.
- **Two entries.** The main one has no React, so the Workers import the texts without bundling it. Lint forbids it to import `react/`.
- **English is the base.** A body carries its English texts; `localizeBodies()` swaps in the name and texts of another language, before the card is built.
- **The host page places the card.** `infoPanel.css` holds the look only; position and size are set by the site and by the widget.

## How it is organised

```
src/
├── index.ts          # the pure entry
├── credits.ts        # texture attribution
├── i18n/             # locales, t(), one UI dictionary per language in dictionaries/
├── bodies/           # rules about kinds of bodies (planet-like, moons of a planet)
├── card/             # panelContent.ts (the card) and format.ts (numbers, durations)
├── texts/            # bodyInfo.ts (English), localized/ (the four others), localize.ts
└── react/            # the ./react entry: InfoPanel.tsx, its rows and infoPanel.css
```

To add a UI string:

1. Add its key to `UiKey` in `i18n/dictionaries/types.ts`.
2. Add it to the five dictionaries (a missing one is a type error).
3. Read it with `t(locale, key)`.

To change the text of a body, edit `texts/bodyInfo.ts` and the four files of `texts/localized/`.

## Commands

From the repo root, after `pnpm install`:

```bash
pnpm --filter @solar/body-card test
pnpm --filter @solar/body-card typecheck
pnpm --filter @solar/body-card lint
```

The lib has no build step: apps compile its source.

## Learn more

- [Card content and layout](../../docs/06-interactions-ui-spec.md)
- [Languages, UI strings and translation rules](../../docs/09-i18n.md)
- [English texts and their sources](../../docs/03-astronomical-data.md)
- [Libs and their entries](../../docs/01-architecture.md)
- [Rules for changing this code](CLAUDE.md)
