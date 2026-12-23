# @solar/body-card — everything a body's card says

The single source of the texts shown about a body, on the site, in the MCP widget and in the `show_body` text fallback.

| Entry | What | Rule |
|---|---|---|
| `.` (`src/index.ts`) | `SUPPORTED_LOCALES`, `isLocale`, `resolveLocale`; UI dictionaries + `t()`; formatters; `buildPanelContent()`, `panelContextFor()`; bodies' English texts `bodyInfo` and translations `localizeBodies()` (`src/texts/`) | pure TS: no `three`, no `react` — the Workers import it |
| `./react` (`src/react/`) | `InfoPanel` + `infoPanel.css` (the card look) | `react` peer, no `three` |

- Docs: UI strings, languages and translation rules in doc 09; card content and layout in doc 06; the English texts and their sources in doc 03 (Table 4).
- A new UI string goes into all five dictionaries (a test checks completeness); a body text change goes into `texts/bodyInfo.ts` and the four `texts/localized/*.ts`.
- Commands: `pnpm --filter @solar/body-card test`, `lint`, `typecheck`. The data tests that cross with the body tables (`data/bodies.test.ts`) live in `@solar/ephemeris`.

## Pitfalls

- Never import `./react` from the pure entry: the Workers would bundle React (lint blocks it).
- Placement and size of the card belong to the host page (site `bodyPanel.css`, widget `bodyViewer.css`), not to `infoPanel.css`.
