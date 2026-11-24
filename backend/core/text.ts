/** Small text helpers shared by provenance and frame code. No model involved. */

export const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export const US_STATES: Record<string, string> = {
  AL: "alabama", AK: "alaska", AZ: "arizona", AR: "arkansas", CA: "california", CO: "colorado", CT: "connecticut",
  DE: "delaware", FL: "florida", GA: "georgia", HI: "hawaii", ID: "idaho", IL: "illinois", IN: "indiana", IA: "iowa",
  KS: "kansas", KY: "kentucky", LA: "louisiana", ME: "maine", MD: "maryland", MA: "massachusetts", MI: "michigan",
  MN: "minnesota", MS: "mississippi", MO: "missouri", MT: "montana", NE: "nebraska", NV: "nevada", NH: "new hampshire",
  NJ: "new jersey", NM: "new mexico", NY: "new york", NC: "north carolina", ND: "north dakota", OH: "ohio", OK: "oklahoma",
  OR: "oregon", PA: "pennsylvania", RI: "rhode island", SC: "south carolina", SD: "south dakota", TN: "tennessee",
  TX: "texas", UT: "utah", VT: "vermont", VA: "virginia", WA: "washington", WV: "west virginia", WI: "wisconsin",
  WY: "wyoming", DC: "district of columbia",
};

export const COUNTRY_ALIASES: Record<string, string[]> = {
  usa: ["united states", "united states of america", "us", "america"],
};

/** Other spellings a value may legitimately appear under in the conversation. */
export function aliases(field: string, value: string): string[] {
  if (field === "state" && US_STATES[value.toUpperCase()]) return [US_STATES[value.toUpperCase()]!];
  if (field === "country") return COUNTRY_ALIASES[value.toLowerCase()] ?? [];
  return [];
}

const SIZE: Record<string, string> = { small: "s", medium: "m", large: "l", "extra large": "xl", "x large": "xl", xlarge: "xl", "double extra large": "xxl" };

/** A stated value and a catalog option value mean the same thing (case, spacing, common size words). */
export function valueMatches(want: string, optionValue: string): boolean {
  const norm = (x: string) => {
    const w = x.toLowerCase().trim().replace(/-/g, " ");
    return loose(SIZE[w] ?? w);
  };
  const a = norm(want), b = norm(optionValue);
  return a.length > 0 && b.length > 0 && (a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))));
}

/** "#W9502127", "W9502127" and "9502127" are the same order id. */
export const orderKey = (s: string) => s.replace(/^#?w?/i, "");
