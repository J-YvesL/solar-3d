import { InfoPanel } from "@solar/shared/react";
import type { ShowBodyResult } from "@solar/shared";
import { BodyCanvas } from "./BodyCanvas";

/** Same credit as the site footer (doc 08): the textures are CC BY 4.0. */
export const TEXTURES_CREDIT_URL = "https://www.solarsystemscope.com/textures/";

interface Props {
  /** The latest `show_body` result; null until the host sends one. */
  result: ShowBodyResult | null;
  /** Opens a URL through the host (a sandboxed view cannot open windows itself). */
  openLink: (url: string) => void;
}

/**
 * The MCP App view of `show_body`: the body in 3D next to the site's info panel (stacked
 * when narrow), then the texture credit.
 */
export function Widget({ result, openLink }: Props) {
  if (result === null) return null;
  return (
    <main className="widget">
      <div className="widget-body">
        <BodyCanvas result={result} />
        <InfoPanel
          key={result.body.id}
          body={result.body}
          parentName={result.parent?.name ?? null}
          moonNames={result.moons.map((m) => m.name)}
          locale={result.lang}
        />
      </div>
      <footer className="widget-footer">
        <a
          href={TEXTURES_CREDIT_URL}
          onClick={(event) => {
            event.preventDefault();
            openLink(TEXTURES_CREDIT_URL);
          }}
        >
          Textures: Solar System Scope (CC BY 4.0)
        </a>
      </footer>
    </main>
  );
}
