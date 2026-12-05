/** Outline a call and its result together: both carry data-call-id. */
export function linkCall(id: string | undefined, on: boolean): void {
  if (!id || typeof document === "undefined") return;
  for (const el of document.querySelectorAll(`[data-call-id="${CSS.escape(id)}"]`)) {
    if (on) el.setAttribute("data-linked", "");
    else el.removeAttribute("data-linked");
  }
}
