// @ts-check
import tseslint from "typescript-eslint";
import { base, prettier, restrict, THREE, REACT } from "../../eslint.base.mjs";

// Pure TypeScript: no three, no react (libs/CLAUDE.md).
export default tseslint.config(...base, restrict(["src/**/*.ts"], [THREE, REACT]), prettier);
