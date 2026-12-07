/** Plain English for a rule, from a fixed template. No model: the words come from the vocabulary. */
import { FACT_BY_ID, OPERATOR_BY_ID, TOOL_LABEL, isTool } from "./vocabulary";
import { isLeaf, toolsOf, type Group, type Leaf, type Node, type PolicyRule, type Severity } from "./types";

const LEAD: Record<Severity, string> = {
  BLOCK: "Stop the call",
  ASK: "Ask the customer first",
  WARN: "Note a warning",
};

const val = (v: unknown): string => (Array.isArray(v) ? v.map(val).join(" or ") : typeof v === "string" ? `"${v}"` : String(v));

export function leafText(l: Leaf): string {
  const f = FACT_BY_ID.get(l.fact);
  const op = OPERATOR_BY_ID.get(l.operator);
  if (!f || !op) return `${l.fact} ${l.operator} ${val(l.value)}`;
  if (f.type === "boolean" && (l.operator === "equal" || l.operator === "notEqual")) {
    const yes = (l.value === true) === (l.operator === "equal");
    return (yes ? f.yes : f.no) ?? `${f.label} ${op.words} ${val(l.value)}`;
  }
  return `${f.label} ${op.words} ${val(l.value)}`;
}

function nodeText(n: Node, top: boolean): string {
  if (isLeaf(n)) return leafText(n);
  const kids = "all" in n ? n.all : n.any;
  const text = kids.map((k) => nodeText(k, false)).join("all" in n ? " and " : " or ");
  return top || kids.length < 2 ? text : `(${text})`;
}

export const conditionsText = (g: Group): string => nodeText(g, true);

export function toolsText(tool: string | string[]): string {
  const names = (Array.isArray(tool) ? tool : [tool]).map((t) => (isTool(t) ? TOOL_LABEL[t] : t));
  return names.length === 1 ? names[0]! : names.length === 7 ? "any write call" : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
}

/** "Stop the call when cancelling a pending order and the order status is not "pending"." */
export function renderRule(r: PolicyRule): string {
  return `${LEAD[r.severity]} when ${toolsText(toolsOf(r))} and ${conditionsText(r.conditions)}.`;
}
