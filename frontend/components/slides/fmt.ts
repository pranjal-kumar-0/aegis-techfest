/** Integer with thousands separators. */
export const int = (v: number): string => Math.round(v).toLocaleString("en-US");

/** Last path segment of a model id, for example `qwen/qwen3.8-27b` becomes `qwen3.8-27b`. */
export const modelShort = (id: string): string => id.split("/").pop() ?? id;
