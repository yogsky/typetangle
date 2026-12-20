// elysia-openapi#362: partial Scalar config rejected once @scalar/types resolves
import { openapi } from "@elysiajs/openapi";
export const plugin = openapi({
  provider: "scalar",
  scalar: { hideModels: true, hideClientButton: true },
});
