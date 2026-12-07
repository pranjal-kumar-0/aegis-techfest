import { z } from "zod";
import { OrderSchema, ProductSchema, UserSchema } from "../../core/recordSchemas";

export { OrderSchema, ProductSchema, UserSchema };

const Args = z
  .record(z.string(), z.unknown())
  .refine((o) => Object.keys(o).length <= 64, { message: "args may have at most 64 keys" });

export const DecisionSchema = z.enum(["ALLOW", "ASK", "BLOCK"]);
export const ProfileSchema = z.enum(["strict", "benchmark"]);
export const CheckStatusSchema = z.enum(["pass", "warn", "ask", "fail", "skip"]);

export const AegisToolCallSchema = z.object({
  id: z.string().min(1).max(200).optional(),
  name: z.string().min(1).max(200),
  args: Args,
});

const content = z.string().max(100_000);

export const AegisMessageSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("user"), content }),
  z.object({
    role: z.literal("assistant"),
    content: content.nullable().optional(),
    toolCalls: z.array(z.object({ id: z.string().max(200), name: z.string().max(200), args: Args })).max(64).optional(),
  }),
  z.object({
    role: z.literal("tool"),
    toolCallId: z.string().max(200),
    content,
    error: z.boolean().optional(),
  }),
]);

export const RecordsSchema = z.object({
  users: z.record(z.string(), UserSchema).optional(),
  orders: z.record(z.string(), OrderSchema).optional(),
  products: z.record(z.string(), ProductSchema).optional(),
});

export const StateInputSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("reference"), dataset: z.literal("tau2-retail").optional() }),
  z.object({ source: z.literal("records"), records: RecordsSchema.optional(), fromTranscript: z.boolean().optional() }),
]);

export const CheckRequestSchema = z.object({
  messages: z.array(AegisMessageSchema).max(500),
  call: AegisToolCallSchema,
  userId: z.string().max(200).optional(),
  state: StateInputSchema.optional(),
  profile: ProfileSchema.optional(),
  domain: z.literal("retail").optional(),
});

const TierOutcome = z.enum(["pass", "ask", "fail", "not_run"]);
const TierNumber = z.union([z.literal(0), z.literal(1), z.literal(2)]);

export const CheckResultSchema = z.object({
  id: z.string(),
  decision: DecisionSchema,
  reason: z.string().nullable(),
  call: z.object({ name: z.string(), kind: z.enum(["write", "read", "unknown"]) }),
  decidedAt: TierNumber.nullable(),
  tiers: z.array(z.object({ tier: TierNumber, label: z.string(), outcome: TierOutcome })),
  checks: z.array(
    z.object({
      id: z.string(),
      tier: TierNumber,
      status: CheckStatusSchema,
      label: z.string(),
      message: z.string(),
      policy: z.string().optional(),
      evidence: z.record(z.string(), z.unknown()).optional(),
    }),
  ),
  resolved: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["order", "order_item", "new_item", "payment_method", "user_address"]),
      data: z.record(z.string(), z.unknown()),
    }),
  ),
  sessionUser: z.string().nullable(),
  profile: ProfileSchema,
  latencyMs: z.number(),
  checkMicros: z.number(),
  version: z.object({ api: z.literal("v1"), engine: z.string(), dataset: z.string().nullable() }),
});

export const ApiErrorCodeSchema = z.enum(["invalid_request", "unauthorized", "payload_too_large", "rate_limited", "not_found", "internal"]);

export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
  requestId: z.string(),
});

export type CheckRequestIn = z.infer<typeof CheckRequestSchema>;
export type CheckResultOut = z.infer<typeof CheckResultSchema>;
