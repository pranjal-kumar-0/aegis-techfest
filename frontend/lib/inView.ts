/**
 * Calls `run` once when at least `threshold` of `el` is visible, then stops observing.
 * Returns a cleanup that disconnects the observer. Used to start chart animations on scroll.
 */
export function onceVisible(el: Element, run: () => void, threshold = 0.3): () => void {
  if (typeof IntersectionObserver === "undefined") {
    run();
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        run();
      }
    },
    { threshold },
  );
  io.observe(el);
  return () => io.disconnect();
}

/** Percent string with one decimal, from a fraction. */
export const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
