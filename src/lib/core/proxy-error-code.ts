/**
 * idaria-admin#73 — the code the `/bot-api` proxy answers a failed relay with
 * (502, the core's `{ code, message }` envelope). Its own module so client
 * code can recognise it without importing the server-side proxy.
 */
export const PROXY_UPSTREAM_FAILED_CODE = "proxy.upstream_failed";
