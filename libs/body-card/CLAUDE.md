# @solar/body-card — everything a body's card says

The single source of the texts shown about a body, on the site, in the MCP widget and in the `show_body` text fallback.
Overview for a newcomer: `README.md`.

| Entry | What | Rule |
|---|---|---|
| `.` (`src/index.ts`) | `SUPPORTED_LOCALES`, `isLocale`, `resolveLocale`; UI dictionaries + `t()`; body-kind rules (`bodies/bodyKind.ts`); `buildPanelContent()`, `panelContextFor()`; `TEXTURES_CREDIT`; bodies' English texts `bodyInfo` and translations `localizeBodies()` | pure TS: no `three`, no `react` — the Workers import it |
| `./react` (`src/react/`) | `InfoPanel` + `infoPanel.css` (the card look) | `react` peer, no `three` |

Folders of `src/` (`index.ts`, `credits.ts` and `css.d.ts` stay at its root):

| Folder | What |
|---|---|
| `i18n/` | `locale.ts`; `strings.ts` (`t()`); one UI dictionary per language in `dictionaries/`, their keys (`UiKey`) in `dictionaries/types.ts` |
| `bodies/` | `bodyKind.ts`: the rules about the kinds of bodies |
| `card/` | `panelContent.ts` (the card content) and `format.ts` (its value formatters) |
| `texts/` | `bodyInfo.ts` (English), `localized/` and `localize.ts` |
| `react/` | `InfoPanel.tsx`, its rows (`FactRow`, `LocalTimeRow`, `MoonButtons`) and `infoPanel.css` |

A file of another folder is imported through `#src/*` (`package.json` `imports`), a file of the same folder with `./`; the alias only resolves `.ts` files.

- Docs: UI strings, languages and translation rules in doc 09; card content and layout in doc 06; the English texts and their sources in doc 03 (Table 4).
- A new UI string goes into `UiKey` and all five `i18n/dictionaries/` (a missing key is a type error); a body text change goes into `texts/bodyInfo.ts` and the four `texts/localized/*.ts`.
- Commands: `pnpm --filter @solar/body-card test`, `lint`, `typecheck`. The data tests that cross with the body tables (`data/bodies.test.ts`) live in `@solar/ephemeris`.

## Pitfalls

- Never import `react/` from the pure entry, that is anything else in `src/`: the Workers would bundle React (lint blocks it).
- Placement and size of the card belong to the host page (site `bodyPanel.css`, widget `bodyViewer.css`), not to `infoPanel.css`.
