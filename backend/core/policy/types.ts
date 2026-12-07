/** Shapes shared by the policy studio. A rule FIRES when its conditions hold: the call is then flagged. */
import type { WriteTool } from "../types";

export type Primitive = string | number | boolean;
export type Leaf = { fact: string; operator: string; value: Primitive | Primitive[] };
export type Group = { all: Node[] } | { any: Node[] };
export type Node = Leaf | Group;
export type Severity = "BLOCK" | "ASK" | "WARN";

export type PolicyRule = {
  id: string;
  /** one write tool or an explicit list; never a wildcard */
  tool: string | string[];
  conditions: Group;
  severity: Severity;
  /** text for the agent; `{fact.id}` placeholders are filled from the call's facts */
  message: string;
  clauseId: string;
};

export const toolsOf = (r: { tool: string | string[] }): string[] => (Array.isArray(r.tool) ? r.tool : [r.tool]);
export const isLeaf = (n: Node): n is Leaf => "fact" in n;
export const childrenOf = (g: Group): Node[] => ("all" in g ? g.all : g.any);

export type RejectCode =
  | "schema"
  | "unknown_tool"
  | "unscoped"
  | "unknown_fact"
  | "unknown_operator"
  | "bad_value"
  | "missing_argument"
  | "self_defeating"
  | "unsatisfiable";

export type Rejection = { code: RejectCode; detail: string };
export type Flag = { code: "contradiction" | "refuses_most_passing"; detail: string; withRule?: string };

export type GateResult =
  | { status: "pass" | "flag"; rule: PolicyRule; flags: Flag[] }
  | { status: "reject"; reasons: Rejection[] };

export type { WriteTool };
