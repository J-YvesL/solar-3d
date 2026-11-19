// @ts-check
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import prettierConfig from "eslint-config-prettier";

// Layer rules for the shared sub-modules (doc 04). Each sub-module has its own entry point
// so the Worker can import the types and the texts without pulling three or react.
const THREE = {
  group: ["three", "three/*"],
  message: "this shared sub-module must not import three",
};
const REACT = {
  group: ["react", "react-dom", "react/*"],
  message: "this shared sub-module must not import react",
};
const toThree = {
  group: ["../three", "../three/*"],
  message: "must not import from shared three/",
};
const toReact = {
  group: ["../react", "../react/*"],
  message: "must not import from shared react/",
};

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/react/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    // DTO types (src/*.ts) and texts: pure TypeScript.
    files: ["src/*.ts", "src/text/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [THREE, REACT, toThree, toReact] }] },
  },
  {
    files: ["src/three/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [REACT, toReact] }] },
  },
  {
    files: ["src/react/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: [THREE, toThree] }] },
  },
  prettierConfig,
);
