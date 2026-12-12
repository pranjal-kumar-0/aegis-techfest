import { Eyebrow } from "@/components/ui";
import { isNotFound } from "@/lib/api";
import { SlideCard } from "./SlideCard";
import s from "./slides.module.css";

/**
 * Dashed card shown in place of a slide's visual while data loads or when the API fails.
 * Props: loading, error (anything thrown by the request), what ("results", "conversation", "real-failures" or "policy").
 * Never shows placeholder numbers.
 */
export function DataGate({ loading, error, what }: { loading: boolean; error: unknown; what: "results" | "conversation" | "real-failures" | "policy" }) {
  let head = "Loading";
  let note = `Reading the ${what === "real-failures" ? "real failure results" : what === "policy" ? "policy clauses" : what} from the Aegis API.`;
  if (!loading && error) {
    if (what !== "conversation" && isNotFound(error)) {
      head = "No results yet";
      note = what === "real-failures" ? "Run npm run eval:real in the repo root, then reload." : "Run npm run eval in the repo root, then reload.";
    } else {
      head = "The API is not reachable";
      note = "Start it with npm run dev, then reload.";
    }
  }
  return (
    <SlideCard dashed className={s.gate} data-r>
      <Eyebrow size="slide">{head}</Eyebrow>
      <p className={s.gateText}>{note}</p>
    </SlideCard>
  );
}
