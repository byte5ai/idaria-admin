import { describe, expect, it } from "vitest";

import { initialSkip } from "./person-picker";

describe("initialSkip", () => {
  it("skips the search for a value the picker starts with", () => {
    expect(initialSkip("h.quast@example.com")).toBe("h.quast@example.com");
  });

  it("searches from the first keystroke when the picker starts empty", () => {
    expect(initialSkip("")).toBeNull();
    expect(initialSkip("   ")).toBeNull();
  });
});
