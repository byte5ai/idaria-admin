/** In-flight `useResource` loads, so the page change can wait for first data. */
let pending = 0;

export function beginResourceLoad() {
  pending += 1;
}

export function endResourceLoad() {
  pending -= 1;
}

/** For a first load outside `useResource`; polls stay out of it. */
export function trackResourceLoad<T>(load: Promise<T>): Promise<T> {
  beginResourceLoad();
  return load.finally(endResourceLoad);
}

export function pendingResourceLoads() {
  return pending;
}
