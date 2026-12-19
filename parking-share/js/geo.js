// GPS that never blocks saving: resolves null on denial, error, timeout,
// or a fix too rough to help (e.g. a cell-tower guess underground).

export const MAX_ACCURACY_M = 100;

export function getPosition(timeoutMs = 8000, geo = globalThis.navigator?.geolocation) {
  return new Promise((resolve) => {
    if (!geo || typeof geo.getCurrentPosition !== 'function') return resolve(null);
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      geo.getCurrentPosition(
        (p) => finish(p.coords.accuracy > MAX_ACCURACY_M ? null : {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          acc: Math.round(p.coords.accuracy),
        }),
        () => finish(null),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10_000 },
      );
    } catch {
      finish(null);
    }
  });
}
