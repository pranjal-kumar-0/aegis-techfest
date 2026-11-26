import { loose } from "./text";
import type { Message } from "./types";

export type Seen = { msg: number; role: "user" | "tool" | "assistant" };

/** Where each value first appeared in the conversation (user words or tool output). */
export class Ledger {
  private userText: { msg: number; text: string }[] = [];
  private toolValues = new Map<string, Seen>();
  private looseTool = new Map<string, Seen>();

  static normId(s: string): string {
    return s.replace(/^#/, "").toLowerCase();
  }

  add(msg: number, m: Message) {
    if (m.role === "user") {
      this.userText.push({ msg, text: m.content.toLowerCase() });
    } else if (m.role === "tool" && !m.error) {
      try {
        this.walk(JSON.parse(m.content), msg);
      } catch {
        this.toolValues.set(Ledger.normId(m.content.trim()), this.toolValues.get(Ledger.normId(m.content.trim())) ?? { msg, role: "tool" });
      }
    }
  }

  private walk(v: unknown, msg: number) {
    if (typeof v === "string" || typeof v === "number") {
      const k = Ledger.normId(String(v));
      if (!this.toolValues.has(k)) this.toolValues.set(k, { msg, role: "tool" });
      const l = loose(String(v));
      if (l && !this.looseTool.has(l)) this.looseTool.set(l, { msg, role: "tool" });
    } else if (Array.isArray(v)) {
      v.forEach((x) => this.walk(x, msg));
    } else if (v && typeof v === "object") {
      Object.values(v).forEach((x) => this.walk(x, msg));
    }
  }

  /** First place a value was seen. Tool output wins over user text only if earlier. */
  find(value: string): Seen | undefined {
    const k = Ledger.normId(value);
    const t = this.toolValues.get(k);
    let u: Seen | undefined;
    for (const x of this.userText) {
      if (x.text.includes(k)) {
        u = { msg: x.msg, role: "user" };
        break;
      }
    }
    if (t && u) return t.msg <= u.msg ? t : u;
    return t ?? u;
  }

  /** Same as find, but ignores case, spaces and punctuation ("Suite #641" matches "suite 641"). */
  findLoose(value: string): Seen | undefined {
    const l = loose(value);
    if (!l) return undefined;
    const t = this.looseTool.get(l);
    const u = this.userText.find((x) => loose(x.text).includes(l));
    if (t && u) return t.msg <= u.msg ? t : { msg: u.msg, role: "user" };
    return t ?? (u ? { msg: u.msg, role: "user" } : undefined);
  }

  userMessages() {
    return this.userText;
  }
}
