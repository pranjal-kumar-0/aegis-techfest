import type { Message, SimStep } from "@/lib/api";
import type { Highlight } from "@/lib/links";
import type { IdLabel } from "@/lib/idLabels";
import { TypedText } from "@/components/common/TypedText";
import { ToolCall, type CallStatus } from "@/components/tool/ToolCall";
import { ToolResult } from "@/components/tool/ToolResult";
import { toolKind } from "@/lib/toolKind";
import { QuoteText } from "./QuoteText";
import s from "./replay.module.css";

type Props = {
  index: number;
  message: Message;
  step?: SimStep;
  /** the write call is still waiting for a verdict */
  pending: boolean;
  active: boolean;
  highlights?: Highlight[];
  typing: boolean;
  speed: number;
  /** tool name for a tool result, looked up from the call it answers */
  callName?: string;
  labels?: Map<string, IdLabel>;
};

const ROLE: Record<Message["role"], string> = { user: "User", assistant: "Agent", tool: "Tool" };

function statusOf(step: SimStep | undefined, callId: string, pending: boolean): CallStatus {
  if (!step || step.callId !== callId || pending) return "proposed";
  return step.verdict.decision === "ALLOW" ? "allowed" : step.verdict.decision === "BLOCK" ? "blocked" : "asked";
}

export function MessageRow({ index, message: m, step, pending, active, highlights, typing, speed, callName, labels }: Props) {
  const text = m.role === "tool" ? null : m.content;
  return (
    <li className={s.msg} data-msg={index} data-role={m.role} data-active={active || undefined} data-hl={highlights?.length ? highlights[0]?.tone : undefined}>
      <span className={s.msgRole}>
        {ROLE[m.role]}
        <span className={s.msgIdx}>{index + 1}</span>
      </span>
      <div className={s.msgBody}>
        {text ? (
          <p className={s.msgText}>
            {typing ? <TypedText text={text} animate speed={speed} /> : <QuoteText text={text} highlights={highlights} />}
          </p>
        ) : null}
        {m.role === "assistant"
          ? m.calls.map((call) => (
              <ToolCall key={call.id} id={call.id} name={call.name} args={call.args} status={statusOf(step, call.id, pending)} labels={labels} variant="inline" collapsed={toolKind(call.name) === "read"} />
            ))
          : null}
        {m.role === "tool" ? <ToolResult name={callName ?? "tool"} callId={m.callId} content={m.content} error={m.error} /> : null}
      </div>
    </li>
  );
}
