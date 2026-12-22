/** ADR 0426 — activation codes newer than the core list, and the problems a
 *  `person_data_invalid` message names. */
import { describe, expect, it } from "vitest";

import de from "../../../messages/de/plugins.json";
import en from "../../../messages/en/plugins.json";
import {
  activationAdvice,
  activationCopyCode,
  FEATURE_ACTIVATION_CODES,
  parseFeatureActivation,
  PERSON_DATA_PROBLEMS,
  personDataProblems,
  rawActivationCode,
} from "./activation-codes";

const MESSAGE =
  "plugin '@acme/tool': the person-data declaration (permissions.sql.tables / permissions.memory.person_paths) is invalid — " +
  "sql.tables: sql_not_declared; memory.person_paths[0]: foreign_tree. Fix the manifest; the plugin does not activate.";

describe("activationCopyCode", () => {
  it("keeps person_data_invalid instead of reading it as unknown", () => {
    expect(activationCopyCode("person_data_invalid")).toBe(
      "person_data_invalid",
    );
  });

  it("passes core codes and folds anything else to unknown", () => {
    expect(activationCopyCode("secret_missing")).toBe("secret_missing");
    expect(activationCopyCode("brand_new")).toBe("unknown");
    expect(activationCopyCode(undefined)).toBe("unknown");
  });

  it("has a text and a next step in both languages", () => {
    for (const code of FEATURE_ACTIVATION_CODES) {
      for (const messages of [de, en]) {
        expect(messages.activation[code].what).toBeTruthy();
        expect(messages.activation[code].next).toBeTruthy();
      }
    }
  });
});

describe("activationAdvice", () => {
  it("keeps the timeout through setup saves and update responses", () => {
    const raw = { state: "errored", error_code: "activation_timed_out" };
    expect(parseFeatureActivation(raw)?.error_code).toBe(raw.error_code);
    expect(rawActivationCode(raw, "unknown")).toBe(raw.error_code);
  });

  it("offers a retry only with a text field the user can re-enter", () => {
    for (const code of [
      "target_unreachable",
      "dependency_unresolved",
    ] as const) {
      expect(activationAdvice(code)).toBe(code);
      expect(activationAdvice(code, [{ type: "boolean" }])).toBe(code);
      expect(activationAdvice(code, [{ type: "url" }])).toBe(`${code}_retry`);
    }
  });

  it("distinguishes addresses, missing secrets and unavailable setup", () => {
    expect(
      activationAdvice("network_not_permitted", [{ type: "secret" }]),
    ).toBe("network_not_permitted");
    expect(activationAdvice("network_not_permitted", [{ type: "url" }])).toBe(
      "network_address",
    );
    expect(activationAdvice("secret_missing")).toBe("secret_unavailable");
    expect(activationAdvice("secret_missing", [{ type: "secret" }])).toBe(
      "secret_missing",
    );
    expect(activationAdvice("config_missing", [{ type: "json_file" }])).toBe(
      "config_unavailable",
    );
  });
});

describe("rawActivationCode", () => {
  it("reads a code the core parser dropped from the raw object", () => {
    expect(
      rawActivationCode(
        { state: "errored", error_code: "person_data_invalid" },
        "unknown",
      ),
    ).toBe("person_data_invalid");
  });

  it("otherwise keeps the parsed code", () => {
    expect(
      rawActivationCode({ error_code: "secret_missing" }, "secret_missing"),
    ).toBe("secret_missing");
    expect(rawActivationCode({ error_code: "brand_new" }, "unknown")).toBe(
      "unknown",
    );
    expect(rawActivationCode(null, null)).toBeNull();
  });
});

describe("personDataProblems", () => {
  it("names the kernel's problems in the message, in a fixed order", () => {
    expect(personDataProblems(MESSAGE)).toEqual([
      "sql_not_declared",
      "foreign_tree",
    ]);
  });

  it("finds nothing in an empty or unrelated message", () => {
    expect(personDataProblems(null)).toEqual([]);
    expect(personDataProblems("sql_not_declared without a colon")).toEqual([]);
  });

  it("has a text for every problem in both languages", () => {
    for (const problem of PERSON_DATA_PROBLEMS) {
      expect(de.activation.person_data_problem[problem]).toBeTruthy();
      expect(en.activation.person_data_problem[problem]).toBeTruthy();
    }
  });
});

describe("parseFeatureActivation", () => {
  it("keeps person_data_invalid of a failed activation after a setup save", () => {
    expect(
      parseFeatureActivation({
        state: "errored",
        error: MESSAGE,
        error_code: "person_data_invalid",
      }),
    ).toMatchObject({ state: "errored", error_code: "person_data_invalid" });
  });

  it("has no code for an active plugin and nothing for a malformed value", () => {
    expect(parseFeatureActivation({ state: "active" })?.error_code).toBeNull();
    expect(parseFeatureActivation("x")).toBeNull();
  });
});
