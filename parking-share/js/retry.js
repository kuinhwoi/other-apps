// Calls fn; on failure waits delays[i] ms and tries again. Rethrows after the last delay.
export async function retry(fn, delays = [2000, 5000, 10_000, 30_000]) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= delays.length) throw e;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
}
