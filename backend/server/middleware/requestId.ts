import { requestId } from "hono/request-id";
import type { MiddlewareHandler } from "hono";
import type { Env } from "../types";

/** Echoes a valid x-request-id from the client, else generates one. */
export const requestIdMw = (): MiddlewareHandler<Env> => requestId({ headerName: "x-request-id" }) as MiddlewareHandler<Env>;
