import type {
  McpServerHeader,
  McpServerHeaderInput,
} from "@/lib/core/agent-builder";

/** One line of the header editor. */
export type HeaderRow = {
  id: number;
  name: string;
  secret: boolean;
  /** Plain value, or a NEW secret. Empty on a stored secret means keep. */
  value: string;
  /** A secret the vault already holds for this header. */
  stored: boolean;
};

/** Refusal codes of `PUT …/headers`, each with a sentence in `mcp.headers.error`. */
export const HEADER_ERROR_CODES = [
  "header_name_invalid",
  "header_name_reserved",
  "header_name_duplicate",
  "header_value_invalid",
  "header_value_required",
  "header_secret_required",
  "headers_too_many",
  "headers_invalid",
  "headers_not_supported",
  "secrets_unavailable",
] as const;

export function isHeaderErrorCode(code: string | null): code is string {
  return (
    code !== null && (HEADER_ERROR_CODES as readonly string[]).includes(code)
  );
}

/** The editor's rows for what the server stores; a secret never has a value. */
export function rowsFromHeaders(
  headers: readonly McpServerHeader[],
): HeaderRow[] {
  return headers.map((header, id) => ({
    id,
    name: header.name,
    secret: header.secret,
    value: header.secret ? "" : (header.value ?? ""),
    stored: header.secret && header.secretSet === true,
  }));
}

/**
 * What the server is sent. A blank name is a row never filled in. A secret
 * left empty omits `value`, which keeps the stored secret.
 */
export function headersToSave(
  rows: readonly HeaderRow[],
): McpServerHeaderInput[] {
  return rows
    .filter((row) => row.name.trim() !== "")
    .map((row) =>
      row.secret && row.value === ""
        ? { name: row.name.trim(), secret: true }
        : { name: row.name.trim(), secret: row.secret, value: row.value },
    );
}
