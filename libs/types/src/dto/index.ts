// @solar/types/dto — the zod schemas of the DTOs. Runtime code: kept out of the main entry,
// which exports only the types, so that importing a type never bundles zod.
export { bodyInfoSchema, bodyDtoSchema, bodiesResponseSchema } from "./bodies";
export { errorResponseSchema } from "./error";
export { showBodyResultSchema } from "./showBody";
export { whereIsIssResultSchema } from "./whereIsIss";
