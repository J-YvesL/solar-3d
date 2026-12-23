// @ts-check
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { base, prettier, restrict, THREE, REACT } from "../../eslint.base.mjs";

// Layers (doc 04): domain/ → three/ and api/ → react/. THREE and REACT match a folder of that
// name at any depth, so they also refuse the three/ and react/ layers, by relative path or
// through #src.
export default tseslint.config(
  ...base,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  restrict(
    ["src/domain/**/*.ts"],
    [
      THREE,
      REACT,
      {
        regex: "^(#src/|(\\./)?\\.\\./(.*/)?)api(/|$)",
        message: "domain/ must not import from api/",
      },
    ],
  ),
  restrict(["src/three/**/*.ts"], [REACT]),
  restrict(["src/api/**/*.ts"], [THREE, REACT]),
  prettier,
);
