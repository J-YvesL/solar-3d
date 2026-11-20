// @ts-check
import tseslint from "typescript-eslint";
import { base, prettier, restrict, THREE, REACT } from "../../eslint.base.mjs";

export default tseslint.config(...base, restrict(["src/**/*.ts"], [THREE, REACT]), prettier);
