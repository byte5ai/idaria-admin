import { describe, expect, it } from "vitest";

import { errorReference } from "./error-reference";

const REFERENCE = /^err_[0-9a-f]{4}-[0-9a-f]{4}$/;

function crash(message: string, stack: string) {
  const error = new Error(message);
  error.stack = stack;
  return error;
}

describe("errorReference", () => {
  it("prefers the digest Next.js sets on server errors", () => {
    const error = Object.assign(new Error("hidden"), { digest: "2041391" });
    expect(errorReference(error)).toBe("2041391");
  });

  it("gives a browser error a reference, which has no digest", () => {
    expect(errorReference(new Error("boom"))).toMatch(REFERENCE);
  });

  it("falls back when the digest is empty", () => {
    const error = Object.assign(new Error("boom"), { digest: "" });
    expect(errorReference(error)).toMatch(REFERENCE);
  });

  it("stays the same for the same crash", () => {
    const first = crash("boom", "at a (https://admin.example/chunk.js:1:2)");
    const second = crash("boom", "at a (https://admin.example/chunk.js:1:2)");
    expect(errorReference(first)).toBe(errorReference(second));
  });

  it("ignores the host the crash happened on", () => {
    const one = crash("boom", "at a (https://one.example/chunk.js:1:2)");
    const two = crash("boom", "at a (http://localhost:3400/chunk.js:1:2)");
    expect(errorReference(one)).toBe(errorReference(two));
  });

  it("tells apart crashes at different places", () => {
    const one = crash("boom", "at a (https://admin.example/chunk.js:1:2)");
    const two = crash("boom", "at b (https://admin.example/chunk.js:9:9)");
    expect(errorReference(one)).not.toBe(errorReference(two));
  });

  it.each([["text"], [undefined], [null], [Object.create(null)]])(
    "handles a thrown value that is not an Error: %s",
    (thrown) => {
      expect(errorReference(thrown)).toMatch(REFERENCE);
    },
  );
});
