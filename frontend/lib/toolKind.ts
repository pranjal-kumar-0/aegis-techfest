import { isWriteTool } from "@core/types";

export type ToolKind = "write" | "read";

/** write iff the tool is one of the retail write tools. */
export const toolKind = (name: string): ToolKind => (isWriteTool(name) ? "write" : "read");
