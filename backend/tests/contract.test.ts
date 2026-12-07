import { expect, it } from "vitest";
import type { z } from "zod";
import type { ApiErrorBody, CheckRequest, CheckResult } from "../../packages/guard/src/types";
import type { ApiErrorBodySchema, CheckRequestSchema, CheckResultSchema } from "../server/v1/schemas";

/** Mutual assignability. A mismatch is a type error, caught by `npm run typecheck`. */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const yes = <T extends true>(): T | undefined => undefined;

yes<Mutual<z.infer<typeof CheckRequestSchema>, CheckRequest>>();
yes<Mutual<z.infer<typeof CheckResultSchema>, CheckResult>>();
yes<Mutual<z.infer<typeof ApiErrorBodySchema>, ApiErrorBody>>();

it("the zod schemas and the SDK types agree (checked by tsc)", () => {
  expect(true).toBe(true);
});
