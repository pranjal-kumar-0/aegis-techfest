import type { ReactNode } from "react";
import type { AsyncState } from "@/hooks/useAsync";
import type { CleanFile, PolicyClauses, RealFailuresFile, ResultsFile } from "@/lib/api";
import { Slide01Title } from "./Slide01Title";
import { Slide02Wrong } from "./Slide02Wrong";
import { Slide03Thesis } from "./Slide03Thesis";
import { Slide04Checks } from "./Slide04Checks";
import { Slide05Tiers } from "./Slide05Tiers";
import { Slide06Quote } from "./Slide06Quote";
import { Slide07PreTrade } from "./Slide07PreTrade";
import { Slide08Real } from "./Slide08Real";
import { Slide09Misses } from "./Slide09Misses";
import { Slide10Synthetic } from "./Slide10Synthetic";
import { Slide11Policy } from "./Slide11Policy";
import { Slide11Related } from "./Slide11Related";

export type SlideDef = { id: string; render: () => ReactNode };

/** The twelve slides in order. Slides 1, 2, 4 and 6 load their own conversation; the rest take the results or real failure state. */
export function buildSlides(results: AsyncState<ResultsFile>, real: AsyncState<RealFailuresFile>, clean: AsyncState<CleanFile>, policy: AsyncState<PolicyClauses>): SlideDef[] {
  return [
    { id: "title", render: () => <Slide01Title /> },
    { id: "wrong", render: () => <Slide02Wrong /> },
    { id: "thesis", render: () => <Slide03Thesis real={real} /> },
    { id: "checks", render: () => <Slide04Checks /> },
    { id: "tiers", render: () => <Slide05Tiers results={results} /> },
    { id: "quote", render: () => <Slide06Quote results={results} /> },
    { id: "pre-trade", render: () => <Slide07PreTrade results={results} /> },
    { id: "real", render: () => <Slide08Real real={real} clean={clean} /> },
    { id: "misses", render: () => <Slide09Misses /> },
    { id: "synthetic", render: () => <Slide10Synthetic results={results} /> },
    { id: "policy", render: () => <Slide11Policy policy={policy} /> },
    { id: "related", render: () => <Slide11Related /> },
  ];
}
