/** Path of the built widget (packages/frontend/dist-widget/body-viewer.html). */
export declare const WIDGET_HTML: string;
/** Writes src/mcp/widget/bodyViewerHtml.generated.ts; returns whether the real widget was embedded. */
export declare function embedWidget(options?: { require?: boolean }): boolean;
/** Re-embeds whenever the built widget changes (dev only). */
export declare function watchWidget(): void;
