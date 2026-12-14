import { catalogRules } from "./catalogWords";
import { commonRules } from "./common";
import { confirmRules } from "./confirm";
import { frameRules } from "./frame";
import { intentRules } from "./intent";
import { missRules } from "./misses";
import { orderRules } from "./orders";
import { targetRules } from "./target";
import type { Rule } from "./types";

export const RULES: Rule[] = [...commonRules, ...orderRules, ...intentRules, ...missRules, ...catalogRules, ...targetRules, ...confirmRules, ...frameRules];
export type { Rule } from "./types";
