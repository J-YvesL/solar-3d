// @ts-check
import tseslint from "typescript-eslint";
import { base, prettier, restrict, REACT } from "../../eslint.base.mjs";

// WebGL building blocks: three, never react (libs/CLAUDE.md).
export default tseslint.config(
  ...base,
  restrict(
    ["src/**/*.ts"],
    [REACT, { group: ["@solar/body-card/react"], message: "no react here" }],
  ),
  prettier,
);
