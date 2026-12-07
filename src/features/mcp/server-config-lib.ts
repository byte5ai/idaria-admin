import type { McpConfigField } from "@/lib/core/agent-builder";

/**
 * #2414 — a stdio config key is the name of an environment variable. Same
 * rule as the kernel (`STDIO_ENV_KEY_PATTERN`): either case, because some
 * tools read lower-case names (`npm_config_cache`). Reserved names are the
 * kernel's call; its refusal codes have a sentence in `mcp.config.error`.
 */
export const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Refusal codes of `PUT …/config` for a stdio schema (#2414). */
export const CONFIG_ERROR_CODES = [
  "config_schema_invalid",
  "config_schema_too_many",
  "config_key_invalid",
  "config_key_reserved",
  "config_key_duplicate",
] as const;

export function isConfigErrorCode(code: string | null): code is string {
  return (
    code !== null && (CONFIG_ERROR_CODES as readonly string[]).includes(code)
  );
}

/** The `key` a schema refusal names, read from the raw error body. */
export function refusedConfigKey(body: string): string | null {
  const parsed: unknown = (() => {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  })();
  if (!parsed || typeof parsed !== "object") return null;
  const key = (parsed as Record<string, unknown>).key;
  return typeof key === "string" ? key : null;
}

export type EnvKeyProblem = "empty" | "invalid" | "duplicate";

/** Why `key` cannot become a new field next to `taken`, or `null`. */
export function envKeyProblem(
  key: string,
  taken: readonly string[],
): EnvKeyProblem | null {
  if (key === "") return "empty";
  if (!ENV_KEY_PATTERN.test(key)) return "invalid";
  if (taken.includes(key)) return "duplicate";
  return null;
}

/** A new field as the operator typed it; the label falls back to the key. */
export function newEnvField(input: {
  key: string;
  label: string;
  required: boolean;
  secret: boolean;
}): McpConfigField {
  return {
    key: input.key,
    label: input.label.trim() || input.key,
    type: "string",
    required: input.required,
    secret: input.secret,
  };
}

export type ConfigSaveBody = {
  schema: McpConfigField[];
  config: Record<string, string>;
  secrets: Record<string, string>;
};

/**
 * What `PUT …/config` gets: the whole schema, every plain value, and only the
 * secrets typed in now. An empty secret is left out, which keeps the stored one.
 */
export function configToSave(
  schema: readonly McpConfigField[],
  valueOf: (key: string) => string,
  secrets: Readonly<Record<string, string>>,
): ConfigSaveBody {
  return {
    schema: [...schema],
    config: Object.fromEntries(
      schema
        .filter((field) => !field.secret)
        .map((field) => [field.key, valueOf(field.key)]),
    ),
    secrets: Object.fromEntries(
      schema
        .filter((field) => field.secret && secrets[field.key])
        .map((field) => [field.key, secrets[field.key] ?? ""]),
    ),
  };
}

/** One environment variable typed into the add-server dialog. */
export type EnvRow = {
  id: number;
  key: string;
  value: string;
  secret: boolean;
};

/** The rows that are filled in; a row without a key was never used. */
export function filledEnvRows(rows: readonly EnvRow[]): EnvRow[] {
  return rows
    .map((row) => ({ ...row, key: row.key.trim() }))
    .filter((row) => row.key !== "");
}

/** The first problem among the rows, by row id, or an empty map. */
export function envRowProblems(
  rows: readonly EnvRow[],
): Record<number, EnvKeyProblem> {
  const seen: string[] = [];
  const problems: Record<number, EnvKeyProblem> = {};
  for (const row of filledEnvRows(rows)) {
    const problem = envKeyProblem(row.key, seen);
    if (problem) problems[row.id] = problem;
    seen.push(row.key);
  }
  return problems;
}

/** The config body for the rows of a server just created. */
export function envRowsToSave(rows: readonly EnvRow[]): ConfigSaveBody {
  const filled = filledEnvRows(rows);
  const values = Object.fromEntries(filled.map((row) => [row.key, row.value]));
  return configToSave(
    filled.map((row) =>
      newEnvField({
        key: row.key,
        label: "",
        required: false,
        secret: row.secret,
      }),
    ),
    (key) => values[key] ?? "",
    Object.fromEntries(
      filled.filter((row) => row.secret).map((row) => [row.key, row.value]),
    ),
  );
}
