// First import: the reset comes before every other site rule.
import "./styles/base.css";
import { useMemo } from "react";
import type { Locale } from "@solar/types";
import { resolveLocale } from "@solar/body-card";
import { BodyPanel } from "./components/BodyPanel/BodyPanel";
import { CanvasHost } from "./components/CanvasHost/CanvasHost";
import { ErrorScreen } from "./components/ErrorScreen/ErrorScreen";
import { Hud } from "./components/Hud/Hud";
import { LoadingScreen } from "./components/LoadingScreen/LoadingScreen";
import { NavMenu } from "./components/NavMenu/NavMenu";
import { useBodies } from "#src/react/hooks/useBodies";
import { useLayout } from "#src/react/hooks/useLayout";
import { useRoute } from "#src/react/hooks/useRoute";
import { useSolarSystemScene } from "#src/react/hooks/useSolarSystemScene";

export function App() {
  const locale: Locale = useMemo(() => resolveLocale(navigator.language), []);
  const { state, retry } = useBodies(locale);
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

  if (state.phase === "loading") {
    return <LoadingScreen locale={locale} />;
  }

  if (state.phase === "error") {
    return <ErrorScreen message={state.message} onRetry={retry} locale={locale} />;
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
        <BodyPanel body={selectedBody} bodies={state.model.bodies} locale={locale} />
      )}
      <Hud focused={selectedBodyId !== null} onBack={goBack} locale={locale} />
    </>
  );
}
