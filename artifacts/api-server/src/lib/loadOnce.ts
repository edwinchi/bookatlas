/**
 * Loads something the first time it is asked for and remembers that it is there. Requests that ask at the same moment
 * share one load; a load that failed is forgotten, so the next request tries again.
 */
export function loadOnce(load: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  return () => (running ??= load().catch((err) => { running = null; throw err; }));
}
