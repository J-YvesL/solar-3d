// @ts-check
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { base, prettier, restrict, THREE, REACT } from "../../eslint.base.mjs";

// The main entry is pure TypeScript, so the Workers import the texts without react; only
// react/ (the @solar/body-card/react entry) uses react. Neither uses three.
const toReact = {
  group: ["./react", "./react/*", "../react", "../react/*"],
  message: "the pure entry must not import react/",
};

export default tseslint.config(
  ...base,
  {
    files: ["src/react/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  restrict(["src/*.ts", "src/texts/**/*.ts"], [THREE, REACT, toReact]),
  restrict(["src/react/**/*.{ts,tsx}"], [THREE]),
  prettier,
);
