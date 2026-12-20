// fastify-zod-openapi#331: params schema rejected by FastifyZodOpenApiSchema
import Fastify from "fastify";
import { z } from "zod";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
const app = Fastify();
export const plantIdParams = z.object({ plantId: z.string() });
app.get("/clients/plants/:plantId/roleMappings", {
  schema: { params: plantIdParams } satisfies FastifyZodOpenApiSchema,
}, async () => ({}));
