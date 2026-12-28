/**
 * Waits for the poll loop to stop (so a claim already on the wire is counted) and then for every
 * in-flight job, up to `graceMs`. Returns true when everything finished, false when time ran out.
 * `inflight` is re-read after each round because a late claim can add a job while we wait.
 */
export async function drainJobs(loopStopped: Promise<unknown>, inflight: ReadonlySet<Promise<void>>, graceMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), graceMs);
  });
  const drained = (async () => {
    await loopStopped.catch(() => undefined);
    while (inflight.size > 0) await Promise.allSettled([...inflight]);
    return true;
  })();
  try {
    return await Promise.race([drained, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
