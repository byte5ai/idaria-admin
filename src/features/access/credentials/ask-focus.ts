/** An ask id is an opaque server id; anything else in `?ask=` is ignored. */
const ASK_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;

export function askFocusId(raw: string | null): string | null {
  return raw !== null && ASK_ID_PATTERN.test(raw) ? raw : null;
}
