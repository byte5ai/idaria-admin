import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/core/api";

import {
  commandPlaceholders,
  configErrorWhat,
  configToSave,
  envKeyProblem,
  envRowProblems,
  envRowsToSave,
  importRefusalText,
  newEnvField,
  refusedConfigKey,
  refusedEnvKeys,
  savedState,
} from "./server-config-lib";

describe("envKeyProblem", () => {
  it("accepts variable names in either case", () => {
    for (const key of ["API_URL", "npm_config_cache", "_X1"]) {
      expect(envKeyProblem(key, [])).toBeNull();
    }
  });

  it("names what is wrong", () => {
    expect(envKeyProblem("", [])).toBe("empty");
    expect(envKeyProblem("1ABC", [])).toBe("invalid");
    expect(envKeyProblem("MY-KEY", [])).toBe("invalid");
    expect(envKeyProblem("A B", [])).toBe("invalid");
    expect(envKeyProblem("API_URL", ["API_URL"])).toBe("duplicate");
  });
});

describe("newEnvField", () => {
  it("falls back to the key as label", () => {
    expect(
      newEnvField({ key: "TOKEN", label: "  ", required: true, secret: true }),
    ).toEqual({
      key: "TOKEN",
      label: "TOKEN",
      type: "string",
      required: true,
      secret: true,
    });
  });
});

describe("configToSave", () => {
  const schema = [
    newEnvField({ key: "URL", label: "", required: true, secret: false }),
    newEnvField({ key: "TOKEN", label: "", required: true, secret: true }),
    newEnvField({ key: "KEPT", label: "", required: false, secret: true }),
  ];

  it("sends plain values and only the secrets typed in now", () => {
    const body = configToSave(schema, (key) => (key === "URL" ? "u" : ""), {
      TOKEN: "t",
      KEPT: "",
    });
    expect(body.schema).toEqual(schema);
    expect(body.config).toEqual({ URL: "u" });
    expect(body.secrets).toEqual({ TOKEN: "t" });
  });
});

describe("env rows of a new server", () => {
  const rows = [
    { id: 0, key: " API_URL ", value: "https://x", secret: false },
    { id: 1, key: "", value: "unused", secret: true },
    { id: 2, key: "TOKEN", value: "t", secret: true },
  ];

  it("ignores rows without a key and trims keys", () => {
    expect(envRowsToSave(rows)).toEqual({
      schema: [
        {
          key: "API_URL",
          label: "API_URL",
          type: "string",
          required: false,
          secret: false,
        },
        {
          key: "TOKEN",
          label: "TOKEN",
          type: "string",
          required: false,
          secret: true,
        },
      ],
      config: { API_URL: "https://x" },
      secrets: { TOKEN: "t" },
    });
  });

  it("reports a value without a key, invalid and duplicate keys by row", () => {
    expect(
      envRowProblems([
        ...rows,
        { id: 3, key: "TOKEN", value: "", secret: false },
        { id: 4, key: "bad-key", value: "", secret: false },
      ]),
    ).toEqual({ 1: "empty", 3: "duplicate", 4: "invalid" });
  });
});

describe("refusedConfigKey", () => {
  it("reads the key of a refusal body", () => {
    expect(
      refusedConfigKey(
        JSON.stringify({
          error: "x",
          code: "config_key_reserved",
          key: "PATH",
        }),
      ),
    ).toBe("PATH");
    expect(refusedConfigKey("not json")).toBeNull();
    expect(refusedConfigKey(JSON.stringify({ code: "x" }))).toBeNull();
  });
});

describe("review follow-ups", () => {
  const plain = newEnvField({
    key: "A",
    label: "",
    required: false,
    secret: false,
  });
  const secret = newEnvField({
    key: "B",
    label: "",
    required: false,
    secret: true,
  });

  it("a field turned secret sends its value as a secret, not as config", () => {
    const body = configToSave([{ ...plain, secret: true }], () => "v", {
      A: "v",
    });
    expect(body.config).toEqual({});
    expect(body.secrets).toEqual({ A: "v" });
  });

  it("a row with a value but no key is flagged, an invalid key does not count as taken", () => {
    expect(
      envRowProblems([
        { id: 0, key: "", value: "lost", secret: true },
        { id: 1, key: "bad-key", value: "", secret: false },
        { id: 2, key: "bad-key", value: "", secret: false },
      ]),
    ).toEqual({ 0: "empty", 1: "invalid", 2: "invalid" });
  });

  it("savedState keeps stored secrets and marks new ones", () => {
    const state = savedState(
      { schema: [], config: {}, secretsSet: { B: true, GONE: true } },
      { schema: [plain, secret], config: { A: "x" }, secrets: {} },
    );
    expect(state).toEqual({
      schema: [plain, secret],
      config: { A: "x" },
      secretsSet: { B: true },
    });
  });

  it("reads command placeholders", () => {
    expect([...commandPlaceholders("srv --t {tenant_id} {x}")]).toEqual([
      "tenant_id",
      "x",
    ]);
    expect(commandPlaceholders(null).size).toBe(0);
  });

  it("names a kernel refusal in plain words, nothing for other errors", () => {
    const t = (key: string, values: { key: string }) => `${key}:${values.key}`;
    const refusal = new ApiError(
      400,
      "refused",
      JSON.stringify({
        error: "invalid_mcp_config_schema",
        code: "config_key_reserved",
        key: "PATH",
      }),
    );
    expect(configErrorWhat(refusal, t)).toEqual({
      what: "config.error.config_key_reserved:PATH",
    });
    expect(configErrorWhat(new ApiError(500, "x", "{}"), t)).toEqual({});
    expect(configErrorWhat(new Error("x"), t)).toEqual({});
  });
});

describe("refused environment keys (core #2529, #2532)", () => {
  it("lists the keys the kernel refuses, nothing on older middleware", () => {
    expect(
      refusedEnvKeys({
        refusedEnvKeys: [
          { key: "NODE_OPTIONS", reason: "reserved" },
          { key: "A=B", reason: "invalid" },
        ],
      }),
    ).toEqual(["NODE_OPTIONS", "A=B"]);
    expect(refusedEnvKeys({})).toEqual([]);
  });

  it("says what happened and what to do next after a refused import", () => {
    const t = (key: string, values?: { key: string }) =>
      values ? `${key}:${values.key}` : key;
    const refusal = (code: string) =>
      new ApiError(
        422,
        "refused",
        JSON.stringify({
          error: "invalid_mcp_config_schema",
          code,
          key: "LD_PRELOAD",
        }),
      );
    expect(importRefusalText(refusal("config_key_reserved"), t)).toEqual({
      what: "config.error.config_key_reserved:LD_PRELOAD",
      todo: "config.refused_import_next",
    });
    // A malformed schema is not a refused key: no "leave the variable out".
    expect(importRefusalText(refusal("config_schema_too_many"), t)).toEqual({
      what: "config.error.config_schema_too_many:LD_PRELOAD",
    });
    const envFailure = new ApiError(
      502,
      "x",
      JSON.stringify({
        error: "mcp_discover_failed",
        code: "config_env_unavailable",
      }),
    );
    expect(importRefusalText(envFailure, t)).toEqual({});
  });
});
