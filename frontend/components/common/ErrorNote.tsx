import { ApiError } from "@/lib/api";
import { EmptyState } from "./EmptyState";

export function ErrorNote({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  const offline = error instanceof ApiError && error.status === 0;
  return (
    <EmptyState title={offline ? "Backend not reachable" : "Could not load"} command={offline ? "npm run dev -w backend" : undefined}>
      {msg}
    </EmptyState>
  );
}
