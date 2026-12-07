import { z } from "zod";
import { ApiErrorBodySchema, CheckRequestSchema, CheckResultSchema } from "./schemas";

const schema = (s: z.ZodType) => {
  const j = z.toJSONSchema(s, { target: "openapi-3.0", io: "input", unrepresentable: "any" }) as Record<string, unknown>;
  delete j.$schema;
  return j;
};

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: ref("ApiErrorBody") } },
});

export function buildOpenApi(engine: string): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "Aegis check API",
      version: engine,
      description: "Check an AI agent's write tool call against the database and the conversation before it runs. Nothing is executed.",
    },
    servers: [{ url: "http://localhost:4000", description: "Local" }],
    security: [{ bearer: [] }],
    paths: {
      "/v1/check": {
        post: {
          operationId: "check",
          summary: "Check one tool call",
          description: "Returns ALLOW, ASK or BLOCK. Auth is required only when the server sets AEGIS_API_KEY.",
          requestBody: { required: true, content: { "application/json": { schema: ref("CheckRequest") } } },
          responses: {
            "200": { description: "Decision", content: { "application/json": { schema: ref("CheckResult") } } },
            "400": errorResponse("Invalid request"),
            "401": errorResponse("Missing or invalid API key"),
            "413": errorResponse("Body too large"),
            "429": errorResponse("Rate limited"),
            "500": errorResponse("Internal error"),
          },
        },
      },
      "/v1/openapi.json": {
        get: { operationId: "openapi", summary: "This document", security: [], responses: { "200": { description: "OpenAPI 3.1 document" } } },
      },
      "/healthz": {
        get: {
          operationId: "healthz",
          summary: "Liveness",
          security: [],
          responses: { "200": { description: "Alive", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" } } } } } } },
        },
      },
      "/readyz": {
        get: {
          operationId: "readyz",
          summary: "Readiness",
          security: [],
          responses: {
            "200": {
              description: "Ready",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      ok: { type: "boolean" },
                      reference: { type: "object", properties: { loaded: { type: "boolean" }, dataset: { type: "string", nullable: true } } },
                    },
                  },
                },
              },
            },
            "503": { description: "Shutting down" },
          },
        },
      },
    },
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
      schemas: {
        CheckRequest: schema(CheckRequestSchema),
        CheckResult: schema(CheckResultSchema),
        ApiErrorBody: schema(ApiErrorBodySchema),
      },
    },
  };
}
