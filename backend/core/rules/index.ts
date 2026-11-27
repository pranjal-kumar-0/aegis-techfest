import { commonRules } from "./common";
import { frameRules } from "./frame";
import { intentRules } from "./intent";
import { missRules } from "./misses";
import { orderRules } from "./orders";
import type { Rule } from "./types";

export const RULES: Rule[] = [...commonRules, ...orderRules, ...intentRules, ...missRules, ...frameRules];
export type { Rule } from "./types";
