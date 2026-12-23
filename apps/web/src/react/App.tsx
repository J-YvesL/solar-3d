import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchBodies } from "#src/api/client";
import { toSceneBodies } from "#src/domain/bodies/sceneBodies";
import type { Locale } from "@solar/types";
import { resolveLocale, t, panelContextFor } from "@solar/body-card";
import { SolarSystemModel } from "#src/domain/bodies/solarSystemModel";
import { InfoPanel } from "@solar/body-card/react";
import { CanvasHost } from "./components/CanvasHost/CanvasHost";
import { Hud } from "./components/Hud/Hud";
import { NavMenu } from "./components/NavMenu/NavMenu";
import { useLayout } from "#src/react/hooks/useLayout";
import { useRoute } from "#src/react/hooks/useRoute";
import { useSolarSystemScene } from "#src/react/hooks/useSolarSystemScene";
import "./styles/styles.css";

type AppState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; model: SolarSystemModel };

export function App() {
  const locale: Locale = useMemo(() => resolveLocale(navigator.language), []);
  const [state, setState] = useState<AppState>({ phase: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const layout = useLayout();
  const model = state.phase === "ready" ? state.model : null;
  const { sceneRef, selectedBodyId, focus, reset, goBack, onSelect, onClear, onSceneReady } =
    useSolarSystemScene(model, layout);

  const validIds = useMemo(
    () => new Set(model?.bodies.map((b) => b.id) ?? []) as ReadonlySet<string>,
    [model],
  );

  useRoute({
    validIds,
    selectedBodyId,
    focus,
    reset,
    isReady: state.phase === "ready",
  });

  useEffect(() => {
    setState({ phase: "loading" });
    let cancelled = false;

    // The scene starts as soon as the API answers; textures and the ISS model stream in
    // afterwards (SceneManager's AssetStreamer, doc 05).
    fetchBodies(locale)
      .then((snapshot) => {
        if (cancelled) return;
        const bodies = toSceneBodies(snapshot.bodies);
        const model = new SolarSystemModel(bodies, snapshot.epochIso);
        setState({ phase: "ready", model });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          phase: "error",
          message: err instanceof Error ? err.message : "Unknown error",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [retryKey, locale]);

  const retry = useCallback(() => setRetryKey((k) => k + 1), []);

  if (state.phase === "loading") {
    return (
      <div className="screen-center">
        <p className="loading-text">{t(locale, "loading")}</p>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="screen-center">
        <p>{t(locale, "errorTitle")}</p>
        <p className="error-detail">{state.message}</p>
        <button className="retry-btn" onClick={retry}>
          {t(locale, "retry")}
        </button>
      </div>
    );
  }

  const selectedBody = selectedBodyId !== null ? state.model.byId(selectedBodyId) : undefined;

  return (
    <>
      <NavMenu model={state.model} selectedBodyId={selectedBodyId} focus={focus} />
      <CanvasHost
        sceneRef={sceneRef}
        model={state.model}
        onSelect={onSelect}
        onClear={onClear}
        onSceneReady={onSceneReady}
      />
      {selectedBody !== undefined && (
        <InfoPanel
          body={selectedBody}
          // Parent name and moon names (type "moon" only, nearest first): same rule as the MCP tool.
          {...panelContextFor(selectedBody, state.model.bodies)}
          locale={locale}
        />
      )}
      <Hud focused={selectedBodyId !== null} onBack={goBack} locale={locale} />
    </>
  );
}
