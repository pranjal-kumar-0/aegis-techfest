import type { ReactNode } from "react";
import type { AsyncState } from "@/hooks/useAsync";
import type { AdjudicatedFile, CleanFile, PolicyClauses, ReaderCompareFile, RealFailuresFile, ResultsFile } from "@/lib/api";
import { Slide01Title } from "./Slide01Title";
import { Slide02Wrong } from "./Slide02Wrong";
import { Slide04Checks } from "./Slide04Checks";
import { Slide05Tiers } from "./Slide05Tiers";
import { Slide06Quote } from "./Slide06Quote";
import { Slide07PreTrade } from "./Slide07PreTrade";
import { Slide10Synthetic } from "./Slide10Synthetic";
import { Slide11Related } from "./Slide11Related";
import { SlideCaught } from "./SlideCaught";
import { SlideClose } from "./SlideClose";
import { SlideCost } from "./SlideCost";
import { SlideLabels } from "./SlideLabels";
import { SlideNext } from "./SlideNext";
import { SlideReader } from "./SlideReader";

/** One slide: id for the URL, render, and what the speaker says (press N in the deck). */
export type SlideDef = { id: string; render: () => ReactNode; notes: string };

export type DeckData = {
  results: AsyncState<ResultsFile>;
  real: AsyncState<RealFailuresFile>;
  clean: AsyncState<CleanFile>;
  policy: AsyncState<PolicyClauses>;
  adj: AsyncState<AdjudicatedFile>;
  cmp: AsyncState<ReaderCompareFile>;
};

/**
 * The finals deck in order. The story: the problem, why normal checks miss it, how Aegis works,
 * proof the checks work, then the real-failure result on hand-checked labels, its cost, its limits.
 * Slide files no longer in the list (03 thesis, 08 real, 09 misses, 11 policy) stay in the repo.
 */
export function buildSlides({ results, real, adj, cmp }: DeckData): SlideDef[] {
  return [
    {
      id: "title",
      render: () => <Slide01Title />,
      notes:
        "We are teamMeowMan, this is Aegis. An AI support agent is about to change a real customer's order. Aegis checks that call before it runs. What you see is a real call from the benchmark with one item ID changed. The first two checks pass. The third asks: is this what the customer asked for? It is not, so Aegis pauses it.",
    },
    {
      id: "wrong",
      render: () => <Slide02Wrong />,
      notes:
        "This is the problem. The customer said: I want it sent to my home instead. The agent changes a different order. Every ID is real, the shop's own tool says success. Nothing crashes. The customer just gets the wrong thing. This is a real conversation from GPT-4.1.",
    },
    {
      id: "checks",
      render: () => <Slide04Checks />,
      notes:
        "Why do normal guards miss it? Because they check that the call is valid: order exists, belongs to this user, status allows it. All true here. What nobody checks is whether it matches what the customer said. That is the gap Aegis fills.",
    },
    {
      id: "tiers",
      render: () => <Slide05Tiers results={results} />,
      notes:
        "Aegis asks four questions, cheapest first. Is it real: do the IDs exist. Is it allowed: does the policy permit it. Is it what they asked for: compare with the customer's words. The fourth, a slower careful review, is designed but not built. The first check that objects decides, and the agent gets the reason back.",
    },
    {
      id: "quote",
      render: () => <Slide06Quote results={results} />,
      notes:
        "The key design choice. We never let a model decide. A reader only pulls the customer's exact words, like 'cheapest'. Code throws away any quote that is not really in the chat, so it cannot be made up. Then code looks up the database: the agent picked 492 dollars, there is one at 473. So Aegis asks the customer first.",
    },
    {
      id: "pre-trade",
      render: () => <Slide07PreTrade results={results} />,
      notes:
        "If you work in trading this will look familiar. It is a pre-trade risk check for agent actions: fat finger and limits become real IDs and valid state, order to intent match becomes our third check, and the reject goes back with a reason. It runs in a few milliseconds with no model call, so it can sit in front of every action.",
    },
    {
      id: "synthetic",
      render: () => <Slide10Synthetic results={results} />,
      notes:
        "First, do the checks work at all? We took the benchmark's correct calls and broke them on purpose in six ways. Made-up IDs, another customer's records, wrong status: all caught. The hard one is same customer, wrong record: the shop's own tool catches almost none, Aegis catches about 70 percent. These are our edits, not real mistakes, so next we tested on real failures.",
    },
    {
      id: "labels",
      render: () => <SlideLabels adj={adj} />,
      notes:
        "The benchmark marks a run as wrong whenever the agent's action differs from its answer key. We did not trust that, so we read every one of those runs, blind to what Aegis said. Only a bit over half were real agent mistakes. About a third were the simulated customer breaking its own script: it said yes to things its instructions told it to refuse. The rest were fine, the answer key was wrong. A second independent pass agreed closely. So the benchmark's own number is not the right yardstick.",
    },
    {
      id: "caught",
      render: () => <SlideCaught adj={adj} real={real} />,
      notes:
        "On the runs where the agent really got it wrong, Aegis stopped this many before they ran. On the benchmark's raw labels the same engine scores lower, because those labels count the simulator's mistakes too. On the 40 tasks we never tuned on, it is lower and the interval is wide, and we say so. Almost all of the catch comes from checking the customer's words, not from the rules.",
    },
    {
      id: "cost",
      render: () => <SlideCost adj={adj} />,
      notes:
        "Every check has a cost. On runs that passed, most calls go through untouched. Some are blocked by policy rules, and those blocks are right: the benchmark's own answer changes an address after the items were changed, which the written policy forbids. The real cost is the red part: an extra question when the customer was already clear. An ask is one extra turn, not a refusal.",
    },
    {
      id: "reader",
      render: () => <SlideReader cmp={cmp} />,
      notes:
        "The obvious question: why word patterns and not a model? We tested it. Same engine, same hand-checked labels, but Claude Haiku reads the customer's words instead. It can only copy quotes into a form; code still decides. Alone it stops a few fewer mistakes overall, does a bit better on unseen tasks, and asks more often. With both readers together it stops about 63 percent, but flags about a quarter of good conversations. So we ship word patterns by default, free and instant, and offer the model as an upgrade for teams that prefer more checks.",
    },
    {
      id: "next",
      render: () => <SlideNext adj={adj} />,
      notes:
        "What it misses: mostly the wrong order and the wrong card or refund method. Those need a check of what the agent read back against what it called, which is our next step. Then the slower review for the hard cases, tuning per deployment, and a second domain.",
    },
    {
      id: "related",
      render: () => <Slide11Related />,
      notes:
        "Not everything here is new and we want to be clear about it. Turning policy into rules has been done: NOMOS, IBM ToolGuard, AWS. ScopeBlind replayed the same runs. What we add is the intent check where the model only quotes and code decides, the hand-checked measurement on real failures, two tool gaps we did not see reported, and a working API and SDK.",
    },
    {
      id: "close",
      render: () => <SlideClose adj={adj} results={results} />,
      notes:
        "To close: it works, it is measured honestly, and you can use it today through an API and SDK. Happy to show the live demo or take questions.",
    },
  ];
}
