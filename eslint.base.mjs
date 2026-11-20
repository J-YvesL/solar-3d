// @ts-check
// Shared ESLint setup of every app and lib (doc 07). Each package's eslint.config.mjs adds
// its own layer rules with `restrict()`.
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import prettierConfig from "eslint-config-prettier";

export const base = [eslint.configs.recommended, ...tseslint.configs.recommended];
export const prettier = prettierConfig;

/** Imports a group of files must not use. */
export const THREE = { group: ["three", "three/*"], message: "no three here (doc 01)" };
export const REACT = {
  group: ["react", "react-dom", "react/*", "react-dom/*"],
  message: "no react here (doc 01)",
};

/** `no-restricted-imports` on `files` for the given patterns. */
export function restrict(files, patterns) {
  return { files, rules: { "no-restricted-imports": ["error", { patterns }] } };
}
