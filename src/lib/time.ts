/** Current time in ms. Server pages render once per request, so reading the clock there is intended. */
export function nowMs() {
  return Date.now();
}
