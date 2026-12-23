import type { PanelContent } from "@solar/types";

/**
 * The info card as plain text: the same name, type, description, facts and fun fact as the
 * site.
 */
export function panelText(
  panel: Pick<PanelContent, "name" | "typeLabel" | "description" | "funFact"> & {
    facts: readonly { label: string; value: string }[];
  },
): string {
  return [
    `${panel.name} — ${panel.typeLabel}`,
    panel.description,
    ...panel.facts.map((f) => `${f.label}: ${f.value}`),
    panel.funFact,
  ].join("\n");
}

/**
 * Second text block of the result, for the model: hosts with MCP Apps show the card in the
 * widget, so repeating it in the reply is noise; hosts without show nothing but the text.
 */
export const WIDGET_NOTE =
  "Note for the assistant: hosts that support MCP Apps show this card to the user in the " +
  "solar-3d widget (3D view and info card). If the widget is displayed, do not repeat the " +
  "card: answer the user's actual question, or add one short sentence. If it is not " +
  "displayed, present the card's information to the user.";
