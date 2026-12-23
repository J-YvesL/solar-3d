import type { Body, Locale } from "@solar/types";
import { panelContextFor } from "@solar/body-card";
// The lib before the site CSS: bodyPanel.css must come after infoPanel.css in the cascade.
import { InfoPanel } from "@solar/body-card/react";
import "./bodyPanel.css";

interface Props {
  body: Body;
  bodies: readonly Body[];
  locale: Locale;
}

/** The lib's InfoPanel with the site's placement and card sizing (doc 06). */
export function BodyPanel({ body, bodies, locale }: Props) {
  return (
    <InfoPanel
      body={body}
      // Parent name and moon names (type "moon" only, nearest first): same rule as the MCP tool.
      {...panelContextFor(body, bodies)}
      locale={locale}
    />
  );
}
