import { useEffect, useRef } from "react";
import type { ShowBodyResult } from "@solar/contracts";
import { BodyView } from "./scene/BodyView";

interface Props {
  result: ShowBodyResult;
  /** Inline in the conversation (true) or fullscreen (false): touch scrolling vs free rotation. */
  inline: boolean;
}

/** Hosts the widget's 3D view: one BodyView for the widget's life, fed each new result. */
export function BodyCanvas({ result, inline }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<BodyView | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    // body[data-view] tells a test bench which body is on screen (rendered once).
    const view = new BodyView(container, () => {
      document.body.dataset["view"] = view.bodyId ?? "";
    });
    viewRef.current = view;
    return () => {
      view.dispose();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    void viewRef.current?.show(result);
  }, [result]);

  useEffect(() => {
    viewRef.current?.setInline(inline);
  }, [inline]);

  return <div className="widget-view" ref={containerRef} />;
}
