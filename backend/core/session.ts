import type { Message, ToolCall } from "./types";

const USER_ID = /^[a-z]+_[a-z]+_\d+$/;

/**
 * User id from the first successful find_user_id_* result in `messages`.
 * `calls` maps a call id to the call that produced a tool result.
 */
export function sessionUserFrom(messages: Message[], calls: Map<string, ToolCall>): string | undefined {
  for (const m of messages) {
    if (m.role !== "tool" || m.error) continue;
    const c = calls.get(m.callId);
    if (c && (c.name === "find_user_id_by_email" || c.name === "find_user_id_by_name_zip")) {
      const id = m.content.trim();
      if (USER_ID.test(id)) return id;
    }
  }
  return undefined;
}
