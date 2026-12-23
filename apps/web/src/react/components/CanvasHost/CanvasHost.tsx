import { useEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { SolarSystemModel } from "#src/domain/bodies/solarSystemModel";
import { SceneManager } from "#src/three/SceneManager";
import "./canvasHost.css";

interface Props {
  sceneRef: MutableRefObject<SceneManager | null>;
  model: SolarSystemModel;
  onSelect: (bodyId: string) => void;
  onClear: () => void;
  onSceneReady: () => void;
}

export function CanvasHost({ sceneRef, model, onSelect, onClear, onSceneReady }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // containerRef.current is guaranteed non-null immediately after mount (doc 07)
    const scene = new SceneManager(containerRef.current!, model);
    sceneRef.current = scene;
    const off1 = scene.onBodySelected(onSelect);
    const off2 = scene.onSelectionCleared(onClear);
    onSceneReady();
    return () => {
      off1();
      off2();
      scene.dispose();
      sceneRef.current = null;
    };
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={containerRef} className="canvas-host" />;
}
