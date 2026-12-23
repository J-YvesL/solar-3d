import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@solar/types";
import { fetchBodies } from "#src/api/client";
import { toSceneBodies } from "#src/domain/bodies/sceneBodies";
import { SolarSystemModel } from "#src/domain/bodies/solarSystemModel";

export type BodiesState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; model: SolarSystemModel };

/** Loads the bodies from the API into the site model; `retry` loads them again. */
export function useBodies(locale: Locale) {
  const [state, setState] = useState<BodiesState>({ phase: "loading" });
  const [retryKey, setRetryKey] = useState(0);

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

  return { state, retry };
}
