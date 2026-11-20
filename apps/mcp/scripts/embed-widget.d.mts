/** The widgets embedded by this script: built file name and exported constant prefix. */
export declare const WIDGETS: readonly { file: string; name: string }[];
/** Writes the generated module; returns the files that were not built (placeholders). */
export declare function embedWidget(options?: { require?: boolean }): string[];
/** Re-embeds whenever a built widget changes (dev only). */
export declare function watchWidget(): void;
