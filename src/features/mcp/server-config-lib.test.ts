import { describe, expect, it } from "vitest";

import {
  configToSave,
  envKeyProblem,
  envRowProblems,
  envRowsToSave,
  newEnvField,
  refusedConfigKey,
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

  it("reports invalid and duplicate keys by row", () => {
    expect(
      envRowProblems([
        ...rows,
        { id: 3, key: "TOKEN", value: "", secret: false },
        { id: 4, key: "bad-key", value: "", secret: false },
      ]),
    ).toEqual({ 3: "duplicate", 4: "invalid" });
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
