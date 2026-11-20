import "./zodJitless";
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "@modelcontextprotocol/ext-apps";
import { Widget } from "./Widget";
import type { ShowBodyResult } from "@solar/shared";
import { parseShowBodyResult } from "./showBodyResult";
import "./widget.css";

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");
const root = ReactDOM.createRoot(container);

const app = new App({ name: "solar-3d body viewer", version: __APP_VERSION__ });

function openLink(url: string): void {
  void app.openLink({ url });
}

function render(result: ShowBodyResult | null): void {
  if (result !== null) document.documentElement.lang = result.lang;
  root.render(
    <React.StrictMode>
      <Widget result={result} openLink={openLink} />
    </React.StrictMode>,
  );
}

// Every result replaces the previous one, so successive calls reuse the same view.
app.addEventListener("toolresult", (params) => {
  if (params.isError === true) return;
  const result = parseShowBodyResult(params.structuredContent);
  if (result !== null) render(result);
});

render(null);
void app.connect();
