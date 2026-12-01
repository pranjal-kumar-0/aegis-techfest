/** Names of arguments whose value differs between the recorded call and an edited one. */
export function changedArgKeys(base: Record<string, unknown>, edited: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(base), ...Object.keys(edited)]);
  return [...keys].filter((k) => JSON.stringify(base[k]) !== JSON.stringify(edited[k]));
}
